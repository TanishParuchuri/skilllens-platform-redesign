import { sql } from 'drizzle-orm'
import {
  boolean, check, index, integer, jsonb, pgEnum, pgTable, text, timestamp, uniqueIndex, uuid,
} from 'drizzle-orm/pg-core'
import { users } from './auth'
import { createdAt, id, ts, updatedAt } from './common'
import { institutions, recruiterCompanies } from './tenancy'

export const planAudience = pgEnum('plan_audience', ['student', 'institution', 'recruiter'])
export const billingCycle = pgEnum('billing_cycle', ['monthly', 'yearly', 'custom'])

/**
 * What a plan grants. Read only by the backend entitlement service.
 * Numbers are monthly quotas unless the key says otherwise; null = unlimited.
 */
export type PlanEntitlements = {
  questionAccessTier: 'free' | 'plus' | 'pro'
  practiceQuestionsPerDay: number | null
  mockTestsPerMonth: number | null
  aiTutorMessagesPerMonth: number | null
  studyPlanner: boolean
  revisionResources: boolean
  detailedAnalytics: boolean
  predictedGrades: boolean
  careerCompatibility: boolean
  courseRecommendations: boolean
  streakFreezesPerMonth: number
  studentSeats?: number | null
  teacherAccounts?: number | null
  customAssessmentsPerMonth?: number | null
  privateQuestionBank?: boolean
  storageMb?: number | null
  recruiterSeats?: number | null
  candidateSearchesPerMonth?: number | null
  apiCallsPerMonth?: number | null
}

