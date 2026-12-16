'use client'
import { useRouter } from 'next/navigation'
import { useActionState, useMemo, useState, useTransition } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Check, ChevronLeft, Search } from 'lucide-react'
import { Alert, Field, Spinner } from '@/components/ui'
import type { ActionResult } from '@/server/errors'
import { chooseBoardAction, completeAction, goToStepAction, requestBoardAction, saveAcademicAction, savePreferencesAction } from './actions'

type Step = 'board' | 'academic' | 'preferences' | 'review'
type Board = { id: string; name: string; shortName: string | null; category: string; country: string | null }
type Level = { id: string; name: string }
type Subject = { id: string; name: string; subjectGroup: string | null; courseLevels: { id: string; code: string; name: string }[] }
type Qual = { id: string; name: string; scoringSystem: string; hasCourseLevels: boolean; levels: Level[]; sessions: { id: string; name: string }[]; subjects: Subject[] }
type Summary = {
  profile: null | { boardId: string | null; qualificationId: string | null; academicLevelId: string | null; academicYearId: string | null; examinationSessionId: string | null; expectedExamDate: string | null; schoolName: string | null; pendingBoardRequestId: string | null; preparationLevel: string | null; targetScore: string | null; weeklyStudyHours: number | null; preferredStudyDays: number[]; studyPreferences: { sessionLengthMinutes?: number; preferredTime?: string } }
  board: string | null; qualification: string | null; academicLevel: string | null; examinationSession: string | null; academicYear: string | null
  subjects: { id: string; name: string; level: string | null; courseLevelId: string | null; targetGrade: string | null; confidence: number | null; needsImprovement: boolean }[]
  boardRequest: null | { boardName: string; country: string; status: string }
}

const STEPS: { key: Step; label: string }[] = [
  { key: 'board', label: 'Board' }, { key: 'academic', label: 'Academic profile' }, { key: 'preferences', label: 'Preferences' }, { key: 'review', label: 'Review' },
]
const CATEGORY_LABEL: Record<string, string> = {
  international_curriculum: 'International', indian_national_board: 'Indian national boards', indian_state_board: 'Indian state boards',
  uk_qualification: 'UK qualifications', us_qualification: 'US qualifications', competitive_exam: 'Competitive & entrance exams', language_test: 'Language tests', other: 'Other',
}
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

export function StudentWizard({ name, step, boards, catalogue, years, summary }: {
  name: string; step: Step; boards: Board[]; catalogue: Qual[]; years: { id: string; label: string }[]; summary: Summary
}) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [result, setResult] = useState<ActionResult | null>(null)
  const current = STEPS.findIndex(s => s.key === step)
  const run = (fn: () => Promise<ActionResult>) => start(async () => {
    const r = await fn()
    setResult(r.ok ? null : r)
    if (r.ok) router.refresh()
  })
  const back = (to: Step) => run(() => goToStepAction(to))

  return (
    <div>
      <p className="eyebrow">Welcome, {name}</p>
      <h1 className="mt-2 text-[36px] font-semibold leading-tight tracking-[-0.03em]">Let’s tailor SkillLens to you</h1>
      <ol className="mt-7 grid grid-cols-6 gap-1.5" aria-label="Progress">
        {['Account', 'Verify', ...STEPS.map(s => s.label)].map((label, i) => {
          const state = i < current + 2 ? 'done' : i === current + 2 ? 'now' : 'todo'
          return (
            <li key={label} className="min-w-0">
              <span className={`block h-1.5 rounded-full ${state === 'todo' ? 'bg-line' : 'bg-blue'}`} />
              <span className={`mt-2 block truncate text-[12px] ${state === 'now' ? 'font-semibold text-ink' : 'text-muted-2'}`} aria-current={state === 'now' ? 'step' : undefined}>{label}</span>
            </li>
          )
        })}
      </ol>
      {result && !result.ok && <div className="mt-6"><Alert tone="error">{result.message}{result.fieldErrors && Object.values(result.fieldErrors).flat().length > 1 ? ` (${Object.values(result.fieldErrors).flat().slice(1).join(' ')})` : ''}</Alert></div>}
      <AnimatePresence mode="wait">
        <motion.section key={step} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.35 }} className="mt-8">
          {step === 'board' && <BoardStep boards={boards} selected={summary.profile?.boardId ?? null} pending={pending} onChoose={id => run(() => chooseBoardAction(id))} onRequested={() => router.refresh()} />}
          {step === 'academic' && <AcademicStep catalogue={catalogue} years={years} summary={summary} pending={pending} onBack={() => back('board')} onSave={p => run(() => saveAcademicAction(p))} />}
          {step === 'preferences' && <PreferencesStep summary={summary} pending={pending} onBack={() => back(summary.profile?.pendingBoardRequestId ? 'board' : 'academic')} onSave={p => run(() => savePreferencesAction(p))} />}
          {step === 'review' && <ReviewStep summary={summary} pending={pending} onEdit={back} onSubmit={() => run(completeAction)} />}
        </motion.section>
      </AnimatePresence>
    </div>
  )
}

