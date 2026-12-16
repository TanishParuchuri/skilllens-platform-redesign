import { and, asc, desc, eq, gte, inArray, isNotNull, isNull, ne, or, sql, type SQL } from 'drizzle-orm'
import { z } from 'zod'
import { db, withContext, type DbContext, type Tx } from '@/db'
import * as s from '@/db/schema'
import { fail } from '@/server/errors'
import { getEntitlements, tiersUpTo } from '@/server/billing/entitlements'
import { QUESTION_TYPES, markResponse, studentView, type AnswerDefinition, type QuestionType } from '@/lib/question-types'
import { awardXp, checkAchievements, localDate, recordActivity, updateTopicMastery } from './gamification'
import { resultsReleased } from '@/server/school/student-assessments'
import { sha256 } from '@/server/security/crypto'

export type Student = { id: string; memberships: { institutionId: string; role: string; status: string }[] }

/** A student sees global content plus content of the institution they study at (if any). */
export function studentContext(st: Student): DbContext {
  const m = st.memberships.find(x => x.status === 'active' && x.role === 'student')
  return { userId: st.id, institutionId: m?.institutionId ?? null, institutionRole: m ? 'student' : null }
}

function validated<S extends z.ZodType>(schema: S, input: unknown): z.output<S> {
  const r = schema.safeParse(input)
  if (!r.success) {
    const fieldErrors: Record<string, string[]> = {}
    for (const i of r.error.issues) (fieldErrors[i.path.join('.') || '_'] ??= []).push(i.message)
    fail('VALIDATION', r.error.issues[0]?.message ?? 'Invalid input.', fieldErrors)
  }
  return r.data as z.output<S>
}

async function userTimeZone(userId: string) {
  const [p] = await db.select({ tz: s.userProfiles.timezone }).from(s.userProfiles).where(eq(s.userProfiles.userId, userId)).limit(1)
  return p?.tz ?? 'Asia/Kolkata'
}

/** Base conditions: published, not deleted, in an active bank the student's plan can access. */
async function accessibleQuestionConds(st: Student): Promise<SQL[]> {
  const ent = await getEntitlements(st.id)
  const tiers = tiersUpTo(ent.entitlements.questionAccessTier)
  return [
    isNotNull(s.questions.publishedVersionId),
    isNull(s.questions.deletedAt),
    eq(s.questionBanks.status, 'active'),
    or(isNotNull(s.questionBanks.institutionId), inArray(s.questionBanks.accessTier, tiers))!,
  ]
}

/* ───────── Catalogue: what can I practise? ───────── */

export async function practiceCatalogue(st: Student, subjectId: string) {
  const base = await accessibleQuestionConds(st)
  return withContext(studentContext(st), async tx => {
    const units = await tx.select().from(s.curriculumUnits)
      .where(and(eq(s.curriculumUnits.subjectId, subjectId), ne(s.curriculumUnits.status, 'archived'))).orderBy(asc(s.curriculumUnits.sortOrder))
    const topics = units.length ? await tx.select().from(s.topics)
      .where(and(inArray(s.topics.unitId, units.map(u => u.id)), ne(s.topics.status, 'archived'))).orderBy(asc(s.topics.sortOrder)) : []
    const counts = await tx.select({ topicId: s.questions.topicId, n: sql<number>`count(*)::int` })
      .from(s.questions).innerJoin(s.questionBanks, eq(s.questionBanks.id, s.questions.bankId))
      .where(and(...base, eq(s.questions.subjectId, subjectId))).groupBy(s.questions.topicId)
    const mastery = await tx.select().from(s.topicMastery).where(and(eq(s.topicMastery.userId, st.id), eq(s.topicMastery.subjectId, subjectId)))
    const countBy = new Map(counts.map(c => [c.topicId, c.n]))
    const masteryBy = new Map(mastery.map(m => [m.topicId, m]))
    return {
      total: counts.reduce((a, c) => a + c.n, 0),
      units: units.map(u => ({
        id: u.id, name: u.name, code: u.code,
        topics: topics.filter(t => t.unitId === u.id).map(t => {
          const m = masteryBy.get(t.id)
          return { id: t.id, name: t.name, code: t.code, available: countBy.get(t.id) ?? 0, attempted: m?.attempted ?? 0, accuracy: m && m.attempted ? m.correct / m.attempted : null }
        }),
      })),
    }
  })
}

