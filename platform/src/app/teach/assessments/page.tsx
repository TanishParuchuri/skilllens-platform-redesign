import type { Metadata } from 'next'
import { portal } from '@/portal/context'
import { AssessmentsPage } from '@/portal/pages/assessments'

export const metadata: Metadata = { title: 'Assessments' }
export default async function Page({ searchParams }: PageProps<'/teach/assessments'>) {
  return <AssessmentsPage p={await portal('teach')} sp={await searchParams} />
}
