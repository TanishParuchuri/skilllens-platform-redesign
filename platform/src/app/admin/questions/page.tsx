import type { Metadata } from 'next'
import Link from 'next/link'
import { Plus } from 'lucide-react'
import { PageHeader } from '@/components/shell/app-shell'
import { EmptyState, StatusChip } from '@/components/ui'
import { CONTENT_ROLES, requirePageRole } from '@/server/auth/current'
import { listQuestions } from '@/server/questions/service'
import { QUESTION_TYPES, TYPE_INFO } from '@/lib/question-types'

export const metadata: Metadata = { title: 'Questions' }
const STATUSES = ['draft', 'in_review', 'approved', 'published', 'archived']

export default async function QuestionsPage({ searchParams }: PageProps<'/admin/questions'>) {
  const u = await requirePageRole(CONTENT_ROLES)
  const sp = await searchParams
  const str = (k: string) => (typeof sp[k] === 'string' ? (sp[k] as string) : '')
  const { rows, total, page, pageSize, banks } = await listQuestions({ id: u.id, roles: u.roles, memberships: u.memberships }, {
    bankId: str('bankId') || null, status: (str('status') || null) as never, type: (str('type') || null) as never,
    difficulty: str('difficulty') ? Number(str('difficulty')) : null, q: str('q') || null, page: Number(str('page') || 1),
  })
  const pages = Math.max(1, Math.ceil(total / pageSize))
  const qs = (patch: Record<string, string | number>) => `?${new URLSearchParams({ ...Object.fromEntries(Object.entries(sp).filter(([, v]) => typeof v === 'string')) as Record<string, string>, ...Object.fromEntries(Object.entries(patch).map(([k, v]) => [k, String(v)])) })}`
  return (
    <>
      <PageHeader eyebrow="Question bank" title="Questions" description={`${total} question${total === 1 ? '' : 's'} match your filters.`}
        actions={<><Link href="/admin/questions/import" className="btn btn-ghost btn-sm">Bulk import</Link><Link href={`/admin/questions/new${str('bankId') ? `?bankId=${str('bankId')}` : ''}`} className="btn btn-primary btn-sm"><Plus className="size-4" />New question</Link></>} />
      <div className="px-5 py-6 sm:px-8">
        <form className="card mb-5 grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-6" role="search">
          <input name="q" defaultValue={str('q')} className="input lg:col-span-2" placeholder="Search text or ID (e.g. Q-7KD2M9X)" aria-label="Search" />
          <select name="bankId" defaultValue={str('bankId')} className="input" aria-label="Module"><option value="">All modules</option>{banks.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}</select>
          <select name="status" defaultValue={str('status')} className="input" aria-label="Status"><option value="">Any status</option>{STATUSES.map(st => <option key={st} value={st}>{st.replace('_', ' ')}</option>)}</select>
          <select name="type" defaultValue={str('type')} className="input" aria-label="Type"><option value="">Any type</option>{QUESTION_TYPES.map(t => <option key={t} value={t}>{TYPE_INFO[t].label}</option>)}</select>
          <div className="flex gap-2"><select name="difficulty" defaultValue={str('difficulty')} className="input" aria-label="Difficulty"><option value="">Any difficulty</option>{[1, 2, 3, 4, 5].map(d => <option key={d} value={d}>Difficulty {d}</option>)}</select><button className="btn btn-dark">Filter</button></div>
        </form>
        {rows.length ? (
          <div className="card overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-[14px]">
              <thead className="border-b border-line bg-paper text-[12.5px] text-muted"><tr><th className="px-5 py-2.5 font-medium">Question</th><th className="px-3 py-2.5 font-medium">Type</th><th className="px-3 py-2.5 font-medium">Topic</th><th className="px-3 py-2.5 font-medium">Diff.</th><th className="px-3 py-2.5 font-medium">Version</th><th className="px-5 py-2.5 font-medium">Status</th></tr></thead>
              <tbody className="divide-y divide-line">
                {rows.map(r => (
                  <tr key={r.id} className="hover:bg-paper/60">
                    <td className="max-w-[360px] px-5 py-3"><Link href={`/admin/questions/${r.id}`} className="block truncate font-medium hover:text-blue">{r.title}</Link><span className="text-[12.5px] text-muted-2">{r.publicId}{r.institutionId ? ' · institution' : ''}</span></td>
                    <td className="px-3 py-3 text-muted">{TYPE_INFO[r.type as keyof typeof TYPE_INFO]?.label}</td>
                    <td className="px-3 py-3 text-muted">{r.topic ?? r.subject ?? '—'}</td>
                    <td className="px-3 py-3 tabular-nums">{r.difficulty}</td>
                    <td className="px-3 py-3 tabular-nums">v{r.latestVersionNo}{r.publishedVersionId && r.status !== 'published' ? <span className="ml-1 text-[12px] text-mint">(live)</span> : ''}</td>
                    <td className="px-5 py-3"><StatusChip status={r.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <EmptyState title="No questions match" action={<Link href="/admin/questions/new" className="btn btn-primary">Write a question</Link>}>Try clearing filters, or add the first question to this module.</EmptyState>}
        {pages > 1 && (
          <nav className="mt-5 flex items-center justify-center gap-3 text-[14px]" aria-label="Pagination">
            {page > 1 && <Link href={qs({ page: page - 1 })} className="btn btn-ghost btn-sm">Previous</Link>}
            <span className="text-muted">Page {page} of {pages}</span>
            {page < pages && <Link href={qs({ page: page + 1 })} className="btn btn-ghost btn-sm">Next</Link>}
          </nav>
        )}
      </div>
    </>
  )
}