/* ───────── Start a practice session ───────── */

export const startSchema = z.object({
  subjectId: z.string().uuid('Choose a subject.'),
  topicIds: z.array(z.string().uuid()).max(50).default([]),
  difficulties: z.array(z.coerce.number().int().min(1).max(5)).max(5).default([]),
  types: z.array(z.enum(QUESTION_TYPES)).max(20).default([]),
  source: z.enum(['all', 'unseen', 'incorrect', 'bookmarked', 'revisit']).default('all'),
  mode: z.enum(['practice', 'timed_practice', 'test']).default('practice'),
  count: z.coerce.number().int().min(1).max(60).default(10),
  timeLimitMinutes: z.coerce.number().int().min(1).max(300).optional().nullable(),
})

export async function startPractice(st: Student, input: z.input<typeof startSchema>) {
  const f = validated(startSchema, input)
  const ent = await getEntitlements(st.id)
  let count = f.count
  const perDay = ent.entitlements.practiceQuestionsPerDay
  if (perDay !== null) {
    const today = localDate(await userTimeZone(st.id))
    const [d] = await db.select().from(s.activityDays).where(and(eq(s.activityDays.userId, st.id), eq(s.activityDays.day, today)))
    const left = perDay - (d?.questionsAnswered ?? 0)
    if (left <= 0) fail('QUOTA_EXCEEDED', `You've reached today's limit of ${perDay} practice questions on the ${ent.planName} plan. Come back tomorrow or upgrade for unlimited practice.`)
    count = Math.min(count, left)
  }
  const conds = [...await accessibleQuestionConds(st), eq(s.questions.subjectId, f.subjectId)]
  if (f.topicIds.length) conds.push(inArray(s.questions.topicId, f.topicIds))
  if (f.difficulties.length) conds.push(inArray(s.questions.difficulty, f.difficulties))
  if (f.types.length) conds.push(inArray(s.questions.type, f.types))
  if (f.source === 'unseen') {
    conds.push(sql`not exists (select 1 from ${s.studentResponses} r where r.user_id = ${st.id} and r.question_id = ${s.questions.id})`)
  }
  if (f.source === 'incorrect') {
    conds.push(sql`exists (select 1 from ${s.studentResponses} r where r.user_id = ${st.id} and r.question_id = ${s.questions.id} and r.is_correct = false
      and r.submitted_at = (select max(r2.submitted_at) from ${s.studentResponses} r2 where r2.user_id = ${st.id} and r2.question_id = ${s.questions.id}))`)
  }
  if (f.source === 'bookmarked' || f.source === 'revisit') {
    conds.push(sql`exists (select 1 from ${s.studentBookmarks} b where b.user_id = ${st.id} and b.question_id = ${s.questions.id} and b.kind = ${f.source === 'bookmarked' ? 'bookmark' : 'revisit'})`)
  }

  return withContext(studentContext(st), async tx => {
    const picked = await tx.select({ id: s.questions.id, versionId: s.questions.publishedVersionId, marks: s.questions.marks })
      .from(s.questions).innerJoin(s.questionBanks, eq(s.questionBanks.id, s.questions.bankId))
      .where(and(...conds)).orderBy(sql`random()`).limit(count)
    if (!picked.length) fail('NOT_FOUND', 'No published questions match these filters yet. Try widening your selection.')
    const timeLimitSeconds = f.mode === 'practice' ? null
      : (f.timeLimitMinutes ?? Math.max(5, Math.ceil(picked.length * 1.5))) * 60
    const [attempt] = await tx.insert(s.assessmentAttempts).values({
      userId: st.id, institutionId: null, mode: f.mode, filters: f, timeLimitSeconds,
      maxScore: String(picked.reduce((a, q) => a + Number(q.marks), 0)),
    }).returning()
    await tx.insert(s.attemptQuestions).values(picked.map((q, i) => ({
      attemptId: attempt.id, questionId: q.id, versionId: q.versionId!, userId: st.id, institutionId: null, sortOrder: i, maxScore: q.marks,
    })))
    return attempt
  })
}

