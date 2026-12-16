'use server'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import {
  login, registerAccount, requestPasswordReset, resendVerification, resetPassword, verifyEmailByOtp, verifyEmailByToken,
} from '@/server/auth/service'
import { clearSessionCookie, getCurrentUser, readSessionToken, requestMeta, requireUser, setSessionCookie } from '@/server/auth/current'
import { homeFor, safeNext } from '@/server/auth/redirects'
import { revokeSessionToken } from '@/server/auth/session'
import { toResult, type ActionResult } from '@/server/errors'

const str = (fd: FormData, k: string) => (fd.get(k) ?? '').toString()

export async function registerAction(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const meta = await requestMeta()
  const res = await toResult(async () => {
    const r = await registerAccount({
      userType: str(fd, 'userType') as 'student',
      fullName: str(fd, 'fullName'), email: str(fd, 'email'), phone: str(fd, 'phone'),
      password: str(fd, 'password'), confirmPassword: str(fd, 'confirmPassword'),
      acceptTerms: (fd.get('acceptTerms') === 'on') as true,
      captchaToken: str(fd, 'captchaToken') || null,
    }, meta)
    await setSessionCookie(r.session.token, r.session.expiresAt)
    // Remember an invitation link so we can bring the user back to it after verification.
    const invite = str(fd, 'invite')
    if (invite && invite.length < 200) (await cookies()).set('sl_invite', invite, { httpOnly: true, sameSite: 'lax', path: '/', maxAge: 86_400 })
  })
  if (res.ok) redirect('/verify-email')
  return res
}

export async function verifyOtpAction(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const meta = await requestMeta()
  const res = await toResult(async () => {
    const user = await requireUser({ verified: false })
    await verifyEmailByOtp(user.id, str(fd, 'otp').replace(/\s/g, ''), meta)
  })
  if (res.ok) redirect(await afterVerify())
  return res
}

export async function verifyTokenAction(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const meta = await requestMeta()
  const res = await toResult(() => verifyEmailByToken(str(fd, 'token'), meta).then(() => undefined))
  if (res.ok) redirect((await getCurrentUser()) ? await afterVerify() : '/login?verified=1')
  return res
}

export async function resendAction(): Promise<ActionResult> {
  return toResult(async () => {
    const user = await requireUser({ verified: false })
    await resendVerification(user.id)
  }, 'We sent a new code. It may take a minute to arrive.')
}

export async function loginAction(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const meta = await requestMeta()
  let dest = '/app'
  const res = await toResult(async () => {
    const r = await login({ email: str(fd, 'email'), password: str(fd, 'password') }, meta)
    await setSessionCookie(r.session.token, r.session.expiresAt)
    dest = safeNext(str(fd, 'next')) ?? '/'
  })
  if (res.ok) redirect(dest === '/' ? '/continue' : dest)
  return res
}

export async function logoutAction() {
  const token = await readSessionToken()
  if (token) await revokeSessionToken(token)
  await clearSessionCookie()
  redirect('/login')
}

export async function forgotAction(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const meta = await requestMeta()
  return toResult(async () => {
    await requestPasswordReset({ email: str(fd, 'email'), captchaToken: str(fd, 'captchaToken') || null }, meta)
  }, 'If an account exists for that email, a reset link is on its way. It expires in 30 minutes.')
}

export async function resetAction(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const meta = await requestMeta()
  const res = await toResult(async () => {
    await resetPassword({ token: str(fd, 'token'), password: str(fd, 'password'), confirmPassword: str(fd, 'confirmPassword') }, meta)
  })
  if (res.ok) redirect('/login?reset=1')
  return res
}

/** Used by /continue to route a freshly signed-in user. */
export async function continueTarget() {
  const user = await getCurrentUser()
  return user ? homeFor(user) : '/login'
}

async function afterVerify() {
  const invite = (await cookies()).get('sl_invite')?.value
  return invite ? `/invite/${encodeURIComponent(invite)}` : '/onboarding'
}
