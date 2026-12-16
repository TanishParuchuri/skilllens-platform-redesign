import type { Metadata } from 'next'
import { portal } from '@/portal/context'
import { SchoolImportPage } from '@/portal/pages/questions'

export const metadata: Metadata = { title: 'Bulk import' }
export default async function Page() { return <SchoolImportPage p={await portal('school')} /> }
