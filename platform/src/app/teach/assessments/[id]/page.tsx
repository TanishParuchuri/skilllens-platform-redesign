import type { Metadata } from 'next'
import { portal } from '@/portal/context'
import { AssessmentDetailPage } from '@/portal/pages/assessments'

export const metadata: Metadata = { title: 'Assessment' }
export default async function Page({ params }: PageProps<'/teach/assessments/[id]'>) {
  return <AssessmentDetailPage p={await portal('teach')} id={(await params).id} />
}
