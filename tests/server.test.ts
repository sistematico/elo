import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { createECDH, randomBytes } from 'node:crypto'
import { readFileSync } from 'node:fs'
import type { AdminResult, SyncResult } from '../shared/types.ts'
import { cookieOf, startElo } from './helpers.ts'

// Os testes deste arquivo são um roteiro: cada um continua do estado deixado pelo anterior.
const pushes: { endpoint: string; payload: unknown }[] = []
let failPush: { statusCode: number } | undefined
const elo = startElo({
  sendPush: async (sub, payload) => {
    pushes.push({ endpoint: sub.endpoint, payload: JSON.parse(String(payload)) })
    if (failPush) throw failPush
  },
})
afterAll(() => elo.stop())
const { post, get, accounts } = elo

const status = async (path: string, body?: unknown, cookie?: string) => (await post(path, body, cookie)).status
const login = async (code: string) => cookieOf(await post('login', { code }))
const sync = async (cookie: string) => await (await post('sync', {}, cookie)).json() as SyncResult
const send = (cookie: string, to: number, body = 'teste') => status('send', { kind: 'text', body, to }, cookie)
const photo = async (cookie: string, to: number) => (await (await post('photo', { to }, cookie)).json() as { avatar: string | null }).avatar
const contact = async (cookie: string, name: string) => (await sync(cookie)).people.find(p => p.name === name)!
const adminAs = (adminSession: string) => async (data: object) =>
  await (await post('admin', { adminSession, ...data })).json() as AdminResult

const ecdh = createECDH('prime256v1')
ecdh.generateKeys()
const subscription = {
  endpoint: 'https://fcm.googleapis.com/fcm/send/test',
  keys: { p256dh: ecdh.getPublicKey().toString('base64url'), auth: randomBytes(16).toString('base64url') },
}
const pixels = 'A'.repeat(49152)
let ana = '', bia = '', carlos = '', stranger = '', message = 0, adminSession = ''

beforeAll(async () => {
  ana = await login(accounts.invite('Ana'))
  bia = await login(accounts.invite('Bia'))
  carlos = await login(accounts.invite('Carlos'))
})

test('exige sessão e aceita cada convite uma única vez', async () => {
  expect(await status('sync')).toBe(401)
  expect(await status('invite', { name: 'Ana' })).toBe(401)
  const code = accounts.invite('Única')
  const response = await post('login', { code })
  expect(response.status).toBe(200)
  expect(response.headers.get('set-cookie')).toMatch(/HttpOnly; SameSite=Strict/)
  expect(await status('login', { code })).toBe(401)
  expect(await status('delete', {}, cookieOf(response))).toBe(200)
})

test('foto pertence a quem tem a sessão, não ao id informado', async () => {
  expect(await status('avatar', { body: pixels })).toBe(401)
  expect(await status('avatar', { body: 'inválido' }, ana)).toBe(400)
  expect(await status('avatar', { body: pixels, to: 2, sender: 2 }, ana)).toBe(200)
  expect(await photo(bia, 1)).toBe(pixels)
  expect(await photo(bia, 2)).toBeNull()
  expect((await contact(bia, 'Ana')).photoVersion).toBe(1)
})

test('assinatura de push só com sessão e serviço conhecido', async () => {
  expect(await status('push/subscribe', { subscription })).toBe(401)
  expect(await status('push/subscribe', { subscription: { ...subscription, endpoint: 'https://127.0.0.1/push' } }, bia)).toBe(400)
  const invalid = { ...subscription, keys: { ...subscription.keys, p256dh: 'B' + 'A'.repeat(86) } }
  expect(await status('push/subscribe', { subscription: invalid }, bia)).toBe(400)
  expect(await status('push/subscribe', { subscription }, bia)).toBe(200)
})

test('código administrativo expira após cinco tentativas e só vale uma vez', async () => {
  expect(await status('admin', { action: 'list', password: 'antiga' }, ana)).toBe(403)
  const unlock = (code: string) => post('admin', { action: 'unlock', code })
  const blocked = accounts.adminCode()
  for (let i = 0; i < 5; i++) expect((await unlock(blocked === '00000000' ? '11111111' : '00000000')).status).toBe(403)
  expect((await unlock(blocked)).status).toBe(403)
  const pin = accounts.adminCode()
  adminSession = (await (await unlock(pin)).json() as { adminSession: string }).adminSession
  expect(adminSession).toHaveLength(48)
  expect((await unlock(pin)).status).toBe(403)
})

