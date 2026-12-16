import { redirect } from 'next/navigation'
import { getCurrentUser } from '@/server/auth/current'
import { homeFor } from '@/server/auth/redirects'

export default async function ContinuePage() {
  const user = await getCurrentUser()
  redirect(user ? homeFor(user) : '/login')
}
