import { and, desc, eq, gt, isNotNull, ne, sql } from 'drizzle-orm'
import { REVIEW_FAMILY, type AdminResult } from '../shared/types.ts'
import { savePassword, type Accounts } from './accounts.ts'
import type { Db } from './database.ts'
import { adminCredentials, administration, people } from './schema.ts'
import { hash, passwordMatches, passwordOK, token } from './secrets.ts'
import { isId, isName } from './validation.ts'

const SESSION_MS = 15 * 60000

export interface Reply {
  status: number
  value: unknown
}
const ok = (value: unknown): Reply => ({ status: 200, value })
const fail = (status: number): Reply => ({ status, value: null })

export function createAdmin(db: Db, accounts: Accounts) {
  const attempts = new Map<string, number>()
  let totalAttempts = 0

  function passwordLogin(data: Record<string, unknown>, key: string, now: number) {
    const { username, password } = data
    if (username !== 'admin' || !passwordOK(password)) return fail(403)
    const used = attempts.get(key) ?? 0
    if (used >= 5 || totalAttempts >= 30) return fail(429)
    attempts.set(key, used + 1)
    totalAttempts++
    const record = db.select().from(adminCredentials).get()
    if (!record || !passwordMatches(password, record)) return fail(403)
    const adminSession = token()
    const values = { otp: null, expires: now + SESSION_MS, attempts: 0, session: hash(adminSession) }
    db.insert(administration).values({ id: 1, ...values })
      .onConflictDoUpdate({ target: administration.id, set: values }).run()
    return ok({ adminSession })
  }

  function unlock(code: unknown, now: number) {
    if (typeof code !== 'string' || !/^\d{8}$/.test(code)) return fail(403)
    const adminSession = token()
    const matches = sql`${administration.otp} = ${hash(code)}`
    // Uma única instrução gasta a tentativa e troca o código pela sessão.
    const granted = db.update(administration).set({
      attempts: sql`${administration.attempts} - 1`,
      session: sql`CASE WHEN ${matches} THEN ${hash(adminSession)} END`,
      expires: sql`CASE WHEN ${matches} THEN ${now + SESSION_MS} ELSE ${administration.expires} END`,
      otp: sql`CASE WHEN ${matches} THEN NULL ELSE ${administration.otp} END`,
    }).where(and(
      eq(administration.id, 1), isNotNull(administration.otp), gt(administration.attempts, 0), gt(administration.expires, now),
    )).returning({ session: administration.session }).get()
    return granted?.session ? ok({ adminSession }) : fail(403)
  }

  function handle(data: Record<string, unknown>, key: string): Reply {
    const now = Date.now()
    const { action, adminSession, to, name, family, newPassword } = data
    if (action === 'password-login') return passwordLogin(data, key, now)
    if (action === 'unlock') return unlock(data.code, now)

    if (typeof adminSession !== 'string') return fail(403)
    const active = db.select({ id: administration.id }).from(administration)
      .where(and(eq(administration.session, hash(adminSession)), gt(administration.expires, now))).get()
    if (!active) return fail(403)

    if (action === 'change-password') {
      if (!passwordOK(newPassword)) return fail(400)
      db.transaction(tx => {
        savePassword(tx, newPassword)
        tx.delete(administration).run()
      }, { behavior: 'immediate' })
      return ok(true)
    }
    if (action === 'logout') {
      db.delete(administration).where(eq(administration.session, hash(adminSession))).run()
      return ok(true)
    }

    let invite: string | undefined
    if (action === 'invite' && isName(name)) invite = accounts.invite(name, family)
    else if (action === 'relink' && isId(to)) {
      invite = accounts.relink(to)
      if (!invite) return fail(400)
    }
    else if (action === 'erase' && isId(to)) accounts.erase(to)
    else if (action === 'remove' && isId(to)) accounts.revoke(to)
    else if (action !== 'list') return fail(400)

    const rows = db.select({
      id: people.id, name: people.name, family: people.family,
      session: people.session, invite: people.invite, expires: people.expires,
    }).from(people)
      .where(and(ne(people.family, REVIEW_FAMILY), isNotNull(people.expires)))
      .orderBy(desc(people.id)).all()
    const result: AdminResult = {
      invite,
      people: rows.map(p => ({
        id: p.id, name: p.name, family: p.family, active: p.session !== null, pending: p.invite !== null, expires: p.expires ?? 0,
      })),
    }
    return ok(result)
  }

  return {
    handle,
    resetLimits() {
      attempts.clear()
      totalAttempts = 0
    },
  }
}
