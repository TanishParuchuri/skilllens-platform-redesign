import { NextResponse, type NextRequest } from 'next/server'

const PROTECTED = ['/app', '/admin', '/onboarding', '/school', '/recruit']
const COOKIE_NAMES = ['__Host-sl_session', 'sl_session']

/**
 * Cheap first gate: no session cookie → go to login. The real check (session valid, user active,
 * email verified, role) happens on the server in every page and action; this only avoids rendering work.
 */
export function proxy(req: NextRequest) {
  const name = COOKIE_NAMES.find(n => req.cookies.has(n))
  const isProtected = PROTECTED.some(p => req.nextUrl.pathname === p || req.nextUrl.pathname.startsWith(`${p}/`))
  if (isProtected && !name) {
    const url = req.nextUrl.clone()
    url.pathname = '/login'
    url.search = `?next=${encodeURIComponent(req.nextUrl.pathname)}`
    return NextResponse.redirect(url)
  }
  return NextResponse.next()
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|svg|ico|woff2?)$).*)'],
}
