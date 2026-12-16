import type { Metadata } from 'next'
import Link from 'next/link'
import { ActivityCalendar, BarList } from '@/components/charts'
import { PageHeader } from '@/components/shell/app-shell'
import { requirePageUser } from '@/server/auth/current'
import { studentAnalytics } from '@/server/practice/service'

export const metadata: Metadata = { title: 'Progress' }
const DIFF = ['Very easy', 'Easy', 'Medium', 'Hard', 'Very hard']
const pct = (n: number, d: number) => (d ? `${Math.round((n / d) * 100)}%` : '—')

export default async function ProgressPage() {
  const user = await requirePageUser({ onboarded: true })
  const a = await studentAnalytics({ id: user.id, memberships: user.memberships })
  const studySeconds = a.days.reduce((s, d) => s + d.activeSeconds, 0)
  const topics = [...a.byTopic].sort((x, y) => x.correct / x.attempted - y.correct / y.attempted)
  return (
    <>
      <PageHeader eyebrow="Progress" title="How you’re doing" description="Built only from questions you’ve answered. Teacher-marked answers count once they are marked." />
      <div className="space-y-6 px-5 py-6 sm:px-8">
        <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[
            ['Questions attempted', String(a.totals.attempted)],
            ['Accuracy', pct(a.totals.correct, a.totals.correct + a.totals.incorrect)],
            ['Average time per question', a.totals.avgMs ? `${Math.round(a.totals.avgMs / 1000)}s` : '—'],
            ['Active study time (120 days)', `${Math.round(studySeconds / 360) / 10} h`],
          ].map(([k, v]) => <div key={k} className="card p-5"><p className="text-[13px] text-muted">{k}</p><p className="kpi mt-2">{v}</p></div>)}
        </section>
        <section className="grid gap-6 xl:grid-cols-2">
          <div className="card p-6">
            <h2 className="text-[19px] font-semibold">Accuracy by subject</h2>
            <div className="mt-4"><BarList rows={a.bySubject.map(s => ({ label: s.subject, value: s.attempted ? s.correct / s.attempted : 0, detail: `${s.correct}/${s.attempted}` }))} /></div>
          </div>
          <div className="card p-6">
            <h2 className="text-[19px] font-semibold">Accuracy by difficulty</h2>
            <div className="mt-4"><BarList rows={a.byDifficulty.map(d => ({ label: DIFF[d.difficulty - 1], value: d.attempted ? d.correct / d.attempted : 0, detail: `${d.correct}/${d.attempted}` }))} /></div>
          </div>
        </section>
        <section className="card p-6">
          <h2 className="mb-4 text-[19px] font-semibold">Study consistency</h2>
          <ActivityCalendar days={a.days} />
          <p className="mt-3 text-[14px] text-muted">Current streak <b className="text-ink">{a.streak?.currentStreak ?? 0}</b> {a.streak?.currentStreak === 1 ? 'day' : 'days'} · longest <b className="text-ink">{a.streak?.longestStreak ?? 0}</b> {a.streak?.longestStreak === 1 ? 'day' : 'days'}</p>
        </section>
        <section className="card overflow-hidden">
          <h2 className="px-6 pt-6 text-[19px] font-semibold">Topic performance</h2>
          <p className="px-6 text-[13px] text-muted-2">Weakest first. Select a topic to practise it.</p>
          {topics.length ? (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-[14px]">
                <thead className="border-y border-line bg-paper text-[12.5px] text-muted"><tr><th className="px-6 py-2.5 font-medium">Topic</th><th className="px-3 py-2.5 font-medium">Subject</th><th className="px-3 py-2.5 text-right font-medium">Answered</th><th className="px-3 py-2.5 text-right font-medium">Correct</th><th className="px-6 py-2.5 text-right font-medium">Accuracy</th></tr></thead>
                <tbody className="divide-y divide-line">
                  {topics.map(t => (
                    <tr key={t.topicId}>
                      <td className="px-6 py-2.5"><Link className="font-medium hover:text-blue" href={`/app/practice?topic=${t.topicId}`}>{t.topic}</Link></td>
                      <td className="px-3 py-2.5 text-muted">{t.subject}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums">{t.attempted}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums">{t.correct}</td>
                      <td className="px-6 py-2.5 text-right font-display font-semibold tabular-nums">{pct(t.correct, t.attempted)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <p className="px-6 pb-6 pt-3 text-muted">No topic data yet.</p>}
        </section>
        <section className="grid gap-6 xl:grid-cols-2">
          <div className="card p-6">
            <h2 className="text-[19px] font-semibold">Badges</h2>
            {a.achievements.length ? (
              <ul className="mt-4 space-y-3">{a.achievements.map(x => <li key={x.name} className="flex gap-3"><span aria-hidden>🏅</span><span><b className="font-display">{x.name}</b><span className="block text-[13px] text-muted">{x.description}</span></span></li>)}</ul>
            ) : <p className="mt-3 text-muted">Answer your first question correctly to earn “First steps”.</p>}
          </div>
          <div className="card p-6">
            <h2 className="text-[19px] font-semibold">Recent sessions</h2>
            {a.recent.length ? (
              <ul className="mt-3 divide-y divide-line">
                {a.recent.map(r => (
                  <li key={r.id} className="flex items-center justify-between py-2.5 text-[14px]">
                    <span>{new Date(r.startedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })} · {r.mode.replace('_', ' ')}</span>
                    <span className="flex items-center gap-3">
                      <span className="tabular-nums text-muted">{r.score ?? '—'} / {r.maxScore}</span>
                      <Link className="font-medium text-blue hover:underline" href={`/app/practice/${r.id}`}>{r.status === 'in_progress' ? 'Resume' : 'Review'}</Link>
                    </span>
                  </li>
                ))}
              </ul>
            ) : <p className="mt-3 text-muted">No sessions yet.</p>}
          </div>
        </section>
      </div>
    </>
  )
}
