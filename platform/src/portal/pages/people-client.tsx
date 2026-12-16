'use client'
import { useActionState, useEffect, useRef, useState, useTransition } from 'react'
import { CheckCircle2, MoreHorizontal, XCircle } from 'lucide-react'
import { Alert, Field, Spinner } from '@/components/ui'
import { ROLE_DEFAULTS, SCHOOL_PERMISSIONS, type SchoolPermission } from '@/lib/school-permissions'
import type { ActionResult } from '@/server/errors'
import { importStudentsAction, inviteAction, resendInviteAction, revokeInviteAction, setMemberActiveAction, updateMemberAction } from '../actions'

type Lk = { classes: { id: string; name: string }[]; departments: { id: string; name: string }[]; years: { id: string; label: string }[] }
type Row = {
  kind: 'member' | 'invitation'; id: string; userId: string | null; fullName: string | null; email: string; role: string; status: string
  externalId: string | null; departmentId: string | null; academicYearId: string | null; classIds: string[]; permissions: string[] | null
}

function PermissionGrid({ role, value, onChange }: { role: 'teacher' | 'department_head'; value: string[] | null; onChange: (v: string[] | null) => void }) {
  const custom = value !== null
  const effective = value ?? ROLE_DEFAULTS[role]
  return (
    <div className="rounded-xl border border-line p-4">
      <label className="flex items-center gap-2 text-[14px] font-medium">
        <input type="checkbox" name="customPermissions" className="accent-blue" checked={custom} onChange={e => onChange(e.target.checked ? [...ROLE_DEFAULTS[role]] : null)} />
        Customise permissions
      </label>
      <p className="mt-1 text-[12.5px] text-muted-2">{custom ? 'Only the ticked permissions apply.' : `Using the standard ${role.replace('_', ' ')} permissions.`}</p>
      <div className="mt-3 grid gap-1.5 sm:grid-cols-2">
        {(Object.keys(SCHOOL_PERMISSIONS) as SchoolPermission[]).map(k => (
          <label key={k} className={`flex items-start gap-2 text-[13px] ${custom ? '' : 'opacity-60'}`}>
            <input type="checkbox" name="permissions" value={k} className="mt-0.5 accent-blue" disabled={!custom} checked={effective.includes(k)}
              onChange={e => onChange(e.target.checked ? [...effective, k] : effective.filter(x => x !== k))} />
            {SCHOOL_PERMISSIONS[k]}
          </label>
        ))}
      </div>
    </div>
  )
}

