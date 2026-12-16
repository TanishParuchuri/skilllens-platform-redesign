import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto'

/** 256-bit URL-safe random token. */
export const randomToken = (bytes = 32) => randomBytes(bytes).toString('base64url')
export const sha256 = (value: string) => createHash('sha256').update(value).digest('hex')
export const hmacSha256Hex = (secret: string, value: string) => createHmac('sha256', secret).update(value).digest('hex')

/** Six-digit one-time code with a uniform distribution. */
export const randomOtp = () => String(randomInt(0, 1_000_000)).padStart(6, '0')

export function safeEqual(a: string, b: string) {
  const ab = Buffer.from(a)
  const bb = Buffer.from(b)
  return ab.length === bb.length && timingSafeEqual(ab, bb)
}

/** Short readable public id: no 0/O/1/I to avoid confusion. */
export function publicId(prefix: string, length = 7) {
  const alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'
  let out = ''
  for (let i = 0; i < length; i++) out += alphabet[randomInt(0, alphabet.length)]
  return `${prefix}-${out}`
}
