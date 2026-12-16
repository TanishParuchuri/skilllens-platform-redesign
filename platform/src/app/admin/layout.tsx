import { AppShell } from '@/components/shell/app-shell'
import { CONTENT_ROLES, requirePageRole } from '@/server/auth/current'

export default async function AdminLayout({ children }: LayoutProps<'/admin'>) {
  const user = await requirePageRole(CONTENT_ROLES)
  return (
    <AppShell user={user} badge="Admin" nav={[
      { href: '/admin', label: 'Overview', icon: 'home', exact: true },
      { href: '/admin/curriculum', label: 'Curriculum', icon: 'curriculum' },
      { href: '/admin/board-requests', label: 'Board requests', icon: 'requests' },
      { href: '/admin/banks', label: 'Question banks', icon: 'banks' },
      { href: '/admin/questions', label: 'Questions', icon: 'questions' },
      { href: '/admin/questions/import', label: 'Bulk import', icon: 'import' },
    ]}>
      {children}
    </AppShell>
  )
}
