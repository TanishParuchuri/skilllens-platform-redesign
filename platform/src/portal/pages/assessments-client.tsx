'use client'
import { useRouter } from 'next/navigation'
import { useActionState, useEffect, useState, useTransition } from 'react'
import { ArrowDown, ArrowUp, Lock, Plus, Search, Trash2 } from 'lucide-react'
import { Alert, Field, Spinner } from '@/components/ui'
import { QUESTION_TYPES, TYPE_INFO } from '@/lib/question-types'
import type { ActionResult } from '@/server/errors'
import {
  addQuestionsAction, assignAction, createAssessmentAction, pickQuestionsAction, releaseResultsAction, setAssessmentStatusAction,
  unassignAction, updateAssessmentAction, updateAssessmentQuestionsAction,
} from '../actions'

type Assessment = {
  id: string; title: string; instructions: string | null; kind: string; subjectId: string | null; durationMinutes: number | null; attemptsAllowed: number
  shuffleQuestions: boolean; shuffleOptions: boolean; resultVisibility: string; markingConfig: { negativeMark?: number }; status: string; resultsReleasedAt: string | null
}
type Q = { questionId: string; publicId: string; type: string; difficulty: number; title: string; topic: string | null; institutionOwned: boolean; defaultMarks: number; marksOverride: number | null; estimatedSeconds: number }
type Data = {
  assessment: Assessment; attempts: number; canEdit: boolean; locked: boolean; canAssign: boolean
  questions: Q[]; assignments: { id: string; classId: string | null; className: string | null; opensAt: string | null; dueAt: string | null }[]
}

export function AssessmentForm({ inst, base, subjects, values }: { inst: string; base: string; subjects: { id: string; label: string }[]; values?: Assessment }) {
  const bound = values ? updateAssessmentAction.bind(null, inst, values.id) : createAssessmentAction.bind(null, inst, base)
  const [state, action, pending] = useActionState<ActionResult | null, FormData>(bound, null)
  const e = state && !state.ok ? state.fieldErrors : undefined
  return (
    <form action={action} noValidate>
      {state && <div className="mb-4"><Alert tone={state.ok ? 'success' : 'error'}>{state.message}</Alert></div>}
      <div className="grid gap-x-4 sm:grid-cols-[1fr_180px]">
        <Field label="Assessment name" name="a-title" errors={e ? { 'a-title': e.title ?? [] } : undefined}><input id="a-title" name="title" className="input" defaultValue={values?.title} placeholder="e.g. Unit test 3: Calculus" required /></Field>
        <Field label="Type" name="a-kind"><select id="a-kind" name="kind" className="input" defaultValue={values?.kind ?? 'test'}><option value="quiz">Quiz</option><option value="test">Test</option><option value="mock_exam">Mock exam</option><option value="homework">Homework</option></select></Field>
      </div>
      <Field label="Subject" name="a-sub"><select id="a-sub" name="subjectId" className="input" defaultValue={values?.subjectId ?? ''}><option value="">— Several subjects —</option>{subjects.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}</select></Field>
      <Field label="Instructions for students (optional)" name="a-ins"><textarea id="a-ins" name="instructions" rows={3} className="textarea" defaultValue={values?.instructions ?? ''} /></Field>
      <div className="grid gap-x-4 sm:grid-cols-3">
        <Field label="Duration (minutes)" name="a-dur" errors={e ? { 'a-dur': e.durationMinutes ?? [] } : undefined} hint="Leave empty for no time limit."><input id="a-dur" name="durationMinutes" type="number" min={1} max={600} className="input" defaultValue={values?.durationMinutes ?? ''} /></Field>
        <Field label="Attempts allowed" name="a-att"><input id="a-att" name="attemptsAllowed" type="number" min={1} max={10} className="input" defaultValue={values?.attemptsAllowed ?? 1} /></Field>
        <Field label="Negative marking" name="a-neg" hint="Marks deducted per wrong objective answer."><input id="a-neg" name="negativeMark" type="number" min={0} max={10} step={0.25} className="input" defaultValue={values?.markingConfig?.negativeMark || ''} placeholder="0" /></Field>
      </div>
      <Field label="When can students see results and solutions?" name="a-vis">
        <select id="a-vis" name="resultVisibility" className="input" defaultValue={values?.resultVisibility ?? 'after_submission'}>
          <option value="after_submission">As soon as they submit</option><option value="after_due">After the deadline for everyone</option><option value="manual">Only when I release them</option>
        </select>
      </Field>
      <div className="mb-5 flex flex-wrap gap-5 text-[14px]">
        <label className="flex items-center gap-2"><input type="checkbox" name="shuffleQuestions" className="accent-blue" defaultChecked={values?.shuffleQuestions} />Shuffle question order</label>
        <label className="flex items-center gap-2"><input type="checkbox" name="shuffleOptions" className="accent-blue" defaultChecked={values?.shuffleOptions} />Shuffle answer options</label>
      </div>
      <button className="btn btn-primary" disabled={pending}>{pending && <Spinner />}{values ? 'Save settings' : 'Create and add questions'}</button>
    </form>
  )
}

