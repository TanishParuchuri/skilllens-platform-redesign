import type { Metadata } from 'next'
import { portal } from '@/portal/context'
import { SubmissionsPage } from '@/portal/pages/assessments'

export const metadata: Metadata = { title: 'Submissions' }
export default async function Page({ params }: PageProps<'/teach/assessments/[id]/submissions'>) {
  return <SubmissionsPage p={await portal('teach')} id={(await params).id} />
}
