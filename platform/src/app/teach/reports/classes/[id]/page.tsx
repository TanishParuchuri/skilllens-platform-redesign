import type { Metadata } from 'next'
import { portal } from '@/portal/context'
import { ClassReportPage } from '@/portal/pages/reports'

export const metadata: Metadata = { title: 'Report' }
export default async function Page({ params }: PageProps<'/teach/reports/classes/[id]'>) {
  return <ClassReportPage p={await portal('teach')} id={(await params).id} />
}