export function ReleaseButton({ inst, id, released }: { inst: string; id: string; released: boolean }) {
  const [pending, start] = useTransition()
  const [msg, setMsg] = useState<string | null>(null)
  if (released) return <span className="chip h-9 bg-mint-50 px-3 text-[#0a7a59]">Results released</span>
  return <button className="btn btn-dark btn-sm" disabled={pending} onClick={() => { if (confirm('Release results? Students will see their scores, answers and mark schemes.')) start(async () => { const r = await releaseResultsAction(inst, id); setMsg(r.ok ? null : r.message) }) }}>{pending && <Spinner />}Release results{msg && <span className="ml-2 text-rose">{msg}</span>}</button>
}

type Pick = { id: string; publicId: string; type: string; difficulty: number; marks: string; title: string; topic: string | null; subject: string | null; bank: string; institutionId: string | null }

export function AssessmentBuilder({ inst, base, data, subjects, classes, collections }: {
  inst: string; base: string; data: Data; subjects: { id: string; label: string }[]; classes: { id: string; name: string }[]; collections: { id: string; name: string }[]
}) {
  const [tab, setTab] = useState<'questions' | 'settings' | 'assign'>(data.questions.length ? 'assign' : 'questions')
  const a = data.assessment
  return (
    <div className="px-5 py-6 sm:px-8">
      {data.locked && <div className="mb-4"><Alert tone="info"><Lock className="mr-1 inline size-4" />Students have started this assessment, so its questions, duration and marking rules are locked. You can still change the schedule.</Alert></div>}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1 rounded-full border border-line bg-white p-1 text-[14px]" role="tablist">
          {([['questions', `Questions (${data.questions.length})`], ['settings', 'Settings'], ['assign', `Schedule (${data.assignments.length})`]] as const).map(([k, l]) => (
            <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`rounded-full px-4 py-1.5 ${tab === k ? 'bg-ink text-white' : 'text-muted hover:text-ink'}`}>{l}</button>
          ))}
        </div>
        {data.canEdit && <StatusMenu inst={inst} id={a.id} status={a.status} />}
      </div>
      {tab === 'questions' && <QuestionsTab inst={inst} data={data} subjects={subjects} collections={collections} />}
      {tab === 'settings' && <div className="card max-w-3xl p-6">{data.canEdit ? <AssessmentForm inst={inst} base={base} subjects={subjects} values={a} /> : <p className="text-muted">Only the author or a department head can change the settings.</p>}</div>}
      {tab === 'assign' && <AssignTab inst={inst} data={data} classes={classes} />}
    </div>
  )
}

function StatusMenu({ inst, id, status }: { inst: string; id: string; status: string }) {
  const [pending, start] = useTransition()
  const go = (s: 'closed' | 'archived' | 'draft', msg: string) => { if (confirm(msg)) start(async () => { await setAssessmentStatusAction(inst, id, s) }) }
  return (
    <div className="flex gap-2 text-[13px]">
      {(status === 'published' || status === 'scheduled') && <button className="btn btn-ghost btn-sm" disabled={pending} onClick={() => go('closed', 'Close this assessment now? Students can no longer start or continue it.')}>Close now</button>}
      {status === 'closed' && <button className="btn btn-ghost btn-sm" disabled={pending} onClick={() => go('archived', 'Archive this assessment? It stays in reports.')}>Archive</button>}
      {(status === 'closed' || status === 'archived') && <button className="btn btn-ghost btn-sm" disabled={pending} onClick={() => go('draft', 'Reopen as a draft?')}>Reopen</button>}
    </div>
  )
}

