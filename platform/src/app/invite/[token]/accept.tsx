'use client'
import { useActionState } from 'react'
import { Alert, Spinner } from '@/components/ui'
import { acceptInviteAction } from '../actions'

export function AcceptInvite({ token, institution }: { token: string; institution: string }) {
  const [state, action, pending] = useActionState(acceptInviteAction.bind(null, token), null)
  return (
    <form action={action} className="space-y-4">
      {state && !state.ok && <Alert tone="error">{state.message}</Alert>}
      <p>Accepting gives {institution} access to your work in its own assessments. Your personal practice stays private to you.</p>
      <button className="btn btn-primary" disabled={pending}>{pending && <Spinner />}Accept and join</button>
    </form>
  )
}
