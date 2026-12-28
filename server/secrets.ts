import { createHash, randomBytes, randomInt, scryptSync, timingSafeEqual } from 'node:crypto'

export const token = () => randomBytes(24).toString('hex')
export const hash = (value: string) => createHash('sha256').update(value).digest('hex')
export const pin = () => String(randomInt(100000000)).padStart(8, '0')
export const randomPassword = () => randomBytes(18).toString('base64url')

export const passwordOK = (value: unknown): value is string =>
  typeof value === 'string' && value.length >= 12 && value.length <= 128

const derive = (password: string, salt: string) =>
  scryptSync(password, salt, 64, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 })

export function passwordRecord(password: string) {
  if (!passwordOK(password)) throw Error('A senha deve ter de 12 a 128 caracteres.')
  const salt = randomBytes(16).toString('hex')
  return { salt, verifier: derive(password, salt).toString('hex') }
}

export const passwordMatches = (password: string, record: { salt: string; verifier: string }) =>
  timingSafeEqual(derive(password, record.salt), Buffer.from(record.verifier, 'hex'))
