import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { getCurrentUser } from '@/server/auth/current'
import { VerifyForms } from './verify-forms'

export const metadata: Metadata = { title: 'Verify your email' }

export default async function VerifyPage({ searchParams }: PageProps<'/verify-email'>) {
  const sp = await searchParams
  const token = typeof sp.token === 'string' ? sp.token : null
  const user = await getCurrentUser()
  if (user?.emailVerified && !token) redirect('/onboarding')
  if (!user && !token) redirect('/login')
  return <VerifyForms email={user?.email ?? null} token={token} />
}
