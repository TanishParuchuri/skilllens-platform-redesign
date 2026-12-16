'use client'
import { useActionState, useState, useTransition } from 'react'
import { Alert, Field, Spinner } from '@/components/ui'
import type { ActionResult } from '@/server/errors'
import { createBankAction, setBankStatusAction } from '../actions'

export function BankForm({ subjects }: { subjects: { id: string; label: string }[] }) {
  const [state, action, pending] = useActionState<ActionResult | null, FormData>(createBankAction, null)
  const [name, setName] = useState('')
  const e = state && !state.ok ? state.fieldErrors : undefined
  return (
    <form action={action} noValidate>
      {state && <div className="mb-4"><Alert tone={state.ok ? 'success' : 'error'}>{state.message}</Alert></div>}
      <Field label="Name" name="name" errors={e}><input id="name" name="name" className="input" value={name} onChange={ev => setName(ev.target.value)} placeholder="SAT Advanced Mathematics" /></Field>
      <Field label="Slug" name="slug" errors={e} hint="Lowercase letters, numbers and dashes."><input id="slug" name="slug" className="input" key={name} defaultValue={name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')} /></Field>
      <Field label="Subject" name="subjectId" errors={e}>
        <select id="subjectId" name="subjectId" className="input"><option value="">Choose a subject…</option>{subjects.map(x => <option key={x.id} value={x.id}>{x.label}</option>)}</select>
      </Field>
      <Field label="Plan tier needed" name="accessTier" errors={e}>
        <select id="accessTier" name="accessTier" className="input" defaultValue="free"><option value="free">Free</option><option value="plus">Plus</option><option value="pro">Pro</option></select>
      </Field>
      <Field label="Description" name="description" errors={e}><textarea id="description" name="description" rows={3} className="textarea" /></Field>
      <button className="btn btn-dark btn-sm" disabled={pending}>{pending && <Spinner />}Create module</button>
    </form>
  )
}

export function BankStatus({ id, status }: { id: string; status: string }) {
  const [pending, start] = useTransition()
  const next = status === 'active' ? 'archived' : 'active'
  return <button className="text-[13px] text-muted hover:text-ink" disabled={pending} onClick={() => start(async () => { await setBankStatusAction(id, next) })}>{status === 'active' ? 'Archive' : 'Activate'}</button>
}
