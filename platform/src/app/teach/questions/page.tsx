import type { Metadata } from 'next'
import { portal } from '@/portal/context'
import { QuestionBankPage } from '@/portal/pages/questions'

export const metadata: Metadata = { title: 'Question bank' }
export default async function Page({ searchParams }: PageProps<'/teach/questions'>) {
  return <QuestionBankPage p={await portal('teach')} sp={await searchParams} />
}
