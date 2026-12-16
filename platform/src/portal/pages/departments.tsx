import { PageHeader } from '@/components/shell/app-shell'
import { EmptyState } from '@/components/ui'
import { listDepartments } from '@/server/school/classes'
import type { Portal } from '../context'
import { DepartmentForm, DepartmentRow } from './departments-client'

export async function DepartmentsPage({ p }: { p: Portal }) {
  const deps = await listDepartments(p.actor, p.institution.id)
  return (
    <>
      <PageHeader eyebrow={p.institution.name} title="Departments" description="Group staff and students (e.g. Science, Commerce, Humanities) to compare performance across departments." />
      <div className="grid gap-6 px-5 py-6 sm:px-8 xl:grid-cols-[1fr_360px]">
        {deps.length ? (
          <ul className="card divide-y divide-line">{deps.map(d => <DepartmentRow key={d.id} inst={p.institution.id} d={{ id: d.id, name: d.name, students: d.students, staff: d.staff }} />)}</ul>
        ) : <EmptyState title="No departments yet">Departments are optional, but they unlock department-wise reports.</EmptyState>}
        <aside className="card h-fit p-6"><h2 className="mb-4 text-[18px] font-semibold">Add department</h2><DepartmentForm inst={p.institution.id} /></aside>
      </div>
    </>
  )
}
