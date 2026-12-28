import { and, count, eq, gt, inArray, isNotNull, ne, notExists, or, sql } from 'drizzle-orm'
import { MESSAGE_KINDS } from '../shared/types.ts'
import type { Db } from './database.ts'
import { blocks, events, messageReads, people, removals } from './schema.ts'

/** Contatos autorizados: mesma família, com sessão ativa e sem bloqueio em nenhum dos sentidos. */
export const visibleTo = (db: Db, user: { id: number; family: string }) => and(
  eq(people.family, user.family),
  ne(people.id, user.id),
  isNotNull(people.session),
  notExists(db.select({ one: sql`1` }).from(blocks).where(or(
    and(eq(blocks.owner, user.id), eq(blocks.target, people.id)),
    and(eq(blocks.target, user.id), eq(blocks.owner, people.id)),
  ))),
)

/** Condição que exclui as mensagens apagadas por esta pessoa. */
export const notRemovedBy = (db: Db, owner: number) =>
  notExists(db.select({ one: sql`1` }).from(removals).where(and(eq(removals.owner, owner), eq(removals.message, events.id))))

export function unreadBySender(db: Db, id: number) {
  const rows = db.select({ sender: events.sender, total: count() }).from(events)
    .leftJoin(messageReads, and(eq(messageReads.owner, events.recipient), eq(messageReads.peer, events.sender)))
    .where(and(
      eq(events.recipient, id),
      inArray(events.kind, MESSAGE_KINDS),
      gt(events.id, sql`COALESCE(${messageReads.throughId}, 0)`),
      notRemovedBy(db, id),
    ))
    .groupBy(events.sender).all()
  return new Map(rows.map(row => [row.sender, row.total]))
}

/** Total de mensagens novas, contando só contatos autorizados. */
export function unreadCount(db: Db, id: number) {
  const user = db.select({ id: people.id, family: people.family }).from(people).where(eq(people.id, id)).get()
  if (!user) return 0
  const unread = unreadBySender(db, id)
  return db.select({ id: people.id }).from(people).where(visibleTo(db, user)).all()
    .reduce((sum, contact) => sum + (unread.get(contact.id) ?? 0), 0)
}
