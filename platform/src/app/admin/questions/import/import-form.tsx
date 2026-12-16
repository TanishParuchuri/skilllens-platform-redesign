'use client'
import { useActionState, useState } from 'react'
import { CheckCircle2, XCircle } from 'lucide-react'
import { Alert, Spinner } from '@/components/ui'
import { importAction } from '../../actions'

type Res = { ok: boolean; message?: string; data?: { committed: boolean; results: { row: number; title: string; type: string; ok: boolean; errors: string[] }[] } }

export function ImportForm({ banks }: { banks: { id: string; name: string }[] }) {
  const [state, action, pending] = useActionState(importAction as unknown as (s: Res | null, fd: FormData) => Promise<Res>, null)
  const [commit, setCommit] = useState(false)
  const results = state?.ok ? state.data?.results ?? [] : []
  const bad = results.filter(r => !r.ok).length
  return (
    <div className="space-y-5">
      <form action={action} className="card space-y-4 p-6">
        <div><label className="label" htmlFor="bankId">Import into module</label><select id="bankId" name="bankId" className="input">{banks.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}</select></div>
        <div><label className="label" htmlFor="file">File (.csv or .xlsx, up to 5 MB)</label><input id="file" name="file" type="file" accept=".csv,.xlsx" className="block w-full text-[14px] file:mr-3 file:rounded-full file:border-0 file:bg-ink file:px-4 file:py-2 file:text-white" required /></div>
        <input type="hidden" name="commit" value={commit ? '1' : '0'} />
        <div className="flex flex-wrap gap-2">
          <button className="btn btn-ghost" onClick={() => setCommit(false)} disabled={pending}>{pending && !commit && <Spinner />}Validate (dry run)</button>
          <button className="btn btn-primary" onClick={() => setCommit(true)} disabled={pending}>{pending && commit && <Spinner />}Validate and import</button>
        </div>
      </form>
      {state && !state.ok && <Alert tone="error">{state.message}</Alert>}
      {state?.ok && state.data && (
        <section className="card overflow-hidden">
          <div className="p-5">
            {state.data.committed
              ? <Alert tone="success">Imported {results.length} questions as drafts.</Alert>
              : bad ? <Alert tone="error">{bad} of {results.length} rows have problems. Nothing was saved — fix them and upload again.</Alert>
                : <Alert tone="info">All {results.length} rows are valid. Choose “Validate and import” to save them.</Alert>}
          </div>
          <ul className="max-h-[480px] divide-y divide-line overflow-y-auto border-t border-line text-[14px]">
            {results.map(r => (
              <li key={r.row} className="flex gap-3 px-5 py-2.5">
                {r.ok ? <CheckCircle2 className="size-4 shrink-0 text-mint" aria-label="Valid" /> : <XCircle className="size-4 shrink-0 text-rose" aria-label="Invalid" />}
                <span className="w-14 shrink-0 text-muted-2">Row {r.row}</span>
                <span className="min-w-0"><span className="block truncate">{r.title || '(no title)'} <span className="text-muted-2">· {r.type}</span></span>{r.errors.map(e => <span key={e} className="block text-[13px] text-rose">{e}</span>)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
