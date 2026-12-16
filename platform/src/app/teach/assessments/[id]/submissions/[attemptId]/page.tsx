import type { Metadata } from 'next'
import { portal } from '@/portal/context'
import { MarkingPage } from '@/portal/pages/assessments'

export const metadata: Metadata = { title: 'Marking' }
export default async function Page({ params }: PageProps<'/teach/assessments/[id]/submissions/[attemptId]'>) {
  const { id, attemptId } = await params
  return <MarkingPage p={await portal('teach')} id={id} attemptId={attemptId} />
}