function QuestionsTab({ inst, data, subjects, collections }: { inst: string; data: Data; subjects: { id: string; label: string }[]; collections: { id: string; name: string }[] }) {
  const router = useRouter()
  const [items, setItems] = useState(data.questions)
  // Adopt fresh server data (after adding questions) during render, not in an effect.
  const [seen, setSeen] = useState(data.questions)
  if (seen !== data.questions) { setSeen(data.questions); setItems(data.questions) }
  const [removed, setRemoved] = useState<string[]>([])
  const [res, setRes] = useState<ActionResult | null>(null)
  const [pending, start] = useTransition()
  const editable = data.canEdit && !data.locked
  const dirty = removed.length > 0 || items.some((q, i) => q.questionId !== data.questions[i]?.questionId || q.marksOverride !== data.questions[i]?.marksOverride)
  const move = (i: number, d: number) => setItems(list => { const c = [...list]; const [x] = c.splice(i, 1); c.splice(i + d, 0, x); return c })
  const total = items.reduce((m, q) => m + (q.marksOverride ?? q.defaultMarks), 0)
  const minutes = Math.round(items.reduce((m, q) => m + q.estimatedSeconds, 0) / 60)
  return (
    <div className="grid gap-6 2xl:grid-cols-[1fr_520px]">
      <section className="card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-4">
          <h2 className="text-[18px] font-semibold">In this assessment</h2>
          <span className="text-[13px] text-muted">{items.length} questions · {total} marks · about {minutes} min</span>
        </div>
        {res && <div className="px-5 pb-3"><Alert tone={res.ok ? 'success' : 'error'}>{res.message}</Alert></div>}
        {items.length ? (
          <ol className="divide-y divide-line border-t border-line">
            {items.map((q, i) => (
              <li key={q.questionId} className="flex flex-wrap items-center gap-3 px-5 py-3">
                <span className="w-6 font-display font-semibold text-muted">{i + 1}</span>
                <span className="min-w-0 flex-1"><span className="block truncate font-medium">{q.title}</span><span className="text-[12.5px] text-muted-2">{TYPE_INFO[q.type as keyof typeof TYPE_INFO]?.label} · {q.topic ?? 'No topic'} · difficulty {q.difficulty} · {q.institutionOwned ? 'school bank' : 'SkillLens'} · {q.publicId}</span></span>
                <label className="flex items-center gap-1.5 text-[13px] text-muted">Marks
                  <input type="number" min={0} step={0.5} disabled={!editable} className="input h-9 w-20 text-[14px]" value={q.marksOverride ?? q.defaultMarks}
                    onChange={e => setItems(list => list.map(x => (x.questionId === q.questionId ? { ...x, marksOverride: e.target.value === '' || Number(e.target.value) === x.defaultMarks ? null : Number(e.target.value) } : x)))} />
                </label>
                {editable && <span className="flex gap-1">
                  <button aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)} className="rounded p-1 hover:bg-paper disabled:opacity-30"><ArrowUp className="size-4" /></button>
                  <button aria-label="Move down" disabled={i === items.length - 1} onClick={() => move(i, 1)} className="rounded p-1 hover:bg-paper disabled:opacity-30"><ArrowDown className="size-4" /></button>
                  <button aria-label="Remove" onClick={() => { setRemoved(r => [...r, q.questionId]); setItems(list => list.filter(x => x.questionId !== q.questionId)) }} className="rounded p-1 text-muted hover:bg-paper hover:text-rose"><Trash2 className="size-4" /></button>
                </span>}
              </li>
            ))}
          </ol>
        ) : <p className="border-t border-line px-5 py-8 text-center text-muted">No questions yet. Find questions on the right and add them.</p>}
        {editable && dirty && (
          <div className="flex justify-end gap-2 border-t border-line px-5 py-3">
            <button className="btn btn-ghost btn-sm" onClick={() => { setItems(data.questions); setRemoved([]) }}>Discard</button>
            <button className="btn btn-dark btn-sm" disabled={pending} onClick={() => start(async () => {
              const r = await updateAssessmentQuestionsAction(inst, data.assessment.id, items.map(q => ({ questionId: q.questionId, marksOverride: q.marksOverride })), removed)
              setRes(r); if (r.ok) { setRemoved([]); router.refresh() }
            })}>{pending && <Spinner />}Save order and marks</button>
          </div>
        )}
      </section>
      {editable && <Picker inst={inst} assessmentId={data.assessment.id} subjectId={data.assessment.subjectId} existing={items.map(q => q.questionId)} subjects={subjects} collections={collections} onAdded={() => router.refresh()} />}
    </div>
  )
}

