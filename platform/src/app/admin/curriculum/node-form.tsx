'use client'
import { useActionState, useEffect, useRef, useTransition } from 'react'
import { Alert, Field, Spinner } from '@/components/ui'
import { LEVELS, type LevelKey } from '@/lib/curriculum-levels'
import type { ActionResult } from '@/server/errors'
import { createNodeAction, setNodeStatusAction, updateNodeAction } from '../actions'

type Values = Record<string, unknown>

export function NodeForm({ level, parentId, id, values, refOptions, submitLabel }: {
  level: LevelKey; parentId?: string | null; id?: string; values?: Values; refOptions?: Record<string, { value: string; label: string }[]>; submitLabel?: string
}) {
  const def = LEVELS[level]
  const bound = id ? updateNodeAction.bind(null, level, id) : createNodeAction.bind(null, level, parentId ?? null)
  const [state, action, pending] = useActionState<ActionResult | null, FormData>(bound, null)
  const form = useRef<HTMLFormElement>(null)
  useEffect(() => { if (state?.ok && !id) form.current?.reset() }, [state, id])
  const e = state && !state.ok ? state.fieldErrors : undefined
  const v = (k: string) => {
    const x = values?.[k]
    if (x === null || x === undefined) return ''
    return typeof x === 'object' ? JSON.stringify(x, null, 2) : String(x)
  }
  return (
    <form ref={form} action={action} noValidate>
      {state && <div className="mb-4"><Alert tone={state.ok ? 'success' : 'error'}>{state.message}</Alert></div>}
      <div className="grid gap-x-4 sm:grid-cols-2">
        {def.fields.map(f => {
          const wide = f.type === 'textarea' || f.type === 'json'
          return (
            <div key={f.name} className={wide ? 'sm:col-span-2' : ''}>
              <Field label={`${f.label}${f.required ? '' : ''}`} name={`${level}-${f.name}`} errors={e ? { [`${level}-${f.name}`]: e[f.name] ?? [] } : undefined} hint={f.help}>
                {f.type === 'textarea' ? <textarea id={`${level}-${f.name}`} name={f.name} rows={3} className="textarea" defaultValue={v(f.name)} />
                  : f.type === 'json' ? <textarea id={`${level}-${f.name}`} name={f.name} rows={4} className="textarea font-mono text-[13px]" defaultValue={v(f.name) || ''} placeholder="{}" />
                  : f.type === 'select' ? (
                    <select id={`${level}-${f.name}`} name={f.name} className="input" defaultValue={v(f.name)}>
                      <option value="">Select…</option>{f.options!.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                    </select>)
                  : f.type === 'ref' ? (
                    <select id={`${level}-${f.name}`} name={f.name} className="input" defaultValue={v(f.name)}>
                      <option value="">— None —</option>{(refOptions?.[f.name] ?? []).map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                    </select>)
                  : f.type === 'checkbox' ? (
                    <label className="flex h-11 items-center gap-2"><input type="checkbox" id={`${level}-${f.name}`} name={f.name} defaultChecked={values?.[f.name] === true} className="size-4 accent-blue" /> Yes</label>)
                  : <input id={`${level}-${f.name}`} name={f.name} type={f.type === 'number' ? 'number' : f.type === 'date' ? 'date' : 'text'} className="input" defaultValue={v(f.name)} placeholder={f.placeholder} />}
              </Field>
            </div>
          )
        })}
      </div>
      <button className="btn btn-dark btn-sm" disabled={pending}>{pending && <Spinner />}{submitLabel ?? (id ? 'Save changes' : `Add ${def.label.toLowerCase()}`)}</button>
    </form>
  )
}

export function StatusToggle({ level, id, status }: { level: LevelKey; id: string; status: string }) {
  const [pending, start] = useTransition()
  const archived = status === 'archived'
  return (
    <button className={`btn btn-sm ${archived ? 'btn-ghost' : 'btn-ghost text-rose'}`} disabled={pending}
      onClick={() => {
        if (!archived && !confirm('Archive this item? It will be hidden from students but kept for history. You can restore it later.')) return
        start(async () => { await setNodeStatusAction(level, id, archived ? 'active' : 'archived') })
      }}>
      {pending && <Spinner />}{archived ? 'Restore' : 'Archive'}
    </button>
  )
}
