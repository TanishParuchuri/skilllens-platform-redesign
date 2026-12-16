import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { desc, eq, sql } from 'drizzle-orm'
import { asSystem } from '@/db'
import { emailOutbox } from '@/db/schema'
import { Logo } from '@/components/ui'
import { testInboxEnabled } from '@/server/env'

export const metadata: Metadata = { title: 'Test inbox', robots: { index: false, follow: false } }

const URL_RE = /(https?:\/\/[^\s<>"')]+)/g

/** Turn the plain-text email into text with clickable links (no HTML from the email is rendered). */
function Linked({ text }: { text: string }) {
  return (
    <>
      {text.split(URL_RE).map((part, i) =>
        i % 2 === 1
          ? <a key={i} href={part} className="break-all font-medium text-blue underline underline-offset-2">{part}</a>
          : <span key={i}>{part}</span>,
      )}
    </>
  )
}

/**
 * Test deployments have no email provider: every message the app would have sent is listed here,
 * codes and links included. The page does not exist in production (see env.ts).
 */
export default async function TestInboxPage({ searchParams }: PageProps<'/test-inbox'>) {
  // Read the request first so this page is always rendered at request time, never at build time.
  const sp = await searchParams
  if (!testInboxEnabled) notFound()
  const to = typeof sp.to === 'string' ? sp.to.trim().toLowerCase() : ''
  const mails = await asSystem(tx => tx.select().from(emailOutbox)
    .where(to ? eq(sql`lower(${emailOutbox.toEmail})`, to) : undefined)
    .orderBy(desc(emailOutbox.createdAt)).limit(50))
  return (
    <div className="min-h-dvh">
      <header className="flex h-16 items-center justify-between border-b border-line bg-white px-5">
        <Link href="/"><Logo /></Link>
        <Link href="/login" className="text-[14px] text-muted hover:text-ink">Log in</Link>
      </header>
      <main className="mx-auto max-w-3xl px-5 py-10">
        <p className="eyebrow">Test environment</p>
        <h1 className="mt-2 text-[34px] font-semibold tracking-[-0.03em]">Test inbox</h1>
        <p className="mt-3 text-muted">
          This deployment doesn’t send real email. Verification codes, invitations and password-reset links appear here instead,
          newest first. Anyone using this test site can read them, so use made-up email addresses.
        </p>
        <form className="mt-6 flex gap-2" role="search">
          <label htmlFor="to" className="sr-only">Show emails sent to</label>
          <input id="to" name="to" type="email" defaultValue={to} placeholder="Show emails sent to…" className="input flex-1" />
          <button className="btn btn-primary">Filter</button>
          {to && <Link href="/test-inbox" className="btn btn-ghost">All</Link>}
        </form>
        {mails.length === 0 ? (
          <p className="card mt-6 px-5 py-8 text-center text-muted">{to ? `No emails to ${to} yet.` : 'No emails yet. Register an account and the verification email shows up here.'}</p>
        ) : (
          <ul className="mt-6 space-y-3">
            {mails.map(m => (
              <li key={m.id} className="card">
                <details>
                  <summary className="flex cursor-pointer list-none flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-5 py-4">
                    <span className="font-medium">{m.subject}</span>
                    <span className="text-[13px] text-muted">
                      to <Link href={`/test-inbox?to=${encodeURIComponent(m.toEmail)}`} className="hover:underline">{m.toEmail}</Link>
                      {' · '}{m.createdAt.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' })}
                    </span>
                  </summary>
                  <div className="whitespace-pre-wrap border-t border-line px-5 py-4 text-[14px] leading-relaxed"><Linked text={m.textBody} /></div>
                </details>
              </li>
            ))}
          </ul>
        )}
      </main>
    </div>
  )
}
