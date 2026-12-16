'use client'
import Script from 'next/script'
import { useEffect, useRef, useState } from 'react'

declare global {
  interface Window {
    turnstile?: {
      render: (el: HTMLElement, opts: Record<string, unknown>) => string
      reset: (id?: string) => void
      remove: (id: string) => void
    }
  }
}

/**
 * Cloudflare Turnstile widget. It only produces a token; the server verifies that token with
 * Cloudflare (see src/server/security/captcha.ts) before anything is created.
 */
export function Turnstile({ siteKey, action, resetKey, theme = 'dark' }: { siteKey: string | null; action: string; resetKey?: unknown; theme?: 'dark' | 'light' }) {
  const ref = useRef<HTMLDivElement>(null)
  const widget = useRef<string | null>(null)
  const [token, setToken] = useState('')
  const [ready, setReady] = useState(false)

  useEffect(() => {
    if (!siteKey || !ready || !ref.current || !window.turnstile || widget.current) return
    widget.current = window.turnstile.render(ref.current, {
      sitekey: siteKey, action, theme,
      callback: (t: string) => setToken(t),
      'before-interactive-callback': () => setToken(''),
      'expired-callback': () => setToken(''),
      'error-callback': () => setToken(''),
    })
    return () => { if (widget.current) window.turnstile?.remove(widget.current); widget.current = null }
  }, [siteKey, ready, action, theme])

  // A token is single-use: after a failed submit, ask the widget for a fresh one.
  useEffect(() => {
    if (resetKey && widget.current) window.turnstile?.reset(widget.current)
  }, [resetKey])

  if (!siteKey) {
    return <p className="text-[12.5px] text-amber">Security check is disabled in this development environment.</p>
  }
  return (
    <>
      <Script src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit" strategy="afterInteractive" onReady={() => setReady(true)} />
      <div ref={ref} className="min-h-[65px]" />
      <input type="hidden" name="captchaToken" value={token} />
    </>
  )
}
