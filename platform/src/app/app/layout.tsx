import { AppShell } from '@/components/shell/app-shell'
import { requirePageUser } from '@/server/auth/current'
import { redirect } from 'next/navigation'

export default async function StudentLayout({ children }: LayoutProps<'/app'>) {
  const user = await requirePageUser({ verified: true, onboarded: true })
  if (user.userType !== 'student') redirect('/continue')
  return (
    <AppShell user={user} nav={[
      { href: '/app', label: 'Dashboard', icon: 'dashboard', exact: true },
      { href: '/app/practice', label: 'Practice', icon: 'practice' },
      { href: '/app/assessments', label: 'Assessments', icon: 'assessments' },
      { href: '/app/progress', label: 'Progress', icon: 'progress' },
    ]}>
      {children}
    </AppShell>
  )
}
