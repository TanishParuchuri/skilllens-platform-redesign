import type { Metadata } from 'next'
import { portal } from '@/portal/context'
import { ClassReportPage } from '@/portal/pages/reports'

export const metadata: Metadata = { title: 'Report' }
export default async function Page({ params }: PageProps<'/school/reports/classes/[id]'>) {
  return <ClassReportPage p={await portal('school')} id={(await params).id} />
}
