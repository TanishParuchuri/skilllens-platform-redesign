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
  const email = typeof sp.email === 'string' ? sp.email.slice(0, 254) : ''
  const invite = typeof sp.invite === 'string' ? sp.invite.slice(0, 200) : ''
  return <RegisterForm siteKey={captchaSiteKey()} initialType={type as never} email={email} invite={invite} />
}
