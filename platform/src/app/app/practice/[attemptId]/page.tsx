import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { requirePageUser } from '@/server/auth/current'
import { AppError } from '@/server/errors'
import { getAttempt } from '@/server/practice/service'
import { Player } from './player'

export const metadata: Metadata = { title: 'Practice session' }

export default async function AttemptPage({ params }: PageProps<'/app/practice/[attemptId]'>) {
  const user = await requirePageUser({ onboarded: true })
  const { attemptId } = await params
  if (!/^[0-9a-f-]{36}$/.test(attemptId)) notFound()
  const data = await getAttempt({ id: user.id, memberships: user.memberships }, attemptId).catch(e => {
    if (e instanceof AppError && e.code === 'NOT_FOUND') notFound()
    throw e
  })
  return <Player data={JSON.parse(JSON.stringify(data))} />
}
