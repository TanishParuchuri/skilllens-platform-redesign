import { and, asc, desc, eq, inArray, or, sql } from 'drizzle-orm'
import { withContext, type DbContext, type Tx } from '@/db'
import * as s from '@/db/schema'
import { fail } from '@/server/errors'

export type StudentRef = { id: string; memberships: { institutionId: string; role: string; status: string }[] }

function ctxFor(st: StudentRef): DbContext & { institutionId: string | null } {
  const m = st.memberships.find(x => x.status === 'active' && x.role === 'student')
  return { userId: st.id, institutionId: m?.institutionId ?? null, institutionRole: m ? 'student' : null }
}

type AssessmentRow = typeof s.assessments.$inferSelect
type AssignmentRow = typeof s.assessmentAssignments.$inferSelect

/** May the student see scores and solutions for this closed attempt yet? */
export function resultsReleased(a: Pick<AssessmentRow, 'resultVisibility' | 'resultsReleasedAt'>, asg: Pick<AssignmentRow, 'dueAt'> | null, attemptClosed: boolean, now = new Date()) {
  if (!attemptClosed) return false
  switch (a.resultVisibility) {
    case 'immediate':
    case 'after_submission': return true
    case 'after_due': return !asg?.dueAt || asg.dueAt <= now
    case 'manual': return Boolean(a.resultsReleasedAt)
  }
}

async function myClassIds(tx: Tx, userId: string) {
  return (await tx.select({ id: s.classMembers.classId }).from(s.classMembers).where(and(eq(s.classMembers.userId, userId), eq(s.classMembers.role, 'student')))).map(r => r.id)
}

/** Assessments assigned to the student's classes (or directly to them), with their status and attempts. */
export async function myAssessments(st: StudentRef) {
  const ctx = ctxFor(st)
  if (!ctx.institutionId) return []
  return withContext(ctx, async tx => {
    const classIds = await myClassIds(tx, st.id)
    const conds = [eq(s.assessmentAssignments.userId, st.id)]
    if (classIds.length) conds.push(inArray(s.assessmentAssignments.classId, classIds))
    const rows = await tx.select({ asg: s.assessmentAssignments, a: s.assessments, subject: s.subjects.name, className: s.classGroups.name })
      .from(s.assessmentAssignments).innerJoin(s.assessments, eq(s.assessments.id, s.assessmentAssignments.assessmentId))
      .leftJoin(s.subjects, eq(s.subjects.id, s.assessments.subjectId)).leftJoin(s.classGroups, eq(s.classGroups.id, s.assessmentAssignments.classId))
      .where(and(eq(s.assessmentAssignments.institutionId, ctx.institutionId!), or(...conds), inArray(s.assessments.status, ['scheduled', 'published', 'closed'])))
      .orderBy(asc(s.assessmentAssignments.dueAt))
    const ids = rows.map(r => r.a.id)
    const attempts = ids.length ? await tx.select().from(s.assessmentAttempts).where(and(eq(s.assessmentAttempts.userId, st.id), inArray(s.assessmentAttempts.assessmentId, ids))).orderBy(desc(s.assessmentAttempts.startedAt)) : []
    const counts = ids.length ? await tx.select({ id: s.assessmentQuestions.assessmentId, n: sql<number>`count(*)::int` }).from(s.assessmentQuestions).where(inArray(s.assessmentQuestions.assessmentId, ids)).groupBy(s.assessmentQuestions.assessmentId) : []
    const now = new Date()
    // One row per assessment (a student in two assigned classes gets the earliest window).
    const seen = new Set<string>()
    return rows.filter(r => (seen.has(r.a.id) ? false : (seen.add(r.a.id), true))).map(({ asg, a, subject, className }) => {
      const mine = attempts.filter(x => x.assessmentId === a.id)
      const latest = mine[0] ?? null
      const used = mine.filter(x => x.status !== 'in_progress').length
      const open = (!asg.opensAt || asg.opensAt <= now) && (!asg.dueAt || asg.dueAt > now) && a.status !== 'closed'
      const closedAttempt = latest && latest.status !== 'in_progress'
      const released = closedAttempt ? resultsReleased(a, asg, true, now) : false
      const state = latest?.status === 'in_progress' ? 'in_progress'
        : asg.opensAt && asg.opensAt > now ? 'upcoming'
          : open && used < a.attemptsAllowed ? (used ? 'retake_available' : 'open')
            : closedAttempt ? (released ? 'results' : 'submitted') : 'missed'
      return {
        assignmentId: asg.id, assessmentId: a.id, title: a.title, kind: a.kind, subject, className, instructions: a.instructions,
        opensAt: asg.opensAt, dueAt: asg.dueAt, durationMinutes: a.durationMinutes, attemptsAllowed: a.attemptsAllowed, attemptsUsed: used,
        questionCount: counts.find(c => c.id === a.id)?.n ?? 0, state, latestAttemptId: latest?.id ?? null,
        score: released && latest?.score !== null && latest?.score !== undefined ? Number(latest.score) : null,
        maxScore: released && latest ? Number(latest.maxScore ?? 0) : null,
        resultVisibility: a.resultVisibility,
      }
    })
  })
}

