import { eq } from 'drizzle-orm'
import { db } from '@/db'
import { emailOutbox } from '@/db/schema'
import { env, testInboxEnabled } from '@/server/env'

type Message = { to: string; subject: string; html: string; text: string }
type Transport = { name: string; send(m: Message): Promise<{ id?: string }> }

const transports: Record<typeof env.EMAIL_PROVIDER, () => Transport> = {
  log: () => ({
    name: 'log',
    async send(m) {
      // Development only (production refuses to start with this provider).
      console.info(`[email:log] to=${m.to} subject="${m.subject}"\n${m.text}`)
      return {}
    },
  }),
  resend: () => ({
    name: 'resend',
    async send(m) {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: env.EMAIL_FROM, to: [m.to], subject: m.subject, html: m.html, text: m.text }),
        signal: AbortSignal.timeout(10_000),
      })
      if (!res.ok) throw new Error(`Resend responded ${res.status}`)
      return { id: ((await res.json()) as { id?: string }).id }
    },
  }),
  smtp: () => {
    let transporter: import('nodemailer').Transporter | undefined
    return {
      name: 'smtp',
      async send(m) {
        const nodemailer = await import('nodemailer')
        transporter ??= nodemailer.createTransport(env.SMTP_URL)
        const info = await transporter.sendMail({ from: env.EMAIL_FROM, to: m.to, subject: m.subject, html: m.html, text: m.text })
        return { id: info.messageId }
      },
    }
  },
}

let transport: Transport | undefined

/**
 * Record the email in the outbox, then deliver it. Delivery failures are stored on the outbox
 * row (for retry and support) and never break the user-facing action that triggered them.
 */
export async function sendEmail(input: Message & { template: string; userId?: string | null; secrets?: string[] }) {
  transport ??= transports[env.EMAIL_PROVIDER]()
  // Codes and links are delivered but never kept in the outbox copy — except in a test environment
  // with no email provider, where the outbox *is* the delivery and is shown at /test-inbox.
  const redact = (s: string) => testInboxEnabled ? s : (input.secrets ?? []).reduce((acc, secret) => acc.split(secret).join('[redacted]'), s)
  const [row] = await db.insert(emailOutbox).values({
    userId: input.userId ?? null,
    toEmail: input.to,
    template: input.template,
    subject: redact(input.subject),
    textBody: redact(input.text),
    htmlBody: redact(input.html),
    provider: transport.name,
  }).returning({ id: emailOutbox.id })
  try {
    const { id } = await transport.send(input)
    await db.update(emailOutbox).set({ status: 'sent', sentAt: new Date(), providerMessageId: id ?? null }).where(eq(emailOutbox.id, row.id))
    return { id: row.id, delivered: true }
  } catch (e) {
    await db.update(emailOutbox).set({ status: 'failed', error: String(e).slice(0, 500) }).where(eq(emailOutbox.id, row.id))
    console.error('[email] delivery failed', e)
    return { id: row.id, delivered: false }
  }
}
