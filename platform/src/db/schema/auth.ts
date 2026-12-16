import { sql } from 'drizzle-orm'
import {
  boolean, check, index, integer, jsonb, pgEnum, pgTable, primaryKey, text, uniqueIndex, uuid,
} from 'drizzle-orm/pg-core'
import { createdAt, deletedAt, id, ts, updatedAt } from './common'

export const userType = pgEnum('user_type', ['student', 'teacher', 'institution', 'recruiter', 'staff'])
export const userStatus = pgEnum('user_status', ['active', 'suspended', 'deleted'])
/** Platform-wide roles (institution roles live in institution_memberships). */
export const platformRole = pgEnum('platform_role', [
  'super_admin', 'admin', 'content_editor', 'content_reviewer', 'support', 'finance',
])

export const users = pgTable('users', {
  id: id(),
  email: text('email').notNull(),
  emailVerifiedAt: ts('email_verified_at'),
  passwordHash: text('password_hash').notNull(),
  fullName: text('full_name').notNull(),
  phone: text('phone'),
  userType: userType('user_type').notNull(),
  status: userStatus('status').notNull().default('active'),
  failedLoginCount: integer('failed_login_count').notNull().default(0),
  lockedUntil: ts('locked_until'),
  lastLoginAt: ts('last_login_at'),
  passwordChangedAt: ts('password_changed_at'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
  deletedAt: deletedAt(),
}, t => [
  uniqueIndex('users_email_lower_uq').on(sql`lower(${t.email})`),
  index('users_type_idx').on(t.userType),
])

export const userRoles = pgTable('user_roles', {
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  role: platformRole('role').notNull(),
  grantedBy: uuid('granted_by').references(() => users.id),
  createdAt: createdAt(),
}, t => [primaryKey({ columns: [t.userId, t.role] })])

export const userProfiles = pgTable('user_profiles', {
  userId: uuid('user_id').primaryKey().references(() => users.id, { onDelete: 'cascade' }),
  onboardingStep: text('onboarding_step').notNull().default('verify_email'),
  onboardingCompletedAt: ts('onboarding_completed_at'),
  country: text('country'),
  timezone: text('timezone').notNull().default('Asia/Kolkata'),
  avatarUrl: text('avatar_url'),
  marketingOptIn: boolean('marketing_opt_in').notNull().default(false),
  preferences: jsonb('preferences').$type<Record<string, unknown>>().notNull().default({}),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
})

export const sessions = pgTable('sessions', {
  /** SHA-256 of the session token. The raw token only ever lives in the user's cookie. */
  id: text('id').primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  expiresAt: ts('expires_at').notNull(),
  lastSeenAt: ts('last_seen_at').notNull().defaultNow(),
  ip: text('ip'),
  userAgent: text('user_agent'),
  revokedAt: ts('revoked_at'),
  createdAt: createdAt(),
}, t => [index('sessions_user_idx').on(t.userId)])

export const verificationPurpose = pgEnum('verification_purpose', ['verify_email', 'password_reset'])

export const emailVerifications = pgTable('email_verifications', {
  id: id(),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  purpose: verificationPurpose('purpose').notNull(),
  email: text('email').notNull(),
  tokenHash: text('token_hash').notNull(),
  otpHash: text('otp_hash'),
  attempts: integer('attempts').notNull().default(0),
  expiresAt: ts('expires_at').notNull(),
  consumedAt: ts('consumed_at'),
  createdAt: createdAt(),
}, t => [
  uniqueIndex('email_verifications_token_uq').on(t.tokenHash),
  index('email_verifications_user_idx').on(t.userId, t.purpose),
  check('email_verifications_attempts_ck', sql`${t.attempts} >= 0`),
])

/** Fixed-window counters for rate limiting, shared by every app instance. */
export const rateLimits = pgTable('rate_limits', {
  key: text('key').primaryKey(),
  count: integer('count').notNull(),
  windowStart: ts('window_start').notNull(),
})

export const emailStatus = pgEnum('email_status', ['queued', 'sent', 'failed'])

export const emailOutbox = pgTable('email_outbox', {
  id: id(),
  userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
  toEmail: text('to_email').notNull(),
  template: text('template').notNull(),
  subject: text('subject').notNull(),
  textBody: text('text_body').notNull(),
  htmlBody: text('html_body').notNull(),
  status: emailStatus('status').notNull().default('queued'),
  provider: text('provider'),
  providerMessageId: text('provider_message_id'),
  error: text('error'),
  sentAt: ts('sent_at'),
  createdAt: createdAt(),
}, t => [index('email_outbox_user_idx').on(t.userId), index('email_outbox_status_idx').on(t.status)])
