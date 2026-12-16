import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { Logo } from '@/components/ui'
import { requirePageUser } from '@/server/auth/current'
import { homeFor } from '@/server/auth/redirects'
import { activeAcademicYears, activeBoards, boardCatalogue } from '@/server/curriculum/service'
import { onboardingSummary } from '@/server/onboarding/service'
import { logoutAction } from '../(auth)/actions'
import { OrgOnboarding } from './org-forms'
import { StudentWizard } from './student-wizard'

export const metadata: Metadata = { title: 'Set up your profile' }

export default async function OnboardingPage() {
  const user = await requirePageUser()
  if (user.onboardingCompleted) redirect(homeFor(user))
  let body: React.ReactNode
  if (user.userType === 'student') {
    const summary = await onboardingSummary(user.id)
    const [boards, years] = await Promise.all([activeBoards(), activeAcademicYears()])
    const catalogue = summary.profile?.boardId ? await boardCatalogue(summary.profile.boardId) : []
    body = (
      <StudentWizard
        name={user.fullName.split(' ')[0]}
        step={user.onboardingStep as 'board'}
        boards={boards.map(b => ({ id: b.id, name: b.name, shortName: b.shortName, category: b.category, country: b.country }))}
        catalogue={JSON.parse(JSON.stringify(catalogue))}
        years={years.map(y => ({ id: y.id, label: y.label }))}
        summary={JSON.parse(JSON.stringify(summary))}
      />
    )
  } else {
    body = <OrgOnboarding type={user.userType as 'institution'} name={user.fullName.split(' ')[0]} />
  }
  return (
    <div className="min-h-dvh">
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-5">
          <Link href="/"><Logo /></Link>
          <form action={logoutAction}><button className="text-[14px] text-muted hover:text-ink">Log out</button></form>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-5 py-10 sm:py-14">{body}</main>
    </div>
  )
}