/* ───────── Attempt state ───────── */

async function loadAttempt(tx: Tx, st: Student, attemptId: string) {
  const [a] = await tx.select().from(s.assessmentAttempts).where(and(eq(s.assessmentAttempts.id, attemptId), eq(s.assessmentAttempts.userId, st.id))).limit(1)
  if (!a) fail('NOT_FOUND', 'Practice session not found.')
  return a!
}

const deadline = (a: typeof s.assessmentAttempts.$inferSelect) => (a.timeLimitSeconds ? a.startedAt.getTime() + a.timeLimitSeconds * 1000 : null)

async function definitionFor(tx: Tx, versionId: string, type: QuestionType) {
  const [v] = await tx.select().from(s.questionVersions).where(eq(s.questionVersions.id, versionId))
  const options = await tx.select().from(s.answerOptions).where(eq(s.answerOptions.versionId, versionId)).orderBy(asc(s.answerOptions.sortOrder))
  const def: AnswerDefinition & { title: string; body: string } = {
    type, options, correctAnswer: v.correctAnswer, answerConfig: v.answerConfig, markScheme: v.markScheme,
    stimulus: v.stimulus, assets: v.assets, title: v.title, body: v.body,
  }
  return { v, options, def }
}

/** Solutions are only revealed after the student answered (practice) or after the attempt is submitted (test). */
function reveal(v: typeof s.questionVersions.$inferSelect, options: (typeof s.answerOptions.$inferSelect)[]) {
  return {
    correctOptionIds: options.filter(o => o.isCorrect).map(o => o.id),
    optionFeedback: Object.fromEntries(options.filter(o => o.feedback).map(o => [o.id, o.feedback])),
    matchKeys: Object.fromEntries(options.filter(o => o.matchKey).map(o => [o.id, o.matchKey])),
    correctAnswer: v.correctAnswer,
    explanation: v.explanation,
    workedSolution: v.workedSolution,
    markScheme: v.markScheme,
  }
}

/** For institution assessments: the assessment, its assignment, and whether results are released. */
async function assessmentFor(tx: Tx, a: typeof s.assessmentAttempts.$inferSelect) {
  if (!a.assessmentId) return null
  const [x] = await tx.select().from(s.assessments).where(eq(s.assessments.id, a.assessmentId))
  const [asg] = a.assignmentId ? await tx.select().from(s.assessmentAssignments).where(eq(s.assessmentAssignments.id, a.assignmentId)) : [null]
  return { assessment: x, assignment: asg ?? null, released: resultsReleased(x, asg ?? null, a.status !== 'in_progress') }
}

