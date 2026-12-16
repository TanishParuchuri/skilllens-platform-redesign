import type { Metadata } from 'next'
import { inArray } from 'drizzle-orm'
import { asSystem } from '@/db'
import * as s from '@/db/schema'
import { Alert, Logo } from '@/components/ui'
import { requirePageUser } from '@/server/auth/current'
import { logoutAction } from '../(auth)/actions'

export const metadata: Metadata = { title: 'School workspace' }

export default async function SchoolHome({ searchParams }: PageProps<'/school'>) {
  const user = await requirePageUser({ onboarded: true })
  const sp = await searchParams
  const ids = user.memberships.filter(m => m.role !== 'student').map(m => m.institutionId)
  const insts = ids.length ? await asSystem(tx => tx.select().from(s.institutions).where(inArray(s.institutions.id, ids))) : []
  return (
    <div className="min-h-dvh">
      <header className="flex h-16 items-center justify-between border-b border-line bg-white px-5"><Logo /><form action={logoutAction}><button className="text-[14px] text-muted hover:text-ink">Log out</button></form></header>
      <main className="mx-auto max-w-3xl px-5 py-12">
        {sp.welcome && <div className="mb-6"><Alert tone="success">Your account is set up.</Alert></div>}
        <p className="eyebrow">School workspace</p>
        <h1 className="mt-2 text-[34px] font-semibold tracking-[-0.03em]">{insts[0]?.name ?? `Welcome, ${user.fullName.split(' ')[0]}`}</h1>
        {insts.length ? (
          <p className="mt-3 text-muted">Your private workspace exists and is isolated from every other institution. Teacher invitations, classes, private question banks, assessment scheduling and class analytics are being rolled out in the next release of the school portal.</p>
        ) : (
          <p className="mt-3 text-muted">You are not part of a school workspace yet. Ask your school administrator to invite you using {user.email}.</p>
        )}
      </main>
    </div>
  )
}