function BoardStep({ boards, selected, pending, onChoose, onRequested }: { boards: Board[]; selected: string | null; pending: boolean; onChoose: (id: string) => void; onRequested: () => void }) {
  const [q, setQ] = useState('')
  const [missing, setMissing] = useState(false)
  const groups = useMemo(() => {
    const f = boards.filter(b => `${b.name} ${b.shortName ?? ''}`.toLowerCase().includes(q.toLowerCase()))
    return Object.entries(f.reduce<Record<string, Board[]>>((acc, b) => ((acc[b.category] ??= []).push(b), acc), {}))
  }, [boards, q])
  if (missing) return <BoardRequestForm onCancel={() => setMissing(false)} onDone={onRequested} />
  return (
    <div>
      <h2 className="text-[22px] font-semibold">Which board or exam are you preparing for?</h2>
      <div className="relative mt-4">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-2" aria-hidden />
        <input className="input pl-10" placeholder="Search boards and exams" value={q} onChange={e => setQ(e.target.value)} aria-label="Search boards" />
      </div>
      <div className="mt-6 space-y-6">
        {groups.map(([cat, list]) => (
          <div key={cat}>
            <p className="eyebrow mb-2">{CATEGORY_LABEL[cat] ?? cat}</p>
            <div className="grid gap-2 sm:grid-cols-2">
              {list.map(b => (
                <button key={b.id} type="button" disabled={pending} onClick={() => onChoose(b.id)}
                  className={`card flex items-center justify-between gap-3 px-4 py-3.5 text-left transition hover:border-blue ${selected === b.id ? 'border-blue ring-4 ring-blue/10' : ''}`}>
                  <span className="min-w-0">
                    <span className="block truncate font-display font-semibold">{b.shortName ?? b.name}</span>
                    {b.shortName && <span className="block truncate text-[12.5px] text-muted">{b.name}</span>}
                  </span>
                  {selected === b.id && <Check className="size-5 shrink-0 text-blue" aria-label="Selected" />}
                </button>
              ))}
            </div>
          </div>
        ))}
        {!groups.length && <p className="text-muted">No board matches “{q}”.</p>}
      </div>
      <button type="button" onClick={() => setMissing(true)} className="mt-6 w-full rounded-2xl border border-dashed border-muted-2/50 px-4 py-4 text-left text-[15px] transition hover:border-blue hover:bg-white">
        <b className="font-display">My board is not listed</b>
        <span className="block text-[13px] text-muted">Tell us about it and we’ll notify our curriculum team.</span>
      </button>
    </div>
  )
}

