import type { Metadata } from 'next'
import { portal } from '@/portal/context'
import { ClassDetailPage } from '@/portal/pages/classes'

export const metadata: Metadata = { title: 'Class' }
export default async function Page({ params }: PageProps<'/school/classes/[id]'>) {
  return <ClassDetailPage p={await portal('school')} id={(await params).id} />
}
