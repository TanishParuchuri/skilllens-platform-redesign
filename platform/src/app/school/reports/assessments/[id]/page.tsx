import type { Metadata } from 'next'
import { portal } from '@/portal/context'
import { AssessmentReportPage } from '@/portal/pages/reports'

export const metadata: Metadata = { title: 'Report' }
export default async function Page({ params }: PageProps<'/school/reports/assessments/[id]'>) {
  return <AssessmentReportPage p={await portal('school')} id={(await params).id} />
}
