'use client'
import Link from 'next/link'
import { useEffect, useMemo, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Eye, History, Plus, Trash2 } from 'lucide-react'
import { RichText } from '@/components/rich-text'
import { AssetList, type Asset } from '@/components/media'
import { Alert, Spinner, StatusChip } from '@/components/ui'
import { MANUAL_FORMATS, QUESTION_TYPES, RESPONSE_FORMATS, TYPE_INFO, resolveFormat, validateAnswerDefinition, type QuestionType } from '@/lib/question-types'
import type { ActionResult } from '@/server/errors'
import { createQuestionAction, saveQuestionAction, subjectTreeAction, transitionAction, uploadMediaAction } from '../actions'

type Option = { label: string; content: string; isCorrect: boolean; matchKey?: string | null; feedback?: string | null }
type Content = {
  title: string; body: string; stimulus: string; options: Option[]; correctAnswer: Record<string, unknown>; answerConfig: Record<string, unknown>
  markScheme: string; workedSolution: string; explanation: string; hints: string[]; changeNote: string
  assets: Asset[]
}
type Classification = {
  subjectId: string; courseLevelId: string; unitId: string; topicId: string; subtopicId: string
  difficulty: number; marks: number; estimatedSeconds: number; source: string; licenseStatus: string; tags: string[]
}
type Tree = { levels: { id: string; name: string }[]; units: { id: string; name: string; topics: { id: string; name: string; subtopics: { id: string; name: string }[] }[] }[] }

export type EditorProps = {
  mode: 'create' | 'edit'
  questionId?: string
  banks: { id: string; name: string; subjectId: string | null; institutionId: string | null }[]
  subjects: { id: string; label: string }[]
  initial: { type: QuestionType; bankId: string; classification: Classification; content: Content }
  status?: string
  publicId?: string
  publishedVersionNo?: number | null
  viewingVersion?: number
  latestVersion?: number
  versions?: { versionNo: number; changeNote: string | null; createdAt: string; createdBy: string | null }[]
  history?: { fromStatus: string | null; toStatus: string; note: string | null; createdAt: string; actor: string | null }[]
  transitions?: string[]
  notice?: string | null
  storageEnabled?: boolean
  /** Where links in the editor point: /admin, /school or /teach. */
  base?: string
}

const LETTERS = 'ABCDEFGHIJKL'
const ASSERTION_OPTIONS: Option[] = [
  { label: 'A', content: 'Both Assertion (A) and Reason (R) are true, and R is the correct explanation of A.', isCorrect: false },
  { label: 'B', content: 'Both A and R are true, but R is not the correct explanation of A.', isCorrect: false },
  { label: 'C', content: 'A is true, but R is false.', isCorrect: false },
  { label: 'D', content: 'A is false, but R is true.', isCorrect: false },
]
const TRANSITION_LABEL: Record<string, string> = { in_review: 'Submit for review', approved: 'Approve', published: 'Publish', archived: 'Archive', draft: 'Return to draft' }

