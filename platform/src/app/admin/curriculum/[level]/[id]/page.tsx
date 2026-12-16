import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ChevronRight } from 'lucide-react'
import { PageHeader } from '@/components/shell/app-shell'
import { StatusChip } from '@/components/ui'
import { ancestry, getNode, listChildren, refOptions } from '@/server/curriculum/service'
import { LEVELS, isLevelKey, type LevelKey } from '@/lib/curriculum-levels'
import { NodeForm, StatusToggle } from '../../node-form'

export const metadata: Metadata = { title: 'Curriculum' }

async function refsFor(level: LevelKey, parentId: string | null) {
  const out: Record<string, { value: string; label: string }[]> = {}
  for (const f of LEVELS[level].fields.filter(f => f.type === 'ref')) out[f.name] = await refOptions(level, parentId, f.ref!)
  return out
}

export default async function NodePage({ params }: PageProps<'/admin/curriculum/[level]/[id]'>) {
  const { level, id } = await params
  if (!isLevelKey(level) || !/^[0-9a-f-]{36}$/.test(id)) notFound()
  const node = await getNode(level, id)
  if (!node) notFound()
  const def = LEVELS[level]
  const [trail, ownRefs] = await Promise.all([ancestry(level, id), refsFor(level, def.parentField ? node[def.parentField] : null)])
  const children = await Promise.all(def.children.map(async c => ({
    level: c, rows: await listChildren(c, id, { includeArchived: true }), refs: await refsFor(c, id),
  })))
  return (
    <>
      <PageHeader eyebrow={def.label} title={String(node[def.titleField])}
        description={
          <nav aria-label="Breadcrumb" className="mt-1 flex flex-wrap items-center gap-1 text-[14px]">
            <Link href="/admin/curriculum" className="hover:text-blue">Curriculum</Link>
            {trail.slice(0, -1).map(t => <span key={t.id} className="flex items-center gap-1"><ChevronRight className="size-3.5" aria-hidden /><Link href={`/admin/curriculum/${t.level}/${t.id}`} className="hover:text-blue">{t.title}</Link></span>)}
          </nav>
        }
        actions={<><StatusChip status={node.status} /><StatusToggle level={level} id={id} status={node.status} /></>} />
      <div className="grid gap-6 px-5 py-6 sm:px-8 xl:grid-cols-[1fr_440px]">
        <div className="space-y-6">
          {children.map(ch => {
            const cdef = LEVELS[ch.level]
            return (
              <section key={ch.level} className="card overflow-hidden">
                <div className="flex items-center justify-between px-5 pt-5"><h2 className="text-[17px] font-semibold">{cdef.plural}</h2><span className="text-[13px] text-muted-2">{ch.rows.length}</span></div>
                {ch.rows.length ? (
                  <ul className="mt-3 divide-y divide-line border-t border-line">
                    {ch.rows.map(r => (
                      <li key={r.id} className="flex items-center justify-between gap-3 px-5 py-2.5 text-[14px]">
                        <span className="min-w-0 truncate">
                          {r.code && <span className="mr-2 text-muted-2">{r.code}</span>}
                          {cdef.children.length ? <Link href={`/admin/curriculum/${ch.level}/${r.id}`} className="font-medium hover:text-blue">{String(r[cdef.titleField])}</Link> : <span>{String(r[cdef.titleField])}</span>}
                        </span>
                        <span className="flex shrink-0 items-center gap-2">
                          {r.status !== 'active' && <StatusChip status={r.status} />}
                          <Link href={`/admin/curriculum/${ch.level}/${r.id}`} className="text-[13px] text-muted hover:text-blue">Edit</Link>
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : <p className="px-5 pb-1 pt-2 text-[14px] text-muted-2">None yet.</p>}
                <details className="border-t border-line px-5 py-4">
                  <summary className="cursor-pointer text-[14px] font-medium text-blue">Add {cdef.label.toLowerCase()}</summary>
                  <div className="mt-4"><NodeForm level={ch.level} parentId={id} refOptions={ch.refs} /></div>
                </details>
              </section>
            )
          })}
          {!children.length && <p className="text-muted">This is the lowest level of the hierarchy.</p>}
        </div>
        <aside className="card h-fit p-6">
          <h2 className="mb-4 text-[17px] font-semibold">Details</h2>
          <NodeForm level={level} id={id} values={node} refOptions={ownRefs} />
        </aside>
      </div>
    </>
  )
}
