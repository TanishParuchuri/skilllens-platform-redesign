import { portal } from '@/portal/context'
import { PortalShell } from '@/portal/shell'

export default async function TeachLayout({ children }: LayoutProps<'/teach'>) {
  return <PortalShell p={await portal('teach')}>{children}</PortalShell>
}
