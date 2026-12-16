'use client'
import Link from 'next/link'
import { useActionState } from 'react'
import { Alert, Field, Spinner } from '@/components/ui'
import { loginAction } from '../actions'

export function LoginForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState(loginAction, null)
  const errors = state && !state.ok ? state.fieldErrors : undefined
  return (
    <form action={action} className="mt-6" noValidate>
      <input type="hidden" name="next" value={next} />
      {state && !state.ok && <div className="mb-4"><Alert tone="error">{state.message}</Alert></div>}
      <Field label="Email" name="email" errors={errors}><input id="email" name="email" type="email" className="input" autoComplete="email" required /></Field>
      <Field label="Password" name="password" errors={errors}><input id="password" name="password" type="password" className="input" autoComplete="current-password" required /></Field>
      <div className="-mt-1 mb-5 text-right"><Link href="/forgot-password" className="text-[14px] font-medium text-blue hover:underline">Forgot password?</Link></div>
      <button className="btn btn-primary w-full" disabled={pending}>{pending && <Spinner />} Log in</button>
      <p className="mt-6 text-center text-[14px] text-muted">New to SkillLens? <Link href="/register" className="font-medium text-blue hover:underline">Create an account</Link></p>
    </form>
  )
}
