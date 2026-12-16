import { afterAll, beforeEach, vi } from 'vitest'

/**
 * Cloudflare Turnstile is called for real by the app; in tests we intercept only that URL.
 * Token "pass" succeeds, anything else fails — the same contract as the real siteverify API.
 */
export const siteverifyCalls: { secret: string | null; response: string | null }[] = []
const realFetch = globalThis.fetch
vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = String(input instanceof Request ? input.url : input)
  if (url.startsWith('https://challenges.cloudflare.com/turnstile/v0/siteverify')) {
    const body = new URLSearchParams(String(init?.body ?? ''))
    siteverifyCalls.push({ secret: body.get('secret'), response: body.get('response') })
    const ok = body.get('secret') === 'test-secret-key' && body.get('response') === 'pass'
    return new Response(JSON.stringify({ success: ok, 'error-codes': ok ? [] : ['invalid-input-response'] }), { headers: { 'content-type': 'application/json' } })
  }
  return realFetch(input, init)
})
vi.spyOn(console, 'info').mockImplementation(() => {})

beforeEach(() => { siteverifyCalls.length = 0 })

afterAll(async () => {
  const { pool } = await import('@/db')
  await pool.end()
})