test('painel convida, lista e cancela', async () => {
  const admin = adminAs(adminSession)
  const { invite, people } = await admin({ action: 'invite', name: 'Maria' })
  expect(people[0]).toMatchObject({ name: 'Maria', family: 'Principal', active: false, pending: true })
  expect(await status('login', { code: invite })).toBe(200)
  const pending = await admin({ action: 'invite', name: 'José' })
  await admin({ action: 'remove', to: pending.people[0]!.id })
  expect(await status('login', { code: pending.invite })).toBe(401)
})

test('mensagem chega só ao destinatário, com aviso sem conteúdo', async () => {
  expect(await status('send', { to: 2, kind: 'text', body: 'Oi', sender: 3 }, ana)).toBe(200)
  expect(pushes).toEqual([{ endpoint: subscription.endpoint, payload: { badge: 1 } }])
  const state = await sync(bia)
  expect(state.pushKey).toBeTruthy()
  expect(state.events).toHaveLength(1)
  expect(state.events[0]).toMatchObject({ sender: 1, recipient: 2, kind: 'text', body: 'Oi' })
  expect(state.people.find(p => p.name === 'Ana')).toMatchObject({ unread: 1, online: true })
  message = state.events[0]!.id
  expect(await status('read', { to: 1, through: message }, bia)).toBe(200)
  expect(await status('read', { to: 1, through: 0 }, bia)).toBe(200)
  expect((await contact(bia, 'Ana')).unread).toBe(0)
  expect((await sync(carlos)).events).toHaveLength(0)
  expect(await status('send', { to: 2, kind: 'image', body: 'data:image/jpeg;base64,AAAA' }, ana)).toBe(400)
  expect(await status('send', { to: 2, kind: 'outro', body: 'x' }, ana)).toBe(400)
})

test('assinatura só é removida pela própria sessão ou pelo serviço', async () => {
  const unsubscribe = (cookie: string) => status('push/unsubscribe', { endpoint: subscription.endpoint }, cookie)
  const probe = async () => {
    const before = pushes.length
    await status('send', { to: 2, kind: 'offer', body: '{}' }, ana)
    expect(pushes).toHaveLength(before)
    await send(ana, 2)
    return pushes.length - before
  }
  expect(await unsubscribe(carlos)).toBe(200)
  expect(await probe()).toBe(1)
  expect(await unsubscribe(bia)).toBe(200)
  expect(await probe()).toBe(0)
  await status('push/subscribe', { subscription }, bia)
  failPush = { statusCode: 410 }
  expect(await probe()).toBe(1)
  failPush = undefined
  expect(await probe()).toBe(0)
  // Deixa apenas a primeira mensagem para os próximos testes.
  for (const event of (await sync(ana)).events.filter(e => e.id !== message)) {
    expect(await status('remove', { message: event.id, to: 2, action: 'both' }, ana)).toBe(200)
  }
})

test('famílias não se enxergam e o convite herda a família de quem convida', async () => {
  stranger = await login(accounts.invite('Outra', 'Outra família'))
  expect((await sync(stranger)).people).toEqual([])
  expect(await status('photo', { to: 1 }, stranger)).toBe(400)
  expect(await send(stranger, 1)).toBe(400)
  const { invite } = await (await post('invite', { name: 'Teste', family: 'Principal' }, stranger)).json() as { invite: string }
  const member = await login(invite)
  expect((await sync(member)).user.family).toBe('Outra família')
  expect(await status('login', { code: invite })).toBe(401)
})

test('apagar para mim e para ambos', async () => {
  const remove = (cookie: string, to: number, action: string) => status('remove', { message, to, action }, cookie)
  const texts = async (cookie: string) => (await sync(cookie)).events.filter(e => e.kind === 'text')
  expect(await remove(carlos, 1, 'self')).toBe(400)
  expect(await remove(bia, 1, 'both')).toBe(400)
  expect(await remove(bia, 1, 'self')).toBe(200)
  expect(await texts(bia)).toHaveLength(0)
  expect(await texts(ana)).toHaveLength(1)
  expect(await remove(ana, 2, 'both')).toBe(200)
  expect(await texts(ana)).toHaveLength(0)
  expect((await sync(bia)).removals.map(r => r.message)).toContain(message)
})

