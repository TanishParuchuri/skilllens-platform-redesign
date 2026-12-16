import type { Metadata } from 'next'
import { PageHeader } from '@/components/shell/app-shell'
import { EmptyState, StatusChip } from '@/components/ui'
import { requireRole, CONTENT_ROLES } from '@/server/auth/current'
import { listBoardRequests } from '@/server/admin/board-requests'
import { activeBoards } from '@/server/curriculum/service'
import { ResolveForm } from './resolve-form'

export const metadata: Metadata = { title: 'Board requests' }

export default async function BoardRequestsPage() {
  const u = await requireRole(CONTENT_ROLES)
  const actor = { id: u.id, roles: u.roles, memberships: [] }
  const [rows, boards] = await Promise.all([listBoardRequests(actor), activeBoards()])
  const pending = rows.filter(r => r.req.status === 'pending')
  const done = rows.filter(r => r.req.status !== 'pending')
  return (
    <>
      <PageHeader eyebrow="Curriculum" title="Board requests" description="Submitted by students who chose “My board is not listed” during onboarding." />
      <div className="space-y-6 px-5 py-6 sm:px-8">
        {!pending.length && <EmptyState title="No pending requests">New requests appear here and in your notifications.</EmptyState>}
        {pending.map(({ req, user }) => (
          <article key={req.id} className="card p-6" id={req.id}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-[20px] font-semibold">{req.boardName}</h2>
                <p className="text-[14px] text-muted">{req.country}{req.qualification ? ` · ${req.qualification}` : ''}{req.gradeOrClass ? ` · ${req.gradeOrClass}` : ''}</p>
              </div>
              <div className="text-right text-[13px] text-muted"><StatusChip status={req.status} /><p className="mt-1">{user?.fullName ?? 'Deleted user'} · {new Date(req.createdAt).toLocaleDateString('en-IN')}</p></div>
            </div>
            <dl className="mt-4 grid gap-2 text-[14px] sm:grid-cols-2">
              {req.examinationSystem && <div><dt className="text-muted">Examination system</dt><dd>{req.examinationSystem}</dd></div>}
              {req.details && <div className="sm:col-span-2"><dt className="text-muted">Details</dt><dd className="whitespace-pre-line">{req.details}</dd></div>}
              {req.suggestions && <div className="sm:col-span-2"><dt className="text-muted">Suggestions</dt><dd className="whitespace-pre-line">{req.suggestions}</dd></div>}
            </dl>
            <ResolveForm id={req.id} boardName={req.boardName} country={req.country} boards={boards.map(b => ({ id: b.id, name: b.name }))} />
          </article>
        ))}
        {done.length > 0 && (
          <section className="card overflow-hidden">
            <h2 className="px-6 pt-5 text-[17px] font-semibold">Resolved</h2>
            <ul className="mt-3 divide-y divide-line border-t border-line">
              {done.map(({ req }) => (
                <li key={req.id} className="flex flex-wrap items-center justify-between gap-2 px-6 py-3 text-[14px]">
                  <span>{req.boardName} <span className="text-muted">· {req.country}</span></span>
                  <span className="flex items-center gap-3"><span className="text-muted-2">{req.resolutionNote}</span><StatusChip status={req.status} /></span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </>
  )
}
