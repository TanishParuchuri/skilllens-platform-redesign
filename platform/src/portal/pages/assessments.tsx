import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Download, Plus } from 'lucide-react'
import { PageHeader } from '@/components/shell/app-shell'
import { EmptyState } from '@/components/ui'
import { AppError } from '@/server/errors'
import { has } from '@/server/school/access'
import { getAssessment, getSubmission, listAssessments, listSubmissions } from '@/server/school/assessments'
import { listCollections } from '@/server/school/collections'
import type { Portal } from '../context'
import { lookups } from '../lookups'
import { fmtDate, PHASE_STYLE, Table } from '../ui'
import { AssessmentBuilder, AssessmentForm, ReleaseButton } from './assessments-client'
import { MarkingView } from './marking-client'

const VIS: Record<string, string> = { immediate: 'Results immediately', after_submission: 'Results after submitting', after_due: 'Results after the deadline', manual: 'Results when released' }
const notFoundOn = (e: unknown) => { if (e instanceof AppError && e.code === 'NOT_FOUND') notFound(); throw e }

export async function AssessmentsPage({ p, sp }: { p: Portal; sp: Record<string, string | string[] | undefined> }) {
  const phase = typeof sp.phase === 'string' ? sp.phase : ''
  const q = typeof sp.q === 'string' ? sp.q : ''
  const all = await listAssessments(p.actor, p.institution.id, { q })
  const rows = phase ? all.filter(a => a.phase === phase) : all
  const tabs = ['', 'live', 'upcoming', 'completed', 'draft', 'closed']
  return (
    <>
      <PageHeader eyebrow={p.institution.name} title="Assessments" description="Build tests from SkillLens, school and your own questions, then schedule them for classes."
        actions={has(p.access, 'create_assessments') ? <Link href={`${p.base}/assessments/new`} className="btn btn-primary btn-sm"><Plus className="size-4" />New assessment</Link> : undefined} />
      <div className="space-y-4 px-5 py-6 sm:px-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <nav className="flex flex-wrap gap-1 rounded-full border border-line bg-white p-1 text-[14px]" aria-label="Filter by status">
            {tabs.map(t => {
              const n = t ? all.filter(a => a.phase === t).length : all.length
              return <Link key={t || 'all'} href={`${p.base}/assessments${t ? `?phase=${t}` : ''}`} aria-current={phase === t ? 'page' : undefined} className={`rounded-full px-3.5 py-1.5 capitalize ${phase === t ? 'bg-ink text-white' : 'text-muted hover:text-ink'}`}>{t || 'All'} <span className="opacity-60">{n}</span></Link>
            })}
          </nav>
          <form role="search" className="flex gap-2"><input name="q" defaultValue={q} className="input h-10 w-64" placeholder="Search assessments" aria-label="Search assessments" />{phase && <input type="hidden" name="phase" value={phase} />}</form>
        </div>
        {rows.length ? (
          <Table head={['Assessment', 'Classes', 'Window', 'Questions', 'Submissions', 'Status']} minWidth={860}>
            {rows.map(a => (
              <tr key={a.id} className="hover:bg-paper/60">
                <td className="px-5 py-3"><Link href={`${p.base}/assessments/${a.id}`} className="font-medium hover:text-blue">{a.title}</Link><span className="block text-[12.5px] text-muted-2">{[a.subject, a.author, VIS[a.resultVisibility]].filter(Boolean).join(' · ')}</span></td>
                <td className="px-4 py-3 text-muted">{a.classes.map(c => c.name).join(', ') || '—'}</td>
                <td className="px-4 py-3 text-muted">{a.opensAt ? <>{fmtDate(a.opensAt)}<span className="block text-[12.5px]">→ {fmtDate(a.dueAt)}</span></> : 'Not scheduled'}</td>
                <td className="px-4 py-3 tabular-nums">{a.questionCount} · {a.totalMarks} marks</td>
                <td className="px-4 py-3"><Link href={`${p.base}/assessments/${a.id}/submissions`} className="hover:text-blue">{a.graded + a.awaitingMarking} submitted</Link>{a.awaitingMarking > 0 && <span className="chip ml-2 bg-amber-50 text-[#8a5a00]">{a.awaitingMarking} to mark</span>}{a.inProgress > 0 && <span className="block text-[12.5px] text-muted-2">{a.inProgress} in progress</span>}</td>
                <td className="px-5 py-3"><span className={`chip capitalize ${PHASE_STYLE[a.phase]}`}>{a.phase}</span></td>
              </tr>
            ))}
          </Table>
        ) : <EmptyState title={phase ? `No ${phase} assessments` : 'No assessments yet'} action={has(p.access, 'create_assessments') ? <Link href={`${p.base}/assessments/new`} className="btn btn-primary">Create an assessment</Link> : undefined}>Pick questions, set the timing and marking rules, and assign to your classes.</EmptyState>}
      </div>
    </>
  )
}

