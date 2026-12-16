import { config } from 'dotenv'
import { drizzle } from 'drizzle-orm/node-postgres'
import { migrate } from 'drizzle-orm/node-postgres/migrator'
import { Pool } from 'pg'
import * as schema from '../src/db/schema'
import { ACHIEVEMENTS, PLANS } from '../src/db/seed-data'

/** Fresh schema for every run: drop everything, then apply the real migrations. */
export default async function setup() {
  config()
  const url = process.env.TEST_DATABASE_URL
  if (!url || !/_test\b|test/.test(url)) throw new Error('TEST_DATABASE_URL must point at a dedicated test database')
  const pool = new Pool({ connectionString: url })
  await pool.query('drop schema if exists public cascade; drop schema if exists drizzle cascade; create schema public;')
  await pool.query('create extension if not exists pg_trgm')
  await migrate(drizzle(pool), { migrationsFolder: './drizzle' })
  // Make sure the tests run as a role that RLS applies to.
  const { rows } = await pool.query('select rolsuper, rolbypassrls from pg_roles where rolname = current_user')
  if (rows[0].rolsuper || rows[0].rolbypassrls) throw new Error('Tests must run as a non-superuser without BYPASSRLS so RLS is exercised')
  // Reference data the app expects (same as the production seed).
  const db = drizzle(pool, { schema })
  await db.insert(schema.achievements).values(ACHIEVEMENTS.map(a => ({ ...a })))
  await db.insert(schema.subscriptionPlans).values(PLANS.map(p => ({
    code: p.code, audience: p.audience, tier: p.tier, name: p.name, monthlyPricePaise: p.monthly, yearlyPricePaise: p.yearly,
    features: [...p.features], entitlements: p.entitlements as never, sortOrder: p.sortOrder,
  })))
  await pool.end()
}