function BoardRequestForm({ onCancel, onDone }: { onCancel: () => void; onDone: () => void }) {
  const [state, action, pending] = useActionState(async (p: ActionResult | null, fd: FormData) => {
    const r = await requestBoardAction(p, fd)
    if (r.ok) onDone()
    return r
  }, null)
  const e = state && !state.ok ? state.fieldErrors : undefined
  return (
    <form action={action} className="card p-6 sm:p-8" noValidate>
      <button type="button" onClick={onCancel} className="mb-4 inline-flex items-center gap-1 text-[14px] text-muted hover:text-ink"><ChevronLeft className="size-4" /> Back to the list</button>
      <h2 className="text-[22px] font-semibold">Tell us about your board</h2>
      <p className="mt-1 mb-6 text-muted">We read every request. You can keep setting up your account while we review it.</p>
      <div className="grid gap-x-4 sm:grid-cols-2">
        <Field label="Board name" name="boardName" errors={e}><input id="boardName" name="boardName" className="input" required /></Field>
        <Field label="Country" name="country" errors={e}><input id="country" name="country" className="input" required /></Field>
        <Field label="Qualification" name="qualification" errors={e}><input id="qualification" name="qualification" className="input" placeholder="e.g. HSC, Diploma" /></Field>
        <Field label="Grade / class" name="gradeOrClass" errors={e}><input id="gradeOrClass" name="gradeOrClass" className="input" /></Field>
      </div>
      <Field label="Examination system" name="examinationSystem" errors={e}><input id="examinationSystem" name="examinationSystem" className="input" placeholder="e.g. percentage, grades A–E" /></Field>
      <Field label="Additional details" name="details" errors={e}><textarea id="details" name="details" rows={3} className="textarea" /></Field>
      <Field label="Suggestions (optional)" name="suggestions" errors={e}><textarea id="suggestions" name="suggestions" rows={2} className="textarea" /></Field>
      <button className="btn btn-primary" disabled={pending}>{pending && <Spinner />} Send request and continue</button>
    </form>
  )
}

type SubjectPick = { subjectId: string; courseLevelId: string | null; targetGrade: string }

