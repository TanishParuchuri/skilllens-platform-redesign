import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Download } from 'lucide-react'
import { BarList, ColumnChart } from '@/components/charts'
import { PageHeader } from '@/components/shell/app-shell'
import { EmptyState } from '@/components/ui'
import { AppError } from '@/server/errors'
import { has } from '@/server/school/access'
import { listClasses } from '@/server/school/classes'
import { assessmentComparison, assessmentItemAnalysis, classReport, groupReports, studentReport } from '@/server/school/reports'
import type { Portal } from '../context'
import { fmtDate, Panel, pctText, plural, Table } from '../ui'

const nf = (e: unknown) => { if (e instanceof AppError && e.code === 'NOT_FOUND') notFound(); throw e }
const Export = ({ p, kind, id }: { p: Portal; kind: string; id?: string }) =>
  has(p.access, 'export_reports') ? <a className="btn btn-ghost btn-sm" href={`/api/reports/export?kind=${kind}&inst=${p.institution.id}${id ? `&id=${id}` : ''}`}><Download className="size-4" />Export CSV</a> : null
const weekLabel = (w: string) => new Date(w).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })

export async function ReportsPage({ p, sp }: { p: Portal; sp: Record<string, string | string[] | undefined> }) {
  const tab = typeof sp.tab === 'string' ? sp.tab : 'overview'
  const b = p.base
  const tabs = [['overview', 'Overview'], ['assessments', 'Assessments'], ['classes', 'Classes'], ['topics', 'Topic mastery']]
  let body: React.ReactNode
  if (tab === 'assessments') {
    const rows = await assessmentComparison(p.actor, p.institution.id)
    body = rows.length ? (
      <>
        <Panel title="Average score by assessment" action={<Export p={p} kind="assessments" />}>
          <ColumnChart rows={rows.slice(0, 12).reverse().map(r => ({ label: r.title.length > 14 ? `${r.title.slice(0, 13)}…` : r.title, value: r.averagePercent, detail: `${r.submitted} submitted` }))} empty="No marked attempts yet." />
        </Panel>
        <Table head={['Assessment', 'Assigned', 'Submitted', 'Participation', 'Average', 'Median', 'Range', 'To mark']} minWidth={880}>
          {rows.map(r => (
            <tr key={r.id}>
              <td className="px-5 py-3"><Link className="font-medium hover:text-blue" href={`${b}/reports/assessments/${r.id}`}>{r.title}</Link><span className="block text-[12.5px] text-muted-2">{r.subject ?? '—'}</span></td>
              <td className="px-4 py-3 tabular-nums">{r.assigned}</td><td className="px-4 py-3 tabular-nums">{r.submitted}</td>
              <td className="px-4 py-3 tabular-nums">{pctText(r.participation)}</td><td className="px-4 py-3 font-display font-semibold tabular-nums">{pctText(r.averagePercent)}</td>
              <td className="px-4 py-3 tabular-nums">{pctText(r.medianPercent)}</td><td className="px-4 py-3 tabular-nums text-muted">{r.lowestPercent === null ? '—' : `${r.lowestPercent}–${r.highestPercent}%`}</td>
              <td className="px-5 py-3 tabular-nums">{r.awaitingMarking || ''}</td>
            </tr>
          ))}
        </Table>
      </>
    ) : <EmptyState title="No assessments to compare yet" />
  } else if (tab === 'classes') {
    const classes = await listClasses(p.actor, p.institution.id, { mineOnly: !has(p.access, 'view_all_reports') })
    body = classes.length ? (
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{classes.map(c => (
        <Link key={c.id} href={`${b}/reports/classes/${c.id}`} className="card p-5 transition hover:border-blue"><h2 className="text-[18px] font-semibold">{c.name}</h2><p className="text-[13px] text-muted">{plural(c.students, 'student')} · {[c.subject, c.year].filter(Boolean).join(' · ') || c.kind}</p></Link>
      ))}</div>
    ) : <EmptyState title="No classes" />
  } else {
    const g = await groupReports(p.actor, p.institution.id)
    body = tab === 'topics' ? (
      g.topics.length ? (
        <Table head={['Topic', 'Subject', 'Answers', 'Students', 'Accuracy']}>
          {g.topics.map(t => <tr key={t.topicId}><td className="px-5 py-2.5 font-medium">{t.topic}</td><td className="px-4 py-2.5 text-muted">{t.subject}</td><td className="px-4 py-2.5 tabular-nums">{t.answered}</td><td className="px-4 py-2.5 tabular-nums">{t.students}</td><td className="px-5 py-2.5 font-display font-semibold tabular-nums">{t.accuracy}%</td></tr>)}
        </Table>
      ) : <EmptyState title="No topic data yet">Topics appear once questions with topics are answered and marked.</EmptyState>
    ) : (
      <div className="grid gap-6 xl:grid-cols-2">
        <Panel title="Average score over time" className="xl:col-span-2"><ColumnChart rows={g.trend.map(t => ({ label: weekLabel(t.week), value: t.avgPercent, detail: `${t.attempts} attempts` }))} empty="No marked attempts in the last 16 weeks." /></Panel>
        <Panel title="Subjects"><BarList rows={g.subject.map(s => ({ label: s.subject, value: (s.scorePercent ?? 0) / 100, detail: `${s.answered} answers` }))} empty="No marked answers yet." /></Panel>
        <Panel title="Departments"><BarList rows={g.department.filter(d => d.avgPercent !== null).map(d => ({ label: d.department, value: (d.avgPercent ?? 0) / 100, detail: `${d.attempts} attempts` }))} empty="No department results yet." /></Panel>
        <Panel title="Weakest topics" action={<Export p={p} kind="topics" />} className="xl:col-span-2"><BarList rows={g.topics.slice(0, 8).map(t => ({ label: `${t.topic} (${t.subject ?? '—'})`, value: t.accuracy / 100, detail: `${t.correct}/${t.answered}` }))} empty="No topic data yet." /></Panel>
      </div>
    )
  }
  const scope = has(p.access, 'view_all_reports') ? 'the whole institution' : 'the classes you teach'
  return (
    <>
      <PageHeader eyebrow={p.institution.name} title="Reports" description={`Built from ${scope}’s assessments. Students’ personal practice stays private.`} />
      <div className="space-y-6 px-5 py-6 sm:px-8">
        <nav className="flex w-fit flex-wrap gap-1 rounded-full border border-line bg-white p-1 text-[14px]" aria-label="Report">
          {tabs.map(([k, l]) => <Link key={k} href={`${b}/reports?tab=${k}`} aria-current={tab === k ? 'page' : undefined} className={`rounded-full px-4 py-1.5 ${tab === k ? 'bg-ink text-white' : 'text-muted hover:text-ink'}`}>{l}</Link>)}
        </nav>
        {body}
      </div>
    </>
  )
}

