'use client'
import { useActionState, useState } from 'react'
import { Alert, Field, Spinner } from '@/components/ui'
import { resetAction } from '../actions'

export function ResetForm({ token }: { token: string }) {
  const [state, action, pending] = useActionState(resetAction, null)
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const errors = state && !state.ok ? state.fieldErrors : undefined
  const mismatch = pw2.length > 0 && pw !== pw2
  return (
    <form action={action} noValidate>
      <p className="eyebrow">Password reset</p>
      <h1 className="mt-2 text-[34px] font-semibold tracking-[-0.03em]">Choose a new password</h1>
      <p className="mt-2 text-muted">At least 10 characters with upper and lower case letters, a number and a symbol. All other sessions will be signed out.</p>
      <input type="hidden" name="token" value={token} />
      {state && !state.ok && <div className="mt-6"><Alert tone="error">{state.message}</Alert></div>}
      <div className="mt-6">
        <Field label="New password" name="password" errors={errors}><input id="password" name="password" type="password" className="input" autoComplete="new-password" value={pw} onChange={e => setPw(e.target.value)} required /></Field>
        <Field label="Retype new password" name="confirmPassword" errors={mismatch ? { confirmPassword: ['Passwords do not match.'] } : errors}><input id="confirmPassword" name="confirmPassword" type="password" className="input" autoComplete="new-password" value={pw2} onChange={e => setPw2(e.target.value)} required /></Field>
        <button className="btn btn-primary w-full" disabled={pending || mismatch || !token}>{pending && <Spinner />} Save new password</button>
      </div>
    </form>
  )
}
