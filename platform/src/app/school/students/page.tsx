import type { Metadata } from 'next'
import { portal } from '@/portal/context'
import { StudentsPage } from '@/portal/pages/students'

export const metadata: Metadata = { title: 'Students' }
export default async function Page({ searchParams }: PageProps<'/school/students'>) {
  return <StudentsPage p={await portal('school')} sp={await searchParams} />
}
