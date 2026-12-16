import Link from 'next/link'
import { isStaging, testInboxEnabled } from '@/server/env'

/** Shown on every page of a non-production deployment so it is never mistaken for the real site. */
export function TestBanner() {
  if (!isStaging && !testInboxEnabled) return null
  return (
    <div role="note" className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 bg-amber px-4 py-1.5 text-center text-[13px] font-medium text-ink">
      <span>Test environment — data may be reset, don’t enter real personal details.</span>
      {testInboxEnabled && <Link href="/test-inbox" className="underline underline-offset-2">Emails aren’t sent: open the test inbox</Link>}
    </div>
  )
}
