import type { CurrentUser } from './current'

/** Where a user belongs right now, given verification and onboarding state. */
export function homeFor(user: Pick<CurrentUser, 'emailVerified' | 'onboardingCompleted' | 'roles' | 'userType' | 'memberships'>) {
  if (!user.emailVerified) return '/verify-email'
  if (user.roles.length) return '/admin'
  if (!user.onboardingCompleted) return '/onboarding'
  if (user.userType === 'student') return '/app'
  if (user.memberships.some(m => m.status === 'active' && (m.role === 'institution_admin' || m.role === 'department_head'))) return '/school'
  if (user.memberships.some(m => m.status === 'active' && m.role === 'teacher')) return '/teach'
  if (user.userType === 'recruiter') return '/recruit'
  // Staff account without an institution yet: wait for (or accept) an invitation.
  return '/pending'
}

/** Only allow same-site relative redirects (no //evil.com, no schemes). */
export function safeNext(next: unknown) {
  return typeof next === 'string' && /^\/(?!\/)[\w\-/?=&%.]*$/.test(next) ? next : null
}
