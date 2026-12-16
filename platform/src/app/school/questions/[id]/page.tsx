import type { Metadata } from 'next'
import { portal } from '@/portal/context'
import { EditSchoolQuestionPage } from '@/portal/pages/questions'

export const metadata: Metadata = { title: 'Edit question' }
export default async function Page({ params, searchParams }: PageProps<'/school/questions/[id]'>) {
  return <EditSchoolQuestionPage p={await portal('school')} id={(await params).id} sp={await searchParams} />
}
