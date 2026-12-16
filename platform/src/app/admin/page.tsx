import type { Metadata } from 'next'
import Link from 'next/link'
import { PageHeader } from '@/components/shell/app-shell'
import { StatusChip } from '@/components/ui'
import { platformOverview } from '@/server/admin/overview'

export const metadata: Metadata = { title: 'Admin overview' }

export default async function AdminHome() {
  const o = await platformOverview()
  const rate = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : '—')
  const tiles: [string, string | number, string][] = [
    ['Registered users', o.users.total, `${o.users.new7} in the last 7 days · ${o.users.new30} in 30`],
    ['Verified', o.users.verified, `${rate(o.users.verified, o.users.total)} verification rate`],
    ['Completed onboarding', o.onboarded, `${rate(o.onboarded, o.users.verified)} of verified users`],
    ['Active students (30 days)', o.active30, `${o.users.students} student accounts`],
    ['Institutions', o.institutions, `${o.users.teachers} teachers · ${o.users.recruiters} recruiters`],
    ['Live global questions', o.live, `${o.answers.last30} answers in 30 days · ${o.answers.total} all time`],
    ['Active subscriptions', o.activeSubscriptions, 'Billing goes live in Phase 11'],
  ]
  return (
    <>
      <PageHeader eyebrow="Admin" title="Platform overview" description="Live figures from the production database." />
      <div className="space-y-6 px-5 py-6 sm:px-8">
        <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {tiles.map(([k, v, d]) => <div key={k} className="card p-5"><p className="text-[13px] text-muted">{k}</p><p className="kpi mt-2">{v}</p><p className="mt-1 text-[12.5px] text-muted-2">{d}</p></div>)}
        </section>
        <section className="grid gap-6 lg:grid-cols-2">
          <div className="card p-6">
            <h2 className="text-[19px] font-semibold">Needs attention</h2>
            <ul className="mt-4 divide-y divide-line">
              <li className="flex items-center justify-between py-3"><span>Pending board requests</span><Link className="font-display font-semibold text-blue" href="/admin/board-requests">{o.pendingRequests}</Link></li>
              <li className="flex items-center justify-between py-3"><span>Questions in review</span><Link className="font-display font-semibold text-blue" href="/admin/questions?status=in_review">{o.questions.find(q => q.status === 'in_review')?.n ?? 0}</Link></li>
              <li className="flex items-center justify-between py-3"><span>Open question reports</span><span className="font-display font-semibold">{o.openReports}</span></li>
            </ul>
          </div>
          <div className="card p-6">
            <h2 className="text-[19px] font-semibold">Global question pipeline</h2>
            <ul className="mt-4 divide-y divide-line">
              {(['draft', 'in_review', 'approved', 'published', 'archived'] as const).map(st => (
                <li key={st} className="flex items-center justify-between py-3"><StatusChip status={st} /><Link href={`/admin/questions?status=${st}`} className="font-display font-semibold tabular-nums hover:text-blue">{o.questions.find(q => q.status === st)?.n ?? 0}</Link></li>
              ))}
            </ul>
          </div>
        </section>
      </div>
    </>
  )
}
