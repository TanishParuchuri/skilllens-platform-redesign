import { and, desc, eq, gt, inArray, or, isNull } from 'drizzle-orm'
import { db, withContext } from '@/db'
import * as s from '@/db/schema'
import type { PlanEntitlements } from '@/db/schema'

export const TIER_RANK = { free: 0, plus: 1, pro: 2 } as const
export type Tier = keyof typeof TIER_RANK

export type ResolvedEntitlements = {
  planCode: string
  planName: string
  source: 'personal' | 'institution' | 'free'
  entitlements: PlanEntitlements
}

/**
 * What this user may use right now. Decided only here, on the server, from subscription rows
 * that are written exclusively by verified payment processing or by admins.
 */
export async function getEntitlements(userId: string): Promise<ResolvedEntitlements> {
  const now = new Date()
  const active = and(eq(s.subscriptions.status, 'active'), or(isNull(s.subscriptions.currentPeriodEnd), gt(s.subscriptions.currentPeriodEnd, now)))

  const [personal] = await db.select({ sub: s.subscriptions, plan: s.subscriptionPlans })
    .from(s.subscriptions).innerJoin(s.subscriptionPlans, eq(s.subscriptionPlans.id, s.subscriptions.planId))
    .where(and(eq(s.subscriptions.userId, userId), active)).orderBy(desc(s.subscriptions.currentPeriodEnd)).limit(1)

  const memberships = await withContext({ userId }, tx => tx.select().from(s.institutionMemberships)
    .where(and(eq(s.institutionMemberships.userId, userId), eq(s.institutionMemberships.status, 'active'))))
  const instIds = memberships.map(m => m.institutionId)
  const institutional = instIds.length
    ? await db.select({ sub: s.subscriptions, plan: s.subscriptionPlans })
      .from(s.subscriptions).innerJoin(s.subscriptionPlans, eq(s.subscriptionPlans.id, s.subscriptions.planId))
      .where(and(inArray(s.subscriptions.institutionId, instIds), active))
    : []

  const candidates = [
    ...(personal ? [{ ...personal, source: 'personal' as const }] : []),
    ...institutional.map(r => ({ ...r, source: 'institution' as const })),
  ]
  if (candidates.length) {
    // The most generous applicable plan wins.
    candidates.sort((a, b) => TIER_RANK[b.plan.entitlements.questionAccessTier] - TIER_RANK[a.plan.entitlements.questionAccessTier])
    const best = candidates[0]
    return {
      planCode: best.plan.code, planName: best.plan.name, source: best.source,
      entitlements: { ...best.plan.entitlements, ...best.sub.entitlementOverrides },
    }
  }
  const [free] = await db.select().from(s.subscriptionPlans).where(eq(s.subscriptionPlans.code, 'student_free')).limit(1)
  return {
    planCode: 'student_free', planName: free?.name ?? 'Free', source: 'free',
    entitlements: free?.entitlements ?? {
      questionAccessTier: 'free', practiceQuestionsPerDay: 20, mockTestsPerMonth: 0, aiTutorMessagesPerMonth: 0,
      studyPlanner: false, revisionResources: false, detailedAnalytics: false, predictedGrades: false,
      careerCompatibility: false, courseRecommendations: false, streakFreezesPerMonth: 0,
    },
  }
}

export const tiersUpTo = (tier: Tier) => (Object.keys(TIER_RANK) as Tier[]).filter(t => TIER_RANK[t] <= TIER_RANK[tier])

/** Which tier of SkillLens global questions an institution may use in its own assessments. */
export async function institutionTier(institutionId: string): Promise<Tier> {
  const now = new Date()
  const rows = await db.select({ plan: s.subscriptionPlans, sub: s.subscriptions })
    .from(s.subscriptions).innerJoin(s.subscriptionPlans, eq(s.subscriptionPlans.id, s.subscriptions.planId))
    .where(and(eq(s.subscriptions.institutionId, institutionId), eq(s.subscriptions.status, 'active'), or(isNull(s.subscriptions.currentPeriodEnd), gt(s.subscriptions.currentPeriodEnd, now))))
  const tiers = rows.map(r => ({ ...r.plan.entitlements, ...r.sub.entitlementOverrides }).questionAccessTier as Tier)
  return tiers.sort((a, b) => TIER_RANK[b] - TIER_RANK[a])[0] ?? 'free'
}
