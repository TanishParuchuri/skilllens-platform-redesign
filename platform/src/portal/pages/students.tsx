import Link from 'next/link'
import { PageHeader } from '@/components/shell/app-shell'
import { EmptyState } from '@/components/ui'
import { has } from '@/server/school/access'
import { directory } from '@/server/school/people'
import type { Portal } from '../context'
import { lookups } from '../lookups'
import { fmtDate } from '../ui'
import { ImportStudents, InviteForm, MemberRowActions } from './people-client'

export async function StudentsPage({ p, sp }: { p: Portal; sp: Record<string, string | string[] | undefined> }) {
  const str = (k: string) => (typeof sp[k] === 'string' ? (sp[k] as string) : '')
  const [rows, lk] = await Promise.all([
    directory(p.actor, p.institution.id, 'students', { q: str('q'), classId: str('classId'), departmentId: str('departmentId'), academicYearId: str('academicYearId'), status: str('status') as never }),
    lookups(p),
  ])
  const manage = has(p.access, 'manage_students')
  const name = (list: { id: string; name?: string; label?: string }[], id: string | null) => (id ? list.find(x => x.id === id)?.name ?? list.find(x => x.id === id)?.label ?? '—' : '—')
  const counts = { active: rows.filter(r => r.status === 'active').length, invited: rows.filter(r => r.status === 'invited' || r.status === 'expired').length, unverified: rows.filter(r => r.emailVerified === false).length }
  return (
    <>
      <PageHeader eyebrow={p.institution.name} title="Students" description={`${counts.active} active · ${counts.invited} invited${counts.unverified ? ` · ${counts.unverified} unverified` : ''}`} />
      <div className="grid gap-6 px-5 py-6 sm:px-8 2xl:grid-cols-[1fr_380px]">
        <div className="min-w-0 space-y-4">
          <form className="card grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-6" role="search">
            <input name="q" defaultValue={str('q')} className="input lg:col-span-2" placeholder="Search name, email or roll number" aria-label="Search" />
            <select name="classId" defaultValue={str('classId')} className="input" aria-label="Class"><option value="">All classes</option>{lk.classes.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
            <select name="departmentId" defaultValue={str('departmentId')} className="input" aria-label="Department"><option value="">All departments</option>{lk.departments.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
            <select name="status" defaultValue={str('status')} className="input" aria-label="Status"><option value="">Any status</option><option value="active">Active</option><option value="invited">Invited</option><option value="unverified">Unverified email</option><option value="deactivated">Deactivated</option></select>
            <div className="flex gap-2"><select name="academicYearId" defaultValue={str('academicYearId')} className="input" aria-label="Academic year"><option value="">Any year</option>{lk.years.map(y => <option key={y.id} value={y.id}>{y.label}</option>)}</select><button className="btn btn-dark">Filter</button></div>
          </form>
          {rows.length ? (
            <div className="card overflow-x-auto">
              <table className="w-full min-w-[860px] text-left text-[14px]">
                <thead className="border-b border-line bg-paper text-[12.5px] text-muted"><tr><th className="px-5 py-2.5 font-medium">Student</th><th className="px-3 py-2.5 font-medium">Roll no.</th><th className="px-3 py-2.5 font-medium">Classes</th><th className="px-3 py-2.5 font-medium">Department · year</th><th className="px-3 py-2.5 font-medium">Status</th><th className="px-5 py-2.5 text-right font-medium">Actions</th></tr></thead>
                <tbody className="divide-y divide-line">
                  {rows.map(r => (
                    <tr key={r.key} className={r.status === 'deactivated' ? 'opacity-60' : ''}>
                      <td className="px-5 py-3">{r.userId ? <Link href={`${p.base}/reports/students/${r.userId}`} className="font-medium hover:text-blue">{r.fullName ?? r.email}</Link> : <span className="font-medium">{r.fullName ?? '—'}</span>}<span className="block text-[12.5px] text-muted-2">{r.email}</span></td>
                      <td className="px-3 py-3 tabular-nums">{r.externalId ?? '—'}</td>
                      <td className="px-3 py-3 text-muted">{r.classIds.map(id => name(lk.classes, id)).join(', ') || '—'}</td>
                      <td className="px-3 py-3 text-muted">{name(lk.departments, r.departmentId)} · {name(lk.years, r.academicYearId)}</td>
                      <td className="px-3 py-3">
                        {r.status === 'active' && (r.emailVerified ? <span className="chip bg-mint-50 text-[#0a7a59]">Active</span> : <span className="chip bg-amber-50 text-[#8a5a00]">Unverified</span>)}
                        {r.status === 'invited' && <span className="chip bg-blue-50 text-[#1f4fc2]">Invited</span>}
                        {r.status === 'expired' && <span className="chip bg-rose-50 text-[#a61e1e]">Invite expired</span>}
                        {r.status === 'deactivated' && <span className="chip bg-[#eef0f5] text-muted">Deactivated</span>}
                        <span className="block text-[12px] text-muted-2">{r.kind === 'member' ? (r.lastLoginAt ? `Last login ${fmtDate(r.lastLoginAt, false)}` : 'Never logged in') : `Invited ${fmtDate(r.joinedAt, false)}`}</span>
                      </td>
                      <td className="px-5 py-3 text-right">{manage && <MemberRowActions inst={p.institution.id} row={JSON.parse(JSON.stringify(r))} lk={lk} kind="student" />}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <EmptyState title="No students match">Invite students one by one, or import your roster from a spreadsheet.</EmptyState>}
        </div>
        {manage && (
          <aside className="space-y-6">
            <div className="card p-6"><h2 className="mb-4 text-[18px] font-semibold">Invite a student</h2><InviteForm inst={p.institution.id} lk={lk} role="student" /></div>
            <div className="card p-6"><h2 className="mb-1 text-[18px] font-semibold">Import a roster</h2><p className="mb-4 text-[13.5px] text-muted">CSV or XLSX with columns <code>full_name, email, roll_number, class, department, academic_year</code>. Classes and departments must exist first. Each student gets an email invitation.</p><ImportStudents inst={p.institution.id} /></div>
          </aside>
        )}
      </div>
    </>
  )
}
