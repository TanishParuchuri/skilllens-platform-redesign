'use client'
import { useActionState, useState } from 'react'
import { Alert, Spinner } from '@/components/ui'
import { BOARD_CATEGORIES } from '@/lib/curriculum-levels'
import type { ActionResult } from '@/server/errors'
import { resolveBoardRequestAction } from '../actions'

export function ResolveForm({ id, boardName, country, boards }: { id: string; boardName: string; country: string; boards: { id: string; name: string }[] }) {
  const [mode, setMode] = useState<'create' | 'merge' | 'reject'>('create')
  const [state, action, pending] = useActionState<ActionResult | null, FormData>(resolveBoardRequestAction.bind(null, id), null)
  const code = boardName.split(/\s+/).map(w => w[0]).join('').toUpperCase().slice(0, 8)
  return (
    <form action={action} className="mt-5 rounded-xl border border-line bg-paper/60 p-4">
      <input type="hidden" name="$action" value={mode} />
      <div className="mb-4 flex flex-wrap gap-2" role="radiogroup" aria-label="Resolution">
        {([['create', 'Add as new board'], ['merge', 'Matches an existing board'], ['reject', 'Decline']] as const).map(([v, l]) => (
          <button type="button" key={v} role="radio" aria-checked={mode === v} onClick={() => setMode(v)}
            className={`chip h-8 border px-3 text-[13px] ${mode === v ? 'border-ink bg-ink text-white' : 'border-line bg-white'}`}>{l}</button>
        ))}
      </div>
      {state && <div className="mb-3"><Alert tone={state.ok ? 'success' : 'error'}>{state.message}</Alert></div>}
      {mode === 'create' && (
        <div className="grid gap-3 sm:grid-cols-4">
          <input name="code" className="input" defaultValue={code} aria-label="Code" required />
          <input name="name" className="input sm:col-span-2" defaultValue={boardName} aria-label="Name" required />
          <select name="category" className="input" defaultValue="indian_state_board" aria-label="Category">{BOARD_CATEGORIES.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}</select>
          <input name="country" className="input" defaultValue={country} aria-label="Country" />
        </div>
      )}
      {mode === 'merge' && (
        <select name="$boardId" className="input" aria-label="Existing board" required>{boards.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}</select>
      )}
      <input name="$note" className="input mt-3" placeholder={mode === 'reject' ? 'Reason shown to the student (required)' : 'Note to the student (optional)'} required={mode === 'reject'} />
      <button className="btn btn-dark btn-sm mt-3" disabled={pending}>{pending && <Spinner />}Resolve and notify student</button>
    </form>
  )
}
