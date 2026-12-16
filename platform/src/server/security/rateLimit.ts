import { sql } from 'drizzle-orm'
import { db } from '@/db'
import { fail } from '@/server/errors'

/**
 * Fixed-window rate limit stored in Postgres so it holds across every app instance.
 * Returns the remaining allowance; throws RATE_LIMITED when exceeded.
 */
export async function rateLimit(key: string, limit: number, windowSeconds: number) {
  const res = await db.execute<{ count: number }>(sql`
    insert into rate_limits (key, count, window_start) values (${key}, 1, now())
    on conflict (key) do update set
      count = case when rate_limits.window_start < now() - make_interval(secs => ${windowSeconds}) then 1 else rate_limits.count + 1 end,
      window_start = case when rate_limits.window_start < now() - make_interval(secs => ${windowSeconds}) then now() else rate_limits.window_start end
    returning count`)
  const count = Number(res.rows[0].count)
  if (count > limit) {
    const minutes = Math.ceil(windowSeconds / 60)
    fail('RATE_LIMITED', `Too many attempts. Please wait ${minutes > 1 ? `${minutes} minutes` : 'a minute'} and try again.`)
  }
  return limit - count
}
