'use client'
import Link from 'next/link'
import { useActionState } from 'react'
import { Alert, Field, Spinner } from '@/components/ui'
import { Turnstile } from '@/components/turnstile'
import { forgotAction } from '../actions'

export function ForgotForm({ siteKey }: { siteKey: string | null }) {
  const [state, action, pending] = useActionState(forgotAction, null)
  return (
    <form action={action} noValidate>
      <p className="eyebrow">Password reset</p>
      <h1 className="mt-2 text-[34px] font-semibold tracking-[-0.03em]">Forgot your password?</h1>
      <p className="mt-2 text-muted">Enter your account email and we’ll send you a link to choose a new one.</p>
      <div className="mt-6">{state && <Alert tone={state.ok ? 'success' : 'error'}>{state.message}</Alert>}</div>
      {!state?.ok && (
        <div className="mt-4">
          <Field label="Email" name="email" errors={state && !state.ok ? state.fieldErrors : undefined}><input id="email" name="email" type="email" className="input" required autoComplete="email" /></Field>
          <div className="mb-5"><Turnstile siteKey={siteKey} action="password_reset" theme="light" /></div>
          <button className="btn btn-primary w-full" disabled={pending}>{pending && <Spinner />} Send reset link</button>
        </div>
      )}
      <p className="mt-6 text-center text-[14px]"><Link href="/login" className="font-medium text-blue hover:underline">Back to log in</Link></p>
    </form>
  )
}
