import 'server-only'
import { z } from 'zod'

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  DATABASE_URL: z.string().url(),
  /** `staging` marks a public test deployment: dev shortcuts allowed, a banner on every page, a test inbox. */
  APP_STAGE: z.enum(['production', 'staging']).default('production'),
  // Render sets RENDER_EXTERNAL_URL, so a Render deploy needs no APP_URL of its own.
  APP_URL: z.string().url().default(process.env.RENDER_EXTERNAL_URL || 'http://localhost:3000'),
  CAPTCHA_PROVIDER: z.enum(['turnstile', 'disabled']).default('turnstile'),
  TURNSTILE_SITE_KEY: z.string().optional(),
  TURNSTILE_SECRET_KEY: z.string().optional(),
  EMAIL_PROVIDER: z.enum(['smtp', 'resend', 'log']).default('log'),
  EMAIL_FROM: z.string().default('SkillLens <no-reply@skilllens.local>'),
  SMTP_URL: z.string().optional(),
  RESEND_API_KEY: z.string().optional(),
  STORAGE_PROVIDER: z.enum(['none', 'local', 's3']).default('none'),
  LOCAL_STORAGE_DIR: z.string().default('./storage'),
  S3_BUCKET: z.string().optional(),
  S3_REGION: z.string().default('auto'),
  S3_ENDPOINT: z.string().url().optional(),
  S3_ACCESS_KEY_ID: z.string().optional(),
  S3_SECRET_ACCESS_KEY: z.string().optional(),
})

const parsed = schema.safeParse(process.env)
if (!parsed.success) {
  throw new Error(`Invalid environment: ${parsed.error.issues.map(i => `${i.path.join('.')}: ${i.message}`).join('; ')}`)
}
const env = parsed.data

// Checked when the server runs, not while `next build` collects pages.
const building = process.env.NEXT_PHASE === 'phase-production-build'
const staging = env.APP_STAGE === 'staging'
if (env.NODE_ENV === 'production' && !building && !staging) {
  // Refuse to boot with development shortcuts in production. A test deployment must say so
  // explicitly with APP_STAGE=staging, which also labels every page as a test environment.
  if (env.CAPTCHA_PROVIDER !== 'turnstile' || !env.TURNSTILE_SECRET_KEY) throw new Error('Turnstile must be configured in production')
  if (env.TURNSTILE_SECRET_KEY.startsWith('1x0000') || env.TURNSTILE_SECRET_KEY.startsWith('2x0000')) {
    throw new Error('Cloudflare Turnstile test keys cannot be used in production')
  }
  if (env.EMAIL_PROVIDER === 'log') throw new Error('A real email provider (smtp or resend) is required in production')
}
if (env.EMAIL_PROVIDER === 'smtp' && !env.SMTP_URL) throw new Error('SMTP_URL is required when EMAIL_PROVIDER=smtp')
if (env.EMAIL_PROVIDER === 'resend' && !env.RESEND_API_KEY) throw new Error('RESEND_API_KEY is required when EMAIL_PROVIDER=resend')
if (env.STORAGE_PROVIDER === 's3' && (!env.S3_BUCKET || !env.S3_ACCESS_KEY_ID || !env.S3_SECRET_ACCESS_KEY)) throw new Error('S3_BUCKET, S3_ACCESS_KEY_ID and S3_SECRET_ACCESS_KEY are required when STORAGE_PROVIDER=s3')
if (env.CAPTCHA_PROVIDER === 'turnstile' && !env.TURNSTILE_SECRET_KEY) throw new Error('TURNSTILE_SECRET_KEY is required')

export { env }
export const isProd = env.NODE_ENV === 'production'
export const isStaging = staging
/** Development, tests or an explicit staging deployment — never a real production site. */
export const isTestMode = !isProd || isStaging
/**
 * Emails are not delivered; they are kept whole in the outbox and readable at /test-inbox.
 * Off under the automated test suite, which checks that real outbox copies stay redacted.
 */
export const testInboxEnabled = isTestMode && env.EMAIL_PROVIDER === 'log' && env.NODE_ENV !== 'test'
