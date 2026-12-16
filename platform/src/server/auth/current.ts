import 'server-only'
import { eq } from 'drizzle-orm'
import { cookies, headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { cache } from 'react'
import { db, withContext } from '@/db'
import { institutionMemberships, userProfiles, userRoles } from '@/db/schema'
import { isProd } from '@/server/env'
import { fail } from '@/server/errors'
import { sessionCookieName, validateSessionToken } from './session'

export type PlatformRole = 'super_admin' | 'admin' | 'content_editor' | 'content_reviewer' | 'support' | 'finance'

export async function requestMeta() {
  const h = await headers()
  const ip = h.get('x-forwarded-for')?.split(',')[0]?.trim() || h.get('x-real-ip') || null
  return { ip, userAgent: h.get('user-agent') }
}

export async function setSessionCookie(token: string, expiresAt: Date) {
  const jar = await cookies()
  jar.set(sessionCookieName(isProd), token, {
    httpOnly: true, secure: isProd, sameSite: 'lax', path: '/', expires: expiresAt,
  })
}

export async function clearSessionCookie() {
  const jar = await cookies()
  jar.delete(sessionCookieName(isProd))
}

export async function readSessionToken() {
  return (await cookies()).get(sessionCookieName(isProd))?.value ?? null
}

/** The signed-in user for this request (deduplicated per render with React cache). */
export const getCurrentUser = cache(async () => {
  const session = await validateSessionToken(await readSessionToken())
  if (!session) return null
  const { user } = session
  const [roles, [profile], memberships] = await Promise.all([
    db.select({ role: userRoles.role }).from(userRoles).where(eq(userRoles.userId, user.id)),
    db.select().from(userProfiles).where(eq(userProfiles.userId, user.id)).limit(1),
    withContext({ userId: user.id }, tx =>
      tx.select().from(institutionMemberships).where(eq(institutionMemberships.userId, user.id))),
  ])
  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    userType: user.userType,
    emailVerified: Boolean(user.emailVerifiedAt),
    onboardingStep: profile?.onboardingStep ?? 'verify_email',
    onboardingCompleted: Boolean(profile?.onboardingCompletedAt),
    roles: roles.map(r => r.role as PlatformRole),
    memberships: memberships.filter(m => m.status === 'active'),
    sessionId: session.sessionId,
  }
})

export type CurrentUser = NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>

/** For pages: redirect anonymous users to login and unverified users to verification. */
export async function requirePageUser(opts: { verified?: boolean; onboarded?: boolean } = { verified: true }) {
  const user = await getCurrentUser()
  if (!user) redirect('/login')
  if (opts.verified !== false && !user.emailVerified) redirect('/verify-email')
  if (opts.onboarded && !user.onboardingCompleted) redirect('/onboarding')
  return user
}

/** For actions and route handlers: throw instead of redirecting. */
export async function requireUser(opts: { verified?: boolean } = { verified: true }) {
  const user = await getCurrentUser()
  if (!user) return fail('UNAUTHENTICATED', 'Please log in.')
  if (opts.verified !== false && !user.emailVerified) fail('EMAIL_NOT_VERIFIED', 'Verify your email to continue.')
  return user
}

export const ADMIN_ROLES: PlatformRole[] = ['super_admin', 'admin']
export const CONTENT_ROLES: PlatformRole[] = ['super_admin', 'admin', 'content_editor', 'content_reviewer']

export function hasRole(user: CurrentUser, allowed: PlatformRole[]) {
  return user.roles.some(r => allowed.includes(r))
}

export async function requireRole(allowed: PlatformRole[]) {
  const user = await requireUser()
  if (!hasRole(user, allowed)) fail('FORBIDDEN', 'You do not have permission to do this.')
  return user
}

export async function requirePageRole(allowed: PlatformRole[]) {
  const user = await requirePageUser()
  if (!hasRole(user, allowed)) redirect('/app')
  return user
}
