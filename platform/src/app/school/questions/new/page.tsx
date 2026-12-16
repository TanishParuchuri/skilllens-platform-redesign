import type { Metadata } from 'next'
import { portal } from '@/portal/context'
import { NewSchoolQuestionPage } from '@/portal/pages/questions'

export const metadata: Metadata = { title: 'New question' }
export default async function Page() { return <NewSchoolQuestionPage p={await portal('school')} /> }