test('contas de revisão ficam isoladas', async () => {
  accounts.review(true)
  const codes = readFileSync(elo.dataDir + '/review.txt', 'utf8').trim().split('\n')
  const old = await login(codes[0]!), first = await login(codes[0]!), second = await login(codes[1]!)
  expect(await status('sync', {}, old)).toBe(401)
  const state = await sync(first)
  expect(state.people).toHaveLength(1)
  expect(state.pushKey).toBeNull()
  expect(await status('invite', { name: 'Teste' }, first)).toBe(403)
  expect(await status('delete', {}, first)).toBe(403)
  expect(await send(first, 1)).toBe(400)
  expect(await send(ana, state.user.id)).toBe(400)
  expect(await send(first, (await sync(second)).user.id)).toBe(200)
  accounts.review(false)
  expect(await status('login', { code: codes[0] })).toBe(401)
  expect(await status('sync', {}, second)).toBe(401)
})

test('bloqueio vale nos dois sentidos e a exclusão encerra a sessão', async () => {
  expect(await status('block', { to: 1 }, bia)).toBe(200)
  expect(await send(ana, 2)).toBe(400)
  expect(await status('photo', { to: 1 }, bia)).toBe(400)
  expect(await status('photo', { to: 2 }, ana)).toBe(400)
  expect((await sync(bia)).events).toEqual([])
  expect(await status('delete', {}, bia)).toBe(200)
  expect(await status('sync', {}, bia)).toBe(401)
})

test('vincular aparelho preserva o perfil e encerra a sessão anterior', async () => {
  const { invite } = await adminAs(adminSession)({ action: 'relink', to: 1 })
  expect(await status('sync', {}, ana)).toBe(200)
  const moved = await login(invite!)
  expect(await status('sync', {}, ana)).toBe(401)
  expect((await sync(moved)).user.id).toBe(1)
  await adminAs(adminSession)({ action: 'remove', to: 1 })
  expect(await status('sync', {}, moved)).toBe(401)
})

test('senha de administração', async () => {
  const enter = (password: string) => post('admin', { action: 'password-login', username: 'admin', password })
  const password = accounts.initAdmin()
  expect(() => accounts.initAdmin()).toThrow()
  expect((await enter('senha-incorreta')).status).toBe(403)
  const first = (await (await enter(password)).json() as { adminSession: string }).adminSession
  expect(await status('admin', { action: 'list', adminSession })).toBe(403)
  expect(await status('admin', { action: 'change-password', adminSession: first, newPassword: 'curta' })).toBe(400)
  expect(await status('admin', { action: 'change-password', adminSession: first, newPassword: 'nova-senha-teste-123' })).toBe(200)
  expect(await status('admin', { action: 'list', adminSession: first })).toBe(403)
  expect((await enter(password)).status).toBe(403)
  const second = (await (await enter('nova-senha-teste-123')).json() as { adminSession: string }).adminSession
  expect(await status('admin', { action: 'logout', adminSession: second })).toBe(200)
  expect(await status('admin', { action: 'list', adminSession: second })).toBe(403)
  expect((await enter('nova-senha-teste-123')).status).toBe(200)
  expect((await enter('nova-senha-teste-123')).status).toBe(429)
})

describe('limites e corpo da requisição', () => {
  test('recusa JSON inválido e corpo acima do limite', async () => {
    const other = startElo()
    const check = async (path: string, body: unknown, cookie?: string) => (await other.post(path, body, cookie)).status
    const cookie = cookieOf(await other.post('login', { code: other.accounts.invite('Ana') }))
    expect(await check('login', null)).toBe(400)
    expect(await check('login', {})).toBe(400)
    expect(await check('admin', { action: 'x'.repeat(2000) })).toBe(413)
    expect(await check('avatar', { body: 'A'.repeat(60000) }, cookie)).toBe(413)
    other.stop()
  })
  test('só serve arquivos da interface compilada', async () => {
    for (const path of ['/data/elo.db', '/../package.json', '/server/elo.ts', '/?x=1']) expect((await get(path)).status).toBe(403)
  })
})
