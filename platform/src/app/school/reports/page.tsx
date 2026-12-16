import type { Metadata } from 'next'
import { portal } from '@/portal/context'
import { ReportsPage } from '@/portal/pages/reports'

export const metadata: Metadata = { title: 'Reports' }
export default async function Page({ searchParams }: PageProps<'/school/reports'>) {
  return <ReportsPage p={await portal('school')} sp={await searchParams} />
}
