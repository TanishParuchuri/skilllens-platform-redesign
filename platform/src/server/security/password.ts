import { hash, verify } from '@node-rs/argon2'
import { z } from 'zod'

// Argon2id (algorithm 2) with OWASP-recommended parameters.
const ARGON = { algorithm: 2 as const, memoryCost: 19_456, timeCost: 2, parallelism: 1 }

const COMMON = new Set([
  'password', 'password1', 'password123', '12345678', '123456789', 'qwerty123', 'iloveyou', 'admin123',
  'welcome1', 'letmein1', 'skilllens', 'skilllens1', 'abc12345', 'passw0rd', 'qwertyuiop',
])

/** Shared by the browser form and the server. The server's check is the one that counts. */
export const passwordSchema = z
  .string()
  .min(10, 'Use at least 10 characters.')
  .max(128, 'Use at most 128 characters.')
  .refine(p => /[a-z]/.test(p), 'Include a lowercase letter.')
  .refine(p => /[A-Z]/.test(p), 'Include an uppercase letter.')
  .refine(p => /[0-9]/.test(p), 'Include a number.')
  .refine(p => /[^A-Za-z0-9]/.test(p), 'Include a symbol.')
  .refine(p => !COMMON.has(p.toLowerCase()), 'This password is too common.')

export const hashPassword = (password: string) => hash(password, ARGON)

export async function verifyPassword(passwordHash: string, password: string) {
  try {
    return await verify(passwordHash, password)
  } catch {
    return false
  }
}

/** A real hash to verify against when the email is unknown, so timing doesn't reveal which emails exist. */
let dummyHash: Promise<string> | undefined
export const dummyPasswordHash = () => (dummyHash ??= hashPassword('dummy-password-for-timing-Aa1!'))