export async function getAttempt(st: Student, attemptId: string) {
  return withContext(studentContext(st), async tx => {
    let a = await loadAttempt(tx, st, attemptId)
    const dl = deadline(a)
    if (a.status === 'in_progress' && dl && Date.now() > dl + 5000) a = await finalize(tx, st, a, 'expired')
    const items = await tx.select({ aq: s.attemptQuestions, q: s.questions })
      .from(s.attemptQuestions).innerJoin(s.questions, eq(s.questions.id, s.attemptQuestions.questionId))
      .where(eq(s.attemptQuestions.attemptId, a.id)).orderBy(asc(s.attemptQuestions.sortOrder))
    const responses = await tx.select().from(s.studentResponses).where(eq(s.studentResponses.attemptId, a.id))
    const bookmarks = await tx.select().from(s.studentBookmarks).where(and(eq(s.studentBookmarks.userId, st.id), inArray(s.studentBookmarks.questionId, items.map(i => i.q.id))))
    const closed = a.status !== 'in_progress'
    const asm = await assessmentFor(tx, a)
    // Assessments reveal results only when their release rule allows; practice as before.
    const revealAll = asm ? asm.released : closed
    // Sequential on purpose: queries inside one transaction share a single connection.
    const questions = []
    for (const { aq, q } of items) questions.push(await (async () => {
      const { v, options, def } = await definitionFor(tx, aq.versionId, q.type as QuestionType)
      const r = responses.find(x => x.questionId === q.id)
      const showSolution = revealAll || (a.mode === 'practice' && Boolean(r))
      const view = studentView(def)
      if (asm?.assessment.shuffleOptions && view.format !== 'match_following') {
        // Stable per student and question, so the order doesn't jump between visits.
        view.options = [...view.options].sort((x, y) => sha256(a.id + x.id).localeCompare(sha256(a.id + y.id)))
      }
      return {
        questionId: q.id, publicId: q.publicId, difficulty: q.difficulty, marks: Number(aq.maxScore), estimatedSeconds: q.estimatedSeconds,
        hints: asm ? [] : v.hints, view, flagged: aq.flagged,
        response: r ? {
          value: r.response,
          ...(showSolution ? { isCorrect: r.isCorrect, score: r.score === null ? null : Number(r.score), markingStatus: r.markingStatus, feedback: r.feedback } : { saved: true }),
        } : null,
        solution: showSolution ? reveal(v, options) : null,
        bookmarked: bookmarks.some(b => b.questionId === q.id && b.kind === 'bookmark'),
        revisit: bookmarks.some(b => b.questionId === q.id && b.kind === 'revisit'),
      }
    })())
    return {
      attempt: {
        id: a.id, mode: a.mode, status: a.status, startedAt: a.startedAt, deadline: dl,
        score: a.score === null || (asm && !asm.released) ? null : Number(a.score), maxScore: Number(a.maxScore ?? 0), filters: a.filters,
        feedback: asm?.released ? a.feedback : null,
      },
      assessment: asm ? {
        id: asm.assessment.id, title: asm.assessment.title, instructions: asm.assessment.instructions, resultVisibility: asm.assessment.resultVisibility,
        released: asm.released, dueAt: asm.assignment?.dueAt ?? null, negativeMark: Number((asm.assessment.markingConfig as { negativeMark?: number }).negativeMark ?? 0),
      } : null,
      questions,
    }
  })
}

/* ───────── Answering ───────── */

const responseSchema = z.object({
  optionId: z.string().uuid().optional(),
  optionIds: z.array(z.string().uuid()).max(12).optional(),
  value: z.union([z.boolean(), z.number(), z.string().max(60)]).optional(),
  blanks: z.array(z.string().max(500)).max(20).optional(),
  pairs: z.record(z.string().uuid(), z.string().max(40)).optional(),
  text: z.string().max(20000).optional(),
  code: z.string().max(50000).optional(),
}).strict()

function isBlank(r: z.output<typeof responseSchema>) {
  return !r.optionId && !(r.optionIds?.length) && (r.value === undefined || r.value === '') && !(r.blanks?.some(b => b.trim()))
    && !(r.pairs && Object.keys(r.pairs).length) && !r.text?.trim() && !r.code?.trim()
}

