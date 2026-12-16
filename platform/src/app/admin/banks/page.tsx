import type { Metadata } from 'next'
import Link from 'next/link'
import { asc, eq, sql } from 'drizzle-orm'
import { db } from '@/db'
import * as s from '@/db/schema'
import { PageHeader } from '@/components/shell/app-shell'
import { StatusChip } from '@/components/ui'
import { CONTENT_ROLES, requirePageRole } from '@/server/auth/current'
import { listManageableBanks } from '@/server/questions/service'
import { BankForm, BankStatus } from './bank-form'

export const metadata: Metadata = { title: 'Question banks' }

export default async function BanksPage() {
  const u = await requirePageRole(CONTENT_ROLES)
  const banks = await listManageableBanks({ id: u.id, roles: u.roles, memberships: u.memberships })
  const subjects = await db.select({ id: s.subjects.id, name: s.subjects.name, qualification: s.qualifications.name, board: s.educationBoards.shortName })
    .from(s.subjects).innerJoin(s.qualifications, eq(s.qualifications.id, s.subjects.qualificationId)).innerJoin(s.educationBoards, eq(s.educationBoards.id, s.qualifications.boardId))
    .where(sql`${s.subjects.status} = 'active'`).orderBy(asc(s.educationBoards.sortOrder), asc(s.qualifications.sortOrder), asc(s.subjects.sortOrder))
  const counts = await db.select({ bankId: s.questions.bankId, total: sql<number>`count(*)::int`, live: sql<number>`count(${s.questions.publishedVersionId})::int` })
    .from(s.questions).where(sql`${s.questions.institutionId} is null`).groupBy(s.questions.bankId)
  const subjectName = (id: string | null) => { const x = subjects.find(y => y.id === id); return x ? `${x.board} · ${x.qualification} · ${x.name}` : '—' }
  return (
    <>
      <PageHeader eyebrow="Question bank" title="Question bank modules" description="A module groups questions for one exam or subject (e.g. “SAT Advanced Mathematics”). Published modules appear to students automatically, gated by their plan tier." />
      <div className="grid gap-6 px-5 py-6 sm:px-8 xl:grid-cols-[1fr_400px]">
        <section className="card overflow-hidden">
          <table className="w-full text-left text-[14px]">
            <thead className="border-b border-line bg-paper text-[12.5px] text-muted"><tr><th className="px-5 py-2.5 font-medium">Module</th><th className="px-3 py-2.5 font-medium">Subject</th><th className="px-3 py-2.5 font-medium">Tier</th><th className="px-3 py-2.5 text-right font-medium">Live / total</th><th className="px-5 py-2.5 font-medium">Status</th></tr></thead>
            <tbody className="divide-y divide-line">
              {banks.map(b => {
                const c = counts.find(x => x.bankId === b.id)
                return (
                  <tr key={b.id}>
                    <td className="px-5 py-3"><Link href={`/admin/questions?bankId=${b.id}`} className="font-medium hover:text-blue">{b.name}</Link><span className="block text-[12.5px] text-muted-2">{b.ownerType === 'institution' ? 'Institution-owned' : 'SkillLens global'}</span></td>
                    <td className="px-3 py-3 text-muted">{subjectName(b.subjectId)}</td>
                    <td className="px-3 py-3 capitalize">{b.accessTier}</td>
                    <td className="px-3 py-3 text-right tabular-nums">{c?.live ?? 0} / {c?.total ?? 0}</td>
                    <td className="px-5 py-3"><div className="flex items-center gap-2"><StatusChip status={b.status} /><BankStatus id={b.id} status={b.status} /></div></td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </section>
        <aside className="card h-fit p-6">
          <h2 className="mb-4 text-[17px] font-semibold">New module</h2>
          <BankForm subjects={subjects.map(x => ({ id: x.id, label: `${x.board} · ${x.qualification} · ${x.name}` }))} />
        </aside>
      </div>
    </>
  )
}