export async function NewAssessmentPage({ p }: { p: Portal }) {
  const lk = await lookups(p)
  return (
    <>
      <PageHeader eyebrow="Assessments" title="New assessment" description="Set it up first. You’ll add questions and assign classes on the next screen." />
      <div className="max-w-3xl px-5 py-6 sm:px-8"><div className="card p-6"><AssessmentForm inst={p.institution.id} base={p.base} subjects={lk.subjects} /></div></div>
    </>
  )
}

export async function AssessmentDetailPage({ p, id }: { p: Portal; id: string }) {
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound()
  const d = await getAssessment(p.actor, p.institution.id, id).catch(notFoundOn)
  const [lk, collections] = await Promise.all([lookups(p), listCollections(p.actor, p.institution.id)])
  const a = d.assessment
  return (
    <>
      <PageHeader eyebrow="Assessment" title={a.title} description={`${d.questions.length} questions · ${d.questions.reduce((m, q) => m + (q.marksOverride ?? q.defaultMarks), 0)} marks · ${VIS[a.resultVisibility]}`}
        actions={<>
          <Link href={`${p.base}/assessments/${id}/submissions`} className="btn btn-ghost btn-sm">Submissions ({d.attempts})</Link>
          {a.resultVisibility === 'manual' && d.canRelease && d.attempts > 0 && <ReleaseButton inst={p.institution.id} id={id} released={Boolean(a.resultsReleasedAt)} />}
        </>} />
      <AssessmentBuilder inst={p.institution.id} base={p.base} data={JSON.parse(JSON.stringify(d))} subjects={lk.subjects} classes={lk.classes}
        collections={collections.map(c => ({ id: c.id, name: c.name }))} />
    </>
  )
}