export async function submitAnswer(st: Student, attemptId: string, questionId: string, rawResponse: unknown, timeSpentMs?: number) {
  const response = validated(responseSchema, rawResponse)
  const blank = isBlank(response)
  const tz = await userTimeZone(st.id)
  return withContext(studentContext(st), async tx => {
    const a = await loadAttempt(tx, st, attemptId)
    if (a.status !== 'in_progress') fail('INVALID_STATE', 'This session has ended.')
    const dl = deadline(a)
    if (dl && Date.now() > dl + 5000) {
      await finalize(tx, st, a, 'expired')
      fail('INVALID_STATE', 'Time is up for this session.')
    }
    const [item] = await tx.select({ aq: s.attemptQuestions, q: s.questions }).from(s.attemptQuestions)
      .innerJoin(s.questions, eq(s.questions.id, s.attemptQuestions.questionId))
      .where(and(eq(s.attemptQuestions.attemptId, a.id), eq(s.attemptQuestions.questionId, questionId))).limit(1)
    if (!item) fail('NOT_FOUND', 'That question is not part of this session.')
    if (blank && a.mode === 'practice') fail('VALIDATION', 'Answer the question before submitting.')
    const [existing] = await tx.select().from(s.studentResponses).where(and(eq(s.studentResponses.attemptId, a.id), eq(s.studentResponses.questionId, questionId))).limit(1)
    if (existing && a.mode === 'practice') fail('INVALID_STATE', 'You have already answered this question.')
    if (blank) {
      // In tests, clearing an answer removes it (an unanswered question scores 0, never negative).
      if (existing) await tx.delete(s.studentResponses).where(eq(s.studentResponses.id, existing.id))
      return { saved: true as const, cleared: true as const }
    }
    let negativeMark = 0
    if (a.assessmentId) {
      const [x] = await tx.select({ cfg: s.assessments.markingConfig }).from(s.assessments).where(eq(s.assessments.id, a.assessmentId))
      negativeMark = Number((x?.cfg as { negativeMark?: number } | undefined)?.negativeMark ?? 0)
    }

    const { v, options, def } = await definitionFor(tx, item!.aq.versionId, item!.q.type as QuestionType)
    const max = Number(item!.aq.maxScore)
    const result = markResponse(def, max, response, { negativeMark: negativeMark ? -Math.abs(negativeMark) : 0 })
    const row = {
      attemptId: a.id, userId: st.id, institutionId: a.institutionId, questionId, versionId: v.id, response,
      isCorrect: result.isCorrect, score: result.score === null ? null : String(result.score), maxScore: String(max),
      markingStatus: result.status, timeSpentMs: timeSpentMs && timeSpentMs > 0 ? Math.min(timeSpentMs, 6 * 3600_000) : null, submittedAt: new Date(),
    } as const
    if (existing) await tx.update(s.studentResponses).set(row).where(eq(s.studentResponses.id, existing.id))
    else await tx.insert(s.studentResponses).values(row)

    if (a.mode !== 'practice') return { saved: true as const }

    // Practice: reveal immediately and update progress.
    const gained = await applyProgress(tx, st.id, tz, item!.q, result, max, timeSpentMs)
    return {
      saved: true as const,
      result: { isCorrect: result.isCorrect, score: result.score, maxScore: max, markingStatus: result.status },
      solution: reveal(v, options),
      ...gained,
    }
  })
}

async function applyProgress(tx: Tx, userId: string, tz: string, q: typeof s.questions.$inferSelect, result: ReturnType<typeof markResponse>, max: number, timeSpentMs?: number) {
  const correct = result.isCorrect === true
  const activity = await recordActivity(tx, userId, tz, { answered: 1, correct: correct ? 1 : 0, seconds: Math.round(Math.min(timeSpentMs ?? 0, 30 * 60_000) / 1000) })
  if (result.status === 'auto_marked') await updateTopicMastery(tx, userId, q.topicId, q.subjectId, { correct, score: Math.max(0, result.score ?? 0), max })
  // XP only for the first time a question is answered correctly — never for repeats.
  const xp = correct ? await awardXp(tx, userId, 'question_correct', q.id, 5 + 2 * (q.difficulty - 1)) : 0
  const achievements = await checkAchievements(tx, userId)
  return { xpGained: xp, streak: activity.streak, streakExtended: activity.extended, achievements }
}

