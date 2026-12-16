import type { Metadata } from 'next'
import { portal } from '@/portal/context'
import { StaffPage } from '@/portal/pages/staff'

export const metadata: Metadata = { title: 'Teachers & staff' }
export default async function Page({ searchParams }: PageProps<'/school/teachers'>) {
  return <StaffPage p={await portal('school')} sp={await searchParams} />
}