export async function ClassReportPage({ p, id }: { p: Portal; id: string }) {
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound()
  const r = await classReport(p.actor, p.institution.id, id).catch(nf)
  return (
    <>
      <PageHeader eyebrow="Class report" title={r.class.name} description={`${plural(r.students.length, 'student')} · ${plural(r.grid.length, 'assessment')}`} actions={<Export p={p} kind="class" id={id} />} />
      <div className="space-y-6 px-5 py-6 sm:px-8">
        <div className="grid gap-6 xl:grid-cols-2">
          <Panel title="Average score over time"><ColumnChart rows={r.trend.map(t => ({ label: weekLabel(t.week), value: t.avgPercent, detail: `${t.attempts} attempts` }))} empty="No marked attempts yet." /></Panel>
          <Panel title="Topic mastery (weakest first)"><BarList rows={r.topics.slice(0, 8).map(t => ({ label: t.topic, value: t.accuracy / 100, detail: `${t.correct}/${t.answered}` }))} empty="No topic data yet." /></Panel>
        </div>
        {r.students.length ? (
          <div className="card overflow-x-auto">
            <table className="w-full text-left text-[14px]" style={{ minWidth: 520 + r.grid.length * 110 }}>
              <thead className="border-b border-line bg-paper text-[12.5px] text-muted"><tr>
                <th className="sticky left-0 bg-paper px-5 py-2.5 font-medium">Student</th><th className="px-3 py-2.5 font-medium">Done</th><th className="px-3 py-2.5 font-medium">Average</th>
                {r.grid.map(g => <th key={g.assignmentId} className="px-3 py-2.5 font-medium" title={g.title}><span className="block max-w-[110px] truncate">{g.title}</span></th>)}
              </tr></thead>
              <tbody className="divide-y divide-line">{r.students.map(s => (
                <tr key={s.userId}>
                  <td className="sticky left-0 bg-white px-5 py-2.5"><Link href={`${p.base}/reports/students/${s.userId}`} className="font-medium hover:text-blue">{s.fullName}</Link></td>
                  <td className="px-3 py-2.5 tabular-nums">{s.completed}/{s.assigned}</td>
                  <td className="px-3 py-2.5 font-display font-semibold tabular-nums">{pctText(s.averagePercent)}</td>
                  {r.grid.map(g => { const v = g.scores[s.userId]; return <td key={g.assignmentId} className={`px-3 py-2.5 tabular-nums ${typeof v === 'number' && v < 40 ? 'text-rose' : ''}`}>{v === null ? <span className="text-muted-2">—</span> : v === 'marking' ? <span className="text-[12px] text-[#8a5a00]">marking</span> : `${v}%`}</td> })}
                </tr>
              ))}</tbody>
            </table>
          </div>
        ) : <EmptyState title="No students in this class" />}
      </div>
    </>
  )
}

