/// <reference lib="dom" />
// Roteiro no navegador com servidor e banco temporários. Use bun run build antes.
// Usa o Chrome instalado ou o executável indicado em ELO_CHROME.
import assert from 'node:assert/strict'
import { rmSync } from 'node:fs'
import { join } from 'node:path'
import { chromium, type Page } from 'playwright-core'
import { temporaryDir } from './helpers.ts'

const root = join(import.meta.dir, '..')
const icon = join(root, 'web/public/icon.png')
const phone = { width: 360, height: 740 }
const base = 'http://127.0.0.1:3188'
const data = temporaryDir()
const env = { ...process.env, DATA: data, PORT: '3188', CERT: '', PUBLIC_ORIGIN: '' }
const elo = (...args: string[]) => [process.execPath, 'server/index.ts', ...args]
const server = Bun.spawn(elo(), { cwd: root, env, stdout: 'ignore', stderr: 'inherit' })

async function ready() {
  for (let attempt = 0; attempt < 50; attempt++) {
    try {
      if ((await fetch(base + '/health')).ok) return
    } catch { }
    await Bun.sleep(100)
  }
  throw Error('O servidor de teste não respondeu')
}

const errors: string[] = []
function watchErrors(page: Page) {
  page.setDefaultTimeout(15000)
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => { if (/Content Security Policy|\[Vue warn\]/.test(message.text())) errors.push(message.text()) })
  return page
}
const fits = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)
async function largeText(page: Page) {
  await page.evaluate(() => { document.documentElement.style.fontSize = '130%' })
  assert.ok(await fits(page), 'A página não cabe em 360 px com fonte ampliada')
}
async function shot(page: Page, name: string) {
  if (process.env.ELO_SHOTS) await page.screenshot({ animations: 'disabled', path: join(process.env.ELO_SHOTS, name + '.png') })
}

