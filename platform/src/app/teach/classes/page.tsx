import type { Metadata } from 'next'
import { portal } from '@/portal/context'
import { ClassesPage } from '@/portal/pages/classes'

export const metadata: Metadata = { title: 'Classes' }
export default async function Page({ searchParams }: PageProps<'/teach/classes'>) {
  return <ClassesPage p={await portal('teach')} sp={await searchParams} />
}
