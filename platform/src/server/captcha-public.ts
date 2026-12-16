import 'server-only'
import { env } from '@/server/env'

/** The public site key for the browser widget, or null when CAPTCHA is disabled (development only). */
export const captchaSiteKey = () => (env.CAPTCHA_PROVIDER === 'turnstile' ? env.TURNSTILE_SITE_KEY ?? null : null)
