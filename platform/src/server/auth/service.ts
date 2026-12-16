import { and, desc, eq, gt, isNull, sql } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '@/db'
import { emailVerifications, recruiters, teachers, userProfiles, users } from '@/db/schema'
import { audit } from '@/server/audit'
import { sendEmail } from '@/server/email'
import { templates } from '@/server/email/templates'
import { env } from '@/server/env'
import { fail } from '@/server/errors'
import { verifyCaptcha } from '@/server/security/captcha'
import { randomOtp, randomToken, safeEqual, sha256 } from '@/server/security/crypto'
import { dummyPasswordHash, hashPassword, passwordSchema, verifyPassword } from '@/server/security/password'
import { rateLimit } from '@/server/security/rateLimit'
import { createSession, revokeAllSessions } from './session'

export type RequestMeta = { ip?: string | null; userAgent?: string | null }

const VERIFY_TTL_MIN = 30
const OTP_MAX_ATTEMPTS = 5
const LOCK_AFTER_FAILURES = 5
const LOCK_MINUTES = 15
const UNVERIFIED_REPLACE_AFTER_HOURS = 24

const email = z.string().trim().toLowerCase().email('Enter a valid email address.').max(254)
const phone = z.string().trim().regex(/^\+?[0-9 ()-]{7,20}$/, 'Enter a valid mobile number, including the country code.')

export const registrationSchema = z
  .object({
    userType: z.enum(['student', 'teacher', 'institution', 'recruiter']),
    fullName: z.string().trim().min(2, 'Enter your full name.').max(120),
    email,
    phone,
    password: passwordSchema,
    confirmPassword: z.string(),
    acceptTerms: z.literal(true, { error: 'You need to accept the Terms and Privacy Policy.' }),
  })
  .refine(v => v.password === v.confirmPassword, { path: ['confirmPassword'], message: 'Passwords do not match.' })

export type RegistrationInput = z.input<typeof registrationSchema>

function validated<S extends z.ZodType>(s: S, input: unknown): z.output<S> {
  const r = s.safeParse(input)
  if (!r.success) {
    const fieldErrors: Record<string, string[]> = {}
    for (const issue of r.error.issues) (fieldErrors[issue.path.join('.') || '_'] ??= []).push(issue.message)
    fail('VALIDATION', 'Please correct the highlighted fields.', fieldErrors)
  }
  return r.data as z.output<S>
}

/** Step 1 of every sign-up. Creates an unverified account and a session limited to verification. */
export async function registerAccount(input: RegistrationInput & { captchaToken?: string | null }, meta: RequestMeta = {}) {
  const data = validated(registrationSchema, input)
  await rateLimit(`register:ip:${meta.ip ?? 'unknown'}`, 10, 3600)
  await rateLimit(`register:email:${data.email}`, 5, 3600)
  await verifyCaptcha(input.captchaToken, meta.ip, 'register')

  const [existing] = await db.select().from(users).where(sql`lower(${users.email}) = ${data.email}`).limit(1)
  if (existing) {
    if (existing.emailVerifiedAt) {
      fail('CONFLICT', 'An account with this email already exists. Log in or reset your password.', { email: ['Already registered.'] })
    }
    const ageHours = (Date.now() - existing.createdAt.getTime()) / 3_600_000
    if (ageHours < UNVERIFIED_REPLACE_AFTER_HOURS) {
      fail('CONFLICT', 'A registration for this email is waiting for verification. Check your inbox, or log in to resend the code.', { email: ['Awaiting verification.'] })
    }
    // A stale, never-verified sign-up: remove it so the real owner of the email can register.
    await db.delete(users).where(and(eq(users.id, existing.id), isNull(users.emailVerifiedAt)))
  }

  const passwordHash = await hashPassword(data.password)
  const user = await db.transaction(async tx => {
    const [u] = await tx.insert(users).values({
      email: data.email,
      fullName: data.fullName,
      phone: data.phone,
      passwordHash,
      userType: data.userType,
      passwordChangedAt: new Date(),
    }).returning()
    await tx.insert(userProfiles).values({ userId: u.id, onboardingStep: 'verify_email' })
    if (data.userType === 'teacher') await tx.insert(teachers).values({ userId: u.id })
    if (data.userType === 'recruiter') await tx.insert(recruiters).values({ userId: u.id })
    await audit(tx, { actorId: u.id, action: 'user.registered', entityType: 'user', entityId: u.id, after: { userType: u.userType }, ip: meta.ip })
    return u
  })

  const verification = await issueVerification(user.id, user.email, user.fullName, 'verify_email')
  const session = await createSession(user.id, meta)
  return { user, session, verification }
}

