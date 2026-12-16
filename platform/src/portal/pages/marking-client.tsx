'use client'
import { useState, useTransition } from 'react'
import { CheckCircle2, XCircle } from 'lucide-react'
import { RichText } from '@/components/rich-text'
import { Alert, Spinner } from '@/components/ui'
import { MANUAL_FORMATS, resolveFormat, TYPE_INFO, type QuestionType } from '@/lib/question-types'
import { attemptFeedbackAction, markAction } from '../actions'

type Item = {
  questionId: string; publicId: string; type: string; maxScore: number; title: string; body: string; stimulus: string | null
  markScheme: string | null; workedSolution: string | null; correctAnswer: Record<string, unknown>; answerConfig: Record<string, unknown>
  options: { id: string; label: string; content: string; isCorrect: boolean; matchKey: string | null }[]
  response: null | { id: string; value: Record<string, unknown>; score: number | null; isCorrect: boolean | null; markingStatus: string; feedback: string | null; timeSpentMs: number | null }
}
type Data = { attempt: { id: string; status: string; feedback: string | null; score: string | null; maxScore: string | null }; canMark: boolean; items: Item[] }

function StudentAnswer({ it }: { it: Item }) {
  const v = it.response?.value ?? {}
  const fmt = resolveFormat(it.type as QuestionType, it.answerConfig)
  if (fmt === 'mcq_single' || fmt === 'mcq_multiple') {
    const chosen = new Set([v.optionId, ...((v.optionIds as string[]) ?? [])].filter(Boolean) as string[])
    return (
      <ul className="space-y-1.5">{it.options.map(o => (
        <li key={o.id} className={`flex gap-2 rounded-lg border px-3 py-2 text-[14px] ${o.isCorrect ? 'border-mint bg-mint-50' : chosen.has(o.id) ? 'border-rose bg-rose-50' : 'border-line'}`}>
          <b className="font-display">{o.label}</b><span className="flex-1"><RichText text={o.content} /></span>
          {chosen.has(o.id) && <span className="text-[12px] font-medium">Student’s choice</span>}
        </li>
      ))}</ul>
    )
  }
  if (fmt === 'match_following') {
    const pairs = (v.pairs ?? {}) as Record<string, string>
    const right = (it.answerConfig.right as { key: string; content: string }[]) ?? []
    return <ul className="text-[14px]">{it.options.map(o => <li key={o.id}>{o.label}. {o.content} → {right.find(r => r.key === pairs[o.id])?.content ?? '—'} {pairs[o.id] === o.matchKey ? '✓' : `(correct: ${right.find(r => r.key === o.matchKey)?.content})`}</li>)}</ul>
  }
  const text = typeof v.text === 'string' ? v.text : typeof v.code === 'string' ? v.code : Array.isArray(v.blanks) ? (v.blanks as string[]).join(' | ') : v.value !== undefined ? String(v.value) : ''
  return <div className={`whitespace-pre-wrap rounded-xl bg-paper p-4 text-[15px] ${fmt === 'coding' ? 'font-mono text-[13px]' : ''}`}>{text || <span className="text-muted-2">No answer</span>}</div>
}

function MarkBox({ inst, attemptId, it }: { inst: string; attemptId: string; it: Item }) {
  const [score, setScore] = useState(it.response?.score ?? '')
  const [feedback, setFeedback] = useState(it.response?.feedback ?? '')
  const [res, setRes] = useState<{ ok: boolean; message?: string } | null>(null)
  const [pending, start] = useTransition()
  return (
    <div className="mt-4 rounded-xl border border-line p-4">
      <div className="flex flex-wrap items-end gap-3">
        <label className="text-[13px] text-muted">Score (max {it.maxScore})<input type="number" step={0.25} min={0} max={it.maxScore} className="input mt-1 h-10 w-28" value={score} onChange={e => setScore(e.target.value === '' ? '' : Number(e.target.value))} /></label>
        <label className="min-w-[240px] flex-1 text-[13px] text-muted">Feedback for the student<input className="input mt-1 h-10" value={feedback} onChange={e => setFeedback(e.target.value)} /></label>
        <button className="btn btn-dark btn-sm" disabled={pending || score === ''} onClick={() => start(async () => {
          const r = await markAction(inst, attemptId, it.questionId, Number(score), feedback)
          setRes(r.ok ? { ok: true, message: 'Saved.' } : r)
        })}>{pending && <Spinner />}Save mark</button>
      </div>
      {res && <p className={`mt-2 text-[13px] ${res.ok ? 'text-mint' : 'text-rose'}`}>{res.message}</p>}
    </div>
  )
}

