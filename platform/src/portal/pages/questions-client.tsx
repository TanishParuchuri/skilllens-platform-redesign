'use client'
import { useActionState, useState, useTransition } from 'react'
import { Alert, Field, Spinner } from '@/components/ui'
import type { ActionResult } from '@/server/errors'
import { addToCollectionAction, createSchoolBankAction, saveCollectionAction } from '../actions'

export function BankForm({ inst, subjects }: { inst: string; subjects: { id: string; label: string }[] }) {
  const [state, action, pending] = useActionState<ActionResult | null, FormData>(createSchoolBankAction.bind(null, inst), null)
  const [name, setName] = useState('')
  return (
    <form action={action} noValidate>
      {state && <div className="mb-3"><Alert tone={state.ok ? 'success' : 'error'}>{state.message}</Alert></div>}
      <Field label="Name" name="b-name"><input id="b-name" name="name" className="input" value={name} onChange={e => setName(e.target.value)} placeholder="Grade 10 Physics" /></Field>
      <input type="hidden" name="slug" value={name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 70) || 'bank'} />
      <Field label="Subject" name="b-sub"><select id="b-sub" name="subjectId" className="input"><option value="">—</option>{subjects.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}</select></Field>
      <button className="btn btn-dark btn-sm" disabled={pending}>{pending && <Spinner />}Create bank</button>
    </form>
  )
}

export function CollectionForm({ inst, subjects }: { inst: string; subjects: { id: string; label: string }[] }) {
  const [state, action, pending] = useActionState<ActionResult | null, FormData>(saveCollectionAction.bind(null, inst), null)
  return (
    <form action={action} noValidate>
      {state && <div className="mb-3"><Alert tone={state.ok ? 'success' : 'error'}>{state.message}</Alert></div>}
      <Field label="Name" name="c-name"><input id="c-name" name="name" className="input" placeholder="Revision set: Mechanics" /></Field>
      <Field label="Subject" name="c-sub"><select id="c-sub" name="subjectId" className="input"><option value="">—</option>{subjects.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}</select></Field>
      <label className="mb-4 flex items-center gap-2 text-[14px]"><input type="checkbox" name="visibility" value="institution" className="accent-blue" />Share with colleagues</label>
      <button className="btn btn-dark btn-sm" disabled={pending}>{pending && <Spinner />}Create collection</button>
    </form>
  )
}

export function AddToCollection({ inst, questionId, collections }: { inst: string; questionId: string; collections: { id: string; name: string }[] }) {
  const [pending, start] = useTransition()
  const [msg, setMsg] = useState<string | null>(null)
  return (
    <span className="inline-flex items-center gap-2">
      <select aria-label="Add to collection" className="input h-8 w-auto text-[12.5px]" defaultValue="" disabled={pending}
        onChange={e => { const id = e.target.value; e.target.value = ''; if (id) start(async () => { const r = await addToCollectionAction(inst, id, [questionId]); setMsg(r.ok ? 'Added' : r.message) }) }}>
        <option value="">Add to collection…</option>{collections.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
      </select>
      {msg && <span className="text-[12px] text-muted">{msg}</span>}
    </span>
  )
}
