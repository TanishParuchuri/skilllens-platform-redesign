import { env } from '@/server/env'
import { fail } from '@/server/errors'

const SITEVERIFY = 'https://challenges.cloudflare.com/turnstile/v0/siteverify'

type SiteverifyResponse = { success: boolean; 'error-codes'?: string[]; action?: string; hostname?: string }

/**
 * Verify a Cloudflare Turnstile token on the server. The browser widget alone proves nothing:
 * the token must be validated against Cloudflare with our secret key, once.
 */
export async function verifyCaptcha(token: string | null | undefined, ip?: string | null, expectedAction?: string) {
  if (env.CAPTCHA_PROVIDER === 'disabled') {
    // Only reachable outside production (enforced in env.ts).
    return
  }
  if (!token) fail('CAPTCHA_FAILED', 'Please complete the security check.')
  const body = new URLSearchParams({ secret: env.TURNSTILE_SECRET_KEY!, response: token! })
  if (ip) body.set('remoteip', ip)
  let data: SiteverifyResponse
  try {
    const res = await fetch(SITEVERIFY, { method: 'POST', body, signal: AbortSignal.timeout(8000) })
    data = (await res.json()) as SiteverifyResponse
  } catch {
    fail('CAPTCHA_FAILED', 'We could not verify the security check. Please try again.')
  }
  if (!data!.success) fail('CAPTCHA_FAILED', 'The security check failed or expired. Please try again.')
  if (expectedAction && data!.action && data!.action !== expectedAction) {
    fail('CAPTCHA_FAILED', 'The security check did not match this form. Please try again.')
  }
}