export function MarkingView({ inst, data }: { inst: string; data: Data }) {
  const [overall, setOverall] = useState(data.attempt.feedback ?? '')
  const [saved, setSaved] = useState<string | null>(null)
  const [pending, start] = useTransition()
  const pendingCount = data.items.filter(i => i.response?.markingStatus === 'pending_manual').length
  return (
    <div className="grid gap-6 px-5 py-6 sm:px-8 xl:grid-cols-[1fr_340px]">
      <div className="min-w-0 space-y-5">
        {pendingCount > 0 && <Alert tone="warn">{pendingCount} answer{pendingCount === 1 ? '' : 's'} still need a mark. The student’s total updates as you mark.</Alert>}
        {data.items.map((it, i) => {
          const fmt = resolveFormat(it.type as QuestionType, it.answerConfig)
          const manual = MANUAL_FORMATS.includes(fmt) || it.response?.markingStatus === 'pending_manual'
          return (
            <article key={it.questionId} className="card p-6">
              <header className="mb-3 flex flex-wrap items-center justify-between gap-2 text-[13px] text-muted">
                <span className="font-display text-[15px] font-semibold text-ink">Question {i + 1} · {TYPE_INFO[it.type as QuestionType]?.label}</span>
                <span className="flex items-center gap-2">
                  {it.response?.markingStatus === 'pending_manual' ? <span className="chip bg-amber-50 text-[#8a5a00]">Needs marking</span>
                    : it.response?.isCorrect ? <CheckCircle2 className="size-4 text-mint" aria-label="Correct" /> : it.response ? <XCircle className="size-4 text-rose" aria-label="Not full marks" /> : null}
                  <b className="font-display text-ink">{it.response?.score ?? 0} / {it.maxScore}</b>
                  {it.response?.markingStatus === 'teacher_marked' && <span className="chip bg-blue-50 text-[#1f4fc2]">Teacher marked</span>}
                </span>
              </header>
              {it.stimulus && <div className="mb-3 rounded-xl bg-paper p-4 text-[14px]"><RichText text={it.stimulus} /></div>}
              <RichText text={it.body} className="text-[15.5px]" />
              <p className="label mt-4">Student’s answer</p>
              {it.response ? <StudentAnswer it={it} /> : <p className="text-muted-2">Not answered.</p>}
              {it.markScheme && <details open={manual} className="mt-4 rounded-xl border border-line px-4 py-3"><summary className="cursor-pointer font-display font-semibold">Mark scheme</summary><div className="mt-2 text-[14px]"><RichText text={it.markScheme} /></div></details>}
              {it.workedSolution && <details className="mt-3 rounded-xl border border-line px-4 py-3"><summary className="cursor-pointer font-display font-semibold">Worked solution</summary><div className="mt-2 text-[14px]"><RichText text={it.workedSolution} /></div></details>}
              {data.canMark && it.response && <MarkBox inst={inst} attemptId={data.attempt.id} it={it} />}
            </article>
          )
        })}
      </div>
      {data.canMark && (
        <aside className="card h-fit p-6 xl:sticky xl:top-6">
          <h2 className="text-[17px] font-semibold">Overall feedback</h2>
          <textarea className="textarea mt-3 min-h-[140px]" value={overall} onChange={e => setOverall(e.target.value)} placeholder="Shown to the student with their results." />
          <button className="btn btn-dark btn-sm mt-3" disabled={pending} onClick={() => start(async () => { const r = await attemptFeedbackAction(inst, data.attempt.id, overall); setSaved(r.ok ? 'Saved.' : r.message) })}>{pending && <Spinner />}Save feedback</button>
          {saved && <p className="mt-2 text-[13px] text-muted">{saved}</p>}
          <p className="mt-4 text-[12.5px] text-muted-2">Your marks always override automatic marking. Students see marks and feedback once results are released.</p>
        </aside>
      )}
    </div>
  )
}
