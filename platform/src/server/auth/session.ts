import { and, eq, gt, isNull } from 'drizzle-orm'
import { db } from '@/db'
import { sessions, users } from '@/db/schema'
import { randomToken, sha256 } from '@/server/security/crypto'

export const SESSION_TTL_DAYS = 30
const RENEW_WHEN_DAYS_LEFT = 15
const DAY = 86_400_000

export const sessionCookieName = (secure: boolean) => (secure ? '__Host-sl_session' : 'sl_session')

export async function createSession(userId: string, meta: { ip?: string | null; userAgent?: string | null } = {}) {
  const token = randomToken(32)
  const expiresAt = new Date(Date.now() + SESSION_TTL_DAYS * DAY)
  await db.insert(sessions).values({
    id: sha256(token),
    userId,
    expiresAt,
    ip: meta.ip ?? null,
    userAgent: meta.userAgent?.slice(0, 400) ?? null,
  })
  return { token, expiresAt }
}

/** Resolve a raw cookie token to an active session and user. Slides the expiry when it gets close. */
export async function validateSessionToken(token: string | undefined | null) {
  if (!token || token.length > 128) return null
  const id = sha256(token)
  const [row] = await db
    .select({ session: sessions, user: users })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.id, id), isNull(sessions.revokedAt), gt(sessions.expiresAt, new Date()), isNull(users.deletedAt)))
    .limit(1)
  if (!row || row.user.status !== 'active') return null
  let expiresAt = row.session.expiresAt
  const now = Date.now()
  if (expiresAt.getTime() - now < RENEW_WHEN_DAYS_LEFT * DAY) {
    expiresAt = new Date(now + SESSION_TTL_DAYS * DAY)
    await db.update(sessions).set({ expiresAt, lastSeenAt: new Date() }).where(eq(sessions.id, id))
  } else if (now - row.session.lastSeenAt.getTime() > 10 * 60_000) {
    await db.update(sessions).set({ lastSeenAt: new Date() }).where(eq(sessions.id, id))
  }
  return { sessionId: id, expiresAt, renewed: expiresAt !== row.session.expiresAt, user: row.user }
}

export async function revokeSessionToken(token: string) {
  await db.update(sessions).set({ revokedAt: new Date() }).where(eq(sessions.id, sha256(token)))
}

export async function revokeAllSessions(userId: string, exceptSessionId?: string) {
  const rows = await db.update(sessions).set({ revokedAt: new Date() })
    .where(and(eq(sessions.userId, userId), isNull(sessions.revokedAt)))
    .returning({ id: sessions.id })
  if (exceptSessionId && rows.some(r => r.id === exceptSessionId)) {
    await db.update(sessions).set({ revokedAt: null }).where(eq(sessions.id, exceptSessionId))
  }
}
