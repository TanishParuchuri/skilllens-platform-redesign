/* Apply the SQL migrations in ./drizzle to DATABASE_URL. Usage: npm run db:migrate */
import 'dotenv/config'
import { drizzle } from 'drizzle-orm/node-postgres'
import { migrate } from 'drizzle-orm/node-postgres/migrator'
import { Pool } from 'pg'

const url = process.env.DATABASE_URL
if (!url) throw new Error('DATABASE_URL is not set')
const pool = new Pool({ connectionString: url, max: 1 })
migrate(drizzle(pool), { migrationsFolder: './drizzle' })
  .then(() => console.log('Migrations applied.'))
  .catch(e => { console.error('Migration failed:', e); process.exitCode = 1 })
  .finally(() => pool.end())
