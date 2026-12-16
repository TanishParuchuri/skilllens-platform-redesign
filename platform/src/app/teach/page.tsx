import type { Metadata } from 'next'
import { portal } from '@/portal/context'
import { DashboardPage } from '@/portal/pages/dashboard'

export const metadata: Metadata = { title: 'Teacher dashboard' }
export default async function Page({ searchParams }: PageProps<'/teach'>) {
  return <DashboardPage p={await portal('teach')} welcome={Boolean((await searchParams).welcome)} />
}