export function QuestionEditor(p: EditorProps) {
  const router = useRouter()
  const readOnly = p.mode === 'edit' && p.viewingVersion !== p.latestVersion
  const [type, setType] = useState<QuestionType>(p.initial.type)
  const [bankId, setBankId] = useState(p.initial.bankId)
  const [cls, setCls] = useState<Classification>(() => ({
    ...p.initial.classification,
    subjectId: p.initial.classification.subjectId || p.banks.find(b => b.id === p.initial.bankId)?.subjectId || '',
  }))
  const [c, setC] = useState<Content>(p.initial.content)
  const [loadedTree, setTree] = useState<{ subjectId: string; tree: Tree } | null>(null)
  const [result, setResult] = useState<ActionResult | null>(null)
  const [tab, setTab] = useState<'edit' | 'preview'>('edit')
  const [pending, start] = useTransition()
  const format = resolveFormat(type, c.answerConfig)
  const usesOptions = ['mcq_single', 'mcq_multiple'].includes(format)

  useEffect(() => {
    let live = true
    if (cls.subjectId) subjectTreeAction(cls.subjectId).then(t => { if (live) setTree({ subjectId: cls.subjectId, tree: t }) })
    return () => { live = false }
  }, [cls.subjectId])
  const tree = loadedTree && loadedTree.subjectId === cls.subjectId ? loadedTree.tree : null

  const unit = tree?.units.find(u => u.id === cls.unitId)
  const topic = unit?.topics.find(t => t.id === cls.topicId)
  const set = (patch: Partial<Content>) => setC(x => ({ ...x, ...patch }))
  const setCA = (patch: Record<string, unknown>) => set({ correctAnswer: { ...c.correctAnswer, ...patch } })
  const setCfg = (patch: Record<string, unknown>) => set({ answerConfig: { ...c.answerConfig, ...patch } })
  const problems = useMemo(() => validateAnswerDefinition({ type, options: c.options, correctAnswer: c.correctAnswer, answerConfig: c.answerConfig, markScheme: c.markScheme, stimulus: c.stimulus, assets: c.assets }, true), [type, c])

  const payload = () => ({
    classification: {
      ...cls, subjectId: cls.subjectId || null, courseLevelId: cls.courseLevelId || null, unitId: cls.unitId || null, topicId: cls.topicId || null, subtopicId: cls.subtopicId || null,
      source: cls.source || null,
    },
    content: {
      ...c, stimulus: c.stimulus || null, markScheme: c.markScheme || null, workedSolution: c.workedSolution || null, explanation: c.explanation || null,
      hints: c.hints.filter(h => h.trim()), changeNote: c.changeNote || null,
      options: usesOptions || format === 'match_following' ? c.options.map((o, i) => ({ ...o, label: LETTERS[i] })) : [],
    },
  })
  const save = () => start(async () => {
    const r = p.mode === 'create' ? await createQuestionAction({ bankId, type, ...payload() }, p.base ?? '/admin') : await saveQuestionAction(p.questionId!, payload())
    setResult(r)
    if (r.ok) { set({ changeNote: '' }); router.refresh() }
  })
  const transition = (to: string) => start(async () => {
    const note = to === 'draft' && p.status === 'in_review' ? prompt('What should the author change?') ?? undefined : undefined
    const r = await transitionAction(p.questionId!, to, note)
    setResult(r.ok ? { ok: true, message: `Moved to ${to.replace('_', ' ')}.` } : r)
    router.refresh()
  })

  const options = (
    <div className="space-y-2">
      {c.options.map((o, i) => (
        <div key={i} className="flex items-start gap-2 rounded-xl border border-line p-3">
          <span className="mt-2.5 w-5 font-display font-semibold">{LETTERS[i]}</span>
          <div className="flex-1 space-y-2">
            <textarea className="textarea min-h-[44px] py-2" rows={1} value={o.content} disabled={readOnly} aria-label={`Option ${LETTERS[i]}`}
              onChange={e => set({ options: c.options.map((x, k) => (k === i ? { ...x, content: e.target.value } : x)) })} />
            {format !== 'match_following' && <input className="input h-9 text-[13px]" placeholder="Feedback if chosen (optional)" value={o.feedback ?? ''} disabled={readOnly} onChange={e => set({ options: c.options.map((x, k) => (k === i ? { ...x, feedback: e.target.value } : x)) })} />}
            {format === 'match_following' && (
              <select className="input h-9 text-[13px]" value={o.matchKey ?? ''} disabled={readOnly} aria-label={`Match for ${LETTERS[i]}`} onChange={e => set({ options: c.options.map((x, k) => (k === i ? { ...x, matchKey: e.target.value } : x)) })}>
                <option value="">Matches…</option>{((c.answerConfig.right as { key: string; content: string }[]) ?? []).map(r => <option key={r.key} value={r.key}>{r.key}. {r.content}</option>)}
              </select>
            )}
          </div>
          {usesOptions && (
            <label className="mt-2 flex items-center gap-1.5 text-[13px]">
              <input type={format === 'mcq_single' ? 'radio' : 'checkbox'} name="correct" checked={o.isCorrect} disabled={readOnly} className="accent-mint"
                onChange={() => set({ options: c.options.map((x, k) => (format === 'mcq_single' ? { ...x, isCorrect: k === i } : k === i ? { ...x, isCorrect: !x.isCorrect } : x)) })} />Correct
            </label>
          )}
          {!readOnly && <button type="button" aria-label={`Remove option ${LETTERS[i]}`} className="mt-2 text-muted-2 hover:text-rose" onClick={() => set({ options: c.options.filter((_, k) => k !== i) })}><Trash2 className="size-4" /></button>}
        </div>
      ))}
      {!readOnly && c.options.length < 12 && <button type="button" className="inline-flex items-center gap-1 text-[14px] font-medium text-blue" onClick={() => set({ options: [...c.options, { label: LETTERS[c.options.length], content: '', isCorrect: false }] })}><Plus className="size-4" />Add {format === 'match_following' ? 'left-hand item' : 'option'}</button>}
      {type === 'assertion_reason' && !readOnly && <button type="button" className="ml-4 text-[14px] text-muted hover:text-ink" onClick={() => set({ options: ASSERTION_OPTIONS })}>Use standard A–D assertion options</button>}
    </div>
  )

  return (
    <div className="grid gap-6 px-5 py-6 sm:px-8 xl:grid-cols-[1fr_340px]">
      <div className="min-w-0 space-y-5">
        {p.notice && <Alert tone="warn">{p.notice}</Alert>}
        {readOnly && <Alert tone="info">You are viewing version {p.viewingVersion}, which is read-only. <Link className="font-medium underline" href={`${p.base ?? '/admin'}/questions/${p.questionId}`}>Go to the latest version</Link>.</Alert>}
        {result && <Alert tone={result.ok ? 'success' : 'error'}>{result.message}{!result.ok && result.fieldErrors?.content && result.fieldErrors.content.length > 1 ? ` ${result.fieldErrors.content.slice(1).join(' ')}` : ''}</Alert>}
        <div className="flex gap-1 rounded-full border border-line bg-white p-1 text-[14px] w-fit" role="tablist">
          {(['edit', 'preview'] as const).map(t => <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={`rounded-full px-4 py-1.5 ${tab === t ? 'bg-ink text-white' : 'text-muted'}`}>{t === 'edit' ? 'Edit' : <span className="inline-flex items-center gap-1.5"><Eye className="size-4" />Student preview</span>}</button>)}
        </div>

        {tab === 'preview' ? (
          <div className="card p-6">
            <p className="eyebrow mb-3">{TYPE_INFO[type].label} · {cls.marks} mark{cls.marks === 1 ? '' : 's'}</p>
            {c.stimulus && <div className="mb-4 rounded-xl bg-paper p-4"><RichText text={c.stimulus} /></div>}
            <RichText text={c.body} className="text-[16.5px]" />
            <AssetList assets={c.assets} />
            {usesOptions && <ul className="mt-5 space-y-2">{c.options.map((o, i) => <li key={i} className={`flex gap-3 rounded-xl border px-4 py-3 ${o.isCorrect ? 'border-mint bg-mint-50' : 'border-line'}`}><b className="font-display">{LETTERS[i]}</b><RichText text={o.content} /></li>)}</ul>}
            {c.explanation && <div className="mt-6 border-t border-line pt-4"><p className="font-display font-semibold">Explanation</p><RichText text={c.explanation} /></div>}
            {c.workedSolution && <div className="mt-4"><p className="font-display font-semibold">Worked solution</p><RichText text={c.workedSolution} /></div>}
            {c.markScheme && <div className="mt-4"><p className="font-display font-semibold">Mark scheme</p><RichText text={c.markScheme} /></div>}
          </div>
        ) : (
          <fieldset disabled={readOnly} className="space-y-5">
            <section className="card p-6">
              <div className="grid gap-4 sm:grid-cols-2">
                <div><label className="label" htmlFor="bank">Module</label>
                  <select id="bank" className="input" value={bankId} onChange={e => { const id = e.target.value; setBankId(id); const sub = p.banks.find(b => b.id === id)?.subjectId; if (sub && !cls.subjectId) setCls(x => ({ ...x, subjectId: sub })) }} disabled={p.mode === 'edit'}>{p.banks.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}</select></div>
                <div><label className="label" htmlFor="type">Question type</label>
                  <select id="type" className="input" value={type} disabled={p.mode === 'edit'} onChange={e => { const t = e.target.value as QuestionType; setType(t); if (t === 'assertion_reason' && !c.options.length) set({ options: ASSERTION_OPTIONS }); if (['mcq_single', 'mcq_multiple'].includes(t) && !c.options.length) set({ options: ['A', 'B', 'C', 'D'].map(l => ({ label: l, content: '', isCorrect: false })) }) }}>
                    {QUESTION_TYPES.map(t => <option key={t} value={t}>{TYPE_INFO[t].label}</option>)}
                  </select></div>
              </div>
              <label className="label mt-4" htmlFor="title">Title (internal, shown in lists)</label>
              <input id="title" className="input" value={c.title} onChange={e => set({ title: e.target.value })} />
              {(['case_study', 'passage_based', 'listening'].includes(type) || c.stimulus) && (
                <><label className="label mt-4" htmlFor="stimulus">{type === 'case_study' ? 'Case study' : 'Passage / stimulus'}</label>
                  <textarea id="stimulus" className="textarea min-h-[140px]" value={c.stimulus} onChange={e => set({ stimulus: e.target.value })} /></>
              )}
              <label className="label mt-4" htmlFor="body">Question</label>
              <textarea id="body" className="textarea min-h-[140px] font-mono text-[14px]" value={c.body} onChange={e => set({ body: e.target.value })} />
              <p className="mt-1.5 text-[12.5px] text-muted-2">Markdown: **bold**, *italic*, lists. Maths: $x^2$ inline, $$\int_0^1 x\,dx$$ display. Chemistry: $\ce&#123;H2SO4&#125;$.</p>
              {c.body && <div className="mt-3 rounded-xl border border-dashed border-line p-4"><RichText text={c.body} /></div>}
              <MediaPicker enabled={!!p.storageEnabled} institutionId={p.banks.find(b => b.id === bankId)?.institutionId ?? null} assets={c.assets} onChange={assets => set({ assets })} />
            </section>

            <section className="card p-6">
              <h2 className="text-[17px] font-semibold">Answer</h2>
              {TYPE_INFO[type].format === 'from_config' && (
                <div className="mt-3"><label className="label" htmlFor="rf">How is it answered?</label>
                  <select id="rf" className="input" value={String(c.answerConfig.responseFormat ?? '')} onChange={e => setCfg({ responseFormat: e.target.value })}>
                    <option value="">Choose…</option>{RESPONSE_FORMATS.map(f => <option key={f} value={f}>{TYPE_INFO[f as QuestionType]?.label ?? f}</option>)}
                  </select></div>
              )}
              <div className="mt-4">
                {usesOptions && options}
                {format === 'true_false' && (
                  <div className="flex gap-3">{[true, false].map(v => <label key={String(v)} className="flex items-center gap-2 rounded-xl border border-line px-4 py-2.5"><input type="radio" name="tf" checked={c.correctAnswer.value === v} onChange={() => setCA({ value: v })} className="accent-mint" />{v ? 'True' : 'False'}</label>)}</div>
                )}
                {format === 'numerical' && (
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div><label className="label" htmlFor="nv">Correct value</label><input id="nv" className="input" inputMode="decimal" value={String(c.correctAnswer.value ?? '')} onChange={e => setCA({ value: e.target.value === '' ? undefined : Number(e.target.value) })} /></div>
                    <div><label className="label" htmlFor="nt">Tolerance (±)</label><input id="nt" className="input" inputMode="decimal" value={String(c.correctAnswer.tolerance ?? '')} onChange={e => setCA({ tolerance: e.target.value === '' ? undefined : Number(e.target.value) })} /></div>
                    <div><label className="label" htmlFor="nu">Unit (optional)</label><input id="nu" className="input" value={String(c.correctAnswer.unit ?? '')} onChange={e => setCA({ unit: e.target.value || undefined })} /></div>
                  </div>
                )}
                {format === 'fill_blank' && (
                  <div className="space-y-2">
                    {(((c.correctAnswer.blanks as { accepted: string[] }[]) ?? [{ accepted: [] }])).map((b, i, all) => (
                      <div key={i} className="flex items-center gap-2"><span className="w-20 text-[13px] text-muted">Blank {i + 1}</span>
                        <input className="input" placeholder="Accepted answers, separated by |" value={b.accepted.join('|')} onChange={e => setCA({ blanks: all.map((x, k) => (k === i ? { accepted: e.target.value.split('|').map(s => s.trim()).filter(Boolean) } : x)) })} /></div>
                    ))}
                    <button type="button" className="text-[14px] font-medium text-blue" onClick={() => setCA({ blanks: [...((c.correctAnswer.blanks as { accepted: string[] }[]) ?? []), { accepted: [] }] })}>+ Add blank</button>
                    <label className="ml-4 text-[13px]"><input type="checkbox" className="mr-1.5 accent-blue" checked={c.answerConfig.caseSensitive === true} onChange={e => setCfg({ caseSensitive: e.target.checked })} />Case sensitive</label>
                  </div>
                )}
                {format === 'short_answer' && (
                  <div><label className="label" htmlFor="sa">Accepted answers (optional, separated by |)</label>
                    <input id="sa" className="input" value={((c.correctAnswer.accepted as string[]) ?? []).join('|')} onChange={e => setCA({ accepted: e.target.value ? e.target.value.split('|').map(s => s.trim()).filter(Boolean) : undefined })} />
                    <p className="mt-1.5 text-[12.5px] text-muted-2">Exact matches are marked automatically; anything else goes to a teacher.</p></div>
                )}
                {format === 'match_following' && (
                  <div className="grid gap-5 lg:grid-cols-2">
                    <div><p className="label">Left-hand items</p>{options}</div>
                    <div><p className="label">Right-hand items</p>
                      {(((c.answerConfig.right as { key: string; content: string }[]) ?? [])).map((r, i, all) => (
                        <div key={i} className="mb-2 flex items-center gap-2"><span className="w-6 font-display font-semibold">{r.key}</span>
                          <input className="input" value={r.content} onChange={e => setCfg({ right: all.map((x, k) => (k === i ? { ...x, content: e.target.value } : x)) })} /></div>
                      ))}
                      <button type="button" className="text-[14px] font-medium text-blue" onClick={() => { const all = (c.answerConfig.right as { key: string; content: string }[]) ?? []; setCfg({ right: [...all, { key: String(all.length + 1), content: '' }] }) }}>+ Add right-hand item</button>
                    </div>
                  </div>
                )}
                {format === 'coding' && (
                  <div className="space-y-3">
                    <div><label className="label" htmlFor="lang">Language</label><select id="lang" className="input" value={String(c.answerConfig.language ?? '')} onChange={e => setCfg({ language: e.target.value })}><option value="">Choose…</option>{['python', 'javascript', 'java', 'c', 'cpp', 'sql'].map(l => <option key={l}>{l}</option>)}</select></div>
                    <div><label className="label" htmlFor="starter">Starter code</label><textarea id="starter" className="textarea font-mono text-[13px]" rows={5} value={String(c.answerConfig.starterCode ?? '')} onChange={e => setCfg({ starterCode: e.target.value })} /></div>
                    <div><label className="label" htmlFor="tests">Test cases (JSON)</label><textarea id="tests" className="textarea font-mono text-[13px]" rows={5} defaultValue={JSON.stringify(c.answerConfig.testCases ?? [{ input: '', expectedOutput: '', hidden: false }], null, 2)} onBlur={e => { try { setCfg({ testCases: JSON.parse(e.target.value) }) } catch { /* keep last valid */ } }} /></div>
                    <p className="text-[12.5px] text-muted-2">Submissions are stored and marked by a teacher until the sandboxed code runner is connected.</p>
                  </div>
                )}
                {MANUAL_FORMATS.includes(format) && format !== 'coding' && <p className="text-[14px] text-muted">A teacher marks this type against the mark scheme below. AI marking, when enabled, is shown only as a suggestion.</p>}
                {['mcq_multiple', 'fill_blank', 'match_following'].includes(format) && (
                  <label className="mt-3 block text-[13px]"><input type="checkbox" className="mr-1.5 accent-blue" checked={c.answerConfig.partialCredit === true} onChange={e => setCfg({ partialCredit: e.target.checked })} />Award partial credit</label>
                )}
              </div>
            </section>

            <section className="card space-y-4 p-6">
              <h2 className="text-[17px] font-semibold">Solutions and support</h2>
              {[['markScheme', 'Mark scheme'], ['workedSolution', 'Worked solution'], ['explanation', 'Explanation (why the answer is right; why the distractors are wrong)']].map(([k, l]) => (
                <div key={k}><label className="label" htmlFor={k}>{l}</label><textarea id={k} className="textarea min-h-[90px] font-mono text-[14px]" value={c[k as 'markScheme']} onChange={e => set({ [k]: e.target.value } as Partial<Content>)} /></div>
              ))}
              <div><p className="label">Hints (shown one at a time, before answering)</p>
                {c.hints.map((h, i) => <div key={i} className="mb-2 flex gap-2"><input className="input" value={h} onChange={e => set({ hints: c.hints.map((x, k) => (k === i ? e.target.value : x)) })} aria-label={`Hint ${i + 1}`} /><button type="button" aria-label="Remove hint" onClick={() => set({ hints: c.hints.filter((_, k) => k !== i) })} className="text-muted-2 hover:text-rose"><Trash2 className="size-4" /></button></div>)}
                {c.hints.length < 5 && <button type="button" className="text-[14px] font-medium text-blue" onClick={() => set({ hints: [...c.hints, ''] })}>+ Add hint</button>}
              </div>
            </section>
          </fieldset>
        )}
      </div>

      <aside className="space-y-5 xl:sticky xl:top-6 xl:h-fit">
        <section className="card p-5">
          {p.mode === 'edit' && <div className="mb-3 flex items-center justify-between"><span className="font-display font-semibold">{p.publicId}</span><StatusChip status={p.status!} /></div>}
          {p.mode === 'edit' && <p className="mb-3 text-[13px] text-muted">Editing v{p.latestVersion}{p.publishedVersionNo ? ` · v${p.publishedVersionNo} is live for students` : ' · not live'}</p>}
          {!readOnly && <>
            {p.mode === 'edit' && <><label className="label" htmlFor="note">Change note</label><input id="note" className="input mb-3" placeholder="What changed? (recorded in history)" value={c.changeNote} onChange={e => set({ changeNote: e.target.value })} /></>}
            <button className="btn btn-primary w-full" onClick={save} disabled={pending}>{pending && <Spinner />}{p.mode === 'create' ? 'Create draft' : 'Save as new version'}</button>
            {p.mode === 'edit' && p.status !== 'draft' && <p className="mt-2 text-[12.5px] text-muted-2">Saving creates a new draft version that needs review again. The live version stays live until the new one is published.</p>}
          </>}
          {p.mode === 'edit' && !readOnly && (p.transitions?.length ?? 0) > 0 && (
            <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-4">
              {p.transitions!.map(t => <button key={t} className={`btn btn-sm ${t === 'published' || t === 'approved' ? 'btn-dark' : 'btn-ghost'}`} onClick={() => transition(t)} disabled={pending}>{TRANSITION_LABEL[t] ?? t}</button>)}
            </div>
          )}
          {problems.length > 0 && <ul className="mt-4 space-y-1 text-[12.5px] text-[#8a5a00]">{problems.map(x => <li key={x}>• {x}</li>)}</ul>}
        </section>
        <section className="card p-5">
          <h2 className="mb-3 font-display font-semibold">Classification</h2>
          <fieldset disabled={readOnly} className="space-y-3 text-[14px]">
            <select className="input" aria-label="Subject" value={cls.subjectId} onChange={e => setCls(x => ({ ...x, subjectId: e.target.value, unitId: '', topicId: '', subtopicId: '', courseLevelId: '' }))}><option value="">Subject…</option>{p.subjects.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}</select>
            {tree?.levels.length ? <select className="input" aria-label="Course level" value={cls.courseLevelId} onChange={e => setCls(x => ({ ...x, courseLevelId: e.target.value }))}><option value="">All levels</option>{tree.levels.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}</select> : null}
            <select className="input" aria-label="Unit" value={cls.unitId} onChange={e => setCls(x => ({ ...x, unitId: e.target.value, topicId: '', subtopicId: '' }))}><option value="">Unit…</option>{tree?.units.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}</select>
            <select className="input" aria-label="Topic" value={cls.topicId} onChange={e => setCls(x => ({ ...x, topicId: e.target.value, subtopicId: '' }))}><option value="">Topic…</option>{unit?.topics.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
            {topic?.subtopics.length ? <select className="input" aria-label="Subtopic" value={cls.subtopicId} onChange={e => setCls(x => ({ ...x, subtopicId: e.target.value }))}><option value="">Subtopic…</option>{topic.subtopics.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select> : null}
            <div className="grid grid-cols-3 gap-2">
              <label className="text-[12px] text-muted">Difficulty<select className="input mt-1" value={cls.difficulty} onChange={e => setCls(x => ({ ...x, difficulty: Number(e.target.value) }))}>{[1, 2, 3, 4, 5].map(d => <option key={d}>{d}</option>)}</select></label>
              <label className="text-[12px] text-muted">Marks<input className="input mt-1" type="number" min={0} step={0.5} value={cls.marks} onChange={e => setCls(x => ({ ...x, marks: Number(e.target.value) }))} /></label>
              <label className="text-[12px] text-muted">Seconds<input className="input mt-1" type="number" min={5} value={cls.estimatedSeconds} onChange={e => setCls(x => ({ ...x, estimatedSeconds: Number(e.target.value) }))} /></label>
            </div>
            <input className="input" aria-label="Source" placeholder="Source (e.g. SkillLens original)" value={cls.source} onChange={e => setCls(x => ({ ...x, source: e.target.value }))} />
            <select className="input" aria-label="Licensing" value={cls.licenseStatus} onChange={e => setCls(x => ({ ...x, licenseStatus: e.target.value }))}>
              <option value="original">Original</option><option value="licensed">Licensed</option><option value="public_domain">Public domain</option><option value="institution_owned">Institution owned</option><option value="pending_review">Licence pending review</option>
            </select>
            <input className="input" aria-label="Tags" placeholder="Tags, separated by commas" value={cls.tags.join(', ')} onChange={e => setCls(x => ({ ...x, tags: e.target.value.split(',').map(t => t.trim()).filter(Boolean) }))} />
          </fieldset>
        </section>
        {p.versions && p.versions.length > 0 && (
          <section className="card p-5">
            <h2 className="mb-2 flex items-center gap-2 font-display font-semibold"><History className="size-4" />Versions</h2>
            <ul className="space-y-1.5 text-[13px]">
              {p.versions.map(v => (
                <li key={v.versionNo}><Link href={`${p.base ?? '/admin'}/questions/${p.questionId}?v=${v.versionNo}`} className={`hover:text-blue ${v.versionNo === p.viewingVersion ? 'font-semibold' : ''}`}>v{v.versionNo}</Link>
                  <span className="text-muted"> · {new Date(v.createdAt).toLocaleDateString('en-IN')} · {v.createdBy ?? '—'}{v.versionNo === p.publishedVersionNo ? ' · live' : ''}</span>
                  {v.changeNote && <span className="block text-muted-2">{v.changeNote}</span>}</li>
              ))}
            </ul>
          </section>
        )}
        {p.history && p.history.length > 0 && (
          <section className="card p-5">
            <h2 className="mb-2 font-display font-semibold">Workflow history</h2>
            <ul className="space-y-1.5 text-[13px]">{p.history.map((h, i) => <li key={i}><StatusChip status={h.toStatus} /> <span className="text-muted">{h.actor ?? '—'} · {new Date(h.createdAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</span>{h.note && <span className="block text-muted-2">{h.note}</span>}</li>)}</ul>
          </section>
        )}
      </aside>
    </div>
  )
}

function MediaPicker({ enabled, institutionId, assets, onChange }: { enabled: boolean; institutionId: string | null; assets: Asset[]; onChange: (a: Asset[]) => void }) {
  const [pending, start] = useTransition()
  const [error, setError] = useState<string | null>(null)
  if (!enabled) {
    return <p className="mt-4 text-[13px] text-muted-2">Images, diagrams and audio can be attached once file storage is configured on the server.</p>
  }
  return (
    <div className="mt-4 rounded-xl border border-dashed border-line p-4">
      <p className="label">Images, diagrams, audio and PDFs</p>
      {assets.length > 0 && (
        <ul className="mb-3 space-y-3">
          {assets.map((a, i) => (
            <li key={a.assetId} className="flex flex-wrap items-start gap-3">
              <div className="w-40"><AssetList assets={[a]} /></div>
              <div className="grid flex-1 gap-2 sm:grid-cols-[140px_1fr]">
                <select className="input h-9 text-[13px]" aria-label="Role" value={a.role} onChange={e => onChange(assets.map((x, k) => (k === i ? { ...x, role: e.target.value } : x)))}>
                  {['image', 'diagram', 'graph', 'audio', 'pdf'].map(r => <option key={r}>{r}</option>)}
                </select>
                <input className="input h-9 text-[13px]" placeholder="Alt text (describe the figure for screen readers)" value={a.alt ?? ''} onChange={e => onChange(assets.map((x, k) => (k === i ? { ...x, alt: e.target.value } : x)))} />
              </div>
              <button type="button" aria-label="Remove file" className="mt-2 text-muted-2 hover:text-rose" onClick={() => onChange(assets.filter((_, k) => k !== i))}><Trash2 className="size-4" /></button>
            </li>
          ))}
        </ul>
      )}
      <label className="inline-flex cursor-pointer items-center gap-2 text-[14px] font-medium text-blue">
        {pending ? <Spinner /> : <Plus className="size-4" />}Upload file
        <input type="file" className="sr-only" accept="image/png,image/jpeg,image/gif,image/webp,audio/mpeg,audio/wav,application/pdf" disabled={pending}
          onChange={e => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (!f) return
            const fd = new FormData(); fd.set('file', f)
            start(async () => {
              const r = await uploadMediaAction(institutionId, fd)
              if (!r.ok) { setError(r.message); return }
              setError(null)
              const d = r.data as { id: string; kind: string }
              onChange([...assets, { assetId: d.id, role: d.kind === 'image' ? 'image' : d.kind, alt: '' }])
            })
          }} />
      </label>
      {error && <p className="mt-2 text-[13px] text-rose">{error}</p>}
    </div>
  )
}
