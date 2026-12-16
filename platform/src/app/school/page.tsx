import type { Metadata } from 'next'
import { portal } from '@/portal/context'
import { DashboardPage } from '@/portal/pages/dashboard'

export const metadata: Metadata = { title: 'School dashboard' }
export default async function Page({ searchParams }: PageProps<'/school'>) {
  return <DashboardPage p={await portal('school')} welcome={Boolean((await searchParams).welcome)} />
}
