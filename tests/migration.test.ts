import { Database } from 'bun:sqlite'
import { expect, test } from 'bun:test'
import { join } from 'node:path'
import type { SyncResult } from '../shared/types.ts'
import { startElo, temporaryDir } from './helpers.ts'
import { hash } from '../server/secrets.ts'

const secret = 'a'.repeat(48)
const cookie = 'elo=' + secret
const sync = async (elo: ReturnType<typeof startElo>) => await (await elo.post('sync', {}, cookie)).json() as SyncResult

function legacy(extra = '') {
  const dataDir = temporaryDir()
  const db = new Database(join(dataDir, 'elo.db'))
  db.run(`CREATE TABLE people(id INTEGER PRIMARY KEY, name TEXT, invite TEXT, expires INTEGER, session TEXT, seen INTEGER DEFAULT 0);
CREATE TABLE events(id INTEGER PRIMARY KEY AUTOINCREMENT, sender INTEGER, recipient INTEGER, kind TEXT, body TEXT, time INTEGER);
INSERT INTO people(name,session) VALUES('Ana','${hash(secret)}'),('Bia','outra');
INSERT INTO events(sender,recipient,kind,body,time) VALUES(2,1,'text','antiga',1),(2,1,'text','recente',2);${extra}`)
  db.close()
  return dataDir
}

test('banco da primeira versão mantém sessão e histórico, sem novas notificações', async () => {
  const dataDir = legacy()
  const elo = startElo({ dataDir })
  const state = await sync(elo)
  expect(state.user).toEqual({ id: 1, name: 'Ana', family: 'Principal', photoVersion: 0 })
  expect(state.events.map(e => e.body)).toEqual(['antiga', 'recente'])
  expect(state.people[0]).toMatchObject({ name: 'Bia', unread: 0 })
  elo.close()
  // Abrir de novo não repete a migração.
  const again = startElo({ dataDir })
  expect((await sync(again)).events).toHaveLength(2)
  again.stop()
})

test('banco da última versão em Node.js mantém leituras, bloqueios e chaves de push', async () => {
  const dataDir = legacy(`
ALTER TABLE people ADD COLUMN family TEXT NOT NULL DEFAULT 'Principal';
ALTER TABLE people ADD COLUMN avatar TEXT; ALTER TABLE people ADD COLUMN photoVersion INTEGER DEFAULT 0;
CREATE TABLE administration(id INTEGER PRIMARY KEY, otp TEXT, expires INTEGER, attempts INTEGER, session TEXT);
CREATE TABLE admin_credentials(id INTEGER PRIMARY KEY CHECK(id=1), salt TEXT NOT NULL, verifier TEXT NOT NULL, sealed TEXT, expires INTEGER);
CREATE TABLE reviews(person INTEGER PRIMARY KEY, credential TEXT UNIQUE);
CREATE TABLE removals(seq INTEGER PRIMARY KEY AUTOINCREMENT,owner INTEGER,message INTEGER,UNIQUE(owner,message));
CREATE TABLE blocks(owner INTEGER, target INTEGER, PRIMARY KEY(owner,target));
CREATE TABLE message_reads(owner INTEGER,peer INTEGER,through_id INTEGER NOT NULL,PRIMARY KEY(owner,peer));
CREATE TABLE push_config(id INTEGER PRIMARY KEY CHECK(id=1),public_key TEXT NOT NULL,private_key TEXT NOT NULL);
CREATE TABLE push_subscriptions(endpoint TEXT PRIMARY KEY,owner INTEGER NOT NULL,session TEXT NOT NULL,p256dh TEXT NOT NULL,auth TEXT NOT NULL);
CREATE INDEX push_owner ON push_subscriptions(owner);
CREATE INDEX message_recipient ON events(recipient,sender,id);
INSERT INTO message_reads VALUES(1,2,1);
INSERT INTO people(name,session) VALUES('Carlos','terceira');
INSERT INTO blocks VALUES(3,1);
INSERT INTO push_config VALUES(1,'publica','privada');`)
  const elo = startElo({ dataDir })
  const state = await sync(elo)
  expect(state.people.map(p => [p.name, p.unread])).toEqual([['Bia', 1]])
  expect(state.pushKey).toBe('publica')
  elo.stop()
})
