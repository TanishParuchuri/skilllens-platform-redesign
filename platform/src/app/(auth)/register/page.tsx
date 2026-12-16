import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { getCurrentUser } from '@/server/auth/current'
import { homeFor } from '@/server/auth/redirects'
import { captchaSiteKey } from '@/server/captcha-public'
import { RegisterForm } from './register-form'

export const metadata: Metadata = { title: 'Create your account' }

export default async function RegisterPage({ searchParams }: PageProps<'/register'>) {
  const user = await getCurrentUser()
  if (user) redirect(homeFor(user))
  const sp = await searchParams
  const type = typeof sp.type === 'string' && ['student', 'teacher', 'institution', 'recruiter'].includes(sp.type) ? sp.type : null
  return <RegisterForm siteKey={captchaSiteKey()} initialType={type as never} />
}
