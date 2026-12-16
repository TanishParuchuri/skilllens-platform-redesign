import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { BarList, ColumnChart, ProgressRing } from '@/components/charts'
import { PageHeader } from '@/components/shell/app-shell'
import { Alert, EmptyState } from '@/components/ui'
import { listAssessments } from '@/server/school/assessments'
import { listClasses } from '@/server/school/classes'
import { schoolDashboard } from '@/server/school/reports'
import type { Portal } from '../context'
import { fmtDate, Panel, pctText, plural, Stat } from '../ui'

export async function DashboardPage({ p, welcome }: { p: Portal; welcome?: boolean }) {
  const [d, classes, assessments] = await Promise.all([
    schoolDashboard(p.actor, p.institution.id),
    listClasses(p.actor, p.institution.id, { mineOnly: p.base === '/teach' }),
    listAssessments(p.actor, p.institution.id),
  ])
  const toMark = assessments.filter(a => a.awaitingMarking > 0)
  const b = p.base
  const first = p.user.fullName.split(' ')[0]
  return (
    <>
      <PageHeader eyebrow={p.institution.name} title={b === '/school' ? 'Institution overview' : `Hi ${first}`}
        description={d.scope === 'institution' ? 'Live figures for the whole institution, from its own assessments.' : 'Figures for the classes you teach.'}
        actions={<><Link href={`${b}/assessments/new`} className="btn btn-primary btn-sm">New assessment</Link>{b === '/school' && <Link href="/school/students" className="btn btn-ghost btn-sm">Add students</Link>}</>} />
      <div className="space-y-6 px-5 py-6 sm:px-8">
        {welcome && <Alert tone="success">Your workspace is ready. Start by creating classes and inviting teachers and students.</Alert>}
        <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Key figures">
          <Stat label="Students" value={d.students} sub={`${d.activeStudents} active in the last 30 days${d.pendingInvites ? ` · ${d.pendingInvites} invited` : ''}`} href={b === '/school' ? '/school/students' : `${b}/classes`} />
          <Stat label="Teachers & staff" value={d.teachers} sub={plural(d.departments, 'department')} href={b === '/school' ? '/school/teachers' : undefined} />
          <Stat label="Classes & batches" value={d.classes + d.batches} sub={`${plural(d.classes, 'class', 'classes')} · ${plural(d.batches, 'batch', 'batches')}`} href={`${b}/classes`} />
          <Stat label="Assessments" value={d.live} sub={`live now · ${d.upcoming} upcoming · ${d.completed} completed`} href={`${b}/assessments`} />
        </section>

        <section className="grid gap-6 xl:grid-cols-3">
          <Panel title="Average score" className="xl:col-span-2" action={<span className="text-[13px] text-muted-2">Weekly, marked attempts</span>}>
            <div className="flex flex-wrap items-center gap-6">
              <div><p className="kpi">{pctText(d.averagePercent)}</p><p className="text-[13px] text-muted">overall average</p></div>
              <div className="min-w-[260px] flex-1"><ColumnChart rows={d.trend.slice(-10).map(t => ({ label: new Date(t.week).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }), value: t.avgPercent, detail: `${t.attempts} attempts` }))} empty="Scores appear here once students complete assessments." /></div>
            </div>
          </Panel>
          <Panel title="Participation">
            <div className="flex items-center gap-4">
              <ProgressRing value={(d.participation ?? 0) / 100} size={84} label={`Participation ${pctText(d.participation)}`} />
              <div><p className="kpi">{pctText(d.participation)}</p><p className="text-[13px] text-muted">{d.participationDetail.submitted} of {d.participationDetail.expected} assigned submissions, closed assessments</p></div>
            </div>
            {d.pendingMarking > 0 && <Link href={b === '/teach' ? '/teach/marking' : `${b}/assessments`} className="mt-5 flex items-center justify-between rounded-xl bg-amber-50 px-4 py-3 text-[14px] text-[#8a5a00]"><span><b>{d.pendingMarking}</b> {d.pendingMarking === 1 ? 'submission needs' : 'submissions need'} marking</span><ArrowRight className="size-4" /></Link>}
          </Panel>
        </section>

        <section className="grid gap-6 xl:grid-cols-3">
          <Panel title="Weakest topics">
            <BarList rows={d.weakest.slice(0, 6).map(t => ({ label: t.topic, value: t.accuracy / 100, detail: `${t.correct}/${t.answered}` }))} empty="Topic accuracy appears after a few marked answers." />
          </Panel>
          <Panel title="Subject performance">
            <BarList rows={d.subject.map(x => ({ label: x.subject, value: (x.scorePercent ?? 0) / 100, detail: `${x.answered} answers` }))} empty="No marked answers yet." />
          </Panel>
          <Panel title="Departments">
            {d.department.length ? (
              <ul className="divide-y divide-line text-[14px]">{d.department.map(x => (
                <li key={x.department} className="flex items-center justify-between py-2.5"><span>{x.department}<span className="block text-[12.5px] text-muted-2">{x.students} students · {x.attempts} marked attempts</span></span><b className="font-display tabular-nums">{pctText(x.avgPercent)}</b></li>
              ))}</ul>
            ) : <p className="text-[14px] text-muted-2">{b === '/school' ? <Link className="text-blue hover:underline" href="/school/departments">Create departments</Link> : 'No departments yet.'} to compare them.</p>}
          </Panel>
        </section>

        <section className="grid gap-6 xl:grid-cols-2">
          <Panel title={b === '/teach' ? 'My classes' : 'Classes'} action={<Link href={`${b}/classes`} className="text-[14px] font-medium text-blue hover:underline">All classes</Link>}>
            {classes.length ? (
              <ul className="divide-y divide-line">{classes.slice(0, 6).map(c => (
                <li key={c.id}><Link href={`${b}/classes/${c.id}`} className="flex items-center justify-between py-3 hover:text-blue"><span><b className="font-display font-semibold">{c.name}</b><span className="block text-[12.5px] text-muted">{[c.subject, c.year, c.kind === 'batch' ? 'Batch' : null].filter(Boolean).join(' · ') || 'Class'}</span></span><span className="text-[13px] text-muted">{c.students} {c.students === 1 ? 'student' : 'students'}</span></Link></li>
              ))}</ul>
            ) : <EmptyState title="No classes yet" action={<Link href={`${b}/classes`} className="btn btn-primary btn-sm">Create a class</Link>}>Classes and batches group students for assessments and reports.</EmptyState>}
          </Panel>
          <Panel title="Coming up" action={<Link href={`${b}/assessments`} className="text-[14px] font-medium text-blue hover:underline">All assessments</Link>}>
            {d.upcomingList.length || toMark.length ? (
              <ul className="divide-y divide-line text-[14px]">
                {toMark.slice(0, 3).map(a => <li key={a.id}><Link href={`${b}/assessments/${a.id}/submissions`} className="flex justify-between py-2.5 hover:text-blue"><span>{a.title}</span><span className="chip bg-amber-50 text-[#8a5a00]">{a.awaitingMarking} to mark</span></Link></li>)}
                {d.upcomingList.map((u, i) => <li key={i} className="flex justify-between py-2.5"><span>{u.title}<span className="block text-[12.5px] text-muted-2">{u.className}</span></span><span className="text-muted">opens {fmtDate(u.opensAt)}</span></li>)}
              </ul>
            ) : <p className="text-[14px] text-muted-2">Nothing scheduled. Create an assessment and assign it to a class.</p>}
          </Panel>
        </section>
      </div>
    </>
  )
}
