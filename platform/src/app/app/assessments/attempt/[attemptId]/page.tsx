import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { requirePageUser } from '@/server/auth/current'
import { AppError } from '@/server/errors'
import { getAttempt } from '@/server/practice/service'
import { Player } from '../../../practice/[attemptId]/player'

export const metadata: Metadata = { title: 'Assessment' }

export default async function ExamPage({ params }: PageProps<'/app/assessments/attempt/[attemptId]'>) {
  const user = await requirePageUser({ onboarded: true })
  const { attemptId } = await params
  if (!/^[0-9a-f-]{36}$/.test(attemptId)) notFound()
  const data = await getAttempt({ id: user.id, memberships: user.memberships }, attemptId).catch(e => {
    if (e instanceof AppError && e.code === 'NOT_FOUND') notFound()
    throw e
  })
  if (!data.assessment) notFound()
  return <Player data={JSON.parse(JSON.stringify(data))} />
}