/** Create a fresh link token + OTP, invalidating earlier unconsumed ones for the same purpose. */
export async function issueVerification(userId: string, toEmail: string, name: string, purpose: 'verify_email' | 'password_reset') {
  const token = randomToken(32)
  const otp = purpose === 'verify_email' ? randomOtp() : null
  await db.transaction(async tx => {
    await tx.update(emailVerifications).set({ consumedAt: new Date() })
      .where(and(eq(emailVerifications.userId, userId), eq(emailVerifications.purpose, purpose), isNull(emailVerifications.consumedAt)))
    await tx.insert(emailVerifications).values({
      userId, purpose, email: toEmail, tokenHash: sha256(token), otpHash: otp ? sha256(`${userId}:${otp}`) : null,
      expiresAt: new Date(Date.now() + VERIFY_TTL_MIN * 60_000),
    })
  })
  const url = purpose === 'verify_email'
    ? `${env.APP_URL}/verify-email?token=${encodeURIComponent(token)}`
    : `${env.APP_URL}/reset-password?token=${encodeURIComponent(token)}`
  const t = purpose === 'verify_email' ? templates.verifyEmail(name, url, otp!) : templates.passwordReset(name, url)
  await sendEmail({ to: toEmail, userId, template: purpose, subject: t.subject, html: t.html, text: t.text, secrets: [token, encodeURIComponent(token), ...(otp ? [otp] : [])] })
  return { token, otp }
}

export async function resendVerification(userId: string) {
  const [u] = await db.select().from(users).where(eq(users.id, userId)).limit(1)
  if (!u) fail('NOT_FOUND', 'Account not found.')
  if (u.emailVerifiedAt) fail('INVALID_STATE', 'Your email is already verified.')
  const [last] = await db.select().from(emailVerifications)
    .where(and(eq(emailVerifications.userId, userId), eq(emailVerifications.purpose, 'verify_email')))
    .orderBy(desc(emailVerifications.createdAt)).limit(1)
  if (last && Date.now() - last.createdAt.getTime() < 60_000) fail('RATE_LIMITED', 'Please wait a minute before requesting another code.')
  await rateLimit(`resend:${userId}`, 5, 3600)
  return issueVerification(u.id, u.email, u.fullName, 'verify_email')
}

async function markVerified(verificationId: string, userId: string, meta: RequestMeta) {
  const user = await db.transaction(async tx => {
    await tx.update(emailVerifications).set({ consumedAt: new Date() }).where(eq(emailVerifications.id, verificationId))
    const [u] = await tx.update(users).set({ emailVerifiedAt: new Date() }).where(eq(users.id, userId)).returning()
    const nextStep = u.userType === 'student' ? 'board' : u.userType === 'institution' ? 'institution' : u.userType === 'recruiter' ? 'company' : 'teacher'
    await tx.update(userProfiles).set({ onboardingStep: nextStep }).where(eq(userProfiles.userId, userId))
    await audit(tx, { actorId: userId, action: 'user.email_verified', entityType: 'user', entityId: userId, ip: meta.ip })
    return u
  })
  const t = templates.welcome(user.fullName, `${env.APP_URL}/onboarding`)
  await sendEmail({ to: user.email, userId, template: 'welcome', ...t })
  return user
}

export async function verifyEmailByToken(token: string, meta: RequestMeta = {}) {
  await rateLimit(`verify-token:ip:${meta.ip ?? 'unknown'}`, 30, 3600)
  const [v] = await db.select().from(emailVerifications)
    .where(and(eq(emailVerifications.tokenHash, sha256(token)), eq(emailVerifications.purpose, 'verify_email')))
    .limit(1)
  if (!v || v.consumedAt) fail('INVALID_STATE', 'This verification link has already been used or replaced by a newer one.')
  if (v!.expiresAt < new Date()) fail('INVALID_STATE', 'This verification link has expired. Request a new code.')
  return markVerified(v!.id, v!.userId, meta)
}

export async function verifyEmailByOtp(userId: string, otp: string, meta: RequestMeta = {}) {
  if (!/^\d{6}$/.test(otp)) fail('VALIDATION', 'Enter the 6-digit code from the email.', { otp: ['Enter 6 digits.'] })
  await rateLimit(`verify-otp:${userId}`, 15, 3600)
  const [v] = await db.select().from(emailVerifications)
    .where(and(eq(emailVerifications.userId, userId), eq(emailVerifications.purpose, 'verify_email'), isNull(emailVerifications.consumedAt), gt(emailVerifications.expiresAt, new Date())))
    .orderBy(desc(emailVerifications.createdAt)).limit(1)
  if (!v) fail('INVALID_STATE', 'Your code has expired. Request a new one.')
  if (v!.attempts >= OTP_MAX_ATTEMPTS) fail('LOCKED', 'Too many incorrect codes. Request a new code.')
  if (!safeEqual(v!.otpHash ?? '', sha256(`${userId}:${otp}`))) {
    await db.update(emailVerifications).set({ attempts: sql`${emailVerifications.attempts} + 1` }).where(eq(emailVerifications.id, v!.id))
    const left = OTP_MAX_ATTEMPTS - v!.attempts - 1
    fail('VALIDATION', left > 0 ? `That code is not right. ${left} attempt${left === 1 ? '' : 's'} left.` : 'That code is not right. Request a new code.', { otp: ['Incorrect code.'] })
  }
  return markVerified(v!.id, userId, meta)
}

