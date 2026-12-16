import { eq, sql } from 'drizzle-orm'
import { describe, expect, it } from 'vitest'
import { asSystem, db } from '@/db'
import * as s from '@/db/schema'
import {
  login, registerAccount, requestPasswordReset, resendVerification, resetPassword, verifyEmailByOtp, verifyEmailByToken,
} from '@/server/auth/service'
import { validateSessionToken } from '@/server/auth/session'
import { chooseBoard } from '@/server/onboarding/service'
import { siteverifyCalls } from './setup'
import { registerUser, STRONG_PASSWORD, uniq } from './helpers'

const base = () => ({
  userType: 'student' as const, fullName: 'Asha Rao', email: `${uniq('a')}@example.com`, phone: '+91 98765 43210',
  password: STRONG_PASSWORD, confirmPassword: STRONG_PASSWORD, acceptTerms: true as const, captchaToken: 'pass',
})

describe('registration', () => {
  it('rejects mismatched password confirmation on the server', async () => {
    await expect(registerAccount({ ...base(), confirmPassword: 'Different!Pass1' }, { ip: '1.1.1.1' }))
      .rejects.toMatchObject({ code: 'VALIDATION', fieldErrors: { confirmPassword: ['Passwords do not match.'] } })
  })

  it('enforces a strong password', async () => {
    await expect(registerAccount({ ...base(), password: 'password', confirmPassword: 'password' }, { ip: '1.1.1.2' }))
      .rejects.toMatchObject({ code: 'VALIDATION' })
  })

  it('verifies CAPTCHA server-side with the secret key and rejects missing or failed tokens', async () => {
    await expect(registerAccount({ ...base(), captchaToken: null }, { ip: '1.1.1.3' })).rejects.toMatchObject({ code: 'CAPTCHA_FAILED' })
    await expect(registerAccount({ ...base(), captchaToken: 'forged' }, { ip: '1.1.1.3' })).rejects.toMatchObject({ code: 'CAPTCHA_FAILED' })
    expect(siteverifyCalls.at(-1)).toEqual({ secret: 'test-secret-key', response: 'forged' })
    const ok = await registerAccount(base(), { ip: '1.1.1.3' })
    expect(ok.user.id).toBeTruthy()
    expect(siteverifyCalls.at(-1)?.response).toBe('pass')
  })

  it('stores an Argon2id hash and never the password or its confirmation', async () => {
    const input = base()
    const { user } = await registerAccount(input, { ip: '1.1.1.4' })
    const [row] = await db.select().from(s.users).where(eq(s.users.id, user.id))
    expect(row.passwordHash.startsWith('$argon2id$')).toBe(true)
    expect(JSON.stringify(row)).not.toContain(STRONG_PASSWORD)
    const cols = await db.execute<{ column_name: string }>(sql`select column_name from information_schema.columns where table_name = 'users'`)
    expect(cols.rows.map(c => c.column_name).filter(c => /confirm|retype|plain/.test(c))).toEqual([])
  })

  it('blocks duplicate accounts, verified or pending', async () => {
    const first = await registerUser()
    await expect(registerAccount({ ...base(), email: first.user.email }, { ip: '1.1.1.5' })).rejects.toMatchObject({ code: 'CONFLICT' })
    await verifyEmailByOtp(first.user.id, first.verification.otp!)
    await expect(registerAccount({ ...base(), email: first.user.email.toUpperCase() }, { ip: '1.1.1.5' })).rejects.toMatchObject({ code: 'CONFLICT' })
  })
})

describe('email verification', () => {
  it('verifies with the emailed one-time code and limits wrong guesses', async () => {
    const r = await registerUser()
    const wrong = r.verification.otp === '000000' ? '111111' : '000000'
    await expect(verifyEmailByOtp(r.user.id, wrong)).rejects.toMatchObject({ code: 'VALIDATION' })
    const [v] = await db.select().from(s.emailVerifications).where(eq(s.emailVerifications.userId, r.user.id))
    expect(v.attempts).toBe(1)
    await verifyEmailByOtp(r.user.id, r.verification.otp!)
    const [u] = await db.select().from(s.users).where(eq(s.users.id, r.user.id))
    expect(u.emailVerifiedAt).toBeInstanceOf(Date)
  })

  it('accepts a verification link once and rejects replaced links', async () => {
    const r = await registerUser()
    await new Promise(res => setTimeout(res, 5))
    await db.update(s.emailVerifications).set({ createdAt: new Date(Date.now() - 120_000) }).where(eq(s.emailVerifications.userId, r.user.id))
    const second = await resendVerification(r.user.id)
    await expect(verifyEmailByToken(r.verification.token)).rejects.toMatchObject({ code: 'INVALID_STATE' })
    await verifyEmailByToken(second.token)
    await expect(verifyEmailByToken(second.token)).rejects.toMatchObject({ code: 'INVALID_STATE' })
  })

  it('does not keep codes or links in the stored email copy', async () => {
    const r = await registerUser()
    const [mail] = await db.select().from(s.emailOutbox).where(eq(s.emailOutbox.userId, r.user.id))
    expect(mail.textBody).not.toContain(r.verification.otp!)
    expect(mail.htmlBody).not.toContain(r.verification.token)
    expect(mail.status).toBe('sent')
  })

  it('keeps unverified users out of protected functionality', async () => {
    const r = await registerUser()
    const [board] = await asSystem(tx => tx.insert(s.educationBoards).values({ code: uniq('B'), name: 'Board', category: 'other' }).returning())
    await expect(chooseBoard(r.user.id, board.id)).rejects.toMatchObject({ code: 'EMAIL_NOT_VERIFIED' })
  })
})

describe('login and password reset', () => {
  it('locks the account after repeated failures, with a generic error', async () => {
    const r = await registerUser()
    for (let i = 0; i < 5; i++) {
      await expect(login({ email: r.user.email, password: 'Wrong!Passw0rd' }, { ip: `9.9.9.${i}` })).rejects.toMatchObject({ code: 'UNAUTHENTICATED', message: 'Incorrect email or password.' })
    }
    await expect(login({ email: r.user.email, password: STRONG_PASSWORD }, { ip: '9.9.8.1' })).rejects.toMatchObject({ code: 'LOCKED' })
  })

  it('gives the same answer for unknown emails', async () => {
    await expect(login({ email: `${uniq('nobody')}@example.com`, password: STRONG_PASSWORD }, { ip: '9.9.7.1' }))
      .rejects.toMatchObject({ code: 'UNAUTHENTICATED', message: 'Incorrect email or password.' })
    await expect(requestPasswordReset({ email: `${uniq('nobody')}@example.com`, captchaToken: 'pass' }, { ip: '9.9.7.2' })).resolves.toEqual({ sent: true })
  })

  it('resets the password, revokes every session and makes the link single-use', async () => {
    const r = await registerUser()
    expect(await validateSessionToken(r.session.token)).not.toBeNull()
    const req = await requestPasswordReset({ email: r.user.email, captchaToken: 'pass' }, { ip: '9.9.6.1' })
    const token = (req as { _token: string })._token
    const newPassword = 'An0ther!Passw0rd'
    await resetPassword({ token, password: newPassword, confirmPassword: newPassword })
    expect(await validateSessionToken(r.session.token)).toBeNull()
    await expect(resetPassword({ token, password: newPassword, confirmPassword: newPassword })).rejects.toMatchObject({ code: 'INVALID_STATE' })
    const ok = await login({ email: r.user.email, password: newPassword }, { ip: '9.9.6.2' })
    expect(ok.session.token).toBeTruthy()
  })
})
