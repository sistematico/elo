import { sql } from 'drizzle-orm'
import { check, index, integer, primaryKey, sqliteTable, text, unique } from 'drizzle-orm/sqlite-core'
import type { EventKind } from '../shared/types.ts'

// Os nomes de tabelas e colunas são os do banco em produção. Após alterar, execute bun run db:generate.

export const people = sqliteTable('people', {
  id: integer().primaryKey(),
  name: text().notNull(),
  /** Hash SHA-256 do convite, nunca o convite em si. */
  invite: text(),
  expires: integer(),
  /** Hash SHA-256 do cookie de sessão. */
  session: text(),
  seen: integer().default(0),
  family: text().notNull().default('Principal'),
  avatar: text(),
  photoVersion: integer().notNull().default(0),
})

export const events = sqliteTable('events', {
  id: integer().primaryKey({ autoIncrement: true }),
  sender: integer().notNull(),
  recipient: integer().notNull(),
  kind: text().$type<EventKind>().notNull(),
  body: text().notNull(),
  time: integer().notNull(),
}, t => [index('message_recipient').on(t.recipient, t.sender, t.id)])

export const administration = sqliteTable('administration', {
  id: integer().primaryKey(),
  otp: text(),
  expires: integer(),
  attempts: integer(),
  session: text(),
})

export const adminCredentials = sqliteTable('admin_credentials', {
  id: integer().primaryKey(),
  salt: text().notNull(),
  verifier: text().notNull(),
  sealed: text(),
  expires: integer(),
}, t => [check('admin_credentials_single', sql`${t.id} = 1`)])

export const reviews = sqliteTable('reviews', {
  person: integer().primaryKey(),
  credential: text().unique(),
})

export const removals = sqliteTable('removals', {
  seq: integer().primaryKey({ autoIncrement: true }),
  owner: integer().notNull(),
  message: integer().notNull(),
}, t => [unique('removals_owner_message').on(t.owner, t.message)])

export const blocks = sqliteTable('blocks', {
  owner: integer().notNull(),
  target: integer().notNull(),
}, t => [primaryKey({ columns: [t.owner, t.target] })])

export const messageReads = sqliteTable('message_reads', {
  owner: integer().notNull(),
  peer: integer().notNull(),
  throughId: integer('through_id').notNull(),
}, t => [primaryKey({ columns: [t.owner, t.peer] })])

export const pushConfig = sqliteTable('push_config', {
  id: integer().primaryKey(),
  publicKey: text('public_key').notNull(),
  privateKey: text('private_key').notNull(),
}, t => [check('push_config_single', sql`${t.id} = 1`)])

export const pushSubscriptions = sqliteTable('push_subscriptions', {
  endpoint: text().primaryKey(),
  owner: integer().notNull(),
  session: text().notNull(),
  p256dh: text().notNull(),
  auth: text().notNull(),
}, t => [index('push_owner').on(t.owner)])
