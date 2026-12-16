'use client'
import { useActionState, useEffect, useRef, useState, useTransition } from 'react'
import { Alert, Spinner } from '@/components/ui'
import type { ActionResult } from '@/server/errors'
import { deleteDepartmentAction, saveDepartmentAction } from '../actions'

export function DepartmentForm({ inst, id, name, onDone }: { inst: string; id?: string; name?: string; onDone?: () => void }) {
  const [state, action, pending] = useActionState<ActionResult | null, FormData>(saveDepartmentAction.bind(null, inst, id ?? null), null)
  const ref = useRef<HTMLFormElement>(null)
  useEffect(() => { if (state?.ok) { ref.current?.reset(); onDone?.() } }, [state, onDone])
  return (
    <form ref={ref} action={action} className="flex flex-wrap gap-2">
      <input name="name" className="input min-w-[180px] flex-1" defaultValue={name} placeholder="e.g. Science" aria-label="Department name" required />
      <button className="btn btn-dark btn-sm" disabled={pending}>{pending && <Spinner />}{id ? 'Save' : 'Add'}</button>
      {state && !state.ok && <div className="w-full"><Alert tone="error">{state.message}</Alert></div>}
    </form>
  )
}

export function DepartmentRow({ inst, d }: { inst: string; d: { id: string; name: string; students: number; staff: number } }) {
  const [edit, setEdit] = useState(false)
  const [pending, start] = useTransition()
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
      {edit ? <div className="flex-1"><DepartmentForm inst={inst} id={d.id} name={d.name} onDone={() => setEdit(false)} /></div> : (
        <span><b className="font-display font-semibold">{d.name}</b><span className="block text-[13px] text-muted">{d.students} students · {d.staff} staff</span></span>
      )}
      <span className="flex gap-3 text-[13px]">
        <button className="text-blue hover:underline" onClick={() => setEdit(e => !e)}>{edit ? 'Cancel' : 'Rename'}</button>
        <button className="text-rose hover:underline" disabled={pending} onClick={() => { if (confirm(`Delete ${d.name}? Members stay in the institution without a department.`)) start(async () => { await deleteDepartmentAction(inst, d.id) }) }}>Delete</button>
      </span>
    </li>
  )
}