/** Start (or resume) an attempt at an assigned assessment, enforcing window, attempts and timing on the server. */
export async function startAssessment(st: StudentRef, assignmentId: string) {
  const ctx = ctxFor(st)
  if (!ctx.institutionId) fail('FORBIDDEN', 'You are not enrolled at an institution.')
  return withContext(ctx, async tx => {
    const [row] = await tx.select({ asg: s.assessmentAssignments, a: s.assessments }).from(s.assessmentAssignments)
      .innerJoin(s.assessments, eq(s.assessments.id, s.assessmentAssignments.assessmentId))
      .where(and(eq(s.assessmentAssignments.id, assignmentId), eq(s.assessmentAssignments.institutionId, ctx.institutionId!)))
    if (!row) fail('NOT_FOUND', 'Assessment not found.')
    const { asg, a } = row!
    const classIds = await myClassIds(tx, st.id)
    if (asg.userId !== st.id && !(asg.classId && classIds.includes(asg.classId))) fail('NOT_FOUND', 'Assessment not found.')
    const now = new Date()
    if (!['scheduled', 'published'].includes(a.status)) fail('INVALID_STATE', 'This assessment is not open.')
    if (asg.opensAt && asg.opensAt > now) fail('INVALID_STATE', 'This assessment has not opened yet.')
    if (asg.dueAt && asg.dueAt <= now) fail('INVALID_STATE', 'The deadline for this assessment has passed.')
    const mine = await tx.select().from(s.assessmentAttempts).where(and(eq(s.assessmentAttempts.userId, st.id), eq(s.assessmentAttempts.assessmentId, a.id)))
    const live = mine.find(x => x.status === 'in_progress')
    if (live) return live
    const used = mine.length
    if (used >= a.attemptsAllowed) fail('INVALID_STATE', `You have used all ${a.attemptsAllowed} attempt${a.attemptsAllowed === 1 ? '' : 's'}.`)
    const qs = await tx.select({ aq: s.assessmentQuestions, marks: s.questions.marks }).from(s.assessmentQuestions)
      .innerJoin(s.questions, eq(s.questions.id, s.assessmentQuestions.questionId)).where(eq(s.assessmentQuestions.assessmentId, a.id)).orderBy(asc(s.assessmentQuestions.sortOrder))
    if (!qs.length) fail('INVALID_STATE', 'This assessment has no questions yet.')
    const order = a.shuffleQuestions ? [...qs].sort(() => Math.random() - 0.5) : qs
    // The clock never runs past the deadline.
    const untilDue = asg.dueAt ? Math.floor((asg.dueAt.getTime() - now.getTime()) / 1000) : null
    const byDuration = a.durationMinutes ? a.durationMinutes * 60 : null
    const limit = [untilDue, byDuration].filter((x): x is number => x !== null)
    const maxScore = order.reduce((m, q) => m + Number(q.aq.marksOverride ?? q.marks), 0)
    const [attempt] = await tx.insert(s.assessmentAttempts).values({
      userId: st.id, institutionId: ctx.institutionId!, assessmentId: a.id, assignmentId: asg.id, mode: 'test', attemptNo: used + 1,
      timeLimitSeconds: limit.length ? Math.min(...limit) : null, maxScore: String(maxScore),
    }).returning()
    await tx.insert(s.attemptQuestions).values(order.map((q, i) => ({
      attemptId: attempt.id, questionId: q.aq.questionId, versionId: q.aq.versionId!, userId: st.id, institutionId: ctx.institutionId!,
      sortOrder: i, maxScore: String(q.aq.marksOverride ?? q.marks),
    })))
    return attempt
  })
}

export async function toggleFlag(st: StudentRef, attemptId: string, questionId: string) {
  return withContext(ctxFor(st), async tx => {
    const [aq] = await tx.select().from(s.attemptQuestions).where(and(eq(s.attemptQuestions.attemptId, attemptId), eq(s.attemptQuestions.questionId, questionId), eq(s.attemptQuestions.userId, st.id)))
    if (!aq) fail('NOT_FOUND', 'Question not found.')
    const [att] = await tx.select().from(s.assessmentAttempts).where(eq(s.assessmentAttempts.id, attemptId))
    if (att.status !== 'in_progress') fail('INVALID_STATE', 'This attempt has ended.')
    await tx.update(s.attemptQuestions).set({ flagged: !aq!.flagged }).where(and(eq(s.attemptQuestions.attemptId, attemptId), eq(s.attemptQuestions.questionId, questionId)))
    return { flagged: !aq!.flagged }
  })
}