function Picker({ inst, assessmentId, subjectId, existing, subjects, collections, onAdded }: {
  inst: string; assessmentId: string; subjectId: string | null; existing: string[]; subjects: { id: string; label: string }[]; collections: { id: string; name: string }[]; onAdded: () => void
}) {
  const [f, setF] = useState({ source: 'institution', collectionId: collections[0]?.id ?? '', subjectId: subjectId ?? '', type: '', difficulty: '', q: '', page: 1 })
  const [rows, setRows] = useState<Pick[]>([])
  const [more, setMore] = useState(false)
  const [picked, setPicked] = useState<string[]>([])
  const [err, setErr] = useState<string | null>(null)
  const [loading, startLoad] = useTransition()
  const [adding, startAdd] = useTransition()
  useEffect(() => {
    startLoad(async () => {
      const r = await pickQuestionsAction(inst, { ...f, collectionId: f.source === 'collection' ? f.collectionId : '' })
      if (!r.ok) { setErr(r.message); setRows([]); return }
      setErr(null)
      const d = r.data as { rows: Pick[]; hasMore: boolean }
      setRows(d.rows); setMore(d.hasMore)
    })
  }, [inst, f])
  const set = (patch: Partial<typeof f>) => setF(x => ({ ...x, ...patch, page: patch.page ?? 1 }))
  return (
    <section className="card h-fit p-5 2xl:sticky 2xl:top-6" aria-label="Find questions">
      <h2 className="text-[18px] font-semibold">Find questions</h2>
      <div className="mt-3 flex flex-wrap gap-1 text-[13px]" role="tablist">
        {([['institution', 'School bank'], ['mine', 'My questions'], ['global', 'SkillLens bank'], ...(collections.length ? [['collection', 'Collection']] : [])] as [string, string][]).map(([k, l]) => (
          <button key={k} role="tab" aria-selected={f.source === k} onClick={() => set({ source: k })} className={`chip h-8 border px-3 ${f.source === k ? 'border-ink bg-ink text-white' : 'border-line bg-white'}`}>{l}</button>
        ))}
      </div>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        {f.source === 'collection' && <select className="input h-10 sm:col-span-2" value={f.collectionId} onChange={e => set({ collectionId: e.target.value })} aria-label="Collection">{collections.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select>}
        <select className="input h-10 sm:col-span-2" value={f.subjectId} onChange={e => set({ subjectId: e.target.value })} aria-label="Subject"><option value="">All subjects</option>{subjects.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}</select>
        <select className="input h-10" value={f.type} onChange={e => set({ type: e.target.value })} aria-label="Type"><option value="">Any type</option>{QUESTION_TYPES.map(t => <option key={t} value={t}>{TYPE_INFO[t].label}</option>)}</select>
        <select className="input h-10" value={f.difficulty} onChange={e => set({ difficulty: e.target.value })} aria-label="Difficulty"><option value="">Any difficulty</option>{[1, 2, 3, 4, 5].map(d => <option key={d} value={d}>Difficulty {d}</option>)}</select>
        <div className="relative sm:col-span-2"><Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-2" /><input className="input h-10 pl-9" placeholder="Search text or ID" value={f.q} onChange={e => set({ q: e.target.value })} aria-label="Search questions" /></div>
      </div>
      {err && <div className="mt-3"><Alert tone="error">{err}</Alert></div>}
      <ul className={`mt-3 max-h-[440px] divide-y divide-line overflow-y-auto rounded-xl border border-line transition ${loading ? 'opacity-50' : ''}`} aria-busy={loading}>
        {rows.map(r => {
          const inIt = existing.includes(r.id)
          return (
            <li key={r.id}><label className={`flex gap-3 px-3 py-2.5 text-[14px] ${inIt ? 'opacity-50' : 'cursor-pointer hover:bg-paper'}`}>
              <input type="checkbox" className="mt-1 accent-blue" disabled={inIt} checked={inIt || picked.includes(r.id)} onChange={() => setPicked(p => p.includes(r.id) ? p.filter(x => x !== r.id) : [...p, r.id])} />
              <span className="min-w-0"><span className="block truncate font-medium">{r.title}</span><span className="text-[12px] text-muted-2">{TYPE_INFO[r.type as keyof typeof TYPE_INFO]?.label} · {r.topic ?? r.subject ?? '—'} · difficulty {r.difficulty} · {Number(r.marks)} mark{Number(r.marks) === 1 ? '' : 's'}{inIt ? ' · already added' : ''}</span></span>
            </label></li>
          )
        })}
        {!rows.length && !loading && <li className="px-3 py-6 text-center text-[14px] text-muted">No published questions match.</li>}
      </ul>
      <div className="mt-3 flex items-center justify-between">
        <span className="flex gap-2 text-[13px]">
          {f.page > 1 && <button className="text-blue" onClick={() => set({ page: f.page - 1 })}>Previous</button>}
          {more && <button className="text-blue" onClick={() => set({ page: f.page + 1 })}>More</button>}
        </span>
        <button className="btn btn-primary btn-sm" disabled={!picked.length || adding} onClick={() => startAdd(async () => {
          const r = await addQuestionsAction(inst, assessmentId, picked)
          if (!r.ok) { setErr(r.message); return }
          setPicked([]); onAdded()
        })}>{adding ? <Spinner /> : <Plus className="size-4" />}Add {picked.length || ''} selected</button>
      </div>
    </section>
  )
}

const toLocalInput = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)

