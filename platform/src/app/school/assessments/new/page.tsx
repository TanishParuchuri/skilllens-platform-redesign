import type { Metadata } from 'next'
import { portal } from '@/portal/context'
import { NewAssessmentPage } from '@/portal/pages/assessments'

export const metadata: Metadata = { title: 'New assessment' }
export default async function Page() { return <NewAssessmentPage p={await portal('school')} /> }
