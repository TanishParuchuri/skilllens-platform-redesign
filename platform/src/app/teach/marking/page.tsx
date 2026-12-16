import type { Metadata } from 'next'
import { portal } from '@/portal/context'
import { MarkingQueuePage } from '@/portal/pages/assessments'

export const metadata: Metadata = { title: 'Marking' }
export default async function Page() { return <MarkingQueuePage p={await portal('teach')} /> }
