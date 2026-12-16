'use client'
import { useActionState } from 'react'
import { Alert, Field, Spinner } from '@/components/ui'
import { createInstitutionAction, recruiterAction, teacherAction } from './actions'

export function OrgOnboarding({ type, name }: { type: 'institution' | 'teacher' | 'recruiter'; name: string }) {
  const action = { institution: createInstitutionAction, teacher: teacherAction, recruiter: recruiterAction }[type]
  const [state, run, pending] = useActionState(action, null)
  const e = state && !state.ok ? state.fieldErrors : undefined
  return (
    <div>
      <p className="eyebrow">Almost there, {name}</p>
      <h1 className="mt-2 text-[36px] font-semibold tracking-[-0.03em]">
        {type === 'institution' ? 'Set up your institution' : type === 'teacher' ? 'Your teaching profile' : 'Your company'}
      </h1>
      <p className="mt-2 max-w-xl text-muted">
        {type === 'institution' && 'This creates a private, separate workspace for your school. Only people you invite can see its question banks, students and results.'}
        {type === 'teacher' && 'Your school administrator invites you into their workspace. Meanwhile, tell students and colleagues what you teach.'}
        {type === 'recruiter' && 'We verify every company before any candidate information is shown. This usually takes one working day.'}
      </p>
      <form action={run} className="card mt-8 p-6 sm:p-8" noValidate>
        {state && !state.ok && <div className="mb-5"><Alert tone="error">{state.message}</Alert></div>}
        {type === 'institution' && <>
          <Field label="Institution name" name="name" errors={e}><input id="name" name="name" className="input" required /></Field>
          <Field label="Type" name="type" errors={e}>
            <select id="type" name="type" className="input" defaultValue="school">
              <option value="school">School</option><option value="junior_college">Junior college</option><option value="college">College</option>
              <option value="university">University</option><option value="coaching_centre">Coaching centre</option><option value="other">Other</option>
            </select>
          </Field>
          <div className="grid gap-x-4 sm:grid-cols-[1fr_120px]">
            <Field label="City" name="city" errors={e}><input id="city" name="city" className="input" required /></Field>
            <Field label="Country code" name="country" errors={e}><input id="country" name="country" className="input" defaultValue="IN" maxLength={2} /></Field>
          </div>
          <Field label="Website (optional)" name="website" errors={e}><input id="website" name="website" className="input" placeholder="https://" /></Field>
        </>}
        {type === 'teacher' && <>
          <Field label="Headline" name="headline" errors={e} hint="e.g. Physics teacher, IB DP and CBSE Class 12"><input id="headline" name="headline" className="input" /></Field>
          <Field label="Subjects you teach" name="subjects" errors={e} hint="Separate with commas."><input id="subjects" name="subjects" className="input" /></Field>
        </>}
        {type === 'recruiter' && <>
          <Field label="Company name" name="companyName" errors={e}><input id="companyName" name="companyName" className="input" required /></Field>
          <Field label="Company website" name="website" errors={e}><input id="website" name="website" className="input" placeholder="https://" required /></Field>
          <Field label="Industry (optional)" name="industry" errors={e}><input id="industry" name="industry" className="input" /></Field>
          <Field label="Your job title (optional)" name="jobTitle" errors={e}><input id="jobTitle" name="jobTitle" className="input" /></Field>
        </>}
        <button className="btn btn-primary mt-2" disabled={pending}>{pending && <Spinner />} Continue</button>
      </form>
    </div>
  )
}
