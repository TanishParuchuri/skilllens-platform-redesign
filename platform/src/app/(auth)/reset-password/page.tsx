import type { Metadata } from 'next'
import { ResetForm } from './reset-form'

export const metadata: Metadata = { title: 'Choose a new password' }
export default async function ResetPage({ searchParams }: PageProps<'/reset-password'>) {
  const sp = await searchParams
  return <ResetForm token={typeof sp.token === 'string' ? sp.token : ''} />
}