export async function AssessmentReportPage({ p, id }: { p: Portal; id: string }) {
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound()
  const [items, cmp] = await Promise.all([assessmentItemAnalysis(p.actor, p.institution.id, id).catch(nf), assessmentComparison(p.actor, p.institution.id)])
  const a = cmp.find(x => x.id === id)
  if (!a) notFound()
  return (
    <>
      <PageHeader eyebrow="Assessment report" title={a.title} description={`${a.submitted} of ${a.assigned} submitted · average ${pctText(a.averagePercent)} · median ${pctText(a.medianPercent)}`}
        actions={<><Link className="btn btn-ghost btn-sm" href={`${p.base}/assessments/${id}/submissions`}>Submissions</Link><Export p={p} kind="submissions" id={id} /></>} />
      <div className="space-y-6 px-5 py-6 sm:px-8">
        <Panel title="Question facility (share of marks earned)"><BarList rows={items.map((q, i) => ({ label: `Q${i + 1}. ${q.title}`, value: (q.facility ?? 0) / 100, detail: `${q.answered} answers` }))} empty="No answers yet." /></Panel>
        <Table head={['#', 'Question', 'Topic', 'Answered', 'Fully correct', 'Facility', 'Avg time']}>
          {items.map((q, i) => <tr key={q.questionId}><td className="px-5 py-2.5 text-muted">{i + 1}</td><td className="px-4 py-2.5 font-medium">{q.title}<span className="block text-[12px] text-muted-2">{q.publicId}</span></td><td className="px-4 py-2.5 text-muted">{q.topic ?? '—'}</td><td className="px-4 py-2.5 tabular-nums">{q.answered}</td><td className="px-4 py-2.5 tabular-nums">{pctText(q.accuracy)}</td><td className={`px-4 py-2.5 font-display font-semibold tabular-nums ${q.facility !== null && q.facility < 40 ? 'text-rose' : ''}`}>{pctText(q.facility)}</td><td className="px-5 py-2.5 tabular-nums text-muted">{q.avgMs ? `${Math.round(q.avgMs / 1000)}s` : '—'}</td></tr>)}
        </Table>
      </div>
    </>
  )
}

export async function StudentReportPage({ p, userId }: { p: Portal; userId: string }) {
  if (!/^[0-9a-f-]{36}$/.test(userId)) notFound()
  const r = await studentReport(p.actor, p.institution.id, userId).catch(nf)
  const s = r.student
  return (
    <>
      <PageHeader eyebrow="Student report" title={s.fullName}
        description={[s.email, s.externalId && `Roll ${s.externalId}`, s.department, s.academicYear, s.classes.join(', '), !s.verified && 'email not verified', !s.active && 'deactivated'].filter(Boolean).join(' · ')}
        actions={<Export p={p} kind="student" id={userId} />} />
      <div className="space-y-6 px-5 py-6 sm:px-8">
        <div className="grid gap-6 xl:grid-cols-2">
          <Panel title="Score trend"><ColumnChart rows={r.trend.map(t => ({ label: weekLabel(t.week), value: t.avgPercent, detail: `${t.attempts} attempts` }))} empty="No marked attempts yet." /></Panel>
          <Panel title="Topic mastery"><BarList rows={r.topics.slice(0, 10).map(t => ({ label: t.topic, value: t.accuracy / 100, detail: `${t.correct}/${t.answered}` }))} empty="No topic data yet." /></Panel>
        </div>
        {r.attempts.length ? (
          <Table head={['Assessment', 'Attempt', 'Status', 'Submitted', 'Score']}>
            {r.attempts.map(x => <tr key={x.id}><td className="px-5 py-2.5 font-medium">{x.title}<span className="block text-[12px] text-muted-2">{x.subject ?? ''}</span></td><td className="px-4 py-2.5 tabular-nums">{x.attemptNo}</td><td className="px-4 py-2.5 capitalize">{x.status.replace('_', ' ')}</td><td className="px-4 py-2.5 text-muted">{fmtDate(x.submittedAt)}</td><td className="px-5 py-2.5 font-display font-semibold tabular-nums">{x.percent !== null ? `${x.score}/${x.maxScore} (${x.percent}%)` : x.status === 'submitted' ? 'awaiting marking' : '—'}</td></tr>)}
          </Table>
        ) : <EmptyState title="No assessments taken yet" />}
      </div>
    </>
  )
}
