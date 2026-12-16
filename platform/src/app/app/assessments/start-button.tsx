'use client'
import { useState, useTransition } from 'react'
import { Alert, Spinner } from '@/components/ui'
import { startAssessmentAction } from '../actions'

export function StartButton({ assignmentId, label, minutes }: { assignmentId: string; label: string; minutes: number | null }) {
  const [pending, start] = useTransition()
  const [err, setErr] = useState<string | null>(null)
  return (
    <div>
      <button className="btn btn-primary btn-sm" disabled={pending} onClick={() => {
        if (minutes && !confirm(`The ${minutes}-minute timer starts as soon as you begin and keeps running if you leave. Start now?`)) return
        start(async () => { const r = await startAssessmentAction(assignmentId); if (!r.ok) setErr(r.message) })
      }}>{pending && <Spinner />}{label}</button>
      {err && <div className="mt-2"><Alert tone="error">{err}</Alert></div>}
    </div>
  )
}
