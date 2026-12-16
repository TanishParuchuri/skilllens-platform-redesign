import Link from 'next/link'
import { notFound } from 'next/navigation'
import { PageHeader } from '@/components/shell/app-shell'
import { EmptyState } from '@/components/ui'
import { AppError } from '@/server/errors'
import { has } from '@/server/school/access'
import { getClass, listClasses } from '@/server/school/classes'
import { directory } from '@/server/school/people'
import type { Portal } from '../context'
import { lookups } from '../lookups'
import { fmtDate } from '../ui'
import { ArchiveClassButton, ClassForm, RosterAdd, RosterRemove } from './classes-client'

export async function ClassesPage({ p, sp }: { p: Portal; sp: Record<string, string | string[] | undefined> }) {
  const showArchived = sp.archived === '1'
  const [classes, lk] = await Promise.all([listClasses(p.actor, p.institution.id, { includeArchived: showArchived, mineOnly: p.base === '/teach' }), lookups(p)])
  const canCreate = has(p.access, 'manage_classes') || has(p.access, 'manage_own_classes')
  return (
    <>
      <PageHeader eyebrow={p.institution.name} title={p.base === '/teach' ? 'My classes' : 'Classes & batches'}
        description="Classes are your regular sections; batches are flexible groups such as a JEE crash course or a remedial group."
        actions={<Link href={showArchived ? `${p.base}/classes` : `${p.base}/classes?archived=1`} className="btn btn-ghost btn-sm">{showArchived ? 'Hide archived' : 'Show archived'}</Link>} />
      <div className="grid gap-6 px-5 py-6 sm:px-8 xl:grid-cols-[1fr_380px]">
        <div className="min-w-0">
          {classes.length ? (
            <div className="grid gap-4 sm:grid-cols-2 2xl:grid-cols-3">
              {classes.map(c => (
                <Link key={c.id} href={`${p.base}/classes/${c.id}`} className={`card group p-5 transition hover:border-blue ${c.status === 'archived' ? 'opacity-60' : ''}`}>
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="text-[19px] font-semibold group-hover:text-blue">{c.name}</h2>
                    <span className={`chip ${c.kind === 'batch' ? 'bg-violet/10 text-violet' : 'bg-blue-50 text-[#1f4fc2]'}`}>{c.kind}</span>
                  </div>
                  <p className="mt-1 text-[13px] text-muted">{[c.code, c.subject, c.department, c.year].filter(Boolean).join(' · ') || 'No subject set'}</p>
                  <div className="mt-5 flex items-end justify-between text-[13px] text-muted">
                    <span><b className="font-display text-[24px] text-ink">{c.students}</b> {c.students === 1 ? 'student' : 'students'}</span>
                    <span className="truncate text-right">{c.teachers.map(t => t.name).join(', ') || 'No teacher yet'}</span>
                  </div>
                </Link>
              ))}
            </div>
          ) : <EmptyState title="No classes yet">Create your first class or batch, then add students and assign assessments.</EmptyState>}
        </div>
        {canCreate && <aside className="card h-fit p-6"><h2 className="mb-4 text-[18px] font-semibold">New class or batch</h2><ClassForm inst={p.institution.id} base={p.base} lk={lk} /></aside>}
      </div>
    </>
  )
}

