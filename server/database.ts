import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { Database } from 'bun:sqlite'
import { drizzle } from 'drizzle-orm/bun-sqlite'
import { migrate } from 'drizzle-orm/bun-sqlite/migrator'
import * as schema from './schema.ts'

/**
 * Prepara bancos anteriores ao Drizzle para a migração inicial, que só cria o que falta.
 * Não altere este bloco: novas mudanças de esquema são migrações em drizzle/.
 */
function adoptLegacy(sqlite: Database) {
  const has = (table: string) => sqlite.query("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(table) !== null
  if (!has('people') || has('__drizzle_migrations')) return
  sqlite.transaction(() => {
    const columns = sqlite.query<{ name: string }, []>('PRAGMA table_info(people)').all().map(c => c.name)
    if (!columns.includes('family')) sqlite.run("ALTER TABLE people ADD COLUMN family TEXT NOT NULL DEFAULT 'Principal'")
    if (!columns.includes('avatar')) sqlite.run('ALTER TABLE people ADD COLUMN avatar TEXT')
    if (!columns.includes('photoVersion')) sqlite.run('ALTER TABLE people ADD COLUMN photoVersion INTEGER DEFAULT 0')
    if (!has('message_reads')) {
      // O histórico já existente não vira notificação nova.
      sqlite.run('CREATE TABLE message_reads(owner INTEGER,peer INTEGER,through_id INTEGER NOT NULL,PRIMARY KEY(owner,peer))')
      sqlite.run("INSERT INTO message_reads SELECT recipient,sender,MAX(id) FROM events WHERE kind IN ('text','audio','image') GROUP BY recipient,sender")
    }
  }).immediate()
}

export function openDatabase(dataDir: string) {
  mkdirSync(dataDir, { recursive: true, mode: 0o700 })
  const sqlite = new Database(join(dataDir, 'elo.db'), { create: true, strict: true })
  sqlite.run('PRAGMA busy_timeout=3000')
  adoptLegacy(sqlite)
  const db = drizzle({ client: sqlite, schema })
  migrate(db, { migrationsFolder: join(import.meta.dir, '../drizzle') })
  return { db, close: () => sqlite.close() }
}

export type Db = ReturnType<typeof openDatabase>['db']
/** Conexão ou transação em andamento. */
export type Queryable = Db | Parameters<Parameters<Db['transaction']>[0]>[0]
