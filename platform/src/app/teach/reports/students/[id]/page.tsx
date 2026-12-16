import type { Metadata } from 'next'
import { portal } from '@/portal/context'
import { StudentReportPage } from '@/portal/pages/reports'

export const metadata: Metadata = { title: 'Report' }
export default async function Page({ params }: PageProps<'/teach/reports/students/[id]'>) {
  return <StudentReportPage p={await portal('teach')} userId={(await params).id} />
}