async function finalize(tx: Tx, st: Student, a: typeof s.assessmentAttempts.$inferSelect, status: 'submitted' | 'expired') {
  const responses = await tx.select().from(s.studentResponses).where(eq(s.studentResponses.attemptId, a.id))
  const pending = responses.some(r => r.markingStatus === 'pending_manual')
  const score = responses.reduce((acc, r) => acc + Number(r.score ?? 0), 0)
  const [updated] = await tx.update(s.assessmentAttempts).set({
    status: status === 'expired' ? 'expired' : pending ? 'submitted' : 'graded', submittedAt: new Date(), score: String(Math.max(0, score)),
  }).where(eq(s.assessmentAttempts.id, a.id)).returning()
  if (a.mode !== 'practice' && responses.length) {
    // Timed/test sessions update progress when they end.
    const tz = await userTimeZone(st.id)
    for (const r of responses) {
      const [q] = await tx.select().from(s.questions).where(eq(s.questions.id, r.questionId))
      await applyProgress(tx, st.id, tz, q, { status: r.markingStatus as 'auto_marked', isCorrect: r.isCorrect, score: r.score === null ? null : Number(r.score) }, Number(r.maxScore), r.timeSpentMs ?? undefined)
    }
  }
  const total = await tx.select({ n: sql<number>`count(*)::int` }).from(s.attemptQuestions).where(eq(s.attemptQuestions.attemptId, a.id))
  const maxScore = Number(a.maxScore ?? 0)
  if (responses.length >= 10 && responses.length === total[0].n && maxScore > 0 && score / maxScore >= 0.6) {
    await awardXp(tx, st.id, 'topic_set_completed', a.id, 25)
  }
  return updated
}

export async function finishAttempt(st: Student, attemptId: string) {
  return withContext(studentContext(st), async tx => {
    const a = await loadAttempt(tx, st, attemptId)
    if (a.status !== 'in_progress') return a
    return finalize(tx, st, a, 'submitted')
  })
}

/* ───────── Bookmarks and issue reports ───────── */

export async function toggleBookmark(st: Student, questionId: string, kind: 'bookmark' | 'revisit') {
  return withContext(studentContext(st), async tx => {
    // Only questions the student has actually been served can be bookmarked.
    const [seen] = await tx.select().from(s.attemptQuestions).where(and(eq(s.attemptQuestions.userId, st.id), eq(s.attemptQuestions.questionId, questionId))).limit(1)
    if (!seen) fail('NOT_FOUND', 'Question not found.')
    const del = await tx.delete(s.studentBookmarks).where(and(eq(s.studentBookmarks.userId, st.id), eq(s.studentBookmarks.questionId, questionId), eq(s.studentBookmarks.kind, kind))).returning()
    if (del.length) return { on: false }
    await tx.insert(s.studentBookmarks).values({ userId: st.id, questionId, kind })
    return { on: true }
  })
}

export const reportSchema = z.object({
  reason: z.enum(['wrong_answer', 'unclear', 'typo', 'rendering', 'syllabus', 'other']),
  details: z.string().trim().max(2000).optional(),
})

export async function reportIssue(st: Student, questionId: string, input: z.input<typeof reportSchema>) {
  const d = validated(reportSchema, input)
  return withContext(studentContext(st), async tx => {
    const [seen] = await tx.select().from(s.attemptQuestions).where(and(eq(s.attemptQuestions.userId, st.id), eq(s.attemptQuestions.questionId, questionId))).limit(1)
    if (!seen) fail('NOT_FOUND', 'Question not found.')
    const [q] = await tx.select().from(s.questions).where(eq(s.questions.id, questionId))
    const [r] = await tx.insert(s.questionReports).values({
      questionId, versionId: seen!.versionId, institutionId: q.institutionId && q.institutionId === studentContext(st).institutionId ? q.institutionId : null,
      userId: st.id, reason: d.reason, details: d.details ?? null,
    }).returning()
    return r
  })
}

