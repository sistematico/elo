import { ECDH } from 'node:crypto'
import { isCallKind, type EventKind } from '../shared/types.ts'

export interface Subscription {
  endpoint: string
  keys: { p256dh: string; auth: string }
}

export const isId = (value: unknown): value is number => Number.isSafeInteger(value)

export const isName = (value: unknown): value is string =>
  typeof value === 'string' && value.trim() !== '' && value.length <= 40

// Só serviços de push conhecidos; não permitir requisições a endereços arbitrários.
const knownPushHost = (host: string) =>
  host.endsWith('.push.apple.com') || host === 'fcm.googleapis.com' ||
  host === 'updates.push.services.mozilla.com' || host.endsWith('.notify.windows.com')

export function validSubscription(value: unknown): value is Subscription {
  try {
    const { endpoint, keys } = value as Subscription
    if (typeof endpoint !== 'string' || endpoint.length > 2048) return false
    const url = new URL(endpoint)
    if (url.protocol !== 'https:' || url.port || url.username || url.password || url.hash) return false
    if (!knownPushHost(url.hostname)) return false
    const { p256dh, auth } = keys
    if (typeof p256dh !== 'string' || !/^[-_a-zA-Z0-9]{87}$/.test(p256dh)) return false
    if (typeof auth !== 'string' || !/^[-_a-zA-Z0-9]{22}$/.test(auth)) return false
    const point = Buffer.from(p256dh, 'base64url')
    if (point.length !== 65 || point[0] !== 4 || Buffer.from(auth, 'base64url').length !== 16) return false
    // Lança erro quando o ponto não pertence à curva.
    return ECDH.convertKey(point, 'prime256v1', undefined, undefined, 'uncompressed').length === 65
  } catch {
    return false
  }
}

function validImage(body: string) {
  if (body.length > 3000000 || !/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(body)) return false
  const bytes = Buffer.from(body.slice(23), 'base64')
  return bytes.length > 64 && bytes.readUInt16BE(bytes.length - 2) === 0xffd9
}

const validAudio = (body: string) =>
  /^data:audio\/(webm|mp4|ogg)(;codecs=[\w.,"-]+)?;base64,[a-zA-Z0-9+/=]+$/.test(body)

/** 96 × 96 pixels RGBA em base64, sem metadados ou formato executável. */
export const validAvatar = (body: unknown): body is string =>
  typeof body === 'string' && body.length === 49152 && /^[A-Za-z0-9+/]+$/.test(body)

export function validEvent(value: { kind?: unknown; body?: unknown }): value is { kind: EventKind; body: string } {
  const { kind, body } = value
  if (typeof body !== 'string' || !body.trim()) return false
  if (kind === 'text') return body.length <= 2000
  if (kind === 'image') return validImage(body)
  if (kind === 'audio') return validAudio(body)
  return isCallKind(kind) && body.length < 64000
}
