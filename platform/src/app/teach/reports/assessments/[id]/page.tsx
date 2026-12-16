import type { Metadata } from 'next'
import { portal } from '@/portal/context'
import { AssessmentReportPage } from '@/portal/pages/reports'

export const metadata: Metadata = { title: 'Report' }
export default async function Page({ params }: PageProps<'/teach/reports/assessments/[id]'>) {
  return <AssessmentReportPage p={await portal('teach')} id={(await params).id} />
}
