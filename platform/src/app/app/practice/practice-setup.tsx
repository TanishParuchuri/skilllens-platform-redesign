'use client'
import { useMemo, useState, useTransition } from 'react'
import { Alert, Spinner } from '@/components/ui'
import type { ActionResult } from '@/server/errors'
import { startPracticeAction } from '../actions'

type Catalogue = { total: number; units: { id: string; name: string; code: string | null; topics: { id: string; name: string; code: string | null; available: number; attempted: number; accuracy: number | null }[] }[] }

const MODES = [
  { v: 'practice', t: 'Practice', d: 'Instant feedback after each question' },
  { v: 'timed_practice', t: 'Timed', d: 'Beat the clock; feedback at the end' },
  { v: 'test', t: 'Test mode', d: 'Exam conditions; results after you submit' },
] as const
const SOURCES = [
  { v: 'all', t: 'All questions' }, { v: 'unseen', t: 'Not yet attempted' }, { v: 'incorrect', t: 'Got wrong last time' },
  { v: 'bookmarked', t: 'Bookmarked' }, { v: 'revisit', t: 'Marked to revisit' },
] as const
const DIFF = ['Very easy', 'Easy', 'Medium', 'Hard', 'Very hard']

export function PracticeSetup({ subjectId, catalogue, preselect }: { subjectId: string; catalogue: Catalogue; preselect: string | null }) {
  const [topics, setTopics] = useState<string[]>(preselect ? [preselect] : [])
  const [diffs, setDiffs] = useState<number[]>([])
  const [mode, setMode] = useState<(typeof MODES)[number]['v']>('practice')
  const [source, setSource] = useState<(typeof SOURCES)[number]['v']>('all')
  const [count, setCount] = useState(10)
  const [minutes, setMinutes] = useState(15)
  const [err, setErr] = useState<ActionResult | null>(null)
  const [pending, start] = useTransition()
  const selectedAvailable = useMemo(() => catalogue.units.flatMap(u => u.topics).filter(t => !topics.length || topics.includes(t.id)).reduce((a, t) => a + t.available, 0), [catalogue, topics])
  const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter(x => x !== v) : [...list, v])

  const begin = () => start(async () => {
    const r = await startPracticeAction({ subjectId, topicIds: topics, difficulties: diffs, source, mode, count, timeLimitMinutes: mode === 'practice' ? null : minutes })
    if (!r.ok) setErr(r)
  })

  if (!catalogue.total) return <Alert tone="info">Questions for this subject are being written and reviewed. Check back soon — or practise another subject.</Alert>

  return (
    <div className="grid gap-6 xl:grid-cols-[1fr_360px]">
      <section className="card p-6" aria-labelledby="topics-h">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="topics-h" className="text-[19px] font-semibold">Topics</h2>
          <button type="button" className="text-[14px] font-medium text-blue hover:underline" onClick={() => setTopics([])}>{topics.length ? 'Clear selection' : 'All topics selected'}</button>
        </div>
        <div className="mt-4 space-y-5">
          {catalogue.units.map(u => (
            <div key={u.id}>
              <p className="eyebrow mb-2">{u.code ? `${u.code} · ` : ''}{u.name}</p>
              <div className="grid gap-2 sm:grid-cols-2">
                {u.topics.map(t => {
                  const on = topics.includes(t.id)
                  return (
                    <button key={t.id} type="button" disabled={!t.available} aria-pressed={on} onClick={() => setTopics(ts => toggle(ts, t.id))}
                      className={`rounded-xl border px-4 py-3 text-left transition disabled:cursor-not-allowed disabled:opacity-45 ${on ? 'border-blue bg-blue-50/70 ring-4 ring-blue/10' : 'border-line hover:border-ink/30'}`}>
                      <span className="block font-medium">{t.code ? <span className="text-muted">{t.code} </span> : null}{t.name}</span>
                      <span className="mt-1 flex items-center gap-3 text-[12.5px] text-muted">
                        <span>{t.available} question{t.available === 1 ? '' : 's'}</span>
                        {t.accuracy !== null && (
                          <span className="flex items-center gap-1.5" title={`${Math.round(t.accuracy * 100)}% accuracy over ${t.attempted} answers`}>
                            <span className="h-1.5 w-14 rounded-full bg-[#eef0f5]"><span className="block h-1.5 rounded-full bg-blue" style={{ width: `${Math.max(4, t.accuracy * 100)}%` }} /></span>
                            {Math.round(t.accuracy * 100)}%
                          </span>
                        )}
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>
          ))}
        </div>
      </section>

      <aside className="card h-fit p-6 xl:sticky xl:top-6" aria-label="Session settings">
        <h2 className="text-[19px] font-semibold">Session</h2>
        <p className="label mt-5">Mode</p>
        <div className="space-y-2" role="radiogroup">
          {MODES.map(m => (
            <button key={m.v} type="button" role="radio" aria-checked={mode === m.v} onClick={() => setMode(m.v)}
              className={`w-full rounded-xl border px-4 py-2.5 text-left ${mode === m.v ? 'border-blue bg-blue-50/70' : 'border-line'}`}>
              <span className="block font-medium">{m.t}</span><span className="text-[12.5px] text-muted">{m.d}</span>
            </button>
          ))}
        </div>
        <p className="label mt-5">Difficulty</p>
        <div className="flex flex-wrap gap-1.5">
          {DIFF.map((d, i) => (
            <button key={d} type="button" aria-pressed={diffs.includes(i + 1)} onClick={() => setDiffs(ds => toggle(ds, i + 1))}
              className={`chip h-8 border px-3 text-[13px] ${diffs.includes(i + 1) ? 'border-blue bg-blue text-white' : 'border-line bg-white'}`}>{d}</button>
          ))}
        </div>
        <label className="label mt-5" htmlFor="source">Questions from</label>
        <select id="source" className="input" value={source} onChange={e => setSource(e.target.value as never)}>
          {SOURCES.map(x => <option key={x.v} value={x.v}>{x.t}</option>)}
        </select>
        <label className="label mt-5" htmlFor="count">Number of questions: <b className="text-ink">{count}</b></label>
        <input id="count" type="range" min={1} max={40} value={count} onChange={e => setCount(Number(e.target.value))} className="w-full accent-blue" />
        {mode !== 'practice' && (
          <>
            <label className="label mt-4" htmlFor="minutes">Time limit: <b className="text-ink">{minutes} min</b></label>
            <input id="minutes" type="range" min={2} max={180} value={minutes} onChange={e => setMinutes(Number(e.target.value))} className="w-full accent-blue" />
          </>
        )}
        <p className="mt-4 text-[13px] text-muted">{selectedAvailable} question{selectedAvailable === 1 ? '' : 's'} available in your selection{diffs.length || source !== 'all' ? ' before filters' : ''}.</p>
        {err && !err.ok && <div className="mt-4"><Alert tone="error">{err.message}</Alert></div>}
        <button className="btn btn-primary mt-5 w-full" onClick={begin} disabled={pending}>{pending && <Spinner />} Start {mode === 'test' ? 'test' : 'practice'}</button>
      </aside>
    </div>
  )
}