function AcademicStep({ catalogue, years, summary, pending, onBack, onSave }: {
  catalogue: Qual[]; years: { id: string; label: string }[]; summary: Summary; pending: boolean; onBack: () => void; onSave: (p: unknown) => void
}) {
  const p = summary.profile
  const [qualId, setQualId] = useState(p?.qualificationId ?? (catalogue.length === 1 ? catalogue[0].id : ''))
  const qual = catalogue.find(q => q.id === qualId)
  const [picks, setPicks] = useState<SubjectPick[]>(() => summary.subjects.map(s => ({ subjectId: s.id, courseLevelId: s.courseLevelId, targetGrade: s.targetGrade ?? '' })))
  const toggle = (sub: Subject) => setPicks(ps => ps.some(x => x.subjectId === sub.id) ? ps.filter(x => x.subjectId !== sub.id) : [...ps, { subjectId: sub.id, courseLevelId: sub.courseLevels[0]?.id ?? null, targetGrade: '' }])
  const update = (id: string, patch: Partial<SubjectPick>) => setPicks(ps => ps.map(x => (x.subjectId === id ? { ...x, ...patch } : x)))
  const submit = (fd: FormData) => onSave({
    qualificationId: qualId,
    academicLevelId: fd.get('academicLevelId') || null,
    academicYearId: fd.get('academicYearId') || null,
    examinationSessionId: fd.get('examinationSessionId') || null,
    expectedExamDate: fd.get('expectedExamDate') || null,
    schoolName: fd.get('schoolName') || null,
    subjects: picks.filter(x => qual?.subjects.some(s => s.id === x.subjectId)).map(x => ({ ...x, targetGrade: x.targetGrade || null })),
  })
  const gradeHint = qual ? { ib_1_7: 'e.g. 6', percentage: 'e.g. 90', letter_grade: 'e.g. A*', scaled_score: 'e.g. 1450', composite_score: 'e.g. 32', band_score: 'e.g. 7.5', marks_rank: 'e.g. 250 marks', ap_1_5: 'e.g. 5', custom: '' }[qual.scoringSystem] : ''

  return (
    <form action={submit}>
      <h2 className="text-[22px] font-semibold">Your academic profile</h2>
      {!catalogue.length && <div className="mt-4"><Alert tone="warn">This board doesn’t have programmes set up yet. Go back and choose another, or use “My board is not listed”.</Alert></div>}
      {catalogue.length > 1 && (
        <div className="mt-5">
          <p className="label">Programme or exam</p>
          <div className="grid gap-2 sm:grid-cols-2" role="radiogroup">
            {catalogue.map(q => (
              <button type="button" role="radio" aria-checked={qualId === q.id} key={q.id} onClick={() => setQualId(q.id)}
                className={`card px-4 py-3 text-left transition hover:border-blue ${qualId === q.id ? 'border-blue ring-4 ring-blue/10' : ''}`}>
                <span className="font-display font-semibold">{q.name}</span>
              </button>
            ))}
          </div>
        </div>
      )}
      {qual && (
        <div className="card mt-6 p-6">
          <div className="grid gap-x-4 sm:grid-cols-2">
            {qual.levels.length > 0 && (
              <Field label="Current class / grade" name="academicLevelId">
                <select id="academicLevelId" name="academicLevelId" className="input" defaultValue={p?.academicLevelId ?? ''}><option value="">Select…</option>{qual.levels.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}</select>
              </Field>
            )}
            <Field label="Academic year" name="academicYearId">
              <select id="academicYearId" name="academicYearId" className="input" defaultValue={p?.academicYearId ?? ''}><option value="">Select…</option>{years.map(y => <option key={y.id} value={y.id}>{y.label}</option>)}</select>
            </Field>
            {qual.sessions.length > 0 && (
              <Field label="Examination session" name="examinationSessionId">
                <select id="examinationSessionId" name="examinationSessionId" className="input" defaultValue={p?.examinationSessionId ?? ''}><option value="">Select…</option>{qual.sessions.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
              </Field>
            )}
            <Field label="Expected exam date" name="expectedExamDate"><input type="date" id="expectedExamDate" name="expectedExamDate" className="input" defaultValue={p?.expectedExamDate ?? ''} /></Field>
          </div>
          <Field label="School (optional)" name="schoolName"><input id="schoolName" name="schoolName" className="input" defaultValue={p?.schoolName ?? ''} /></Field>

          <p className="label mt-2">Subjects</p>
          {!qual.subjects.length && <p className="text-[14px] text-muted">No subjects are set up for this programme yet.</p>}
          <div className="space-y-2">
            {qual.subjects.map(sub => {
              const pick = picks.find(x => x.subjectId === sub.id)
              return (
                <div key={sub.id} className={`rounded-xl border px-4 py-3 transition ${pick ? 'border-blue bg-blue-50/50' : 'border-line'}`}>
                  <label className="flex cursor-pointer items-center gap-3">
                    <input type="checkbox" className="size-4 accent-blue" checked={!!pick} onChange={() => toggle(sub)} />
                    <span className="font-medium">{sub.name}</span>
                    {sub.subjectGroup && <span className="hidden text-[12.5px] text-muted-2 sm:inline">{sub.subjectGroup}</span>}
                  </label>
                  {pick && (
                    <div className="mt-3 grid gap-3 pl-7 sm:grid-cols-2">
                      {sub.courseLevels.length > 0 && (
                        <div role="radiogroup" aria-label={`${sub.name} level`} className="flex gap-2">
                          {sub.courseLevels.map(l => (
                            <button type="button" key={l.id} onClick={() => update(sub.id, { courseLevelId: l.id })}
                              className={`chip border px-3 py-1 text-[13px] ${pick.courseLevelId === l.id ? 'border-blue bg-blue text-white' : 'border-line bg-white text-ink'}`}>{l.code}</button>
                          ))}
                        </div>
                      )}
                      <input className="input h-9 text-[14px]" placeholder={`Target grade ${gradeHint ? `(${gradeHint})` : ''}`} aria-label={`${sub.name} target grade`} value={pick.targetGrade} onChange={e => update(sub.id, { targetGrade: e.target.value })} />
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      )}
      <div className="mt-8 flex justify-between">
        <button type="button" className="btn btn-ghost" onClick={onBack} disabled={pending}><ChevronLeft className="size-4" /> Back</button>
        <button className="btn btn-primary" disabled={pending || !qual || !picks.length}>{pending && <Spinner />} Continue</button>
      </div>
    </form>
  )
}

function PreferencesStep({ summary, pending, onBack, onSave }: { summary: Summary; pending: boolean; onBack: () => void; onSave: (p: unknown) => void }) {
  const p = summary.profile
  const [hours, setHours] = useState(p?.weeklyStudyHours ?? 8)
  const [days, setDays] = useState<number[]>(p?.preferredStudyDays?.length ? p.preferredStudyDays : [1, 2, 3, 4, 5])
  const [conf, setConf] = useState(() => Object.fromEntries(summary.subjects.map(s => [s.id, { confidence: s.confidence ?? 3, needsImprovement: s.needsImprovement }])))
  const submit = (fd: FormData) => onSave({
    preparationLevel: fd.get('preparationLevel'), targetScore: fd.get('targetScore') || null, weeklyStudyHours: hours, preferredStudyDays: days,
    sessionLengthMinutes: Number(fd.get('sessionLengthMinutes')), preferredTime: fd.get('preferredTime'),
    subjectConfidence: Object.entries(conf).map(([subjectId, v]) => ({ subjectId, ...v })),
  })
  return (
    <form action={submit}>
      <h2 className="text-[22px] font-semibold">How do you like to prepare?</h2>
      <div className="card mt-5 p-6">
        <p className="label">Where are you with your preparation?</p>
        <div className="grid gap-2 sm:grid-cols-2">
          {[['just_starting', 'Just starting'], ['some_preparation', 'Some preparation done'], ['well_prepared', 'Well prepared'], ['revising', 'Final revision']].map(([v, l]) => (
            <label key={v} className="flex cursor-pointer items-center gap-3 rounded-xl border border-line px-4 py-3 has-[:checked]:border-blue has-[:checked]:bg-blue-50/60">
              <input type="radio" name="preparationLevel" value={v} defaultChecked={(p?.preparationLevel ?? 'some_preparation') === v} className="accent-blue" />{l}
            </label>
          ))}
        </div>
        <div className="mt-5"><Field label="Overall target score or result (optional)" name="targetScore"><input id="targetScore" name="targetScore" className="input" defaultValue={p?.targetScore ?? ''} placeholder="e.g. 40+ IB points, 95%, SAT 1500" /></Field></div>
        <label className="label" htmlFor="hours">Study time available: <b className="text-ink">{hours} hours a week</b></label>
        <input id="hours" type="range" min={1} max={40} value={hours} onChange={e => setHours(Number(e.target.value))} className="w-full accent-blue" />
        <p className="label mt-5">Preferred study days</p>
        <div className="flex flex-wrap gap-2">
          {DAYS.map((d, i) => (
            <button type="button" key={d} aria-pressed={days.includes(i)} onClick={() => setDays(ds => ds.includes(i) ? ds.filter(x => x !== i) : [...ds, i])}
              className={`h-10 w-14 rounded-xl border text-[14px] font-medium ${days.includes(i) ? 'border-blue bg-blue text-white' : 'border-line bg-white'}`}>{d}</button>
          ))}
        </div>
        <div className="mt-5 grid gap-x-4 sm:grid-cols-2">
          <Field label="Session length" name="sessionLengthMinutes">
            <select id="sessionLengthMinutes" name="sessionLengthMinutes" className="input" defaultValue={String(p?.studyPreferences?.sessionLengthMinutes ?? 45)}>
              <option value="25">25 minutes</option><option value="45">45 minutes</option><option value="60">1 hour</option><option value="90">90 minutes</option>
            </select>
          </Field>
          <Field label="Best time to study" name="preferredTime">
            <select id="preferredTime" name="preferredTime" className="input" defaultValue={p?.studyPreferences?.preferredTime ?? 'evening'}>
              <option value="morning">Morning</option><option value="afternoon">Afternoon</option><option value="evening">Evening</option><option value="night">Night</option><option value="flexible">Flexible</option>
            </select>
          </Field>
        </div>
      </div>
      {summary.subjects.length > 0 && (
        <div className="card mt-4 p-6">
          <p className="label">How confident do you feel in each subject?</p>
          <div className="divide-y divide-line">
            {summary.subjects.map(s => (
              <div key={s.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <span className="font-medium">{s.name}{s.level ? <span className="text-muted"> · {s.level}</span> : null}</span>
                <span className="flex items-center gap-3">
                  <span className="flex gap-1" role="radiogroup" aria-label={`${s.name} confidence`}>
                    {[1, 2, 3, 4, 5].map(n => (
                      <button type="button" key={n} role="radio" aria-checked={conf[s.id]?.confidence === n} onClick={() => setConf(c => ({ ...c, [s.id]: { ...c[s.id], confidence: n } }))}
                        className={`size-8 rounded-lg border text-[13px] font-semibold ${conf[s.id]?.confidence === n ? 'border-blue bg-blue text-white' : 'border-line bg-white'}`}>{n}</button>
                    ))}
                  </span>
                  <label className="flex items-center gap-2 text-[13px] text-muted">
                    <input type="checkbox" className="accent-blue" checked={conf[s.id]?.needsImprovement ?? false} onChange={e => setConf(c => ({ ...c, [s.id]: { ...c[s.id], needsImprovement: e.target.checked } }))} />Needs work
                  </label>
                </span>
              </div>
            ))}
          </div>
          <p className="mt-2 text-[12.5px] text-muted-2">1 = not confident, 5 = very confident.</p>
        </div>
      )}
      <div className="mt-8 flex justify-between">
        <button type="button" className="btn btn-ghost" onClick={onBack} disabled={pending}><ChevronLeft className="size-4" /> Back</button>
        <button className="btn btn-primary" disabled={pending || !days.length}>{pending && <Spinner />} Continue</button>
      </div>
    </form>
  )
}

function ReviewStep({ summary, pending, onEdit, onSubmit }: { summary: Summary; pending: boolean; onEdit: (s: Step) => void; onSubmit: () => void }) {
  const p = summary.profile
  const prep: Record<string, string> = { just_starting: 'Just starting', some_preparation: 'Some preparation done', well_prepared: 'Well prepared', revising: 'Final revision' }
  return (
    <div>
      <h2 className="text-[22px] font-semibold">Check everything before we set up your dashboard</h2>
      <div className="mt-5 space-y-4">
        <Section onEdit={onEdit} title="Board" step="board">
          {summary.boardRequest
            ? <Row k="Requested board" v={<>{summary.boardRequest.boardName} ({summary.boardRequest.country}) <span className="chip ml-2 bg-amber-50 text-[#8a5a00]">pending review</span></>} />
            : <Row k="Board" v={summary.board} />}
        </Section>
        {!summary.boardRequest && (
          <Section onEdit={onEdit} title="Academic profile" step="academic">
            <Row k="Programme" v={summary.qualification} />
            <Row k="Class / grade" v={summary.academicLevel} />
            <Row k="Academic year" v={summary.academicYear} />
            <Row k="Exam session" v={summary.examinationSession} />
            <Row k="Expected exam date" v={p?.expectedExamDate} />
            <Row k="School" v={p?.schoolName} />
            <Row k="Subjects" v={summary.subjects.map(s => `${s.name}${s.level ? ` (${s.level})` : ''}${s.targetGrade ? ` → ${s.targetGrade}` : ''}`).join(', ')} />
          </Section>
        )}
        <Section onEdit={onEdit} title="Preferences" step="preferences">
          <Row k="Preparation" v={p?.preparationLevel ? prep[p.preparationLevel] : null} />
          <Row k="Target" v={p?.targetScore} />
          <Row k="Study time" v={p?.weeklyStudyHours ? `${p.weeklyStudyHours} hours a week` : null} />
          <Row k="Study days" v={p?.preferredStudyDays?.map(d => DAYS[d]).join(', ')} />
        </Section>
      </div>
      <button className="btn btn-primary mt-8 w-full sm:w-auto" onClick={onSubmit} disabled={pending}>{pending && <Spinner />} Finish setup</button>
    </div>
  )
}

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return <div className="grid grid-cols-[160px_1fr] gap-3 py-2.5 text-[15px]"><dt className="text-muted">{k}</dt><dd>{v || <span className="text-muted-2">—</span>}</dd></div>
}

function Section({ title, step, onEdit, children }: { title: string; step: Step; onEdit: (s: Step) => void; children: React.ReactNode }) {
  return (
    <div className="card p-6">
      <div className="mb-2 flex items-center justify-between"><h3 className="text-[17px] font-semibold">{title}</h3><button type="button" className="text-[14px] font-medium text-blue hover:underline" onClick={() => onEdit(step)}>Edit</button></div>
      <dl className="divide-y divide-line">{children}</dl>
    </div>
  )
}
