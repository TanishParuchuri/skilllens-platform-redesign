import type { Metadata } from 'next'
export const dynamic = 'force-dynamic'
import { captchaSiteKey } from '@/server/captcha-public'
import { ForgotForm } from './forgot-form'

export const metadata: Metadata = { title: 'Reset your password' }
export default function ForgotPage() { return <ForgotForm siteKey={captchaSiteKey()} /> }
