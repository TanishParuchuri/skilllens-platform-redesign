'use client'
import { useTransition } from 'react'
import { switchInstitutionAction } from './actions'

export function InstitutionSwitcher({ current, options }: { current: string; options: { id: string; name: string }[] }) {
  const [pending, start] = useTransition()
  if (options.length < 2) return <p className="truncate px-5 pb-3 text-[13px] text-white/60">{options[0]?.name}</p>
  return (
    <div className="px-4 pb-3">
      <label className="sr-only" htmlFor="inst-switch">Institution</label>
      <select id="inst-switch" disabled={pending} value={current} onChange={e => start(() => switchInstitutionAction(e.target.value))}
        className="w-full rounded-lg border border-white/15 bg-white/5 px-2 py-1.5 text-[13px] text-white">
        {options.map(o => <option key={o.id} value={o.id} className="text-ink">{o.name}</option>)}
      </select>
    </div>
  )
}
