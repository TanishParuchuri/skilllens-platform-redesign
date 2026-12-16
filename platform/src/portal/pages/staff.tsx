import { PageHeader } from '@/components/shell/app-shell'
import { EmptyState } from '@/components/ui'
import { ROLE_DEFAULTS } from '@/lib/school-permissions'
import { directory } from '@/server/school/people'
import type { Portal } from '../context'
import { lookups } from '../lookups'
import { fmtDate } from '../ui'
import { InviteForm, MemberRowActions } from './people-client'

const ROLE: Record<string, string> = { teacher: 'Teacher', department_head: 'Department head', institution_admin: 'Administrator' }

export async function StaffPage({ p, sp }: { p: Portal; sp: Record<string, string | string[] | undefined> }) {
  const q = typeof sp.q === 'string' ? sp.q : ''
  const [rows, lk] = await Promise.all([directory(p.actor, p.institution.id, 'staff', { q }), lookups(p)])
  return (
    <>
      <PageHeader eyebrow={p.institution.name} title="Teachers & staff" description="Invite staff, choose what each person may do, and assign the classes they teach." />
      <div className="grid gap-6 px-5 py-6 sm:px-8 2xl:grid-cols-[1fr_420px]">
        <div className="min-w-0 space-y-4">
          <form className="card flex gap-2 p-4" role="search"><input name="q" defaultValue={q} className="input" placeholder="Search staff" aria-label="Search staff" /><button className="btn btn-dark">Search</button></form>
          {rows.length ? (
            <div className="card overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-[14px]">
                <thead className="border-b border-line bg-paper text-[12.5px] text-muted"><tr><th className="px-5 py-2.5 font-medium">Name</th><th className="px-3 py-2.5 font-medium">Role</th><th className="px-3 py-2.5 font-medium">Classes</th><th className="px-3 py-2.5 font-medium">Permissions</th><th className="px-3 py-2.5 font-medium">Status</th><th className="px-5 py-2.5 text-right font-medium">Actions</th></tr></thead>
                <tbody className="divide-y divide-line">
                  {rows.map(r => (
                    <tr key={r.key} className={r.status === 'deactivated' ? 'opacity-60' : ''}>
                      <td className="px-5 py-3"><span className="font-medium">{r.fullName ?? '—'}</span><span className="block text-[12.5px] text-muted-2">{r.email}</span></td>
                      <td className="px-3 py-3">{ROLE[r.role] ?? r.role}</td>
                      <td className="px-3 py-3 text-muted">{r.classIds.map(id => lk.classes.find(c => c.id === id)?.name).filter(Boolean).join(', ') || '—'}</td>
                      <td className="px-3 py-3 text-muted">{r.role === 'institution_admin' ? 'All' : r.permissions ? `Custom (${r.permissions.length})` : `Standard (${ROLE_DEFAULTS[r.role as 'teacher'].length})`}</td>
                      <td className="px-3 py-3">{r.status === 'active' ? <span className="chip bg-mint-50 text-[#0a7a59]">Active</span> : r.status === 'deactivated' ? <span className="chip bg-[#eef0f5] text-muted">Deactivated</span> : <span className="chip bg-blue-50 text-[#1f4fc2]">Invited {fmtDate(r.joinedAt, false)}</span>}</td>
                      <td className="px-5 py-3 text-right">{r.userId !== p.user.id && <MemberRowActions inst={p.institution.id} row={JSON.parse(JSON.stringify(r))} lk={lk} kind="staff" />}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <EmptyState title="No staff yet">Invite your first teacher using the form.</EmptyState>}
        </div>
        <aside className="card h-fit p-6"><h2 className="mb-4 text-[18px] font-semibold">Invite staff</h2><InviteForm inst={p.institution.id} lk={lk} role="staff" /></aside>
      </div>
    </>
  )
}