export async function SubmissionsPage({ p, id }: { p: Portal; id: string }) {
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound()
  const d = await listSubmissions(p.actor, p.institution.id, id).catch(notFoundOn)
  const a = d.assessment
  const LABEL: Record<string, [string, string]> = {
    not_started: ['Not started', 'bg-[#eef0f5] text-muted'], missed: ['Missed', 'bg-rose-50 text-[#a61e1e]'], in_progress: ['In progress', 'bg-blue-50 text-[#1f4fc2]'],
    submitted: ['Needs marking', 'bg-amber-50 text-[#8a5a00]'], graded: ['Marked', 'bg-mint-50 text-[#0a7a59]'], expired: ['Time ran out', 'bg-mint-50 text-[#0a7a59]'],
  }
  const done = d.rows.filter(r => ['submitted', 'graded', 'expired'].includes(r.status))
  return (
    <>
      <PageHeader eyebrow={a.title} title="Submissions" description={`${done.length} of ${d.rows.length} students submitted · ${d.rows.filter(r => r.status === 'submitted').length} need marking`}
        actions={<>
          <Link href={`${p.base}/assessments/${id}`} className="btn btn-ghost btn-sm">Back to assessment</Link>
          {has(p.access, 'export_reports') && <a href={`/api/reports/export?kind=submissions&inst=${p.institution.id}&id=${id}`} className="btn btn-ghost btn-sm"><Download className="size-4" />Export CSV</a>}
          {a.resultVisibility === 'manual' && has(p.access, 'release_results') && done.length > 0 && <ReleaseButton inst={p.institution.id} id={id} released={Boolean(a.resultsReleasedAt)} />}
        </>} />
      <div className="px-5 py-6 sm:px-8">
        {d.rows.length ? (
          <Table head={['Student', 'Class', 'Status', 'Score', 'Submitted', '']}>
            {d.rows.map(r => {
              const [label, cls] = LABEL[r.status] ?? [r.status, '']
              return (
                <tr key={r.userId}>
                  <td className="px-5 py-3"><span className="font-medium">{r.fullName}</span><span className="block text-[12.5px] text-muted-2">{r.email}{r.attempts > 1 ? ` · ${r.attempts} attempts` : ''}</span></td>
                  <td className="px-4 py-3 text-muted">{r.className}</td>
                  <td className="px-4 py-3"><span className={`chip ${cls}`}>{label}</span>{r.pendingMarks > 0 && <span className="block text-[12px] text-muted-2">{r.pendingMarks} answer{r.pendingMarks === 1 ? '' : 's'} to mark</span>}</td>
                  <td className="px-4 py-3 font-display font-semibold tabular-nums">{r.score !== null && r.maxScore ? `${r.score} / ${r.maxScore}` : '—'}</td>
                  <td className="px-4 py-3 text-muted">{fmtDate(r.submittedAt)}</td>
                  <td className="px-5 py-3 text-right">{r.attemptId && r.status !== 'in_progress' && <Link href={`${p.base}/assessments/${id}/submissions/${r.attemptId}`} className="font-medium text-blue hover:underline">{r.status === 'submitted' ? 'Mark' : 'Review'}</Link>}</td>
                </tr>
              )
            })}
          </Table>
        ) : <EmptyState title="No students assigned">Assign this assessment to a class to see submissions here.</EmptyState>}
      </div>
    </>
  )
}

export async function MarkingPage({ p, id, attemptId }: { p: Portal; id: string; attemptId: string }) {
  if (!/^[0-9a-f-]{36}$/.test(attemptId)) notFound()
  const d = await getSubmission(p.actor, p.institution.id, attemptId).catch(notFoundOn)
  if (d.assessment.id !== id) notFound()
  return (
    <>
      <PageHeader eyebrow={d.assessment.title} title={d.student.fullName}
        description={`Attempt ${d.attempt.attemptNo} · ${d.attempt.status === 'in_progress' ? 'in progress' : `submitted ${fmtDate(d.attempt.submittedAt)}`} · ${d.attempt.score ?? 0} / ${d.attempt.maxScore} marks`}
        actions={<Link href={`${p.base}/assessments/${id}/submissions`} className="btn btn-ghost btn-sm">All submissions</Link>} />
      <MarkingView inst={p.institution.id} data={JSON.parse(JSON.stringify(d))} />
    </>
  )
}

export async function MarkingQueuePage({ p }: { p: Portal }) {
  const rows = (await listAssessments(p.actor, p.institution.id)).filter(a => a.awaitingMarking > 0 || a.phase === 'live')
  return (
    <>
      <PageHeader eyebrow={p.institution.name} title="Marking" description="Assessments with answers waiting for you. Objective questions are marked automatically; you mark the rest." />
      <div className="px-5 py-6 sm:px-8">
        {rows.length ? (
          <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {rows.map(a => (
              <li key={a.id}><Link href={`${p.base}/assessments/${a.id}/submissions`} className="card block p-5 transition hover:border-blue">
                <h2 className="text-[17px] font-semibold">{a.title}</h2>
                <p className="text-[13px] text-muted">{a.classes.map(c => c.name).join(', ')}</p>
                <p className="mt-4 flex items-baseline gap-2"><b className="kpi text-[28px]">{a.awaitingMarking}</b><span className="text-muted">to mark · {a.graded} done</span></p>
              </Link></li>
            ))}
          </ul>
        ) : <EmptyState title="Nothing to mark">You’re all caught up.</EmptyState>}
      </div>
    </>
  )
}