async function run() {
  await ready()
  const browser = await chromium.launch({
    ...(process.env.ELO_CHROME ? { executablePath: process.env.ELO_CHROME } : { channel: 'chrome' }),
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
  })
  try {
    // Instalação, cache e reabertura sem rede
    const context = await browser.newContext({ viewport: phone })
    const page = watchErrors(await context.newPage())
    await page.goto(base)
    await page.waitForSelector('#welcome')
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null)
    const cdp = await context.newCDPSession(page)
    await cdp.send('Page.enable')
    const manifest = await cdp.send('Page.getAppManifest')
    assert.equal(JSON.parse(manifest.data!).display, 'standalone')
    assert.equal(manifest.errors.filter(e => e.critical).length, 0)
    assert.ok(await page.isVisible('#install'))
    assert.ok(await fits(page))
    await shot(page, 'entrada')
    await context.setOffline(true)
    await page.reload()
    await page.waitForSelector('#notice:not(:empty)')
    assert.match((await page.textContent('#notice'))!, /Reconectando/)
    const paths = await page.evaluate(async () => {
      const names = (await caches.keys()).filter(key => key.startsWith('elo-interface-'))
      const requests = await Promise.all(names.map(async name => (await caches.open(name)).keys()))
      return requests.flat().map(r => new URL(r.url).pathname).sort()
    })
    assert.deepEqual(paths.filter(p => !p.startsWith('/assets/')), ['/', '/icon.png', '/manifest.webmanifest', '/small.png'])
    assert.ok(paths.some(p => p.startsWith('/assets/')) && !paths.some(p => p.includes('admin')))
    await context.setOffline(false)
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.waitForSelector('#welcome')
    assert.ok(await page.isVisible('#install'))
    await shot(page, 'entrada-computador')

    // Administração
    const password = (await Bun.$`${elo('admin-inicializar')}`.cwd(root).env(env).text()).trim().split(': ')[1]!
    await page.setViewportSize(phone)
    await page.getByRole('link', { name: 'Área do administrador' }).click()
    await page.locator('#password').fill(password)
    await largeText(page)
    await page.locator('#password-login button').click()
    await page.locator('#panel').waitFor()
    await page.waitForFunction(() => document.activeElement?.id === 'family')
    await page.locator('#name').fill('Pessoa teste')
    await page.locator('#create button').click()
    await page.locator('#result').waitFor()
    const invite = await page.locator('#link').inputValue()
    assert.match(invite, /\/#\w{48}$/)
    assert.ok(await fits(page))
    await shot(page, 'administracao')

    // Entrada, foto e convite por familiar
    const other = await browser.newContext({ viewport: phone })
    const relative = watchErrors(await other.newPage())
    await relative.goto(invite)
    assert.equal(new URL(relative.url()).hash, '')
    await relative.locator('#login button').click()
    await relative.locator('#family').waitFor()
    assert.match((await relative.locator('#me').textContent())!, /Pessoa teste/)
    await largeText(relative)
    await relative.locator('#account').click()
    await largeText(relative)
    await shot(relative, 'conta')
    await relative.locator('#file').setInputFiles(icon)
    await relative.locator('#self canvas').waitFor()
    await relative.locator('#invite').click()
    await relative.locator('#guest').fill('Outra pessoa')
    await relative.locator('#generate button').click()
    await relative.locator('#generated').waitFor()
    const invite2 = await relative.locator('#invite-link').inputValue()
    await relative.keyboard.press('Escape')
    assert.equal(await relative.evaluate(() => document.activeElement?.id), 'invite')
    const existing = watchErrors(await other.newPage())
    await existing.goto(invite2)
    await existing.locator('#family').waitFor()
    assert.equal(await existing.isVisible('#welcome'), false)
    await existing.close()

    // Conversa, teclado e rascunho
    const third = await browser.newContext({ viewport: phone })
    const sender = watchErrors(await third.newPage())
    await sender.goto(invite2)
    await sender.locator('#login button').click()
    await sender.getByRole('button', { name: /Pessoa teste/ }).click()
    await sender.locator('#portrait canvas').waitFor()
    assert.equal(await sender.evaluate(() => document.activeElement?.id), 'name')
    await largeText(sender)
    await sender.locator('#more').press('Enter')
    await sender.locator('#block').waitFor()
    await sender.keyboard.press('Escape')
    await sender.locator('#msg').fill('Mensagem de teste')
    await sender.locator('#back').press('Enter')
    await sender.waitForFunction(() => document.activeElement?.classList.contains('contact'))
    await sender.locator('.contact').press('Enter')
    assert.equal(await sender.inputValue('#msg'), 'Mensagem de teste')
    await sender.locator('#send').click()
    await relative.getByRole('button', { name: /Outra pessoa.*Nova mensagem/ }).waitFor()
    await shot(relative, 'conversas')
    await relative.reload()
    await relative.getByRole('button', { name: /Outra pessoa.*Nova mensagem/ }).click()
    await relative.locator('#history').getByText('Mensagem de teste').waitFor()
    await largeText(relative)
    await relative.locator('#emoji').click()
    await relative.locator('#faces button').first().click()
    await relative.locator('#send').click()
    await sender.locator('#history article:not(.mine)').waitFor()
    assert.equal(await sender.inputValue('#msg'), '')
    assert.equal(await sender.locator('#name').evaluate(el => getComputedStyle(el).outlineStyle), 'none')

    // Imagem e exclusão nos dois modos
    await sender.locator('#image-file').setInputFiles(icon)
    await sender.locator('#confirm-image').click()
    await relative.locator('.photo-message').click()
    await relative.locator('#picture img').evaluate((img: HTMLImageElement) => img.decode())
    await relative.keyboard.press('Escape')
    await shot(relative, 'conversa')
    await relative.locator('article:has(.photo-message) .message-menu').click()
    assert.equal(await relative.isVisible('#both'), false)
    await relative.locator('#only-me').click()
    await relative.locator('.photo-message').waitFor({ state: 'detached' })
    await sender.locator('article:has(.photo-message) .message-menu').click()
    await sender.locator('#both').click()
    await sender.locator('.photo-message').waitFor({ state: 'detached' })
    await relative.locator('.mine .message-menu').click()
    await relative.locator('#both').click()
    await sender.locator('article:not(.mine)').waitFor({ state: 'detached' })

    // Áudio: cancelar, enviar e reproduzir com mídia simulada
    await sender.locator('#record').click()
    await sender.locator('#cancel').click()
    assert.equal(await sender.isVisible('#compose'), true)
    await sender.locator('#record').click()
    await sender.locator('#cancel').waitFor()
    for (const button of ['#cancel', '#record']) {
      const box = await sender.locator(button).boundingBox()
      assert.ok(box && box.height >= 44 && box.height < 100 && box.width > box.height, 'Botão deformado: ' + button)
    }
    await shot(sender, 'gravacao')
    await sender.waitForTimeout(1200)
    await sender.locator('#record').click()
    await relative.locator('.player').waitFor()
    assert.equal(await relative.locator('.player').count(), 1)
    await relative.getByRole('button', { name: 'Reproduzir áudio' }).click()
    await relative.waitForFunction(() => document.querySelector('audio')!.currentTime > 0)

    // Chamadas de vídeo e áudio entre as duas sessões
    for (const [button, video] of [['#camera', true], ['#phone', false]] as const) {
      await sender.locator(button).click()
      await relative.locator('#accept').waitFor()
      if (!video) await shot(relative, 'chamada-recebida')
      await relative.locator('#accept').click()
      for (const tab of [sender, relative]) {
        await tab.getByRole('heading', { name: /Em chamada/ }).waitFor()
        await tab.waitForFunction(() => document.querySelector<HTMLVideoElement>('#remote')!.currentTime > 0)
        assert.equal(await tab.isVisible('#remote'), video)
      }
      if (video) await shot(relative, 'chamada')
      await relative.locator('#end').click()
      await sender.locator('#call').waitFor({ state: 'hidden' })
    }

    await sender.setViewportSize({ width: 402, height: 874 })
    await sender.evaluate(() => { document.documentElement.style.fontSize = '100%' })
    await shot(sender, 'conversa-celular')
    // Tela larga: lista e conversa lado a lado
    await sender.setViewportSize({ width: 1280, height: 800 })
    assert.ok(await sender.isVisible('#family') && await sender.isVisible('#history'))
    assert.equal(await sender.isVisible('#back'), false)
    await shot(sender, 'conversa-computador')
    await sender.setViewportSize({ width: 402, height: 874 })
    assert.equal(await sender.isVisible('#family'), false)
    assert.ok(await sender.locator('#record').evaluate(el => innerWidth - el.getBoundingClientRect().right >= 18))
    await relative.locator('#back').click()
    await relative.locator('#account').click()
    await relative.locator('#remove').click()
    await sender.locator('#portrait img').waitFor()
    await relative.waitForFunction(() => !document.getElementById('list')!.textContent.includes('Nova mensagem'))

    // Bloqueio retira o contato dos dois lados
    sender.on('dialog', dialog => dialog.accept())
    await sender.locator('#more').click()
    await sender.locator('#block').click()
    await sender.locator('.empty-contacts').waitFor()
    await relative.locator('.empty-contacts').waitFor()
    await third.close()
    await other.close()

    // Troca de senha
    await page.getByText('Alterar senha de administração', { exact: true }).click()
    await page.locator('#new-password').fill('nova-senha-de-teste-123')
    await page.locator('#confirm-password').fill('nova-senha-de-teste-123')
    await page.locator('#change-password button').click()
    await page.locator('#access').waitFor()
    await page.locator('#password').fill('nova-senha-de-teste-123')
    await page.locator('#password-login button').click()
    await page.locator('#panel').waitFor()
    await page.locator('#lock').click()
    await page.locator('#welcome').waitFor()
    assert.deepEqual(errors, [])
    console.log('PWA conferida')
  } finally {
    await browser.close()
  }
}

try {
  await run()
} catch (error) {
  console.error(error, errors)
  process.exitCode = 1
} finally {
  server.kill()
  await server.exited
  rmSync(data, { recursive: true })
}
