import type { Metadata } from 'next'
import { portal } from '@/portal/context'
import { DepartmentsPage } from '@/portal/pages/departments'

export const metadata: Metadata = { title: 'Departments' }
export default async function Page() { return <DepartmentsPage p={await portal('school')} /> }
