import type { Metadata } from 'next'
import { portal } from '@/portal/context'
import { ReportsPage } from '@/portal/pages/reports'

export const metadata: Metadata = { title: 'Reports' }
export default async function Page({ searchParams }: PageProps<'/teach/reports'>) {
  return <ReportsPage p={await portal('teach')} sp={await searchParams} />
}