function AssignTab({ inst, data, classes }: { inst: string; data: Data; classes: { id: string; name: string }[] }) {
  const [state, action, pending] = useActionState<ActionResult | null, FormData>(assignAction.bind(null, inst, data.assessment.id), null)
  const [removing, start] = useTransition()
  const now = new Date()
  // Default: open from this minute, so 'assign now' is immediately available to students.
  const defOpen = toLocalInput(new Date(Math.floor(now.getTime() / 60_000) * 60_000))
  const defDue = toLocalInput(new Date(Math.ceil(now.getTime() / 900_000) * 900_000 + 7 * 86_400_000))
  const assigned = new Set(data.assignments.map(x => x.classId))
  return (
    <div className="grid gap-6 xl:grid-cols-[1fr_420px]">
      <section className="card overflow-hidden">
        <h2 className="px-5 pt-5 text-[18px] font-semibold">Scheduled for</h2>
        {data.assignments.length ? (
          <ul className="mt-3 divide-y divide-line border-t border-line text-[14px]">
            {data.assignments.map(x => (
              <li key={x.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
                <span className="font-medium">{x.className}</span>
                <span className="text-muted">{x.opensAt ? new Date(x.opensAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : '—'} → {x.dueAt ? new Date(x.dueAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : '—'}</span>
                {data.canAssign && <button className="text-[13px] text-muted hover:text-rose" disabled={removing} onClick={() => start(async () => { const r = await unassignAction(inst, x.id); if (!r.ok) alert(r.message) })}>Remove</button>}
              </li>
            ))}
          </ul>
        ) : <p className="px-5 py-6 text-muted">Not assigned to any class yet.</p>}
      </section>
      {data.canAssign && (
        <form action={action} className="card h-fit p-6" onSubmit={e => { const fd = e.currentTarget; (fd.elements.namedItem('tzOffset') as HTMLInputElement).value = String(new Date().getTimezoneOffset()) }}>
          <h2 className="mb-4 text-[18px] font-semibold">Assign to classes</h2>
          {state && <div className="mb-4"><Alert tone={state.ok ? 'success' : 'error'}>{state.message}</Alert></div>}
          {!data.questions.length && <div className="mb-4"><Alert tone="warn">Add questions before assigning.</Alert></div>}
          <input type="hidden" name="tzOffset" defaultValue="0" />
          <fieldset className="mb-4"><legend className="label">Classes and batches</legend>
            <div className="flex flex-wrap gap-1.5">{classes.map(c => (
              <label key={c.id} className="chip h-8 cursor-pointer border border-line bg-white px-3 text-[13px] has-[:checked]:border-blue has-[:checked]:bg-blue-50"><input type="checkbox" name="classIds" value={c.id} className="sr-only" defaultChecked={assigned.has(c.id)} />{c.name}</label>
            ))}</div>
            {!classes.length && <p className="text-[14px] text-muted">Create a class first.</p>}
          </fieldset>
          <div className="grid gap-x-3 sm:grid-cols-2">
            <Field label="Opens" name="opensAt"><input id="opensAt" name="opensAt" type="datetime-local" className="input" defaultValue={defOpen} required /></Field>
            <Field label="Closes (deadline)" name="dueAt"><input id="dueAt" name="dueAt" type="datetime-local" className="input" defaultValue={defDue} required /></Field>
          </div>
          <p className="mb-4 text-[12.5px] text-muted-2">Students can start between these times. A timed attempt never runs past the deadline. Assigning again updates the times.</p>
          <button className="btn btn-primary" disabled={pending || !data.questions.length}>{pending && <Spinner />}Assign and notify students</button>
        </form>
      )}
    </div>
  )
}
