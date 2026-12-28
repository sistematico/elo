import { join } from 'node:path'
import { and, asc, count, eq, gt, inArray, lt, lte, max, ne, or, sql } from 'drizzle-orm'
import { CALL_KINDS, MESSAGE_KINDS, REVIEW_FAMILY, isMessageKind, type SyncResult } from '../shared/types.ts'
import { createAccounts } from './accounts.ts'
import { createAdmin } from './admin.ts'
import { notRemovedBy, unreadBySender, visibleTo } from './contacts.ts'
import { openDatabase } from './database.ts'
import { createPush, type SendPush } from './push.ts'
import { blocks, events, messageReads, people, pushSubscriptions, removals, reviews } from './schema.ts'
import { hash, token } from './secrets.ts'
import { loadStatic } from './static.ts'
import { isId, isName, validAvatar, validEvent, validSubscription } from './validation.ts'

export const MAX_BODY = 4200000

export interface EloOptions {
  dataDir: string
  /** Origem pública HTTPS quando há proxy na frente. */
  origin?: string
  /** O próprio servidor termina o TLS. */
  tls?: boolean
  release?: string
  publicDir?: string
  sendPush?: SendPush
}

const SECURITY_HEADERS = {
  'Content-Security-Policy': "default-src 'self'; img-src 'self' data:; media-src 'self' data: blob:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
  'X-Content-Type-Options': 'nosniff',
}

const reply = (value: unknown, status = 200, headers: Record<string, string> = {}) =>
  Response.json(value, { status, headers: { ...SECURITY_HEADERS, 'Cache-Control': 'no-store', ...headers } })

/** Lê o corpo até o limite. Devolve undefined quando ele é maior. */
async function readJson(req: Request, limit: number): Promise<Record<string, unknown> | undefined> {
  const parts: Uint8Array[] = []
  let size = 0
  for await (const chunk of req.body ?? []) {
    if ((size += chunk.length) > limit) return
    parts.push(chunk)
  }
  const data: unknown = JSON.parse(Buffer.concat(parts).toString())
  if (typeof data !== 'object' || data === null) throw Error('Corpo inválido')
  return data as Record<string, unknown>
}

