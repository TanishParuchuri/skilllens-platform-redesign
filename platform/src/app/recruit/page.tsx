import type { Metadata } from 'next'
import { Alert, Logo } from '@/components/ui'
import { requirePageUser } from '@/server/auth/current'
import { logoutAction } from '../(auth)/actions'

export const metadata: Metadata = { title: 'Recruiter workspace' }

export default async function RecruiterHome({ searchParams }: PageProps<'/recruit'>) {
  const user = await requirePageUser({ onboarded: true })
  const sp = await searchParams
  return (
    <div className="min-h-dvh">
      <header className="flex h-16 items-center justify-between border-b border-line bg-white px-5"><Logo /><form action={logoutAction}><button className="text-[14px] text-muted hover:text-ink">Log out</button></form></header>
      <main className="mx-auto max-w-3xl px-5 py-12">
        {sp.welcome && <div className="mb-6"><Alert tone="success">Thanks — your company details were submitted for verification.</Alert></div>}
        <p className="eyebrow">Recruiter workspace</p>
        <h1 className="mt-2 text-[34px] font-semibold tracking-[-0.03em]">Hi {user.fullName.split(' ')[0]}</h1>
        <p className="mt-3 text-muted">We verify every company before any candidate information is visible. Opportunity listings, candidate discovery and shortlists open in the recruiter portal release; we’ll email you when your workspace is ready.</p>
      </main>
    </div>
  )
}
