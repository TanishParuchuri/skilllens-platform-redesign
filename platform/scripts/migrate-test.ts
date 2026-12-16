import 'dotenv/config'
import { execSync } from 'node:child_process'

if (!process.env.TEST_DATABASE_URL) throw new Error('TEST_DATABASE_URL is not set')
execSync('npx drizzle-kit migrate', { stdio: 'inherit', env: { ...process.env, DATABASE_URL: process.env.TEST_DATABASE_URL } })
