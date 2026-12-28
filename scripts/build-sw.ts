// Gera dist/sw.js com a lista exata de arquivos públicos da compilação atual.
import { hash } from '../server/secrets.ts'

const dist = import.meta.dir + '/../dist'
const html = await Bun.file(dist + '/index.html').text()
const assets = [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map(match => match[1]!)
if (!assets.some(name => name.endsWith('.js'))) throw Error('Interface não encontrada em dist/index.html')
const files = ['/', '/manifest.webmanifest', '/icon.png', '/small.png', ...assets]

const result = await Bun.build({
  entrypoints: [import.meta.dir + '/../web/src/sw.ts'],
  outdir: dist,
  format: 'iife',
  minify: true,
  define: {
    __FILES__: JSON.stringify(files),
    // O nome muda com qualquer arquivo. Os de assets/ já trazem o próprio hash.
    __CACHE__: JSON.stringify('elo-interface-' + hash(html).slice(0, 12)),
  },
})
if (!result.success) throw new AggregateError(result.logs, 'Falha ao compilar o service worker')
console.log(`sw.js • ${files.length} arquivos públicos no cache`)
