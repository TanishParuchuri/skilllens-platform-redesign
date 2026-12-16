'use client'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useMemo, useRef, useState, useTransition } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Bookmark, CheckCircle2, ChevronLeft, ChevronRight, Clock, Flag, FlagTriangleRight, Lightbulb, RotateCcw, XCircle } from 'lucide-react'
import { RichText } from '@/components/rich-text'
import { AssetList } from '@/components/media'
import { Alert, Spinner } from '@/components/ui'
import { bookmarkAction, finishAttemptAction, reportAction, submitAnswerAction, toggleFlagAction } from '../../actions'

type View = {
  type: string; format: string; title: string; body: string; stimulus: string | null; assets?: { assetId: string; role: string; alt?: string }[]
  options: { id: string; label: string; content: string }[]
  config: { responseFormat: string; right?: { key: string; content: string }[]; blankCount?: number; unit?: string; language?: string; starterCode?: string }
}
type Solution = { correctOptionIds: string[]; optionFeedback: Record<string, string>; matchKeys: Record<string, string>; correctAnswer: Record<string, unknown>; explanation: string | null; workedSolution: string | null; markScheme: string | null }
type Q = {
  questionId: string; publicId: string; difficulty: number; marks: number; hints: string[]; view: View; bookmarked: boolean; revisit: boolean; flagged?: boolean
  response: null | { value: Record<string, unknown>; isCorrect?: boolean | null; score?: number | null; markingStatus?: string; saved?: boolean; feedback?: string | null }
  solution: Solution | null
}
type Exam = { id: string; title: string; instructions: string | null; resultVisibility: string; released: boolean; dueAt: string | null; negativeMark: number }
type Data = { attempt: { id: string; mode: string; status: string; deadline: number | null; score: number | null; maxScore: number; feedback?: string | null }; assessment?: Exam | null; questions: Q[] }
type Answer = Record<string, unknown>

const DIFF = ['Very easy', 'Easy', 'Medium', 'Hard', 'Very hard']

export function Player({ data }: { data: Data }) {
  const router = useRouter()
  const { attempt } = data
  const closed = attempt.status !== 'in_progress'
  const [qs, setQs] = useState(data.questions)
  // When the server sends fresh data (after submitting), adopt it during render.
  const [seen, setSeen] = useState(data)
  if (seen !== data) { setSeen(data); setQs(data.questions) }
  const firstOpen = Math.max(0, qs.findIndex(q => !q.response))
  const [i, setI] = useState(closed ? 0 : firstOpen)
  const [showSummary, setShowSummary] = useState(closed)
  const q = qs[i]
  const answered = qs.filter(x => x.response).length
  const exam = data.assessment ?? null

  if (showSummary && closed) return <Summary data={{ ...data, questions: qs }} onReview={idx => { setI(idx); setShowSummary(false) }} />

  return (
    <div className="mx-auto max-w-4xl px-5 py-6 sm:px-8">
      {exam && !closed && i === 0 && exam.instructions && <div className="mb-4"><Alert tone="info"><b>{exam.title}.</b> {exam.instructions}</Alert></div>}
      <TopBar attempt={attempt} exam={exam} answered={answered} total={qs.length} flagged={qs.filter(x => x.flagged).length} closed={closed} onFinished={() => { setShowSummary(true); router.refresh() }} />
      <nav className="mt-4 flex flex-wrap gap-1.5" aria-label="Questions">
        {qs.map((x, idx) => {
          const state = x.response?.isCorrect === true ? 'right' : x.response?.isCorrect === false ? 'wrong' : x.response ? 'done' : 'todo'
          return (
            <button key={x.questionId} onClick={() => setI(idx)} aria-current={idx === i ? 'step' : undefined} aria-label={`Question ${idx + 1}${x.response ? ', answered' : ''}${x.flagged ? ', marked for review' : ''}`}
              className={`relative size-9 rounded-lg border text-[13px] font-semibold transition ${idx === i ? 'ring-4 ring-blue/20 border-blue' : 'border-line'} ${state === 'right' ? 'bg-mint-50 text-[#0a7a59]' : state === 'wrong' ? 'bg-rose-50 text-[#a61e1e]' : state === 'done' ? 'bg-blue-50 text-[#1f4fc2]' : 'bg-white'}`}>
              {idx + 1}{x.flagged && <span className="absolute -right-1 -top-1 size-3 rounded-full border-2 border-white bg-amber" aria-hidden />}
            </button>
          )
        })}
      </nav>
      <AnimatePresence mode="wait">
        <motion.div key={q.questionId} initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -16 }} transition={{ duration: 0.25 }}>
          <QuestionCard
            q={q} index={i} attemptId={attempt.id} mode={attempt.mode} closed={closed} exam={Boolean(exam)}
            onUpdate={patch => setQs(list => list.map(x => (x.questionId === q.questionId ? { ...x, ...patch } : x)))}
          />
        </motion.div>
      </AnimatePresence>
      <div className="mt-5 flex items-center justify-between">
        <button className="btn btn-ghost" disabled={i === 0} onClick={() => setI(i - 1)}><ChevronLeft className="size-4" /> Previous</button>
        {i < qs.length - 1
          ? <button className="btn btn-dark" onClick={() => setI(i + 1)}>Next <ChevronRight className="size-4" /></button>
          : closed ? <button className="btn btn-dark" onClick={() => setShowSummary(true)}>Back to results</button> : null}
      </div>
    </div>
  )
}