/* ───────── Analytics ───────── */

export async function studentAnalytics(st: Student) {
  return withContext(studentContext(st), async tx => {
    const [totals] = await tx.select({
      attempted: sql<number>`count(*)::int`,
      correct: sql<number>`count(*) filter (where ${s.studentResponses.isCorrect} = true)::int`,
      incorrect: sql<number>`count(*) filter (where ${s.studentResponses.isCorrect} = false)::int`,
      pending: sql<number>`count(*) filter (where ${s.studentResponses.markingStatus} = 'pending_manual')::int`,
      avgMs: sql<number>`coalesce(avg(${s.studentResponses.timeSpentMs}), 0)::int`,
    }).from(s.studentResponses).where(eq(s.studentResponses.userId, st.id))
    const bySubject = await tx.select({
      subjectId: s.subjects.id, subject: s.subjects.name,
      attempted: sql<number>`sum(${s.topicMastery.attempted})::int`, correct: sql<number>`sum(${s.topicMastery.correct})::int`,
    }).from(s.topicMastery).innerJoin(s.subjects, eq(s.subjects.id, s.topicMastery.subjectId))
      .where(eq(s.topicMastery.userId, st.id)).groupBy(s.subjects.id, s.subjects.name)
    const byTopic = await tx.select({
      topicId: s.topics.id, topic: s.topics.name, subject: s.subjects.name, attempted: s.topicMastery.attempted, correct: s.topicMastery.correct,
    }).from(s.topicMastery).innerJoin(s.topics, eq(s.topics.id, s.topicMastery.topicId)).leftJoin(s.subjects, eq(s.subjects.id, s.topicMastery.subjectId))
      .where(eq(s.topicMastery.userId, st.id))
    const byDifficulty = await tx.select({
      difficulty: s.questions.difficulty,
      attempted: sql<number>`count(*)::int`, correct: sql<number>`count(*) filter (where ${s.studentResponses.isCorrect} = true)::int`,
    }).from(s.studentResponses).innerJoin(s.questions, eq(s.questions.id, s.studentResponses.questionId))
      .where(and(eq(s.studentResponses.userId, st.id), eq(s.studentResponses.markingStatus, 'auto_marked'))).groupBy(s.questions.difficulty).orderBy(s.questions.difficulty)
    const since = new Date(Date.now() - 120 * 86_400_000).toISOString().slice(0, 10)
    const days = await tx.select().from(s.activityDays).where(and(eq(s.activityDays.userId, st.id), gte(s.activityDays.day, since))).orderBy(asc(s.activityDays.day))
    const [streak] = await tx.select().from(s.studentStreaks).where(eq(s.studentStreaks.userId, st.id))
    const [xp] = await tx.select().from(s.studentXp).where(eq(s.studentXp.userId, st.id))
    const achievements = await tx.select({ name: s.achievements.name, description: s.achievements.description, earnedAt: s.studentAchievements.earnedAt })
      .from(s.studentAchievements).innerJoin(s.achievements, eq(s.achievements.id, s.studentAchievements.achievementId))
      .where(eq(s.studentAchievements.userId, st.id)).orderBy(desc(s.studentAchievements.earnedAt))
    const recent = await tx.select().from(s.assessmentAttempts).where(eq(s.assessmentAttempts.userId, st.id)).orderBy(desc(s.assessmentAttempts.startedAt)).limit(8)
    // Weakest topics: enough evidence (≥3 answers), lowest accuracy first.
    const weakest = byTopic.filter(t => t.attempted >= 3).map(t => ({ ...t, accuracy: t.correct / t.attempted })).sort((a, b) => a.accuracy - b.accuracy).slice(0, 5)
    return { totals, bySubject, byTopic, byDifficulty, days, streak: streak ?? null, xp: xp ?? null, achievements, recent, weakest }
  })
}
