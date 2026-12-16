'use client'
import { useActionState, useState, useTransition } from 'react'
import { Plus, X } from 'lucide-react'
import { Alert, Field, Spinner } from '@/components/ui'
import type { ActionResult } from '@/server/errors'
import { addToClassAction, archiveClassAction, createClassAction, removeFromClassAction, updateClassAction } from '../actions'

type Lk = { departments: { id: string; name: string }[]; years: { id: string; label: string }[]; subjects: { id: string; label: string }[] }
type Values = { id: string; name: string; kind: string; code: string | null; description: string | null; departmentId: string | null; academicYearId: string | null; subjectId: string | null }

export function ClassForm({ inst, base, lk, values }: { inst: string; base: string; lk: Lk; values?: Values }) {
  const bound = values ? updateClassAction.bind(null, inst, values.id) : createClassAction.bind(null, inst, base)
  const [state, action, pending] = useActionState<ActionResult | null, FormData>(bound, null)
  const e = state && !state.ok ? state.fieldErrors : undefined
  return (
    <form action={action} noValidate>
      {state && <div className="mb-4"><Alert tone={state.ok ? 'success' : 'error'}>{state.message}</Alert></div>}
      <div className="grid gap-x-3 sm:grid-cols-[1fr_120px]">
        <Field label="Name" name="c-name" errors={e ? { 'c-name': e.name ?? [] } : undefined}><input id="c-name" name="name" className="input" defaultValue={values?.name} placeholder="e.g. Grade 10-A" required /></Field>
        <Field label="Type" name="c-kind"><select id="c-kind" name="kind" className="input" defaultValue={values?.kind ?? 'class'}><option value="class">Class</option><option value="batch">Batch</option></select></Field>
      </div>
      <div className="grid gap-x-3 sm:grid-cols-2">
        <Field label="Code (optional)" name="c-code"><input id="c-code" name="code" className="input" defaultValue={values?.code ?? ''} /></Field>
        <Field label="Academic year" name="c-year"><select id="c-year" name="academicYearId" className="input" defaultValue={values?.academicYearId ?? ''}><option value="">—</option>{lk.years.map(y => <option key={y.id} value={y.id}>{y.label}</option>)}</select></Field>
      </div>
      <Field label="Department" name="c-dep"><select id="c-dep" name="departmentId" className="input" defaultValue={values?.departmentId ?? ''}><option value="">—</option>{lk.departments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select></Field>
      <Field label="Subject (optional)" name="c-sub"><select id="c-sub" name="subjectId" className="input" defaultValue={values?.subjectId ?? ''}><option value="">— Several subjects —</option>{lk.subjects.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}</select></Field>
      <Field label="Description" name="c-desc"><textarea id="c-desc" name="description" rows={2} className="textarea" defaultValue={values?.description ?? ''} /></Field>
      <button className="btn btn-dark btn-sm" disabled={pending}>{pending && <Spinner />}{values ? 'Save changes' : 'Create'}</button>
    </form>
  )
}

export function RosterAdd({ inst, classId, role, options }: { inst: string; classId: string; role: 'student' | 'teacher'; options: { id: string; label: string }[] }) {
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const [picked, setPicked] = useState<string[]>([])
  const [res, setRes] = useState<ActionResult | null>(null)
  const [pending, start] = useTransition()
  if (!options.length) return null
  const shown = options.filter(o => o.label.toLowerCase().includes(q.toLowerCase())).slice(0, 100)
  return (
    <div>
      <button className="btn btn-ghost btn-sm" onClick={() => setOpen(o => !o)}><Plus className="size-4" />Add {role === 'student' ? 'students' : 'teacher'}</button>
      {open && (
        <div className="fixed inset-0 z-40 grid place-items-center bg-ink/40 p-4" role="dialog" aria-modal="true" aria-label={`Add ${role}s`}>
          <div className="w-[min(520px,100%)] rounded-2xl bg-white p-6">
            <div className="flex items-center justify-between"><h3 className="text-[18px] font-semibold">Add {role === 'student' ? 'students' : 'a teacher'}</h3><button aria-label="Close" onClick={() => setOpen(false)}><X className="size-5" /></button></div>
            <input className="input mt-4" placeholder="Search" value={q} onChange={e => setQ(e.target.value)} autoFocus />
            <ul className="mt-3 max-h-72 divide-y divide-line overflow-y-auto rounded-xl border border-line">
              {shown.map(o => (
                <li key={o.id}><label className="flex cursor-pointer items-center gap-3 px-3 py-2 text-[14px] hover:bg-paper">
                  <input type="checkbox" className="accent-blue" checked={picked.includes(o.id)} onChange={() => setPicked(p => p.includes(o.id) ? p.filter(x => x !== o.id) : [...p, o.id])} />{o.label}
                </label></li>
              ))}
            </ul>
            {res && !res.ok && <div className="mt-3"><Alert tone="error">{res.message}</Alert></div>}
            <div className="mt-4 flex justify-between"><button className="text-[13px] text-blue" onClick={() => setPicked(shown.map(o => o.id))}>Select all shown</button>
              <button className="btn btn-dark btn-sm" disabled={!picked.length || pending} onClick={() => start(async () => { const r = await addToClassAction(inst, classId, picked, role); setRes(r); if (r.ok) { setOpen(false); setPicked([]) } })}>{pending && <Spinner />}Add {picked.length || ''}</button></div>
          </div>
        </div>
      )}
    </div>
  )
}

export function RosterRemove({ inst, classId, userId, name }: { inst: string; classId: string; userId: string; name: string }) {
  const [pending, start] = useTransition()
  return <button className="text-[13px] text-muted hover:text-rose" disabled={pending} onClick={() => { if (confirm(`Remove ${name} from this class?`)) start(async () => { await removeFromClassAction(inst, classId, userId) }) }}>Remove</button>
}

export function ArchiveClassButton({ inst, id, archived }: { inst: string; id: string; archived: boolean }) {
  const [pending, start] = useTransition()
  return <button className="btn btn-ghost btn-sm" disabled={pending} onClick={() => start(async () => { await archiveClassAction(inst, id, !archived) })}>{pending && <Spinner />}{archived ? 'Restore' : 'Archive'}</button>
}
