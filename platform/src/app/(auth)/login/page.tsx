import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { Alert } from '@/components/ui'
import { getCurrentUser } from '@/server/auth/current'
import { homeFor } from '@/server/auth/redirects'
import { LoginForm } from './login-form'

export const metadata: Metadata = { title: 'Log in' }

export default async function LoginPage({ searchParams }: PageProps<'/login'>) {
  const user = await getCurrentUser()
  if (user) redirect(homeFor(user))
  const sp = await searchParams
  return (
    <div>
      <p className="eyebrow">Welcome back</p>
      <h1 className="mt-2 text-[34px] font-semibold tracking-[-0.03em]">Log in to SkillLens</h1>
      <div className="mt-6 space-y-3">
        {sp.reset && <Alert tone="success">Your password was changed. Log in with your new password.</Alert>}
        {sp.verified && <Alert tone="success">Your email is verified. Log in to continue.</Alert>}
      </div>
      <LoginForm next={typeof sp.next === 'string' ? sp.next : ''} />
    </div>
  )
}
