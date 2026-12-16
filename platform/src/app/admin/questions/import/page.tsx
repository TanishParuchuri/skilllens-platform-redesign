import type { Metadata } from 'next'
import { PageHeader } from '@/components/shell/app-shell'
import { CONTENT_ROLES, requirePageRole } from '@/server/auth/current'
import { IMPORT_COLUMNS } from '@/server/questions/import'
import { editorLookups } from '../editor-data'
import { ImportForm } from './import-form'

export const metadata: Metadata = { title: 'Bulk import' }

export default async function ImportPage() {
  const u = await requirePageRole(CONTENT_ROLES)
  const { banks } = await editorLookups({ id: u.id, roles: u.roles, memberships: u.memberships })
  return (
    <>
      <PageHeader eyebrow="Question bank" title="Bulk import" description="Upload CSV or XLSX. Every row is validated first; nothing is saved unless every row is valid, and imported questions start as drafts." />
      <div className="grid gap-6 px-5 py-6 sm:px-8 xl:grid-cols-[1fr_380px]">
        <ImportForm banks={banks.map(b => ({ id: b.id, name: b.name }))} />
        <aside className="card h-fit p-6 text-[14px]">
          <h2 className="font-display text-[17px] font-semibold">File format</h2>
          <p className="mt-2 text-muted">One row per question, with a header row. Columns:</p>
          <p className="mt-2 font-mono text-[12px] leading-relaxed text-muted">{IMPORT_COLUMNS.join(', ')}</p>
          <ul className="mt-3 space-y-1.5 text-muted">
            <li><b className="text-ink">mcq_single</b>: correct = <code>B</code></li>
            <li><b className="text-ink">mcq_multiple</b>: correct = <code>A;C</code></li>
            <li><b className="text-ink">true_false</b>: correct = <code>true</code></li>
            <li><b className="text-ink">numerical</b>: correct = <code>9.81</code>, tolerance, unit</li>
            <li><b className="text-ink">fill_blank</b>: <code>ans1|alt;ans2</code></li>
            <li><b className="text-ink">topic</b> / <b className="text-ink">subtopic</b>: names or codes from the module’s subject</li>
            <li><b className="text-ink">hints</b>: separated by <code>|</code>; <b className="text-ink">tags</b>: by <code>;</code></li>
          </ul>
        </aside>
      </div>
    </>
  )
}
