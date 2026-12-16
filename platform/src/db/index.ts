import { sql } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/node-postgres'
import { Pool } from 'pg'
import * as schema from './schema'

const globalForDb = globalThis as unknown as { __skilllensPool?: Pool }

export const pool =
  globalForDb.__skilllensPool ??
  new Pool({ connectionString: process.env.DATABASE_URL, max: Number(process.env.DB_POOL_MAX ?? 10) })
if (process.env.NODE_ENV !== 'production') globalForDb.__skilllensPool = pool

export const db = drizzle(pool, { schema })
export type Db = typeof db
export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]
export type DbOrTx = Db | Tx

/** Identity and tenant scope that Row Level Security policies read for the current transaction. */
export type DbContext = {
  userId?: string | null
  institutionId?: string | null
  institutionRole?: 'institution_admin' | 'department_head' | 'teacher' | 'student' | null
  /** Only for platform staff and system jobs, after an application-level permission check. */
  bypass?: boolean
}

/**
 * Run `fn` in a transaction whose RLS context is set from `ctx`. Every query touching
 * tenant tables must go through here (or `asSystem`). Settings are transaction-local,
 * so they can never leak to another request sharing the pooled connection.
 */
export async function withContext<T>(ctx: DbContext, fn: (tx: Tx) => Promise<T>): Promise<T> {
  return db.transaction(async tx => {
    await tx.execute(sql`select
      set_config('app.user_id', ${ctx.userId ?? ''}, true),
      set_config('app.institution_id', ${ctx.institutionId ?? ''}, true),
      set_config('app.institution_role', ${ctx.institutionRole ?? ''}, true),
      set_config('app.bypass_rls', ${ctx.bypass ? 'on' : 'off'}, true)`)
    return fn(tx)
  })
}

/** Trusted system code path (seeding, webhooks, platform-admin operations already authorised). */
export const asSystem = <T>(fn: (tx: Tx) => Promise<T>) => withContext({ bypass: true }, fn)

export { schema }
