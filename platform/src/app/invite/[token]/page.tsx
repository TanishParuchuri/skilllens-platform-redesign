import type { Metadata } from 'next'
import Link from 'next/link'
import { Alert, Logo } from '@/components/ui'
import { getCurrentUser } from '@/server/auth/current'
import { invitationPreview } from '@/server/school/people'
import { AcceptInvite } from './accept'
import { logoutAction } from '../../(auth)/actions'

export const metadata: Metadata = { title: 'Invitation' }

const ROLE = { student: 'a student', teacher: 'a teacher', department_head: 'a department head', institution_admin: 'an administrator' } as Record<string, string>

export default async function InvitePage({ params }: PageProps<'/invite/[token]'>) {
  const { token } = await params
  const inv = await invitationPreview(decodeURIComponent(token))
  const user = await getCurrentUser()
  const type = inv?.role === 'student' ? 'student' : 'teacher'
  let body: React.ReactNode
  if (!inv) body = <Alert tone="error">This invitation link isn’t valid. Check you copied the whole link from the email.</Alert>
  else if (inv.status !== 'pending') body = <Alert tone="warn">This invitation has {inv.status === 'expired' ? 'expired' : `already been ${inv.status}`}. Ask {inv.institution} to send a new one.</Alert>
  else if (!user) body = (
    <div className="flex flex-wrap gap-3">
      <Link className="btn btn-primary" href={`/register?type=${type}&email=${encodeURIComponent(inv.email)}&invite=${encodeURIComponent(token)}`}>Create my account</Link>
      <Link className="btn btn-ghost" href={`/login?next=${encodeURIComponent(`/invite/${token}`)}`}>I already have an account</Link>
    </div>
  )
  else if (user.email.toLowerCase() !== inv.email.toLowerCase()) body = (
    <div className="space-y-4"><Alert tone="warn">You’re signed in as {user.email}, but this invitation is for {inv.maskedEmail}.</Alert><form action={logoutAction}><button className="btn btn-ghost">Log out and switch account</button></form></div>
  )
  else if (!user.emailVerified) body = <div className="space-y-4"><Alert tone="info">Verify your email first, then come back to this link.</Alert><Link className="btn btn-primary" href="/verify-email">Verify email</Link></div>
  else body = <AcceptInvite token={decodeURIComponent(token)} institution={inv.institution} />
  return (
    <div className="min-h-dvh bg-ink text-white">
      <header className="flex h-16 items-center px-5"><Logo dark /></header>
      <main className="mx-auto max-w-xl px-5 py-16">
        <p className="eyebrow text-white/50">Invitation</p>
        <h1 className="mt-3 text-[40px] font-semibold leading-tight tracking-[-0.03em]">{inv ? <>Join <span className="text-blue-2">{inv.institution}</span></> : 'Invitation'}</h1>
        {inv && <p className="mt-3 text-white/70">You’ve been invited as {ROLE[inv.role] ?? inv.role}{inv.fullName ? `, ${inv.fullName}` : ''}. This invitation is for {inv.maskedEmail}.</p>}
        <div className="mt-8 rounded-2xl bg-white p-6 text-ink">{body}</div>
      </main>
    </div>
  )
}
