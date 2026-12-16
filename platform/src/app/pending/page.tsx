import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { Logo } from '@/components/ui'
import { requirePageUser } from '@/server/auth/current'
import { homeFor } from '@/server/auth/redirects'
import { pendingInvitationsFor } from '@/server/school/people'
import { logoutAction } from '../(auth)/actions'

export const metadata: Metadata = { title: 'Waiting for your institution' }

export default async function PendingPage() {
  const user = await requirePageUser()
  const home = homeFor(user)
  if (home !== '/pending') redirect(home)
  const invites = await pendingInvitationsFor(user.email)
  return (
    <div className="min-h-dvh">
      <header className="flex h-16 items-center justify-between border-b border-line bg-white px-5"><Logo /><form action={logoutAction}><button className="text-[14px] text-muted hover:text-ink">Log out</button></form></header>
      <main className="mx-auto max-w-2xl px-5 py-14">
        <p className="eyebrow">Almost there</p>
        <h1 className="mt-2 text-[34px] font-semibold tracking-[-0.03em]">Join your institution</h1>
        {invites.length ? (
          <>
            <p className="mt-3 text-muted">You have {invites.length === 1 ? 'an invitation' : 'invitations'} waiting. Open the link in the email to accept — it confirms it’s really you.</p>
            <ul className="card mt-6 divide-y divide-line">{invites.map(i => <li key={i.id} className="flex justify-between px-5 py-3"><span className="font-medium">{i.institution}</span><span className="text-muted">{i.role.replace('_', ' ')} · expires {i.expiresAt.toLocaleDateString('en-IN')}</span></li>)}</ul>
          </>
        ) : (
          <p className="mt-3 text-muted">Ask your school administrator to invite <b className="text-ink">{user.email}</b>. You’ll get an email with a link to join; your classes and tools appear here as soon as you accept.</p>
        )}
        <p className="mt-8 text-[14px] text-muted">Setting up a new school instead? <Link href="/register?type=institution" className="font-medium text-blue hover:underline">Register an institution</Link> with a separate email.</p>
      </main>
    </div>
  )
}