export function InviteForm({ inst, lk, role: fixedRole }: { inst: string; lk: Lk; role: 'student' | 'staff' }) {
  const [role, setRole] = useState<'student' | 'teacher' | 'department_head' | 'institution_admin'>(fixedRole === 'student' ? 'student' : 'teacher')
  const [perms, setPerms] = useState<string[] | null>(null)
  const [state, action, pending] = useActionState<ActionResult | null, FormData>(async (prev, fd) => {
    const r = await inviteAction(inst, prev, fd)
    if (r.ok) setPerms(null)
    return r
  }, null)
  const form = useRef<HTMLFormElement>(null)
  useEffect(() => { if (state?.ok) form.current?.reset() }, [state])
  const e = state && !state.ok ? state.fieldErrors : undefined
  return (
    <form ref={form} action={action} noValidate>
      {state && <div className="mb-4"><Alert tone={state.ok ? 'success' : 'error'}>{state.message}</Alert></div>}
      <input type="hidden" name="role" value={role} />
      {fixedRole === 'staff' && (
        <Field label="Role" name="roleSel">
          <select id="roleSel" className="input" value={role} onChange={ev => { setRole(ev.target.value as never); setPerms(null) }}>
            <option value="teacher">Teacher</option><option value="department_head">Department head</option><option value="institution_admin">Administrator</option>
          </select>
        </Field>
      )}
      <Field label="Full name" name="fullName" errors={e}><input id="fullName" name="fullName" className="input" /></Field>
      <Field label="Email" name="email" errors={e}><input id="email" name="email" type="email" className="input" required /></Field>
      {role === 'student' && <Field label="Roll / admission number" name="externalId" errors={e}><input id="externalId" name="externalId" className="input" /></Field>}
      <div className="grid gap-x-3 sm:grid-cols-2">
        <Field label="Department" name="departmentId"><select id="departmentId" name="departmentId" className="input"><option value="">—</option>{lk.departments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select></Field>
        {role === 'student' && <Field label="Academic year" name="academicYearId"><select id="academicYearId" name="academicYearId" className="input"><option value="">—</option>{lk.years.map(y => <option key={y.id} value={y.id}>{y.label}</option>)}</select></Field>}
      </div>
      {lk.classes.length > 0 && role !== 'institution_admin' && (
        <fieldset className="mb-4">
          <legend className="label">{role === 'student' ? 'Classes' : 'Classes they teach'}</legend>
          <div className="flex max-h-36 flex-wrap gap-1.5 overflow-y-auto">
            {lk.classes.map(c => <label key={c.id} className="chip h-8 cursor-pointer border border-line bg-white px-3 text-[13px] has-[:checked]:border-blue has-[:checked]:bg-blue-50"><input type="checkbox" name="classIds" value={c.id} className="sr-only" />{c.name}</label>)}
          </div>
        </fieldset>
      )}
      {(role === 'teacher' || role === 'department_head') && <div className="mb-4"><PermissionGrid role={role} value={perms} onChange={setPerms} /></div>}
      <button className="btn btn-dark btn-sm" disabled={pending}>{pending && <Spinner />}Send invitation</button>
    </form>
  )
}

type ImportRes = { ok: boolean; message?: string; data?: { committed: boolean; invited: number; results: { row: number; email: string; fullName: string; ok: boolean; errors: string[]; note?: string }[] } }

export function ImportStudents({ inst }: { inst: string }) {
  const [state, action, pending] = useActionState(importStudentsAction.bind(null, inst) as unknown as (s: ImportRes | null, fd: FormData) => Promise<ImportRes>, null)
  const [commit, setCommit] = useState(false)
  const results = state?.ok ? state.data?.results ?? [] : []
  const bad = results.filter(r => !r.ok).length
  return (
    <div>
      <form action={action} className="space-y-3">
        <input name="file" type="file" accept=".csv,.xlsx" className="block w-full text-[13px] file:mr-3 file:rounded-full file:border-0 file:bg-ink file:px-4 file:py-2 file:text-white" required aria-label="Roster file" />
        <input type="hidden" name="commit" value={commit ? '1' : '0'} />
        <div className="flex flex-wrap gap-2">
          <button className="btn btn-ghost btn-sm" onClick={() => setCommit(false)} disabled={pending}>{pending && !commit && <Spinner />}Check file</button>
          <button className="btn btn-primary btn-sm" onClick={() => setCommit(true)} disabled={pending}>{pending && commit && <Spinner />}Check and invite</button>
        </div>
      </form>
      {state && !state.ok && <div className="mt-3"><Alert tone="error">{state.message}</Alert></div>}
      {state?.ok && state.data && (
        <div className="mt-4">
          <Alert tone={state.data.committed ? 'success' : bad ? 'error' : 'info'}>
            {state.data.committed ? `Invited ${state.data.invited} students.` : bad ? `${bad} of ${results.length} rows need fixing. Nothing was sent.` : `All ${results.length} rows look good. Choose “Check and invite” to send.`}
          </Alert>
          <ul className="mt-3 max-h-64 space-y-1.5 overflow-y-auto text-[13px]">
            {results.map(r => (
              <li key={r.row} className="flex gap-2">
                {r.ok ? <CheckCircle2 className="size-4 shrink-0 text-mint" aria-label="Valid" /> : <XCircle className="size-4 shrink-0 text-rose" aria-label="Invalid" />}
                <span><b>Row {r.row}</b> {r.fullName || r.email}{r.note && <span className="text-muted"> — {r.note}</span>}{r.errors.map(x => <span key={x} className="block text-rose">{x}</span>)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

export function MemberRowActions({ inst, row, lk, kind }: { inst: string; row: Row; lk: Lk; kind: 'student' | 'staff' }) {
  const [open, setOpen] = useState(false)
  const [edit, setEdit] = useState(false)
  const [msg, setMsg] = useState<ActionResult | null>(null)
  const [pending, start] = useTransition()
  const run = (fn: () => Promise<ActionResult>) => start(async () => { const r = await fn(); setMsg(r); if (r.ok) { setOpen(false); setEdit(false) } })
  if (row.kind === 'invitation') {
    return (
      <span className="inline-flex gap-3 text-[13px]">
        <button className="text-blue hover:underline" disabled={pending} onClick={() => run(() => resendInviteAction(inst, row.id))}>Resend</button>
        <button className="text-rose hover:underline" disabled={pending} onClick={() => run(() => revokeInviteAction(inst, row.id))}>Revoke</button>
        {msg && !msg.ok && <span className="text-rose">{msg.message}</span>}
      </span>
    )
  }
  return (
    <div className="relative inline-block text-left">
      <button aria-label="Actions" aria-expanded={open} onClick={() => setOpen(o => !o)} className="rounded-lg p-1.5 hover:bg-paper"><MoreHorizontal className="size-4" /></button>
      {open && (
        <div className="absolute right-0 z-20 mt-1 w-44 rounded-xl border border-line bg-white p-1 text-[14px] shadow-lg">
          {row.role !== 'institution_admin' && <button className="block w-full rounded-lg px-3 py-2 text-left hover:bg-paper" onClick={() => { setEdit(true); setOpen(false) }}>Edit details</button>}
          {row.status === 'active'
            ? <button className="block w-full rounded-lg px-3 py-2 text-left text-rose hover:bg-paper" disabled={pending} onClick={() => { if (confirm(`Deactivate ${row.fullName ?? row.email}? They lose access to this institution; their account and history are kept.`)) run(() => setMemberActiveAction(inst, row.id, false)) }}>Deactivate</button>
            : <button className="block w-full rounded-lg px-3 py-2 text-left hover:bg-paper" disabled={pending} onClick={() => run(() => setMemberActiveAction(inst, row.id, true))}>Reactivate</button>}
        </div>
      )}
      {msg && !msg.ok && <p className="mt-1 max-w-[220px] text-[12px] text-rose">{msg.message}</p>}
      {edit && <EditDialog inst={inst} row={row} lk={lk} kind={kind} onClose={() => setEdit(false)} />}
    </div>
  )
}

function EditDialog({ inst, row, lk, kind, onClose }: { inst: string; row: Row; lk: Lk; kind: 'student' | 'staff'; onClose: () => void }) {
  const [classIds, setClassIds] = useState(row.classIds)
  const [perms, setPerms] = useState<string[] | null>(row.permissions)
  const [role, setRole] = useState(row.role)
  const [res, setRes] = useState<ActionResult | null>(null)
  const [pending, start] = useTransition()
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { ref.current?.showModal() }, [])
  const save = (fd: FormData) => start(async () => {
    const r = await updateMemberAction(inst, row.id, {
      departmentId: String(fd.get('departmentId') ?? ''), academicYearId: kind === 'student' ? String(fd.get('academicYearId') ?? '') : undefined,
      externalId: kind === 'student' ? String(fd.get('externalId') ?? '') : undefined, classIds,
      ...(kind === 'staff' ? { role, permissions: perms } : {}),
    })
    setRes(r)
    if (r.ok) onClose()
  })
  return (
    <dialog ref={ref} onClose={onClose} className="m-auto w-[min(560px,92vw)] rounded-2xl p-0 text-left backdrop:bg-ink/50">
      <form action={save} className="p-6">
        <h2 className="text-[19px] font-semibold">{row.fullName ?? row.email}</h2>
        <p className="mb-4 text-[13px] text-muted">{row.email}</p>
        {res && !res.ok && <div className="mb-3"><Alert tone="error">{res.message}</Alert></div>}
        <div className="grid gap-x-3 sm:grid-cols-2">
          <Field label="Department" name="e-dep"><select id="e-dep" name="departmentId" className="input" defaultValue={row.departmentId ?? ''}><option value="">—</option>{lk.departments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select></Field>
          {kind === 'student' ? <>
            <Field label="Academic year" name="e-year"><select id="e-year" name="academicYearId" className="input" defaultValue={row.academicYearId ?? ''}><option value="">—</option>{lk.years.map(y => <option key={y.id} value={y.id}>{y.label}</option>)}</select></Field>
            <Field label="Roll / admission number" name="e-ext"><input id="e-ext" name="externalId" className="input" defaultValue={row.externalId ?? ''} /></Field>
          </> : (
            <Field label="Role" name="e-role"><select id="e-role" className="input" value={role} onChange={e => setRole(e.target.value)}><option value="teacher">Teacher</option><option value="department_head">Department head</option></select></Field>
          )}
        </div>
        <fieldset className="mb-4"><legend className="label">{kind === 'student' ? 'Classes' : 'Classes they teach'}</legend>
          <div className="flex max-h-40 flex-wrap gap-1.5 overflow-y-auto">
            {lk.classes.map(c => (
              <button type="button" key={c.id} aria-pressed={classIds.includes(c.id)} onClick={() => setClassIds(ids => ids.includes(c.id) ? ids.filter(x => x !== c.id) : [...ids, c.id])}
                className={`chip h-8 border px-3 text-[13px] ${classIds.includes(c.id) ? 'border-blue bg-blue-50' : 'border-line bg-white'}`}>{c.name}</button>
            ))}
          </div>
        </fieldset>
        {kind === 'staff' && (role === 'teacher' || role === 'department_head') && <div className="mb-4"><PermissionGrid role={role as 'teacher'} value={perms} onChange={setPerms} /></div>}
        <div className="flex justify-end gap-2"><button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>Cancel</button><button className="btn btn-dark btn-sm" disabled={pending}>{pending && <Spinner />}Save</button></div>
      </form>
    </dialog>
  )
}