export function createElo({ dataDir, origin, tls = false, release = 'local', publicDir = join(import.meta.dir, '../dist'), sendPush }: EloOptions) {
  if (origin && (!origin.startsWith('https://') || new URL(origin).origin !== origin)) throw Error('PUBLIC_ORIGIN inválida')
  const { db, close } = openDatabase(dataDir)
  const accounts = createAccounts(db, dataDir)
  const admin = createAdmin(db, accounts)
  const push = createPush(db, origin ?? 'https://elo.paxa.dev', sendPush)
  const files = loadStatic(publicDir)
  const limits = new Map<string, number>()

  const timer = setInterval(() => {
    limits.clear()
    admin.resetLimits()
    // Sinalização de chamadas não faz parte do histórico.
    db.delete(events).where(and(inArray(events.kind, CALL_KINDS), lt(events.time, Date.now() - 60000))).run()
  }, 60000)
  timer.unref()

  function login(code: unknown) {
    if (typeof code !== 'string') return reply(null, 400)
    const secret = token()
    const session = hash(secret)
    const demo = db.select({ person: reviews.person }).from(reviews).where(eq(reviews.credential, hash(code))).get()
    const joined = demo
      ? db.update(people).set({ session }).where(and(eq(people.id, demo.person), eq(people.family, REVIEW_FAMILY)))
        .returning({ id: people.id }).get()
      : db.update(people).set({ session, invite: null }).where(and(eq(people.invite, hash(code)), gt(people.expires, Date.now())))
        .returning({ id: people.id }).get()
    if (!joined) return reply(null, 401)
    db.delete(pushSubscriptions).where(and(eq(pushSubscriptions.owner, joined.id), ne(pushSubscriptions.session, session))).run()
    return reply(true, 200, {
      'Set-Cookie': `elo=${secret}; HttpOnly; SameSite=Strict; Path=/; Max-Age=31536000${tls || origin ? '; Secure' : ''}`,
    })
  }

  type User = { id: number; name: string; family: string; photoVersion: number }

  function sync(user: User, after: number, removedAfter: number): SyncResult {
    const { id } = user
    const now = Date.now()
    const visible = visibleTo(db, user)
    const unread = unreadBySender(db, id)
    const contacts = db.select({ id: people.id, name: people.name, photoVersion: people.photoVersion, seen: people.seen })
      .from(people).where(visible).orderBy(asc(people.name)).all()
      .map(({ seen, ...p }) => ({ ...p, online: (seen ?? 0) > now - 6000, unread: unread.get(p.id) ?? 0 }))
    const other = sql`CASE WHEN ${events.sender} = ${id} THEN ${events.recipient} ELSE ${events.sender} END`
    return {
      user,
      people: contacts,
      events: db.select().from(events).where(and(
        gt(events.id, after),
        notRemovedBy(db, id),
        inArray(other, db.select({ id: people.id }).from(people).where(visible)),
        or(
          and(inArray(events.kind, MESSAGE_KINDS), or(eq(events.recipient, id), eq(events.sender, id))),
          and(eq(events.recipient, id), gt(events.time, now - 40000)),
        ),
      )).orderBy(asc(events.id)).limit(10).all(),
      removals: db.select({ seq: removals.seq, message: removals.message }).from(removals)
        .where(and(eq(removals.owner, id), gt(removals.seq, removedAfter)))
        .orderBy(asc(removals.seq)).limit(100).all(),
      pushKey: user.family === REVIEW_FAMILY ? null : push.publicKey,
    }
  }

  function removeMessage(id: number, to: number, message: number, action: unknown) {
    const row = db.select({ sender: events.sender }).from(events).where(and(
      eq(events.id, message),
      inArray(events.kind, MESSAGE_KINDS),
      or(
        and(eq(events.sender, id), eq(events.recipient, to)),
        and(eq(events.sender, to), eq(events.recipient, id)),
      ),
    )).get()
    if (!row || (action !== 'self' && action !== 'both') || (action === 'both' && row.sender !== id)) return reply(null, 400)
    db.transaction(tx => {
      const owners = action === 'both' ? [id, to] : [id]
      tx.insert(removals).values(owners.map(owner => ({ owner, message }))).onConflictDoNothing().run()
      // O conteúdo só sai do banco quando os dois lados o apagaram.
      const removed = tx.select({ total: count() }).from(removals).where(eq(removals.message, message)).get()
      if (removed?.total === 2) tx.delete(events).where(eq(events.id, message)).run()
    }, { behavior: 'immediate' })
    return reply(true)
  }

  /** Rotas autenticadas. O remetente é sempre o dono da sessão, nunca o informado pelo cliente. */
  function route(path: string, user: User, session: string, data: Record<string, unknown>) {
    const { to, body, message, action, name, endpoint, subscription, through, after = 0, removedAfter = 0 } = data
    const { id } = user
    const demo = user.family === REVIEW_FAMILY

    if (path === '/push/subscribe') {
      if (demo || !validSubscription(subscription)) return reply(null, 400)
      const values = { owner: id, session, p256dh: subscription.keys.p256dh, auth: subscription.keys.auth }
      db.insert(pushSubscriptions).values({ endpoint: subscription.endpoint, ...values })
        .onConflictDoUpdate({ target: pushSubscriptions.endpoint, set: values }).run()
      db.delete(pushSubscriptions).where(and(eq(pushSubscriptions.owner, id), ne(pushSubscriptions.endpoint, subscription.endpoint))).run()
      return reply(true)
    }
    if (path === '/push/unsubscribe') {
      if (typeof endpoint !== 'string' || endpoint.length > 2048) return reply(null, 400)
      db.delete(pushSubscriptions).where(and(
        eq(pushSubscriptions.endpoint, endpoint), eq(pushSubscriptions.owner, id), eq(pushSubscriptions.session, session),
      )).run()
      return reply(true)
    }
    if (path === '/delete') {
      if (demo) return reply(null, 403)
      accounts.erase(id)
      return reply(true)
    }
    if (path === '/invite') {
      if (demo) return reply(null, 403)
      return isName(name) ? reply({ invite: accounts.invite(name, user.family) }) : reply(null, 400)
    }
    if (path === '/avatar') {
      if (demo) return reply(null, 403)
      if (body !== null && !validAvatar(body)) return reply(null, 400)
      db.update(people).set({ avatar: body, photoVersion: sql`${people.photoVersion} + 1` }).where(eq(people.id, id)).run()
      return reply(true)
    }
    if (path === '/sync') return isId(after) && isId(removedAfter) ? reply(sync(user, after, removedAfter)) : reply(null, 400)

    // Daqui em diante o destinatário precisa ser um contato autorizado.
    if (!isId(to)) return reply(null, 400)
    const valid = db.select({ id: people.id }).from(people).where(and(eq(people.id, to), visibleTo(db, user))).get()
    if (path === '/photo' && (valid || to === id))
      return reply(db.select({ avatar: people.avatar }).from(people).where(eq(people.id, to)).get())
    if (!valid) return reply(null, 400)
    if (path === '/remove' && isId(message)) return removeMessage(id, to, message, action)
    if (path === '/block' && !demo) {
      db.insert(blocks).values({ owner: id, target: to }).onConflictDoNothing().run()
      return reply(true)
    }
    if (path === '/read' && isId(through) && through >= 0) {
      const last = db.select({ id: max(events.id) }).from(events).where(and(
        eq(events.sender, to), eq(events.recipient, id), inArray(events.kind, MESSAGE_KINDS), lte(events.id, through),
      )).get()?.id
      if (last) {
        db.insert(messageReads).values({ owner: id, peer: to, throughId: last }).onConflictDoUpdate({
          target: [messageReads.owner, messageReads.peer],
          set: { throughId: sql`MAX(${messageReads.throughId}, excluded.through_id)` },
        }).run()
      }
      return reply(true)
    }
    if (path === '/send' && validEvent(data)) {
      db.insert(events).values({ sender: id, recipient: to, kind: data.kind, body: data.body, time: Date.now() }).run()
      // Uma falha no push não desfaz o envio.
      if (isMessageKind(data.kind)) try { push.notify(to) } catch { }
      return reply(true)
    }
    return reply(null, 400)
  }

  async function respond(req: Request, ip: string) {
    const url = new URL(req.url)
    const path = url.pathname + url.search
    if (req.method === 'GET') {
      if (path === '/health') {
        db.select({ id: people.id }).from(people).limit(1).get()
        return reply({ ok: true, version: release })
      }
      const found = files.get(path)
      if (found) return new Response(Bun.file(found.file), {
        headers: { ...SECURITY_HEADERS, 'Content-Type': found.type, 'Cache-Control': found.cache },
      })
    }
    const expected = origin ?? `${tls ? 'https' : 'http'}://${req.headers.get('host')}`
    if (req.method !== 'POST' || req.headers.get('content-type') !== 'application/json' || req.headers.get('origin') !== expected) return reply(null, 403)

    const isAdmin = path === '/admin'
    const isLogin = path === '/login'
    const cookie = req.headers.get('cookie') ?? ''
    const key = isAdmin || isLogin ? (origin ? req.headers.get('x-real-ip') ?? '' : ip) : 'user:' + hash(cookie)
    const used = (limits.get(key) ?? 0) + 1
    limits.set(key, used)
    if (used > (isLogin ? 30 : 300)) return reply(null, 429)

    const session = hash(cookie.match(/(?:^|; )elo=([a-f0-9]{48})/)?.[1] ?? '')
    const user = db.select({ id: people.id, name: people.name, family: people.family, photoVersion: people.photoVersion })
      .from(people).where(eq(people.session, session)).get()
    if (!isAdmin && !isLogin && !user) return reply(null, 401)

    const data = await readJson(req, isAdmin ? 1024 : path === '/avatar' ? 51000 : MAX_BODY)
    if (!data) return reply(null, 413)
    if (isAdmin) {
      const { status, value } = admin.handle(data, key)
      return reply(value, status)
    }
    if (isLogin) return login(data.code)
    // A sessão pode ter sido revogada enquanto o corpo chegava.
    const alive = user && db.update(people).set({ seen: Date.now() })
      .where(and(eq(people.id, user.id), eq(people.session, session))).returning({ id: people.id }).get()
    return alive ? route(path, user, session, data) : reply(null, 401)
  }

  return {
    accounts,
    hasInterface: files.has('/'),
    async handle(req: Request, ip = '') {
      try {
        return await respond(req, ip)
      } catch {
        // Sem registro: o erro pode conter convites, cookies ou mensagens.
        return reply(null, 400)
      }
    },
    close() {
      clearInterval(timer)
      close()
    },
  }
}

export type Elo = ReturnType<typeof createElo>
