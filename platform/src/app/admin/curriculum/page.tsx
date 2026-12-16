import type { Metadata } from 'next'
import Link from 'next/link'
import { PageHeader } from '@/components/shell/app-shell'
import { StatusChip } from '@/components/ui'
import { listChildren } from '@/server/curriculum/service'
import { BOARD_CATEGORIES } from '@/lib/curriculum-levels'
import { NodeForm } from './node-form'

export const metadata: Metadata = { title: 'Curriculum' }

export default async function CurriculumRoot({ searchParams }: PageProps<'/admin/curriculum'>) {
  const sp = await searchParams
  const showArchived = sp.archived === '1'
  const [boards, years] = await Promise.all([listChildren('board', null, { includeArchived: showArchived }), listChildren('academic_year', null, { includeArchived: showArchived })])
  const cat = (c: string) => BOARD_CATEGORIES.find(x => x.value === c)?.label ?? c
  return (
    <>
      <PageHeader eyebrow="Curriculum" title="Boards and examinations" description="Everything students can choose is configured here — no code changes needed to add a board, exam, subject or topic."
        actions={<Link href={showArchived ? '/admin/curriculum' : '/admin/curriculum?archived=1'} className="btn btn-ghost btn-sm">{showArchived ? 'Hide archived' : 'Show archived'}</Link>} />
      <div className="grid gap-6 px-5 py-6 sm:px-8 xl:grid-cols-[1fr_420px]">
        <section className="card overflow-hidden">
          <table className="w-full text-left text-[14px]">
            <thead className="border-b border-line bg-paper text-[12.5px] text-muted"><tr><th className="px-5 py-2.5 font-medium">Board / exam body</th><th className="px-3 py-2.5 font-medium">Category</th><th className="px-3 py-2.5 font-medium">Status</th></tr></thead>
            <tbody className="divide-y divide-line">
              {boards.map(b => (
                <tr key={b.id} className="hover:bg-paper/60">
                  <td className="px-5 py-3"><Link href={`/admin/curriculum/board/${b.id}`} className="font-medium hover:text-blue">{b.name}</Link><span className="ml-2 text-muted-2">{b.code}</span></td>
                  <td className="px-3 py-3 text-muted">{cat(b.category)}</td>
                  <td className="px-3 py-3"><StatusChip status={b.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
        <aside className="space-y-6">
          <div className="card p-6"><h2 className="mb-4 text-[17px] font-semibold">Add a board or exam body</h2><NodeForm level="board" /></div>
          <div className="card p-6">
            <h2 className="text-[17px] font-semibold">Academic years</h2>
            <ul className="my-3 divide-y divide-line text-[14px]">{years.map(y => <li key={y.id} className="flex justify-between py-2"><span>{y.label}</span><span className="text-muted-2">{y.startsOn} → {y.endsOn}</span></li>)}</ul>
            <NodeForm level="academic_year" />
          </div>
        </aside>
      </div>
    </>
  )
}
