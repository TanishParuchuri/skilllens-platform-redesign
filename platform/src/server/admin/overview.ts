import { gte, sql } from 'drizzle-orm'
import { asSystem } from '@/db'
import * as s from '@/db/schema'

/** Platform KPIs computed from live rows (never sample numbers). */
export async function platformOverview() {
  return asSystem(async tx => {
    const since30 = new Date(Date.now() - 30 * 86_400_000)
    const since7 = new Date(Date.now() - 7 * 86_400_000)
    const [users] = await tx.select({
      total: sql<number>`count(*)::int`,
      verified: sql<number>`count(*) filter (where ${s.users.emailVerifiedAt} is not null)::int`,
      students: sql<number>`count(*) filter (where ${s.users.userType} = 'student')::int`,
      teachers: sql<number>`count(*) filter (where ${s.users.userType} = 'teacher')::int`,
      recruiters: sql<number>`count(*) filter (where ${s.users.userType} = 'recruiter')::int`,
      new7: sql<number>`count(*) filter (where ${s.users.createdAt} >= ${since7})::int`,
      new30: sql<number>`count(*) filter (where ${s.users.createdAt} >= ${since30})::int`,
    }).from(s.users).where(sql`${s.users.deletedAt} is null and ${s.users.userType} <> 'staff'`)
    const [inst] = await tx.select({ n: sql<number>`count(*)::int` }).from(s.institutions).where(sql`${s.institutions.deletedAt} is null`)
    const [active] = await tx.select({ n: sql<number>`count(distinct ${s.activityDays.userId})::int` }).from(s.activityDays).where(gte(s.activityDays.day, since30.toISOString().slice(0, 10)))
    const questions = await tx.select({ status: s.questions.status, n: sql<number>`count(*)::int` }).from(s.questions).where(sql`${s.questions.deletedAt} is null and ${s.questions.institutionId} is null`).groupBy(s.questions.status)
    const [live] = await tx.select({ n: sql<number>`count(*)::int` }).from(s.questions).where(sql`${s.questions.publishedVersionId} is not null and ${s.questions.institutionId} is null`)
    const [answers] = await tx.select({ total: sql<number>`count(*)::int`, last30: sql<number>`count(*) filter (where ${s.studentResponses.submittedAt} >= ${since30})::int` }).from(s.studentResponses)
    const [requests] = await tx.select({ n: sql<number>`count(*)::int` }).from(s.boardRequests).where(sql`${s.boardRequests.status} = 'pending'`)
    const [reports] = await tx.select({ n: sql<number>`count(*)::int` }).from(s.questionReports).where(sql`${s.questionReports.status} = 'open'`)
    const [subs] = await tx.select({ n: sql<number>`count(*)::int` }).from(s.subscriptions).where(sql`${s.subscriptions.status} = 'active'`)
    const [onboarded] = await tx.select({ n: sql<number>`count(*)::int` }).from(s.userProfiles).where(sql`${s.userProfiles.onboardingCompletedAt} is not null`)
    return { users, institutions: inst.n, active30: active.n, questions, live: live.n, answers, pendingRequests: requests.n, openReports: reports.n, activeSubscriptions: subs.n, onboarded: onboarded.n }
  })
}
