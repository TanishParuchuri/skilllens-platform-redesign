import type { Metadata } from 'next'
import Link from 'next/link'
import { Clock } from 'lucide-react'
import { PageHeader } from '@/components/shell/app-shell'
import { EmptyState } from '@/components/ui'
import { requirePageUser } from '@/server/auth/current'
import { myAssessments } from '@/server/school/student-assessments'
import { StartButton } from './start-button'

export const metadata: Metadata = { title: 'Assessments' }

const fmt = (d: Date | null) => (d ? new Date(d).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' }) : '—')
const STATE: Record<string, [string, string]> = {
  open: ['Open now', 'bg-mint-50 text-[#0a7a59]'], retake_available: ['Retake available', 'bg-mint-50 text-[#0a7a59]'], in_progress: ['In progress', 'bg-blue-50 text-[#1f4fc2]'],
  upcoming: ['Upcoming', 'bg-[#eef0f5] text-muted'], submitted: ['Submitted', 'bg-amber-50 text-[#8a5a00]'], results: ['Results available', 'bg-blue-50 text-[#1f4fc2]'], missed: ['Missed', 'bg-rose-50 text-[#a61e1e]'],
}

export default async function AssessmentsPage() {
  const user = await requirePageUser({ onboarded: true })
  const inSchool = user.memberships.some(m => m.role === 'student' && m.status === 'active')
  const rows = await myAssessments({ id: user.id, memberships: user.memberships })
  const active = rows.filter(r => ['open', 'in_progress', 'retake_available', 'upcoming'].includes(r.state))
  const history = rows.filter(r => !active.includes(r))
  const Card = ({ r }: { r: (typeof rows)[number] }) => {
    const [label, cls] = STATE[r.state]
    return (
      <article className="card flex flex-col p-5">
        <div className="flex items-start justify-between gap-3"><h2 className="text-[18px] font-semibold">{r.title}</h2><span className={`chip shrink-0 ${cls}`}>{label}</span></div>
        <p className="mt-1 text-[13px] text-muted">{[r.subject, r.className, `${r.questionCount} questions`, r.durationMinutes ? `${r.durationMinutes} min` : 'untimed'].filter(Boolean).join(' · ')}</p>
        <p className="mt-3 flex items-center gap-1.5 text-[13.5px] text-muted"><Clock className="size-4" aria-hidden />{r.state === 'upcoming' ? `Opens ${fmt(r.opensAt)}` : `Due ${fmt(r.dueAt)}`}</p>
        {r.attemptsAllowed > 1 && <p className="text-[12.5px] text-muted-2">{r.attemptsUsed} of {r.attemptsAllowed} attempts used</p>}
        <div className="mt-auto pt-4">
          {r.state === 'in_progress' && r.latestAttemptId && <Link className="btn btn-primary btn-sm" href={`/app/assessments/attempt/${r.latestAttemptId}`}>Resume</Link>}
          {(r.state === 'open' || r.state === 'retake_available') && <StartButton assignmentId={r.assignmentId} label={r.state === 'open' ? 'Start' : 'Start another attempt'} minutes={r.durationMinutes} />}
          {r.state === 'results' && r.latestAttemptId && <div className="flex items-center justify-between"><b className="kpi text-[26px]">{r.score} <span className="text-[15px] font-medium text-muted">/ {r.maxScore}</span></b><Link className="btn btn-ghost btn-sm" href={`/app/assessments/attempt/${r.latestAttemptId}`}>Review</Link></div>}
          {r.state === 'submitted' && <p className="text-[13.5px] text-muted">{r.resultVisibility === 'manual' ? 'Results appear when your teacher releases them.' : r.resultVisibility === 'after_due' ? 'Results appear after the deadline.' : 'Waiting for your teacher to finish marking.'}</p>}
        </div>
      </article>
    )
  }
  return (
    <>
      <PageHeader eyebrow="Assessments" title="Assigned by your school" description="Tests, quizzes and homework your teachers have set. Your answers save automatically while you work." />
      <div className="space-y-8 px-5 py-6 sm:px-8">
        {!inSchool ? <EmptyState title="You’re not linked to a school yet">When your school invites you, accept the email invitation and your assessments will appear here.</EmptyState> : <>
          <section>
            <h2 className="mb-3 text-[19px] font-semibold">To do</h2>
            {active.length ? <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{active.map(r => <Card key={r.assignmentId} r={r} />)}</div> : <p className="text-muted">Nothing due right now.</p>}
          </section>
          {history.length > 0 && <section><h2 className="mb-3 text-[19px] font-semibold">History</h2><div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{history.map(r => <Card key={r.assignmentId} r={r} />)}</div></section>}
        </>}
      </div>
    </>
  )
}
