import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { and, eq, inArray, isNotNull, ne, or, sql } from 'drizzle-orm'
import { REVIEW_FAMILY } from '../shared/types.ts'
import type { Db, Queryable } from './database.ts'
import { adminCredentials, administration, blocks, events, messageReads, people, pushSubscriptions, removals, reviews } from './schema.ts'
import { hash, passwordRecord, pin, randomPassword, token } from './secrets.ts'

const INVITE_MS = 15 * 60000
const ADMIN_CODE_MS = 5 * 60000

export function savePassword(db: Queryable, password: string) {
  const values = { ...passwordRecord(password), sealed: null, expires: null }
  db.insert(adminCredentials).values({ id: 1, ...values })
    .onConflictDoUpdate({ target: adminCredentials.id, set: values }).run()
}

/** Operações de conta usadas pelo terminal, pelo painel e pelos familiares. */
export function createAccounts(db: Db, dataDir: string) {
  const reviewFile = join(dataDir, 'review.txt')

  function invite(name: unknown, family: unknown = 'Principal') {
    if (typeof family !== 'string' || !family.trim() || family.length > 40 || family.trim().startsWith('@')) throw Error('Família inválida')
    if (typeof name !== 'string' || !name.trim()) throw Error('Informe o nome da pessoa')
    const code = token()
    db.insert(people).values({
      name: name.trim().slice(0, 40), invite: hash(code), expires: Date.now() + INVITE_MS, family: family.trim(),
    }).run()
    return code
  }

  /** Novo convite para um perfil existente. A sessão atual só termina quando ele for usado. */
  function relink(id: number) {
    const code = token()
    const updated = db.update(people).set({ invite: hash(code), expires: Date.now() + INVITE_MS })
      .where(and(eq(people.id, id), isNotNull(people.session), ne(people.family, REVIEW_FAMILY)))
      .returning({ id: people.id }).get()
    return updated && code
  }

  function revoke(id: number) {
    db.update(people).set({ session: null, invite: null }).where(eq(people.id, id)).run()
    db.delete(pushSubscriptions).where(eq(pushSubscriptions.owner, id)).run()
  }

  function erase(id: number) {
    db.transaction(tx => {
      const own = or(eq(events.sender, id), eq(events.recipient, id))
      tx.delete(removals).where(or(
        eq(removals.owner, id),
        inArray(removals.message, tx.select({ id: events.id }).from(events).where(own)),
      )).run()
      tx.delete(events).where(own).run()
      tx.delete(blocks).where(or(eq(blocks.owner, id), eq(blocks.target, id))).run()
      tx.delete(pushSubscriptions).where(eq(pushSubscriptions.owner, id)).run()
      tx.delete(messageReads).where(or(eq(messageReads.owner, id), eq(messageReads.peer, id))).run()
      tx.update(people).set({ name: 'Excluído', avatar: null, invite: null, session: null, seen: 0, expires: null })
        .where(eq(people.id, id)).run()
    }, { behavior: 'immediate' })
  }

  function initAdmin() {
    const password = randomPassword()
    const created = db.insert(adminCredentials).values({ id: 1, ...passwordRecord(password) })
      .onConflictDoNothing().returning({ id: adminCredentials.id }).get()
    if (!created) throw Error('Administrador já configurado. Use o código de recuperação.')
    return password
  }

  function adminCode() {
    const code = pin()
    const values = { otp: hash(code), expires: Date.now() + ADMIN_CODE_MS, attempts: 5, session: null }
    db.insert(administration).values({ id: 1, ...values })
      .onConflictDoUpdate({ target: administration.id, set: values }).run()
    return code
  }

  function review(enabled: boolean) {
    for (const { person } of db.select({ person: reviews.person }).from(reviews).all()) erase(person)
    db.delete(reviews).run()
    const codes = enabled ? [token(), token()] : []
    writeFileSync(reviewFile, codes.map(code => code + '\n').join(''), { mode: 0o600 })
    for (const [i, code] of codes.entries()) {
      const { id } = db.insert(people).values({ name: i ? 'Demo João' : 'Demo Ana', family: REVIEW_FAMILY })
        .returning({ id: people.id }).get()
      db.insert(reviews).values({ person: id, credential: hash(code) }).run()
    }
  }

  const list = () => db.select({
    id: people.id, name: people.name, ativo: sql<number>`${people.session} IS NOT NULL`,
  }).from(people).all()

  return { invite, relink, revoke, erase, initAdmin, adminCode, review, list }
}

export type Accounts = ReturnType<typeof createAccounts>
