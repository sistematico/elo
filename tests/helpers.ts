import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createElo, type EloOptions } from '../server/elo.ts'

export const temporaryDir = () => mkdtempSync(join(tmpdir(), 'elo-'))

/** Elo com banco temporário, sem abrir porta de rede. */
export function startElo(options: Partial<EloOptions> = {}) {
  const dataDir = options.dataDir ?? temporaryDir()
  const elo = createElo({ ...options, dataDir })
  const base = 'http://127.0.0.1:3977'
  const get = (path: string) => elo.handle(new Request(base + path, { headers: { host: '127.0.0.1:3977' } }), 'local')
  const post = (path: string, body: unknown = {}, cookie = '', origin = base) => elo.handle(new Request(base + '/' + path, {
    method: 'POST',
    headers: { host: '127.0.0.1:3977', origin, cookie, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  }), 'local')
  return {
    ...elo, dataDir, get, post,
    stop() {
      elo.close()
      rmSync(dataDir, { recursive: true })
    },
  }
}

export const cookieOf = (response: Response) => response.headers.get('set-cookie')!.split(';')[0]!