export async function ClassDetailPage({ p, id }: { p: Portal; id: string }) {
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound()
  const data = await getClass(p.actor, p.institution.id, id).catch(e => { if (e instanceof AppError && e.code === 'NOT_FOUND') notFound(); throw e })
  const lk = await lookups(p)
  const candidates = data.canManage ? (await directory(p.actor, p.institution.id, 'students', { status: 'active' })).filter(r => r.userId && !data.students.some(s => s.userId === r.userId)) : []
  const staff = data.canManage && has(p.access, 'manage_classes') && has(p.access, 'manage_teachers') ? (await directory(p.actor, p.institution.id, 'staff')).filter(r => r.userId && r.status === 'active' && !data.teachers.some(t => t.userId === r.userId)) : []
  const c = data.class
  return (
    <>
      <PageHeader eyebrow={c.kind === 'batch' ? 'Batch' : 'Class'} title={c.name} description={c.description ?? undefined}
        actions={<>
          <Link href={`${p.base}/reports/classes/${c.id}`} className="btn btn-ghost btn-sm">Class report</Link>
          <Link href={`${p.base}/assessments/new`} className="btn btn-primary btn-sm">New assessment</Link>
          {data.canManage && <ArchiveClassButton inst={p.institution.id} id={c.id} archived={c.status === 'archived'} />}
        </>} />
      <div className="grid gap-6 px-5 py-6 sm:px-8 xl:grid-cols-[1fr_380px]">
        <div className="min-w-0 space-y-6">
          <section className="card overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-4"><h2 className="text-[18px] font-semibold">Students ({data.students.length})</h2>{data.canManage && <RosterAdd inst={p.institution.id} classId={c.id} role="student" options={candidates.map(r => ({ id: r.userId!, label: `${r.fullName ?? r.email}${r.externalId ? ` · ${r.externalId}` : ''}` }))} />}</div>
            {data.students.length ? (
              <table className="w-full text-left text-[14px]">
                <thead className="border-y border-line bg-paper text-[12.5px] text-muted"><tr><th className="px-5 py-2 font-medium">Student</th><th className="px-3 py-2 font-medium">Roll no.</th><th className="px-3 py-2 font-medium">Last login</th><th className="px-5 py-2" /></tr></thead>
                <tbody className="divide-y divide-line">{data.students.map(s => (
                  <tr key={s.userId} className={s.active ? '' : 'opacity-60'}>
                    <td className="px-5 py-2.5"><Link href={`${p.base}/reports/students/${s.userId}`} className="font-medium hover:text-blue">{s.fullName}</Link><span className="block text-[12.5px] text-muted-2">{s.email}{s.active ? '' : ' · deactivated'}</span></td>
                    <td className="px-3 py-2.5 tabular-nums">{s.externalId ?? '—'}</td>
                    <td className="px-3 py-2.5 text-muted">{s.lastLoginAt ? fmtDate(s.lastLoginAt, false) : 'Never'}</td>
                    <td className="px-5 py-2.5 text-right">{data.canManage && <RosterRemove inst={p.institution.id} classId={c.id} userId={s.userId} name={s.fullName} />}</td>
                  </tr>
                ))}</tbody>
              </table>
            ) : <p className="px-5 pb-5 text-[14px] text-muted">No students yet.{data.canManage ? ' Add active students, or invite new ones from the Students page.' : ''}</p>}
          </section>
        </div>
        <aside className="space-y-6">
          <section className="card p-6">
            <div className="mb-3 flex items-center justify-between"><h2 className="text-[18px] font-semibold">Teachers</h2>{staff.length > 0 && <RosterAdd inst={p.institution.id} classId={c.id} role="teacher" options={staff.map(r => ({ id: r.userId!, label: r.fullName ?? r.email }))} />}</div>
            <ul className="space-y-2 text-[14px]">{data.teachers.map(t => <li key={t.userId} className="flex justify-between"><span>{t.fullName}<span className="block text-[12.5px] text-muted-2">{t.email}</span></span>{data.canManage && has(p.access, 'manage_classes') && <RosterRemove inst={p.institution.id} classId={c.id} userId={t.userId} name={t.fullName} />}</li>)}</ul>
            {!data.teachers.length && <p className="text-[14px] text-muted">No teacher assigned.</p>}
          </section>
          {data.canManage && <section className="card p-6"><h2 className="mb-4 text-[18px] font-semibold">Details</h2><ClassForm inst={p.institution.id} base={p.base} lk={lk} values={JSON.parse(JSON.stringify(c))} /></section>}
        </aside>
      </div>
    </>
  )
}
