import { and, eq, sql } from 'drizzle-orm'
import { db } from '@/db'
import * as s from '@/db/schema'
import { getEntitlements } from '@/server/billing/entitlements'
import { studentAnalytics, type Student } from './service'
import { xpForLevel } from './gamification'

/** Everything the student dashboard shows, from real rows only. */
export async function studentHome(st: Student) {
  const [analytics, ent, subjects, [profile]] = await Promise.all([
    studentAnalytics(st),
    getEntitlements(st.id),
    db.select({ id: s.subjects.id, name: s.subjects.name, level: s.courseLevels.code, targetGrade: s.studentSubjectProfiles.targetGrade })
      .from(s.studentSubjectProfiles).innerJoin(s.subjects, eq(s.subjects.id, s.studentSubjectProfiles.subjectId))
      .leftJoin(s.courseLevels, eq(s.courseLevels.id, s.studentSubjectProfiles.courseLevelId))
      .where(eq(s.studentSubjectProfiles.userId, st.id)),
    db.select({ p: s.studentAcademicProfiles, board: s.educationBoards.name, qualification: s.qualifications.name, request: s.boardRequests })
      .from(s.studentAcademicProfiles)
      .leftJoin(s.educationBoards, eq(s.educationBoards.id, s.studentAcademicProfiles.boardId))
      .leftJoin(s.qualifications, eq(s.qualifications.id, s.studentAcademicProfiles.qualificationId))
      .leftJoin(s.boardRequests, eq(s.boardRequests.id, s.studentAcademicProfiles.pendingBoardRequestId))
      .where(eq(s.studentAcademicProfiles.userId, st.id)),
  ])
  const available = subjects.length ? await db.select({ subjectId: s.questions.subjectId, n: sql<number>`count(*)::int` })
    .from(s.questions).where(and(sql`${s.questions.publishedVersionId} is not null`, sql`${s.questions.institutionId} is null`, sql`${s.questions.subjectId} in (${sql.join(subjects.map(x => sql`${x.id}::uuid`), sql`, `)})`))
    .groupBy(s.questions.subjectId) : []
  const level = analytics.xp?.level ?? 1
  const total = analytics.xp?.totalXp ?? 0
  return {
    analytics, plan: ent, profile: profile ?? null,
    subjects: subjects.map(x => {
      const perf = analytics.bySubject.find(b => b.subjectId === x.id)
      return { ...x, available: available.find(a => a.subjectId === x.id)?.n ?? 0, attempted: perf?.attempted ?? 0, accuracy: perf && perf.attempted ? perf.correct / perf.attempted : null }
    }),
    level: { level, total, floor: xpForLevel(level), next: xpForLevel(level + 1) },
  }
}