/** Prices are stored in paise (1 INR = 100 paise) to avoid floating point. */
export const subscriptionPlans = pgTable('subscription_plans', {
  id: id(),
  code: text('code').notNull(),
  audience: planAudience('audience').notNull(),
  tier: text('tier').notNull(),
  name: text('name').notNull(),
  description: text('description'),
  monthlyPricePaise: integer('monthly_price_paise'),
  yearlyPricePaise: integer('yearly_price_paise'),
  perSeatYearlyPaise: integer('per_seat_yearly_paise'),
  includedSeats: integer('included_seats'),
  isCustomPricing: boolean('is_custom_pricing').notNull().default(false),
  gstRateBasisPoints: integer('gst_rate_basis_points').notNull().default(1800),
  features: jsonb('features').$type<string[]>().notNull().default([]),
  entitlements: jsonb('entitlements').$type<PlanEntitlements>().notNull(),
  razorpayPlanMonthlyId: text('razorpay_plan_monthly_id'),
  razorpayPlanYearlyId: text('razorpay_plan_yearly_id'),
  isPublic: boolean('is_public').notNull().default(true),
  isActive: boolean('is_active').notNull().default(true),
  sortOrder: integer('sort_order').notNull().default(0),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, t => [
  uniqueIndex('plans_code_uq').on(t.code),
  check('plans_price_ck', sql`coalesce(${t.monthlyPricePaise}, 0) >= 0 and coalesce(${t.yearlyPricePaise}, 0) >= 0`),
])

export const subscriptionStatus = pgEnum('subscription_status', [
  'pending', 'active', 'past_due', 'cancelled', 'expired', 'paused',
])

export const subscriptions = pgTable('subscriptions', {
  id: id(),
  planId: uuid('plan_id').notNull().references(() => subscriptionPlans.id),
  userId: uuid('user_id').references(() => users.id, { onDelete: 'cascade' }),
  institutionId: uuid('institution_id').references(() => institutions.id, { onDelete: 'cascade' }),
  companyId: uuid('company_id').references(() => recruiterCompanies.id, { onDelete: 'cascade' }),
  billingCycle: billingCycle('billing_cycle').notNull(),
  status: subscriptionStatus('status').notNull().default('pending'),
  seats: integer('seats'),
  currentPeriodStart: ts('current_period_start'),
  currentPeriodEnd: ts('current_period_end'),
  cancelAtPeriodEnd: boolean('cancel_at_period_end').notNull().default(false),
  cancelledAt: ts('cancelled_at'),
  provider: text('provider').notNull().default('razorpay'),
  providerSubscriptionId: text('provider_subscription_id'),
  /** Admin-negotiated overrides for enterprise contracts. */
  entitlementOverrides: jsonb('entitlement_overrides').$type<Partial<PlanEntitlements>>().notNull().default({}),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, t => [
  index('subscriptions_user_idx').on(t.userId, t.status),
  index('subscriptions_inst_idx').on(t.institutionId, t.status),
  uniqueIndex('subscriptions_provider_uq').on(t.providerSubscriptionId),
  check('subscriptions_owner_ck', sql`num_nonnulls(${t.userId}, ${t.institutionId}, ${t.companyId}) = 1`),
])

export const paymentStatus = pgEnum('payment_status', ['created', 'authorized', 'captured', 'failed', 'refunded', 'partially_refunded'])

export const payments = pgTable('payments', {
  id: id(),
  subscriptionId: uuid('subscription_id').references(() => subscriptions.id, { onDelete: 'set null' }),
  payerUserId: uuid('payer_user_id').references(() => users.id, { onDelete: 'set null' }),
  provider: text('provider').notNull().default('razorpay'),
  providerOrderId: text('provider_order_id'),
  providerPaymentId: text('provider_payment_id'),
  amountPaise: integer('amount_paise').notNull(),
  currency: text('currency').notNull().default('INR'),
  status: paymentStatus('status').notNull().default('created'),
  signatureVerifiedAt: ts('signature_verified_at'),
  failureReason: text('failure_reason'),
  couponId: uuid('coupon_id'),
  discountPaise: integer('discount_paise').notNull().default(0),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, t => [
  uniqueIndex('payments_provider_payment_uq').on(t.providerPaymentId),
  index('payments_order_idx').on(t.providerOrderId),
])

export const invoices = pgTable('invoices', {
  id: id(),
  number: text('number').notNull(),
  subscriptionId: uuid('subscription_id').references(() => subscriptions.id, { onDelete: 'set null' }),
  paymentId: uuid('payment_id').references(() => payments.id, { onDelete: 'set null' }),
  billedTo: jsonb('billed_to').$type<{ name: string; email: string; address?: string; state?: string }>().notNull(),
  gstin: text('gstin'),
  placeOfSupply: text('place_of_supply'),
  subtotalPaise: integer('subtotal_paise').notNull(),
  cgstPaise: integer('cgst_paise').notNull().default(0),
  sgstPaise: integer('sgst_paise').notNull().default(0),
  igstPaise: integer('igst_paise').notNull().default(0),
  totalPaise: integer('total_paise').notNull(),
  issuedAt: timestamp('issued_at', { withTimezone: true }).notNull().defaultNow(),
  createdAt: createdAt(),
}, t => [uniqueIndex('invoices_number_uq').on(t.number)])

export const refunds = pgTable('refunds', {
  id: id(),
  paymentId: uuid('payment_id').notNull().references(() => payments.id),
  providerRefundId: text('provider_refund_id'),
  amountPaise: integer('amount_paise').notNull(),
  reason: text('reason'),
  status: text('status').notNull(),
  requestedBy: uuid('requested_by').references(() => users.id),
  createdAt: createdAt(),
})

export const couponKind = pgEnum('coupon_kind', ['percent', 'fixed'])

export const coupons = pgTable('coupons', {
  id: id(),
  code: text('code').notNull(),
  kind: couponKind('kind').notNull(),
  /** Percent in basis points (1000 = 10%) or fixed amount in paise. */
  value: integer('value').notNull(),
  maxRedemptions: integer('max_redemptions'),
  redeemedCount: integer('redeemed_count').notNull().default(0),
  planCodes: text('plan_codes').array().notNull().default(sql`'{}'::text[]`),
  validFrom: ts('valid_from'),
  validUntil: ts('valid_until'),
  isActive: boolean('is_active').notNull().default(true),
  createdBy: uuid('created_by').references(() => users.id),
  createdAt: createdAt(),
}, t => [uniqueIndex('coupons_code_uq').on(sql`upper(${t.code})`)])

export const couponRedemptions = pgTable('coupon_redemptions', {
  id: id(),
  couponId: uuid('coupon_id').notNull().references(() => coupons.id),
  userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
  paymentId: uuid('payment_id').references(() => payments.id, { onDelete: 'set null' }),
  createdAt: createdAt(),
})

/** Every webhook delivery is stored once (idempotency by provider event id). */
export const webhookEvents = pgTable('webhook_events', {
  id: id(),
  provider: text('provider').notNull(),
  eventId: text('event_id').notNull(),
  eventType: text('event_type').notNull(),
  payload: jsonb('payload').$type<Record<string, unknown>>().notNull(),
  signatureValid: boolean('signature_valid').notNull(),
  processedAt: ts('processed_at'),
  error: text('error'),
  createdAt: createdAt(),
}, t => [uniqueIndex('webhook_events_uq').on(t.provider, t.eventId)])

/** Metered usage for quota enforcement (AI messages, mock tests, searches …). */
export const usageCounters = pgTable('usage_counters', {
  id: id(),
  subjectType: text('subject_type').notNull(), // user | institution | company
  subjectId: uuid('subject_id').notNull(),
  metric: text('metric').notNull(),
  periodStart: ts('period_start').notNull(),
  used: integer('used').notNull().default(0),
  /** Estimated provider cost in micro-INR, for profitability reporting. */
  costMicros: integer('cost_micros').notNull().default(0),
  updatedAt: updatedAt(),
}, t => [uniqueIndex('usage_counters_uq').on(t.subjectType, t.subjectId, t.metric, t.periodStart)])
