import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowRight, Flame, Sparkles, Target, Trophy } from 'lucide-react'
import { ActivityCalendar, BarList, ProgressRing } from '@/components/charts'
import { PageHeader } from '@/components/shell/app-shell'
import { Alert, EmptyState } from '@/components/ui'
import { requirePageUser } from '@/server/auth/current'
import { studentHome } from '@/server/practice/home'
import { myAssessments } from '@/server/school/student-assessments'

export const metadata: Metadata = { title: 'Dashboard' }

const pct = (v: number | null) => (v === null ? '—' : `${Math.round(v * 100)}%`)

export default async function Dashboard({ searchParams }: PageProps<'/app'>) {
  const user = await requirePageUser({ onboarded: true })
  const sp = await searchParams
  const [h, assigned] = await Promise.all([studentHome({ id: user.id, memberships: user.memberships }), myAssessments({ id: user.id, memberships: user.memberships })])
  const todo = assigned.filter(x => ['open', 'in_progress', 'retake_available', 'upcoming'].includes(x.state))
  const newResults = assigned.filter(x => x.state === 'results').slice(0, 2)
  const { analytics: a } = h
  const accuracy = a.totals.correct + a.totals.incorrect ? a.totals.correct / (a.totals.correct + a.totals.incorrect) : null
  const toNext = h.level.next - h.level.total
  const levelProgress = (h.level.total - h.level.floor) / Math.max(1, h.level.next - h.level.floor)
  const today = new Date().toISOString().slice(0, 10)
  const activeToday = a.days.some(d => d.day === today && d.questionsAnswered > 0)

  return (
    <>
      <PageHeader
        eyebrow={[h.profile?.board, h.profile?.qualification].filter(Boolean).join(' · ') || 'Your dashboard'}
        title={`Hi ${user.fullName.split(' ')[0]}`}
        description={a.totals.attempted ? (activeToday ? 'Nice work today. Keep the streak going tomorrow.' : 'Answer one question today to keep your streak alive.') : 'Start with a short practice set — we’ll learn your strengths from there.'}
        actions={<Link href="/app/practice" className="btn btn-primary">Practise now <ArrowRight className="size-4" /></Link>}
      />
      <div className="space-y-6 px-5 py-6 sm:px-8">
        {sp.welcome && <Alert tone="success">Your profile is set up. Everything here is tailored to {h.profile?.board ?? 'your board'} — you can change it any time.</Alert>}
        {h.profile?.request && h.profile.request.status === 'pending' && (
          <Alert tone="warn">We’re reviewing your request to add <b>{h.profile.request.boardName}</b>. We’ll notify you when it’s available; until then you can practise any published subject.</Alert>
        )}

        {(todo.length > 0 || newResults.length > 0) && (
          <section className="card p-6" aria-label="Assigned assessments">
            <div className="mb-3 flex items-center justify-between"><h2 className="text-[19px] font-semibold">From your school</h2><Link href="/app/assessments" className="text-[14px] font-medium text-blue hover:underline">All assessments</Link></div>
            <ul className="divide-y divide-line">
              {todo.slice(0, 4).map(x => (
                <li key={x.assignmentId} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <span><b className="font-display font-semibold">{x.title}</b><span className="block text-[13px] text-muted">{[x.subject, x.className].filter(Boolean).join(' · ')} · {x.state === 'upcoming' ? `opens ${new Date(x.opensAt!).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}` : `due ${new Date(x.dueAt!).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}`}</span></span>
                  {x.state === 'in_progress' ? <Link href={`/app/assessments/attempt/${x.latestAttemptId}`} className="btn btn-primary btn-sm">Resume</Link>
                    : x.state === 'upcoming' ? <span className="chip bg-[#eef0f5] text-muted">Upcoming</span> : <Link href="/app/assessments" className="btn btn-primary btn-sm">Start</Link>}
                </li>
              ))}
              {newResults.map(x => <li key={x.assignmentId} className="flex items-center justify-between py-3"><span><b className="font-display font-semibold">{x.title}</b><span className="block text-[13px] text-muted">Results available</span></span><Link href={`/app/assessments/attempt/${x.latestAttemptId}`} className="font-display font-semibold text-blue">{x.score} / {x.maxScore}</Link></li>)}
            </ul>
          </section>
        )}

        <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Key figures">
          <div className="card p-5">
            <div className="flex items-center gap-2 text-muted"><Flame className="size-4 text-amber" aria-hidden />Daily streak</div>
            <p className="kpi mt-3">{a.streak?.currentStreak ?? 0}<span className="ml-1 text-[16px] font-medium text-muted">{a.streak?.currentStreak === 1 ? 'day' : 'days'}</span></p>
            <p className="mt-1 text-[13px] text-muted-2">Longest: {a.streak?.longestStreak ?? 0} {a.streak?.longestStreak === 1 ? 'day' : 'days'}{a.streak?.freezesAvailable ? ` · ${a.streak.freezesAvailable} freeze${a.streak.freezesAvailable > 1 ? 's' : ''}` : ''}</p>
          </div>
          <div className="card flex items-center gap-4 p-5">
            <ProgressRing value={levelProgress} label={`Level ${h.level.level}, ${Math.round(levelProgress * 100)}% to next level`} />
            <div>
              <div className="flex items-center gap-2 text-muted"><Sparkles className="size-4 text-violet" aria-hidden />Level {h.level.level}</div>
              <p className="kpi mt-1">{h.level.total}<span className="ml-1 text-[16px] font-medium text-muted">XP</span></p>
              <p className="text-[13px] text-muted-2">{toNext} XP to level {h.level.level + 1}</p>
            </div>
          </div>
          <div className="card p-5">
            <div className="flex items-center gap-2 text-muted"><Target className="size-4 text-blue" aria-hidden />Accuracy</div>
            <p className="kpi mt-3">{pct(accuracy)}</p>
            <p className="mt-1 text-[13px] text-muted-2">{a.totals.correct} of {a.totals.correct + a.totals.incorrect} auto-marked answers</p>
          </div>
          <div className="card p-5">
            <div className="flex items-center gap-2 text-muted"><Trophy className="size-4 text-mint" aria-hidden />Questions answered</div>
            <p className="kpi mt-3">{a.totals.attempted}</p>
            <p className="mt-1 text-[13px] text-muted-2">{a.totals.pending ? `${a.totals.pending} awaiting teacher marking` : `${a.achievements.length} badge${a.achievements.length === 1 ? '' : 's'} earned`}</p>
          </div>
        </section>

        <section className="grid gap-6 xl:grid-cols-[1.4fr_1fr]">
          <div className="card p-6">
            <div className="flex items-center justify-between"><h2 className="text-[19px] font-semibold">Your subjects</h2><span className="text-[13px] text-muted-2">{h.plan.planName} plan</span></div>
            {h.subjects.length ? (
              <ul className="mt-4 divide-y divide-line">
                {h.subjects.map(s => (
                  <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 py-3.5">
                    <div className="min-w-0">
                      <p className="font-display text-[16px] font-semibold">{s.name}{s.level && <span className="ml-2 chip bg-[#eef0f5] text-muted">{s.level}</span>}</p>
                      <p className="text-[13px] text-muted">{s.attempted ? `${s.attempted} answered · ${pct(s.accuracy)} accuracy` : 'Not started'}{s.targetGrade ? ` · target ${s.targetGrade}` : ''}</p>
                    </div>
                    {s.available > 0
                      ? <Link href={`/app/practice?subject=${s.id}`} className="btn btn-ghost btn-sm">Practise <ArrowRight className="size-3.5" /></Link>
                      : <span className="text-[13px] text-muted-2">Questions coming soon</span>}
                  </li>
                ))}
              </ul>
            ) : <p className="mt-4 text-muted">No subjects yet. Add them from your profile.</p>}
          </div>
          <div className="card p-6">
            <h2 className="text-[19px] font-semibold">Weakest topics</h2>
            <p className="mt-1 text-[13px] text-muted-2">Topics with at least 3 answers, lowest accuracy first.</p>
            <div className="mt-4">
              <BarList rows={a.weakest.map(t => ({ label: t.topic, value: t.accuracy, detail: `${t.correct}/${t.attempted}` }))} empty="Answer a few more questions and your weakest topics will show up here." />
            </div>
          </div>
        </section>

        <section className="card p-6">
          <div className="mb-4 flex items-center justify-between"><h2 className="text-[19px] font-semibold">Study consistency</h2><Link href="/app/progress" className="text-[14px] font-medium text-blue hover:underline">Full progress</Link></div>
          <ActivityCalendar days={a.days} />
        </section>

        {!a.totals.attempted && (
          <EmptyState title="Your first practice set takes 5 minutes" action={<Link href="/app/practice" className="btn btn-primary">Choose a topic</Link>}>
            Pick a subject and topic, answer a few questions, and you’ll see instant marking with worked solutions.
          </EmptyState>
        )}
      </div>
    </>
  )
}
