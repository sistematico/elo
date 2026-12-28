import { afterAll, expect, test } from 'bun:test'
import { cookieOf, startElo } from './helpers.ts'

const origin = 'https://elo.paxa.dev'
const elo = startElo({ origin, release: 'teste' })
afterAll(() => elo.stop())
const { get, post, accounts } = elo

test('HTTPS via Nginx: origem e cookie seguro', async () => {
  const code = accounts.invite('Ana')
  expect((await post('login', { code })).status).toBe(403)
  const response = await post('login', { code }, '', origin)
  expect(response.headers.get('set-cookie')).toMatch(/; Secure/)
  expect((await post('sync', {}, cookieOf(response), origin)).status).toBe(200)
  expect(await (await get('/health')).json()).toEqual({ ok: true, version: 'teste' })
})

test('recusa origem pública sem HTTPS ou com caminho', () => {
  expect(() => startElo({ origin: 'http://elo.paxa.dev' })).toThrow()
  expect(() => startElo({ origin: origin + '/' })).toThrow()
})

test('interface compilada: páginas, PWA e recursos locais', async () => {
  for (const path of ['/', '/admin', '/privacidade']) {
    const page = await get(path)
    expect(page.status).toBe(200)
    expect(page.headers.get('content-type')).toStartWith('text/html')
    expect(page.headers.get('content-security-policy')).toContain("default-src 'self'")
    const html = await page.text()
    const urls = [...html.matchAll(/(?:src|href)="([^"]+)"/g)].map(m => m[1]!)
    expect(urls.length).toBeGreaterThan(0)
    // Sem dependências externas: a rede local pode não ter internet.
    for (const url of urls) {
      expect(url).toStartWith('/')
      expect((await get(url)).status).toBe(200)
    }
  }
  const manifest = await (await get('/manifest.webmanifest')).json() as { start_url: string; icons: { src: string; sizes: string }[] }
  expect(manifest.start_url).toBe('/')
  for (const icon of manifest.icons) {
    const bytes = Buffer.from(await (await get(icon.src)).arrayBuffer())
    expect(bytes.readUInt32BE(16) + 'x' + bytes.readUInt32BE(20)).toBe(icon.sizes)
  }
  const worker = await get('/sw.js')
  expect(worker.headers.get('content-type')).toBe('text/javascript')
  expect(worker.headers.get('cache-control')).toBe('no-store')
})
