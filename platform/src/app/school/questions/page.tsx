import type { Metadata } from 'next'
import { portal } from '@/portal/context'
import { QuestionBankPage } from '@/portal/pages/questions'

export const metadata: Metadata = { title: 'Question bank' }
export default async function Page({ searchParams }: PageProps<'/school/questions'>) {
  return <QuestionBankPage p={await portal('school')} sp={await searchParams} />
}
