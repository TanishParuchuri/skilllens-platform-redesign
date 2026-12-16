import { portal } from '@/portal/context'
import { PortalShell } from '@/portal/shell'

export default async function SchoolLayout({ children }: LayoutProps<'/school'>) {
  return <PortalShell p={await portal('school')}>{children}</PortalShell>
}
