import { runCommand } from './cli.ts'
import { createElo, MAX_BODY } from './elo.ts'

const { PORT = '3000', CERT, KEY, DATA = 'data', PUBLIC_ORIGIN, RELEASE } = process.env
const [command, ...args] = process.argv.slice(2)

const elo = createElo({ dataDir: DATA, origin: PUBLIC_ORIGIN || undefined, tls: Boolean(CERT), release: RELEASE || undefined })

if (command) {
  try {
    const output = runCommand(elo.accounts, command, args)
    if (output) console.log(output)
  } catch (error) {
    console.error(error instanceof Error ? error.message : error)
    process.exitCode = 1
  } finally {
    elo.close()
  }
} else {
  if (CERT && !KEY) throw Error('Defina KEY junto com CERT')
  if (!elo.hasInterface) console.warn('Interface não compilada. Execute bun run build ou use bun run dev.')
  Bun.serve({
    port: Number(PORT),
    hostname: CERT ? '0.0.0.0' : '127.0.0.1',
    tls: CERT && KEY ? { cert: Bun.file(CERT), key: Bun.file(KEY) } : undefined,
    // Folga para que o próprio Elo responda 413 com os cabeçalhos de segurança.
    maxRequestBodySize: MAX_BODY + 100000,
    idleTimeout: 60,
    // Sem página de erro de desenvolvimento, que exibiria código e dados.
    development: false,
    fetch: (req, server) => elo.handle(req, server.requestIP(req)?.address),
  })
  console.log('Elo • porta ' + PORT)
}
