import type { Metadata } from 'next'
import { portal } from '@/portal/context'
import { StudentReportPage } from '@/portal/pages/reports'

export const metadata: Metadata = { title: 'Report' }
export default async function Page({ params }: PageProps<'/school/reports/students/[id]'>) {
  return <StudentReportPage p={await portal('school')} userId={(await params).id} />
}