function TopBar({ attempt, exam, answered, total, flagged, closed, onFinished }: { attempt: Data['attempt']; exam: Exam | null; answered: number; total: number; flagged: number; closed: boolean; onFinished: () => void }) {
  const [confirming, setConfirming] = useState(false)
  const [now, setNow] = useState(() => Date.now())
  const [pending, start] = useTransition()
  const fired = useRef(false)
  useEffect(() => {
    if (!attempt.deadline || closed) return
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [attempt.deadline, closed])
  const left = attempt.deadline ? Math.max(0, Math.round((attempt.deadline - now) / 1000)) : null
  const finish = () => start(async () => { await finishAttemptAction(attempt.id); onFinished() })
  useEffect(() => { if (left === 0 && !closed && !fired.current) { fired.current = true; finish() } })
  const label = { practice: 'Practice', timed_practice: 'Timed practice', test: 'Test', mock: 'Mock exam', daily_challenge: 'Daily challenge' }[attempt.mode] ?? attempt.mode
  return (
    <div className="card flex flex-wrap items-center justify-between gap-3 px-5 py-3">
      <div className="flex items-center gap-4">
        <Link href={exam ? '/app/assessments' : '/app/practice'} className="text-[14px] text-muted hover:text-ink">← {exam && !closed ? 'Leave (progress is saved)' : 'Exit'}</Link>
        <span className="font-display font-semibold">{exam ? exam.title : label}</span>
        <span className="text-[14px] text-muted">{answered}/{total} answered</span>
      </div>
      <div className="flex items-center gap-3">
        {left !== null && !closed && (
          <span className={`inline-flex items-center gap-1.5 font-display text-[15px] font-semibold tabular-nums ${left < 60 ? 'text-rose' : ''}`} role="timer" aria-live={left < 60 ? 'polite' : 'off'}>
            <Clock className="size-4" aria-hidden />{String(Math.floor(left / 60)).padStart(2, '0')}:{String(left % 60).padStart(2, '0')}
          </span>
        )}
        {!closed && <button className="btn btn-primary btn-sm" onClick={() => (attempt.mode === 'practice' ? finish() : setConfirming(true))} disabled={pending}>{pending && <Spinner />}{attempt.mode === 'practice' ? 'Finish session' : 'Submit'}</button>}
        {confirming && (
          <div className="fixed inset-0 z-50 grid place-items-center bg-ink/50 p-4" role="alertdialog" aria-modal="true" aria-labelledby="confirm-h">
            <div className="w-[min(440px,100%)] rounded-2xl bg-white p-6">
              <h2 id="confirm-h" className="text-[20px] font-semibold">Submit {exam ? exam.title : 'this test'}?</h2>
              <ul className="mt-3 space-y-1 text-[15px] text-muted">
                <li><b className="text-ink">{answered}</b> of {total} questions answered</li>
                {total - answered > 0 && <li className="text-rose">{total - answered} unanswered</li>}
                {flagged > 0 && <li className="text-[#8a5a00]">{flagged} marked for review</li>}
              </ul>
              <p className="mt-3 text-[14px] text-muted">You can’t change your answers after submitting.</p>
              <div className="mt-5 flex justify-end gap-2"><button className="btn btn-ghost btn-sm" onClick={() => setConfirming(false)}>Keep working</button><button className="btn btn-primary btn-sm" disabled={pending} onClick={() => { setConfirming(false); finish() }}>{pending && <Spinner />}Submit now</button></div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

function initialAnswer(q: Q): Answer {
  return q.response?.value ?? {}
}

function QuestionCard({ q, index, attemptId, mode, closed, exam, onUpdate }: { q: Q; index: number; attemptId: string; mode: string; closed: boolean; exam: boolean; onUpdate: (p: Partial<Q>) => void }) {
  const [answer, setAnswer] = useState<Answer>(() => initialAnswer(q))
  const [hints, setHints] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [gain, setGain] = useState<{ xp: number; streak: number; achievements: string[] } | null>(null)
  const [pending, start] = useTransition()
  const started = useRef(0)
  useEffect(() => { started.current = Date.now() }, [])
  const locked = closed || (mode === 'practice' && !!q.response)
  const sol = q.solution
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>(q.response ? 'saved' : 'idle')
  const touched = useRef(false)
  // Tests autosave a moment after each change (clearing an answer removes it).
  useEffect(() => {
    if (mode === 'practice' || locked || !touched.current) return
    const t = setTimeout(async () => {
      setSaveState('saving')
      const r = await submitAnswerAction(attemptId, q.questionId, answer, Date.now() - started.current)
      if (!r.ok) { setSaveState('error'); setError(r.message); return }
      setSaveState('saved'); setError(null)
      const cleared = (r.data as { cleared?: boolean } | undefined)?.cleared
      onUpdate({ response: cleared ? null : { value: answer, saved: true } })
    }, 1200)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- autosave on answer changes only
  }, [answer])
  const change = (a: Answer) => { touched.current = true; setSaveState('idle'); setAnswer(a) }
  const flag = () => start(async () => {
    const r = await toggleFlagAction(attemptId, q.questionId)
    if (r.ok) onUpdate({ flagged: (r.data as { flagged: boolean }).flagged })
  })

  const submit = () => start(async () => {
    setError(null)
    const r = await submitAnswerAction(attemptId, q.questionId, answer, Date.now() - started.current)
    if (!r.ok) { setError(r.message); return }
    const d = r.data as { result?: { isCorrect: boolean | null; score: number | null; markingStatus: string }; solution?: Solution; xpGained?: number; streak?: number; achievements?: string[] }
    onUpdate({ response: { value: answer, ...(d.result ? { isCorrect: d.result.isCorrect, score: d.result.score, markingStatus: d.result.markingStatus } : { saved: true }) }, solution: d.solution ?? null })
    if (d.xpGained !== undefined) setGain({ xp: d.xpGained, streak: d.streak ?? 0, achievements: d.achievements ?? [] })
  })
  const toggleMark = (kind: 'bookmark' | 'revisit') => start(async () => {
    const r = await bookmarkAction(q.questionId, kind)
    if (r.ok) onUpdate(kind === 'bookmark' ? { bookmarked: (r.data as { on: boolean }).on } : { revisit: (r.data as { on: boolean }).on })
  })

  return (
    <article className="card mt-4 overflow-hidden" aria-labelledby={`q-${q.questionId}`}>
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-6 py-3.5 text-[13px] text-muted">
        <span id={`q-${q.questionId}`} className="font-display text-[15px] font-semibold text-ink">Question {index + 1}</span>
        <span className="flex flex-wrap items-center gap-3">
          <span>{DIFF[q.difficulty - 1]}</span><span>{q.marks} mark{q.marks === 1 ? '' : 's'}</span><span className="text-muted-2">{q.publicId}</span>
          {exam ? (!closed && <button onClick={flag} aria-pressed={!!q.flagged} className={`inline-flex items-center gap-1 ${q.flagged ? 'font-medium text-[#8a5a00]' : 'hover:text-ink'}`}><FlagTriangleRight className={`size-4 ${q.flagged ? 'fill-amber text-amber' : ''}`} aria-hidden />{q.flagged ? 'Marked for review' : 'Mark for review'}</button>) : <>
          <button onClick={() => toggleMark('bookmark')} aria-pressed={q.bookmarked} className={`inline-flex items-center gap-1 ${q.bookmarked ? 'text-blue' : 'hover:text-ink'}`}><Bookmark className={`size-4 ${q.bookmarked ? 'fill-blue' : ''}`} aria-hidden />{q.bookmarked ? 'Saved' : 'Save'}</button>
          <button onClick={() => toggleMark('revisit')} aria-pressed={q.revisit} className={`inline-flex items-center gap-1 ${q.revisit ? 'text-amber' : 'hover:text-ink'}`}><RotateCcw className="size-4" aria-hidden />{q.revisit ? 'To revisit' : 'Revisit later'}</button></>}
        </span>
      </header>
      <div className="px-6 py-6">
        {q.view.stimulus && <div className="mb-5 rounded-xl bg-paper p-4 text-[15px]"><RichText text={q.view.stimulus} /></div>}
        <RichText text={q.view.body} className="text-[16.5px]" />
        <AssetList assets={q.view.assets} />
        <div className="mt-6"><AnswerInput q={q} answer={answer} setAnswer={mode === 'practice' ? setAnswer : change} locked={locked} solution={sol} /></div>

        {!locked && q.hints.length > 0 && (
          <div className="mt-5">
            {q.hints.slice(0, hints).map((h, k) => <div key={k} className="mb-2 rounded-xl bg-amber-50 px-4 py-2.5 text-[14px]"><b>Hint {k + 1}:</b> <RichText text={h} className="inline" /></div>)}
            {hints < q.hints.length && <button className="inline-flex items-center gap-1.5 text-[14px] font-medium text-[#8a5a00] hover:underline" onClick={() => setHints(hints + 1)}><Lightbulb className="size-4" aria-hidden />Show a hint ({q.hints.length - hints} left)</button>}
          </div>
        )}
        {error && <div className="mt-5"><Alert tone="error">{error}</Alert></div>}
        {!locked && (
          <div className="mt-6 flex items-center gap-3">
            <button className="btn btn-primary" onClick={submit} disabled={pending}>{pending && <Spinner />}{mode === 'practice' ? 'Check answer' : q.response ? 'Update answer' : 'Save answer'}</button>
            {mode !== 'practice' && <span className="text-[14px] text-muted" aria-live="polite">{saveState === 'saving' ? 'Saving…' : saveState === 'saved' ? 'Saved automatically' : saveState === 'error' ? 'Not saved — check your connection' : q.response ? 'Saved' : 'Answers save automatically'}</span>}
          </div>
        )}
        {q.response && sol && <ResultPanel q={q} sol={sol} gain={gain} />}
        {q.response && !sol && mode !== 'practice' && closed && <p className="mt-5 text-muted">{exam ? 'Your answer is saved. Solutions appear when results are released.' : 'Results will appear when marking is complete.'}</p>}
      </div>
      <ReportIssue questionId={q.questionId} />
    </article>
  )
}

function AnswerInput({ q, answer, setAnswer, locked, solution }: { q: Q; answer: Answer; setAnswer: (a: Answer) => void; locked: boolean; solution: Solution | null }) {
  const f = q.view.format
  const optionClass = (id: string, selected: boolean) => {
    const correct = solution?.correctOptionIds.includes(id)
    if (solution && correct) return 'border-mint bg-mint-50'
    if (solution && selected && !correct) return 'border-rose bg-rose-50'
    return selected ? 'border-blue bg-blue-50/70 ring-4 ring-blue/10' : 'border-line hover:border-ink/30'
  }
  if (f === 'mcq_single' || f === 'mcq_multiple') {
    const multi = f === 'mcq_multiple'
    const sel: string[] = multi ? ((answer.optionIds as string[]) ?? []) : answer.optionId ? [answer.optionId as string] : []
    return (
      <div className="space-y-2" role={multi ? 'group' : 'radiogroup'} aria-label="Answer options">
        {multi && <p className="text-[13px] text-muted">Select all that apply.</p>}
        {q.view.options.map(o => {
          const on = sel.includes(o.id)
          return (
            <button key={o.id} type="button" disabled={locked} role={multi ? 'checkbox' : 'radio'} aria-checked={on}
              onClick={() => setAnswer(multi ? { optionIds: on ? sel.filter(x => x !== o.id) : [...sel, o.id] } : { optionId: o.id })}
              className={`flex w-full items-start gap-3 rounded-xl border px-4 py-3 text-left transition disabled:cursor-default ${optionClass(o.id, on)}`}>
              <span className={`mt-0.5 grid size-6 shrink-0 place-items-center rounded-${multi ? 'md' : 'full'} border text-[12px] font-semibold ${on ? 'border-blue bg-blue text-white' : 'border-line bg-white'}`}>{o.label}</span>
              <span className="min-w-0 flex-1"><RichText text={o.content} /></span>
              {solution?.correctOptionIds.includes(o.id) && <CheckCircle2 className="size-5 shrink-0 text-mint" aria-label="Correct answer" />}
            </button>
          )
        })}
      </div>
    )
  }
  if (f === 'true_false') {
    return (
      <div className="flex gap-3" role="radiogroup">
        {[true, false].map(v => {
          const on = answer.value === v
          const isAnswer = solution && solution.correctAnswer.value === v
          return (
            <button key={String(v)} type="button" disabled={locked} role="radio" aria-checked={on} onClick={() => setAnswer({ value: v })}
              className={`h-12 flex-1 rounded-xl border font-display font-semibold ${isAnswer ? 'border-mint bg-mint-50' : solution && on ? 'border-rose bg-rose-50' : on ? 'border-blue bg-blue-50/70 ring-4 ring-blue/10' : 'border-line'}`}>{v ? 'True' : 'False'}</button>
          )
        })}
      </div>
    )
  }
  if (f === 'numerical') {
    return (
      <div className="flex max-w-sm items-center gap-2">
        <input className="input" inputMode="decimal" disabled={locked} value={String(answer.value ?? '')} onChange={e => setAnswer({ value: e.target.value })} aria-label="Your answer" placeholder="Enter a number" />
        {q.view.config.unit && <span className="whitespace-nowrap text-muted">{q.view.config.unit}</span>}
      </div>
    )
  }
  if (f === 'fill_blank') {
    const n = q.view.config.blankCount ?? 1
    const blanks = (answer.blanks as string[]) ?? Array(n).fill('')
    return (
      <div className="grid max-w-lg gap-2">
        {Array.from({ length: n }, (_, k) => (
          <input key={k} className="input" disabled={locked} aria-label={`Blank ${k + 1}`} placeholder={`Blank ${k + 1}`} value={blanks[k] ?? ''}
            onChange={e => { const b = [...blanks]; b[k] = e.target.value; setAnswer({ blanks: b }) }} />
        ))}
      </div>
    )
  }
  if (f === 'match_following') {
    const pairs = (answer.pairs as Record<string, string>) ?? {}
    return (
      <div className="space-y-2">
        {q.view.options.map(o => (
          <div key={o.id} className="grid items-center gap-3 rounded-xl border border-line px-4 py-2.5 sm:grid-cols-[1fr_260px]">
            <RichText text={`**${o.label}.** ${o.content}`} />
            <select className="input" disabled={locked} value={pairs[o.id] ?? ''} onChange={e => setAnswer({ pairs: { ...pairs, [o.id]: e.target.value } })} aria-label={`Match for ${o.label}`}>
              <option value="">Choose…</option>
              {q.view.config.right?.map(r => <option key={r.key} value={r.key}>{r.content}</option>)}
            </select>
          </div>
        ))}
      </div>
    )
  }
  if (f === 'coding') {
    return <textarea className="textarea min-h-[220px] font-mono text-[13.5px]" spellCheck={false} disabled={locked} value={String(answer.code ?? q.view.config.starterCode ?? '')} onChange={e => setAnswer({ code: e.target.value })} aria-label={`Your ${q.view.config.language ?? ''} code`} />
  }
  const long = ['long_answer', 'essay', 'structured', 'speaking'].includes(f)
  return (
    <div>
      <textarea className={`textarea ${long ? 'min-h-[220px]' : 'min-h-[90px]'}`} disabled={locked} value={String(answer.text ?? '')} onChange={e => setAnswer({ text: e.target.value })} aria-label="Your answer" placeholder={long ? 'Write your answer…' : 'Your answer'} />
      {long && <p className="mt-1.5 text-[12.5px] text-muted-2">{String(answer.text ?? '').trim().split(/\s+/).filter(Boolean).length} words · marked by a teacher against the mark scheme</p>}
    </div>
  )
}

function ResultPanel({ q, sol, gain }: { q: Q; sol: Solution; gain: { xp: number; streak: number; achievements: string[] } | null }) {
  const r = q.response!
  const pending = r.markingStatus === 'pending_manual'
  const textAnswer = useMemo(() => {
    const c = sol.correctAnswer
    if (q.view.format === 'numerical') return `${c.value}${c.unit ? ` ${c.unit}` : ''}${c.tolerance ? ` (± ${c.tolerance})` : ''}`
    if (q.view.format === 'fill_blank') return ((c.blanks as { accepted: string[] }[]) ?? []).map((b, k) => `Blank ${k + 1}: ${b.accepted.join(' / ')}`).join('; ')
    if (q.view.format === 'short_answer' && Array.isArray(c.accepted)) return (c.accepted as string[]).join(' / ')
    if (q.view.format === 'match_following') return q.view.options.map(o => `${o.label} → ${q.view.config.right?.find(x => x.key === sol.matchKeys[o.id])?.content ?? '?'}`).join('; ')
    return null
  }, [q, sol])
  return (
    <motion.section initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="mt-6 space-y-4" aria-live="polite">
      {pending ? (
        <Alert tone="info">Answer saved. A teacher marks this question type against the mark scheme — compare your answer with it below.</Alert>
      ) : (
        <div className={`flex flex-wrap items-center gap-3 rounded-xl px-4 py-3 ${r.isCorrect ? 'bg-mint-50 text-[#0a7a59]' : 'bg-rose-50 text-[#a61e1e]'}`}>
          {r.isCorrect ? <CheckCircle2 className="size-5" aria-hidden /> : <XCircle className="size-5" aria-hidden />}
          <b className="font-display">{r.isCorrect ? 'Correct' : 'Not quite'}</b>
          <span>{r.score ?? 0} / {q.marks} mark{q.marks === 1 ? '' : 's'}</span>
          {gain && gain.xp > 0 && <span className="chip ml-auto bg-white text-violet">+{gain.xp} XP</span>}
          {gain?.achievements.map(a => <span key={a} className="chip bg-white text-[#8a5a00]">🏅 {a}</span>)}
        </div>
      )}
      {textAnswer && <p className="text-[15px]"><b>Correct answer:</b> {textAnswer}</p>}
      {sol.explanation && <Block title="Explanation" text={sol.explanation} />}
      {sol.workedSolution && <Block title="Worked solution" text={sol.workedSolution} />}
      {sol.markScheme && <Block title="Mark scheme" text={sol.markScheme} />}
    </motion.section>
  )
}

function Block({ title, text }: { title: string; text: string }) {
  return (
    <details open className="rounded-xl border border-line px-4 py-3">
      <summary className="cursor-pointer font-display font-semibold">{title}</summary>
      <div className="mt-2 text-[15px]"><RichText text={text} /></div>
    </details>
  )
}

function ReportIssue({ questionId }: { questionId: string }) {
  const [open, setOpen] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const [pending, start] = useTransition()
  return (
    <footer className="border-t border-line px-6 py-3 text-[13px]">
      {msg ? <span className="text-mint">{msg}</span> : !open ? (
        <button className="inline-flex items-center gap-1.5 text-muted hover:text-ink" onClick={() => setOpen(true)}><Flag className="size-3.5" aria-hidden />Report an issue with this question</button>
      ) : (
        <form className="flex flex-wrap items-center gap-2" action={fd => start(async () => {
          const r = await reportAction(questionId, String(fd.get('reason')), String(fd.get('details') ?? ''))
          setMsg(r.message ?? null); setOpen(false)
        })}>
          <select name="reason" className="input h-9 w-auto text-[13px]" aria-label="Reason">
            <option value="wrong_answer">The answer looks wrong</option><option value="unclear">The question is unclear</option><option value="typo">Typo</option>
            <option value="rendering">Display problem</option><option value="syllabus">Not in my syllabus</option><option value="other">Other</option>
          </select>
          <input name="details" className="input h-9 min-w-[200px] flex-1 text-[13px]" placeholder="Details (optional)" />
          <button className="btn btn-dark btn-sm" disabled={pending}>Send</button>
          <button type="button" className="text-muted hover:text-ink" onClick={() => setOpen(false)}>Cancel</button>
        </form>
      )}
    </footer>
  )
}

function Summary({ data, onReview }: { data: Data; onReview: (i: number) => void }) {
  const { attempt, questions } = data
  const exam = data.assessment
  if (exam && !exam.released) {
    const when = exam.resultVisibility === 'after_due' ? `after the deadline${exam.dueAt ? ` (${new Date(exam.dueAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })})` : ''}` : exam.resultVisibility === 'manual' ? 'when your teacher releases them' : 'once marking is complete'
    return (
      <div className="mx-auto max-w-2xl px-5 py-14 text-center sm:px-8">
        <CheckCircle2 className="mx-auto size-12 text-mint" aria-hidden />
        <h1 className="mt-4 text-[34px] font-semibold tracking-[-0.03em]">{attempt.status === 'expired' ? 'Time is up — your answers were submitted' : 'Submitted'}</h1>
        <p className="mt-3 text-muted">{exam.title}: {questions.filter(q => q.response).length} of {questions.length} questions answered. You’ll see your score and solutions {when}.</p>
        <div className="mt-8 flex justify-center gap-3"><Link href="/app/assessments" className="btn btn-primary">My assessments</Link><Link href="/app" className="btn btn-ghost">Dashboard</Link></div>
      </div>
    )
  }
  const marked = questions.filter(q => q.response && q.response.markingStatus === 'auto_marked')
  const correct = marked.filter(q => q.response?.isCorrect).length
  const pendingManual = questions.filter(q => q.response?.markingStatus === 'pending_manual').length
  const unanswered = questions.filter(q => !q.response).length
  return (
    <div className="mx-auto max-w-3xl px-5 py-10 sm:px-8">
      <p className="eyebrow">{exam ? exam.title : attempt.status === 'expired' ? 'Time is up' : 'Session complete'}</p>
      <h1 className="mt-2 text-[38px] font-semibold tracking-[-0.03em]">{attempt.score ?? 0} / {attempt.maxScore} marks</h1>
      {attempt.feedback && <div className="mt-5"><Alert tone="info"><b>Teacher’s feedback:</b> {attempt.feedback}</Alert></div>}
      <div className="mt-6 grid gap-3 sm:grid-cols-3">
        <div className="card p-4"><p className="text-[13px] text-muted">Correct</p><p className="kpi mt-1">{correct}/{marked.length || 0}</p></div>
        <div className="card p-4"><p className="text-[13px] text-muted">Awaiting teacher marking</p><p className="kpi mt-1">{pendingManual}</p></div>
        <div className="card p-4"><p className="text-[13px] text-muted">Unanswered</p><p className="kpi mt-1">{unanswered}</p></div>
      </div>
      <ul className="card mt-6 divide-y divide-line">
        {questions.map((q, i) => (
          <li key={q.questionId} className="flex items-center justify-between gap-3 px-5 py-3">
            <span className="flex min-w-0 items-center gap-3">
              {q.response?.isCorrect === true ? <CheckCircle2 className="size-5 shrink-0 text-mint" aria-label="Correct" /> : q.response?.isCorrect === false ? <XCircle className="size-5 shrink-0 text-rose" aria-label="Incorrect" /> : <span className="size-5 shrink-0 rounded-full border-2 border-line" aria-label={q.response ? 'Awaiting marking' : 'Unanswered'} />}
              <span className="truncate">{i + 1}. {q.view.title}</span>
            </span>
            <button className="shrink-0 text-[14px] font-medium text-blue hover:underline" onClick={() => onReview(i)}>Review</button>
          </li>
        ))}
      </ul>
      <div className="mt-8 flex flex-wrap gap-3">
        {exam ? <Link href="/app/assessments" className="btn btn-primary">My assessments</Link> : <Link href="/app/practice" className="btn btn-primary">New practice set</Link>}
        <Link href="/app" className="btn btn-ghost">Dashboard</Link>
      </div>
    </div>
  )
}
