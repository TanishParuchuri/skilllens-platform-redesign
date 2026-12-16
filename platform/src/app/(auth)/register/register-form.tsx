'use client'
import Link from 'next/link'
import { useActionState, useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Alert, Field, Spinner } from '@/components/ui'
import { Turnstile } from '@/components/turnstile'
import { registerAction } from '../actions'

type UserType = 'student' | 'teacher' | 'institution' | 'recruiter'

const TYPES: { value: UserType; title: string; text: string }[] = [
  { value: 'student', title: 'Student', text: 'Practise for your board or exam and track your progress.' },
  { value: 'teacher', title: 'Teacher', text: 'Build questions and tests and follow your classes.' },
  { value: 'institution', title: 'School / Institution', text: 'Set up your school, teachers and private question banks.' },
  { value: 'recruiter', title: 'Recruiter', text: 'Discover skilled candidates and post opportunities.' },
]

const RULES: [RegExp | ((p: string) => boolean), string][] = [
  [p => p.length >= 10, '10+ characters'],
  [/[a-z]/, 'lowercase'],
  [/[A-Z]/, 'uppercase'],
  [/[0-9]/, 'number'],
  [/[^A-Za-z0-9]/, 'symbol'],
]
const passes = (rule: RegExp | ((p: string) => boolean), p: string) => (typeof rule === 'function' ? rule(p) : rule.test(p))

export function RegisterForm({ siteKey, initialType, email = '', invite = '' }: { siteKey: string | null; initialType: UserType | null; email?: string; invite?: string }) {
  const [type, setType] = useState<UserType | null>(initialType)
  const [state, action, pending] = useActionState(registerAction, null)
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const score = useMemo(() => RULES.filter(([r]) => passes(r, pw)).length, [pw])
  const errors = state && !state.ok ? state.fieldErrors : undefined
  const mismatch = pw2.length > 0 && pw !== pw2

  return (
    <div>
      <p className="eyebrow">{type ? 'Step 1 of 2 · Account' : 'Create your account'}</p>
      <h1 className="mt-2 text-[34px] font-semibold leading-tight tracking-[-0.03em]">{type ? 'Your details' : 'Who are you joining as?'}</h1>
      <p className="mt-2 text-muted">Already have an account? <Link href="/login" className="font-medium text-blue hover:underline">Log in</Link></p>

      <AnimatePresence mode="wait" initial={false}>
        {!type ? (
          <motion.div key="type" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -12 }} className="mt-8 grid gap-3" role="radiogroup" aria-label="Account type">
            {TYPES.map(t => (
              <button key={t.value} type="button" role="radio" aria-checked={false} onClick={() => setType(t.value)}
                className="card group flex items-start gap-4 p-5 text-left transition hover:border-blue hover:shadow-[0_10px_30px_-18px_rgba(61,123,255,.8)]">
                <span className="mt-1 size-4 shrink-0 rounded-full border-2 border-line transition group-hover:border-blue" />
                <span><span className="block font-display text-[17px] font-semibold">{t.title}</span><span className="text-[14px] text-muted">{t.text}</span></span>
              </button>
            ))}
          </motion.div>
        ) : (
          <motion.form key="form" action={action} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mt-8" noValidate>
            <input type="hidden" name="userType" value={type} />
            {invite && <input type="hidden" name="invite" value={invite} />}
            {invite && <div className="mb-4"><Alert tone="info">You’re joining through an invitation. Use the invited email address.</Alert></div>}
            <div className="mb-5 flex items-center justify-between rounded-xl bg-white px-4 py-3 text-[14px] border border-line">
              <span>Joining as <b className="font-semibold">{TYPES.find(t => t.value === type)?.title}</b></span>
              <button type="button" onClick={() => setType(null)} className="font-medium text-blue hover:underline">Change</button>
            </div>
            {state && !state.ok && !errors && <div className="mb-4"><Alert tone="error">{state.message}</Alert></div>}
            {state && !state.ok && errors?._ && <div className="mb-4"><Alert tone="error">{state.message}</Alert></div>}
            <Field label={type === 'institution' ? 'Your full name (administrator)' : 'Full name'} name="fullName" errors={errors}>
              <input id="fullName" name="fullName" className="input" autoComplete="name" required aria-invalid={!!errors?.fullName} />
            </Field>
            <Field label={type === 'student' ? 'Email' : 'Work email'} name="email" errors={errors}>
              <input id="email" name="email" type="email" className="input" autoComplete="email" required defaultValue={email} aria-invalid={!!errors?.email} />
            </Field>
            <Field label="Mobile number" name="phone" errors={errors} hint="Include the country code, e.g. +91 98765 43210.">
              <input id="phone" name="phone" type="tel" className="input" autoComplete="tel" required aria-invalid={!!errors?.phone} />
            </Field>
            <Field label="Password" name="password" errors={errors}>
              <input id="password" name="password" type="password" className="input" autoComplete="new-password" required value={pw} onChange={e => setPw(e.target.value)} aria-invalid={!!errors?.password} aria-describedby="pw-rules" />
              <div className="mt-2 flex gap-1" aria-hidden="true">{[0, 1, 2, 3, 4].map(i => <span key={i} className={`h-1 flex-1 rounded-full ${i < score ? (score < 3 ? 'bg-amber' : score < 5 ? 'bg-blue' : 'bg-mint') : 'bg-line'}`} />)}</div>
              <p id="pw-rules" className="mt-1.5 flex flex-wrap gap-x-3 text-[12px] text-muted-2">
                {RULES.map(([r, l]) => <span key={l} className={passes(r, pw) ? 'text-mint' : ''}>{passes(r, pw) ? '✓' : '·'} {l}</span>)}
              </p>
            </Field>
            <Field label="Retype password" name="confirmPassword" errors={mismatch ? { confirmPassword: ['Passwords do not match.'] } : errors}>
              <input id="confirmPassword" name="confirmPassword" type="password" className="input" autoComplete="new-password" required value={pw2} onChange={e => setPw2(e.target.value)} aria-invalid={mismatch || !!errors?.confirmPassword} />
            </Field>
            <label className="mb-4 flex items-start gap-3 text-[14px] text-muted">
              <input type="checkbox" name="acceptTerms" className="mt-0.5 size-4 accent-blue" required />
              <span>I agree to the SkillLens Terms of Service and Privacy Policy.</span>
            </label>
            <FieldErrorList errors={errors?.acceptTerms} />
            <div className="mb-5"><Turnstile siteKey={siteKey} action="register" theme="light" resetKey={state && !state.ok ? state : undefined} /></div>
            <button className="btn btn-primary w-full" disabled={pending || mismatch || score < 5}>
              {pending && <Spinner />} Create account
            </button>
            <p className="mt-3 text-center text-[12.5px] text-muted-2">Next: we’ll email you a 6-digit code to verify your address.</p>
          </motion.form>
        )}
      </AnimatePresence>
    </div>
  )
}

function FieldErrorList({ errors }: { errors?: string[] }) {
  return errors?.length ? <p className="-mt-2 mb-4 text-[13px] text-rose">{errors[0]}</p> : null
}
