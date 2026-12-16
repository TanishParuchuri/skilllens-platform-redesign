import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Plus } from 'lucide-react'
import { PageHeader } from '@/components/shell/app-shell'
import { EmptyState, StatusChip } from '@/components/ui'
import { QuestionEditor } from '@/app/admin/questions/question-editor'
import { editorLookups } from '@/app/admin/questions/editor-data'
import { ImportForm } from '@/app/admin/questions/import/import-form'
import { AppError } from '@/server/errors'
import { has } from '@/server/school/access'
import { listCollections } from '@/server/school/collections'
import { allowedTransitions, getQuestionForEditor, listQuestions } from '@/server/questions/service'
import { storageEnabled } from '@/server/storage'
import type { QuestionType } from '@/lib/question-types'
import { TYPE_INFO } from '@/lib/question-types'
import type { Portal } from '../context'
import { lookups } from '../lookups'
import { AddToCollection, BankForm, CollectionForm } from './questions-client'

export async function QuestionBankPage({ p, sp }: { p: Portal; sp: Record<string, string | string[] | undefined> }) {
  const str = (k: string) => (typeof sp[k] === 'string' ? (sp[k] as string) : '')
  const [list, collections, lk] = await Promise.all([
    listQuestions(p.actor, { bankId: str('bankId') || null, status: (str('status') || null) as never, q: str('q') || null, page: Number(str('page') || 1) }),
    listCollections(p.actor, p.institution.id), lookups(p),
  ])
  const banks = list.banks.filter(b => b.institutionId === p.institution.id)
  const rows = list.rows.filter(r => r.institutionId === p.institution.id)
  const canAuthor = has(p.access, 'author_questions')
  return (
    <>
      <PageHeader eyebrow={p.institution.name} title="Question bank" description="Your institution’s private questions. Only your staff can see them, and your students see them only inside assessments and practice."
        actions={canAuthor && banks.length ? <><Link href={`${p.base}/questions/import`} className="btn btn-ghost btn-sm">Bulk import</Link><Link href={`${p.base}/questions/new`} className="btn btn-primary btn-sm"><Plus className="size-4" />New question</Link></> : undefined} />
      <div className="grid gap-6 px-5 py-6 sm:px-8 2xl:grid-cols-[1fr_380px]">
        <div className="min-w-0 space-y-4">
          <form className="card grid gap-3 p-4 sm:grid-cols-4" role="search">
            <input name="q" defaultValue={str('q')} className="input sm:col-span-2" placeholder="Search text or ID" aria-label="Search" />
            <select name="bankId" defaultValue={str('bankId')} className="input" aria-label="Bank"><option value="">All banks</option>{banks.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}</select>
            <div className="flex gap-2"><select name="status" defaultValue={str('status')} className="input" aria-label="Status"><option value="">Any status</option>{['draft', 'in_review', 'approved', 'published', 'archived'].map(s => <option key={s} value={s}>{s.replace('_', ' ')}</option>)}</select><button className="btn btn-dark">Go</button></div>
          </form>
          {!banks.length ? <EmptyState title="Create your first question bank">A bank groups questions for a subject or course, for example “Grade 10 Physics”.</EmptyState>
            : rows.length ? (
              <div className="card overflow-x-auto">
                <table className="w-full min-w-[760px] text-left text-[14px]">
                  <thead className="border-b border-line bg-paper text-[12.5px] text-muted"><tr><th className="px-5 py-2.5 font-medium">Question</th><th className="px-3 py-2.5 font-medium">Type</th><th className="px-3 py-2.5 font-medium">Topic</th><th className="px-3 py-2.5 font-medium">Version</th><th className="px-3 py-2.5 font-medium">Status</th><th className="px-5 py-2.5" /></tr></thead>
                  <tbody className="divide-y divide-line">{rows.map(r => (
                    <tr key={r.id}>
                      <td className="max-w-[340px] px-5 py-3"><Link href={`${p.base}/questions/${r.id}`} className="block truncate font-medium hover:text-blue">{r.title}</Link><span className="text-[12.5px] text-muted-2">{r.publicId}</span></td>
                      <td className="px-3 py-3 text-muted">{TYPE_INFO[r.type as QuestionType]?.label}</td>
                      <td className="px-3 py-3 text-muted">{r.topic ?? r.subject ?? '—'}</td>
                      <td className="px-3 py-3 tabular-nums">v{r.latestVersionNo}</td>
                      <td className="px-3 py-3"><StatusChip status={r.status} /></td>
                      <td className="px-5 py-3 text-right">{r.publishedVersionId && collections.some(c => c.mine) && <AddToCollection inst={p.institution.id} questionId={r.id} collections={collections.filter(c => c.mine).map(c => ({ id: c.id, name: c.name }))} />}</td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
            ) : <EmptyState title="No questions yet" action={canAuthor ? <Link href={`${p.base}/questions/new`} className="btn btn-primary">Write a question</Link> : undefined}>Write questions or import them from a spreadsheet.</EmptyState>}
        </div>
        <aside className="space-y-6">
          <section className="card p-6">
            <h2 className="text-[18px] font-semibold">Banks</h2>
            <ul className="my-3 space-y-1 text-[14px]">{banks.map(b => <li key={b.id}><Link href={`${p.base}/questions?bankId=${b.id}`} className="hover:text-blue">{b.name}</Link></li>)}</ul>
            {has(p.access, 'create_question_banks') && <details><summary className="cursor-pointer text-[14px] font-medium text-blue">New bank</summary><div className="mt-3"><BankForm inst={p.institution.id} subjects={lk.subjects} /></div></details>}
          </section>
          <section className="card p-6">
            <h2 className="text-[18px] font-semibold">Collections</h2>
            <p className="mt-1 text-[13px] text-muted">Hand-picked sets (school or SkillLens questions) to reuse in assessments. Share one to let colleagues use it.</p>
            <ul className="my-3 divide-y divide-line text-[14px]">{collections.map(c => <li key={c.id} className="flex justify-between py-2"><span>{c.name}<span className="block text-[12px] text-muted-2">{c.count} questions · {c.visibility === 'institution' ? 'shared' : 'private'}{c.mine ? '' : ` · by ${c.owner}`}</span></span></li>)}</ul>
            {has(p.access, 'create_question_banks') && <details><summary className="cursor-pointer text-[14px] font-medium text-blue">New collection</summary><div className="mt-3"><CollectionForm inst={p.institution.id} subjects={lk.subjects} /></div></details>}
          </section>
        </aside>
      </div>
    </>
  )
}

async function schoolEditorLookups(p: Portal) {
  const l = await editorLookups(p.actor)
  return { ...l, banks: l.banks.filter(b => b.institutionId === p.institution.id) }
}

export async function NewSchoolQuestionPage({ p }: { p: Portal }) {
  const { banks, subjects } = await schoolEditorLookups(p)
  if (!banks.length) return <><PageHeader title="New question" /><div className="p-8"><EmptyState title="Create a bank first" action={<Link href={`${p.base}/questions`} className="btn btn-primary">Question bank</Link>}>Questions live inside a bank.</EmptyState></div></>
  return (
    <>
      <PageHeader eyebrow="Question bank" title="New question" description="New questions start as drafts. Someone with publishing permission approves them before students see them." />
      <QuestionEditor base={p.base} storageEnabled={storageEnabled()} mode="create" banks={banks} subjects={subjects} initial={{
        type: 'mcq_single', bankId: banks[0].id,
        classification: { subjectId: banks[0].subjectId ?? '', courseLevelId: '', unitId: '', topicId: '', subtopicId: '', difficulty: 3, marks: 1, estimatedSeconds: 90, source: p.institution.name, licenseStatus: 'institution_owned', tags: [] },
        content: { title: '', body: '', stimulus: '', options: ['A', 'B', 'C', 'D'].map(l => ({ label: l, content: '', isCorrect: false })), correctAnswer: {}, answerConfig: {}, markScheme: '', workedSolution: '', explanation: '', hints: [], changeNote: '', assets: [] },
      }} />
    </>
  )
}

export async function EditSchoolQuestionPage({ p, id, sp }: { p: Portal; id: string; sp: Record<string, string | string[] | undefined> }) {
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound()
  const v = typeof sp.v === 'string' ? Number(sp.v) : undefined
  const ed = await getQuestionForEditor(p.actor, id, v).catch(e => { if (e instanceof AppError && e.code === 'NOT_FOUND') notFound(); throw e })
  if (ed.question.institutionId !== p.institution.id) notFound()
  const { banks, subjects } = await schoolEditorLookups(p)
  const { question: q, version, options } = ed
  return (
    <>
      <PageHeader eyebrow={ed.bank.name} title={version.title} />
      <QuestionEditor key={version.id} base={p.base} storageEnabled={storageEnabled()} mode="edit" questionId={q.id} publicId={q.publicId} status={q.status} banks={banks} subjects={subjects}
        notice={sp.created ? 'Draft created. Submit it for review when it’s ready.' : null}
        viewingVersion={version.versionNo} latestVersion={q.latestVersionNo} publishedVersionNo={ed.versions.find(x => x.id === q.publishedVersionId)?.versionNo ?? null}
        transitions={allowedTransitions(p.actor, q)}
        versions={ed.versions.map(x => ({ versionNo: x.versionNo, changeNote: x.changeNote, createdAt: x.createdAt.toISOString(), createdBy: x.createdBy }))}
        history={ed.history.map(h => ({ ...h, createdAt: h.createdAt.toISOString() }))}
        initial={{
          type: q.type as QuestionType, bankId: q.bankId,
          classification: { subjectId: q.subjectId ?? '', courseLevelId: q.courseLevelId ?? '', unitId: q.unitId ?? '', topicId: q.topicId ?? '', subtopicId: q.subtopicId ?? '', difficulty: q.difficulty, marks: Number(q.marks), estimatedSeconds: q.estimatedSeconds, source: q.source ?? '', licenseStatus: q.licenseStatus, tags: ed.tags },
          content: { title: version.title, body: version.body, stimulus: version.stimulus ?? '', options: options.map(o => ({ label: o.label, content: o.content, isCorrect: o.isCorrect, matchKey: o.matchKey, feedback: o.feedback })), correctAnswer: version.correctAnswer, answerConfig: version.answerConfig, markScheme: version.markScheme ?? '', workedSolution: version.workedSolution ?? '', explanation: version.explanation ?? '', hints: version.hints, changeNote: '', assets: version.assets },
        }} />
    </>
  )
}

export async function SchoolImportPage({ p }: { p: Portal }) {
  const { banks } = await schoolEditorLookups(p)
  return (
    <>
      <PageHeader eyebrow="Question bank" title="Bulk import" description="CSV or XLSX, same format as the SkillLens importer. Every row is checked first; imported questions start as drafts." />
      <div className="max-w-4xl px-5 py-6 sm:px-8"><ImportForm banks={banks.map(b => ({ id: b.id, name: b.name }))} /></div>
    </>
  )
}
