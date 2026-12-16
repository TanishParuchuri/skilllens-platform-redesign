import { pgEnum, timestamp, uuid } from 'drizzle-orm/pg-core'

export const id = () => uuid('id').primaryKey().defaultRandom()
export const createdAt = () => timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
export const updatedAt = () =>
  timestamp('updated_at', { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date())
export const deletedAt = () => timestamp('deleted_at', { withTimezone: true })
export const ts = (name: string) => timestamp(name, { withTimezone: true })

/** Lifecycle used by configurable reference data (boards, subjects, topics, plans…). */
export const recordStatus = pgEnum('record_status', ['draft', 'active', 'archived'])

/** Editorial workflow used by questions and learning resources. */
export const contentStatus = pgEnum('content_status', ['draft', 'in_review', 'approved', 'published', 'archived'])

export const licenseStatus = pgEnum('license_status', [
  'original',
  'licensed',
  'public_domain',
  'institution_owned',
  'pending_review',
])

/** Which subscription tier is needed to access a piece of global content. */
export const accessTier = pgEnum('access_tier', ['free', 'plus', 'pro'])