export const loginSchema = z.object({ email, password: z.string().min(1, 'Enter your password.').max(128) })

export async function login(input: z.input<typeof loginSchema>, meta: RequestMeta = {}) {
  const data = validated(loginSchema, input)
  await rateLimit(`login:ip:${meta.ip ?? 'unknown'}`, 30, 900)
  await rateLimit(`login:email:${data.email}`, 10, 900)
  const [u] = await db.select().from(users).where(and(sql`lower(${users.email}) = ${data.email}`, isNull(users.deletedAt))).limit(1)
  const generic = 'Incorrect email or password.'
  if (!u) {
    await verifyPassword(await dummyPasswordHash(), data.password)
    fail('UNAUTHENTICATED', generic)
  }
  if (u!.lockedUntil && u!.lockedUntil > new Date()) {
    fail('LOCKED', 'This account is temporarily locked after several failed attempts. Try again later or reset your password.')
  }
  if (!(await verifyPassword(u!.passwordHash, data.password))) {
    const failures = u!.failedLoginCount + 1
    await db.update(users).set({
      failedLoginCount: failures,
      lockedUntil: failures >= LOCK_AFTER_FAILURES ? new Date(Date.now() + LOCK_MINUTES * 60_000) : null,
    }).where(eq(users.id, u!.id))
    if (failures >= LOCK_AFTER_FAILURES) {
      await audit(db, { actorId: u!.id, action: 'user.locked', entityType: 'user', entityId: u!.id, ip: meta.ip })
    }
    fail('UNAUTHENTICATED', generic)
  }
  if (u!.status !== 'active') fail('FORBIDDEN', 'This account is not active. Contact support.')
  await db.update(users).set({ failedLoginCount: 0, lockedUntil: null, lastLoginAt: new Date() }).where(eq(users.id, u!.id))
  const session = await createSession(u!.id, meta)
  return { user: u!, session }
}

/** Always responds the same way, so it cannot be used to discover which emails are registered. */
export async function requestPasswordReset(input: { email: string; captchaToken?: string | null }, meta: RequestMeta = {}) {
  const addr = validated(email, input.email)
  await rateLimit(`reset:ip:${meta.ip ?? 'unknown'}`, 10, 3600)
  await rateLimit(`reset:email:${addr}`, 3, 3600)
  await verifyCaptcha(input.captchaToken, meta.ip, 'password_reset')
  const [u] = await db.select().from(users).where(and(sql`lower(${users.email}) = ${addr}`, isNull(users.deletedAt))).limit(1)
  if (!u || u.status !== 'active') return { sent: true as const }
  const issued = await issueVerification(u.id, u.email, u.fullName, 'password_reset')
  return { sent: true as const, _token: issued.token }
}

export const resetPasswordSchema = z
  .object({ token: z.string().min(20).max(128), password: passwordSchema, confirmPassword: z.string() })
  .refine(v => v.password === v.confirmPassword, { path: ['confirmPassword'], message: 'Passwords do not match.' })

export async function resetPassword(input: z.input<typeof resetPasswordSchema>, meta: RequestMeta = {}) {
  const data = validated(resetPasswordSchema, input)
  await rateLimit(`reset-submit:ip:${meta.ip ?? 'unknown'}`, 20, 3600)
  const [v] = await db.select().from(emailVerifications)
    .where(and(eq(emailVerifications.tokenHash, sha256(data.token)), eq(emailVerifications.purpose, 'password_reset')))
    .limit(1)
  if (!v || v.consumedAt || v.expiresAt < new Date()) fail('INVALID_STATE', 'This reset link is invalid or has expired. Request a new one.')
  const passwordHash = await hashPassword(data.password)
  const user = await db.transaction(async tx => {
    await tx.update(emailVerifications).set({ consumedAt: new Date() }).where(eq(emailVerifications.id, v!.id))
    const [u] = await tx.update(users).set({
      passwordHash, passwordChangedAt: new Date(), failedLoginCount: 0, lockedUntil: null,
      // Receiving the reset email proves control of the address.
      emailVerifiedAt: sql`coalesce(${users.emailVerifiedAt}, now())`,
    }).where(eq(users.id, v!.userId)).returning()
    await audit(tx, { actorId: u.id, action: 'user.password_reset', entityType: 'user', entityId: u.id, ip: meta.ip })
    return u
  })
  await revokeAllSessions(user.id)
  const t = templates.passwordChanged(user.fullName)
  await sendEmail({ to: user.email, userId: user.id, template: 'password_changed', ...t })
  return { userId: user.id }
}
