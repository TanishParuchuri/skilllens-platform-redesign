'use client'
import { useActionState, useEffect, useState, useTransition } from 'react'
import { Alert, Spinner } from '@/components/ui'
import { resendAction, verifyOtpAction, verifyTokenAction, logoutAction } from '../actions'
import type { ActionResult } from '@/server/errors'

export function VerifyForms({ email, token }: { email: string | null; token: string | null }) {
  const [otpState, otpAction, otpPending] = useActionState(verifyOtpAction, null)
  const [linkState, linkAction, linkPending] = useActionState(verifyTokenAction, null)
  const [resend, setResend] = useState<ActionResult | null>(null)
  const [resending, startResend] = useTransition()
  const [cooldown, setCooldown] = useState(0)
  useEffect(() => {
    if (cooldown <= 0) return
    const t = setTimeout(() => setCooldown(c => c - 1), 1000)
    return () => clearTimeout(t)
  }, [cooldown])

  if (token) {
    return (
      <form action={linkAction}>
        <p className="eyebrow">Step 2 of 2 · Verification</p>
        <h1 className="mt-2 text-[34px] font-semibold tracking-[-0.03em]">Confirm your email</h1>
        <p className="mt-2 text-muted">Press the button to finish verifying your email address.</p>
        <input type="hidden" name="token" value={token} />
        {linkState && !linkState.ok && <div className="mt-6"><Alert tone="error">{linkState.message}</Alert></div>}
        <button className="btn btn-primary mt-6 w-full" disabled={linkPending}>{linkPending && <Spinner />} Verify my email</button>
      </form>
    )
  }

  return (
    <div>
      <p className="eyebrow">Step 2 of 2 · Verification</p>
      <h1 className="mt-2 text-[34px] font-semibold tracking-[-0.03em]">Check your inbox</h1>
      <p className="mt-2 text-muted">We sent a 6-digit code to <b className="text-ink">{email}</b>. Enter it below, or use the link in the email.</p>
      <form action={otpAction} className="mt-8">
        {otpState && !otpState.ok && <div className="mb-4"><Alert tone="error">{otpState.message}</Alert></div>}
        <label className="label" htmlFor="otp">Verification code</label>
        <input id="otp" name="otp" inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" maxLength={6} required
          className="input h-16 text-center font-display text-[30px] font-semibold tracking-[0.5em]" placeholder="••••••" />
        <button className="btn btn-primary mt-5 w-full" disabled={otpPending}>{otpPending && <Spinner />} Verify email</button>
      </form>
      <div className="mt-6 space-y-3 text-center text-[14px] text-muted">
        {resend && <Alert tone={resend.ok ? 'success' : 'error'}>{resend.message}</Alert>}
        <p>
          Didn’t get it? Check spam, or{' '}
          <button type="button" className="font-medium text-blue hover:underline disabled:text-muted-2 disabled:no-underline" disabled={resending || cooldown > 0}
            onClick={() => startResend(async () => { const r = await resendAction(); setResend(r); if (r.ok) setCooldown(60) })}>
            {cooldown > 0 ? `resend in ${cooldown}s` : 'send a new code'}
          </button>
        </p>
        <form action={logoutAction}><button className="text-muted-2 hover:text-ink">Use a different email</button></form>
      </div>
    </div>
  )
}
