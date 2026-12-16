import type { ReactNode } from 'react'
import { AppShell } from '@/components/shell/app-shell'
import type { NavItem } from '@/components/shell/nav-links'
import { has } from '@/server/school/access'
import type { Portal } from './context'
import { InstitutionSwitcher } from './switcher'

export function PortalShell({ p, children }: { p: Portal; children: ReactNode }) {
  const a = p.access
  const b = p.base
  const nav: NavItem[] = b === '/school'
    ? [
      { href: '/school', label: 'Dashboard', icon: 'dashboard', exact: true },
      ...(has(a, 'manage_students') || has(a, 'view_all_students') ? [{ href: '/school/students', label: 'Students', icon: 'users' } as NavItem] : []),
      ...(has(a, 'manage_teachers') ? [{ href: '/school/teachers', label: 'Teachers & staff', icon: 'teachers' } as NavItem] : []),
      { href: '/school/classes', label: 'Classes & batches', icon: 'classes' },
      ...(has(a, 'manage_departments') ? [{ href: '/school/departments', label: 'Departments', icon: 'institutions' } as NavItem] : []),
      { href: '/school/assessments', label: 'Assessments', icon: 'assessments' },
      { href: '/school/questions', label: 'Question bank', icon: 'questions' },
      { href: '/school/reports', label: 'Reports', icon: 'analytics' },
    ]
    : [
      { href: '/teach', label: 'Dashboard', icon: 'dashboard', exact: true },
      { href: '/teach/classes', label: 'My classes', icon: 'classes' },
      { href: '/teach/assessments', label: 'Assessments', icon: 'assessments' },
      { href: '/teach/marking', label: 'Marking', icon: 'marking' },
      { href: '/teach/questions', label: 'Question bank', icon: 'questions' },
      { href: '/teach/reports', label: 'Reports', icon: 'analytics' },
    ]
  return (
    <AppShell user={p.user} badge={b === '/school' ? 'School' : 'Teacher'} nav={nav}
      top={<InstitutionSwitcher current={p.institution.id} options={p.institutions} />}>
      {children}
    </AppShell>
  )
}
