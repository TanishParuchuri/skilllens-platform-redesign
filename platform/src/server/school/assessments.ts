import { and, asc, desc, eq, ilike, inArray, isNotNull, isNull, or, sql, type SQL } from 'drizzle-orm'
import { z } from 'zod'
import { withContext, type Tx } from '@/db'
import * as s from '@/db/schema'
import { audit } from '@/server/audit'
import { fail } from '@/server/errors'
import { institutionTier, tiersUpTo } from '@/server/billing/entitlements'
import type { Actor } from '@/server/permissions'
import { QUESTION_TYPES } from '@/lib/question-types'
import { has, need, staffAccess, type StaffAccess } from './access'
import { visibleStudentIds } from './classes'

const blankToNull = (v: unknown) => (v === '' || v === undefined ? null : v)
const optUuid = z.preprocess(blankToNull, z.string().uuid().nullable()).optional()
function validated<S extends z.ZodType>(schema: S, input: unknown): z.output<S> {
  const r = schema.safeParse(input)
  if (!r.success) {
    const fieldErrors: Record<string, string[]> = {}
    for (const i of r.error.issues) (fieldErrors[i.path.join('.') || '_'] ??= []).push(i.message)
    fail('VALIDATION', r.error.issues[0]?.message ?? 'Please correct the highlighted fields.', fieldErrors)
  }
  return r.data as z.output<S>
}

export const assessmentSchema = z.object({
  title: z.string().trim().min(3, 'Give the assessment a name.').max(200),
  instructions: z.preprocess(blankToNull, z.string().trim().max(5000).nullable()).optional(),
  kind: z.enum(['quiz', 'test', 'mock_exam', 'homework']).default('test'),
  subjectId: optUuid, academicLevelId: optUuid, courseLevelId: optUuid,
  topicIds: z.array(z.string().uuid()).max(50).default([]),
  durationMinutes: z.preprocess(blankToNull, z.coerce.number().int().min(1, 'At least 1 minute.').max(600).nullable()).optional(),
  attemptsAllowed: z.coerce.number().int().min(1).max(10).default(1),
  shuffleQuestions: z.preprocess(v => v === true || v === 'on' || v === 'true', z.boolean()).default(false),
  shuffleOptions: z.preprocess(v => v === true || v === 'on' || v === 'true', z.boolean()).default(false),
  resultVisibility: z.enum(['immediate', 'after_submission', 'after_due', 'manual']).default('after_submission'),
  /** Marks deducted for a wrong objective answer (0 = none), e.g. 1 for JEE-style −1. */
  negativeMark: z.preprocess(blankToNull, z.coerce.number().min(0).max(10).nullable()).default(null),
})
export type AssessmentInput = z.input<typeof assessmentSchema>

async function loadAssessment(tx: Tx, a: StaffAccess, id: string) {
  const [row] = await tx.select().from(s.assessments).where(and(eq(s.assessments.id, id), eq(s.assessments.institutionId, a.institutionId)))
  if (!row) fail('NOT_FOUND', 'Assessment not found.')
  return row!
}

async function teachesAnyAssignedClass(tx: Tx, userId: string, assessmentId: string) {
  const [r] = await tx.select({ n: sql<number>`count(*)::int` }).from(s.assessmentAssignments)
    .innerJoin(s.classMembers, and(eq(s.classMembers.classId, s.assessmentAssignments.classId), eq(s.classMembers.userId, userId)))
    .where(eq(s.assessmentAssignments.assessmentId, assessmentId))
  return r.n > 0
}

/** Creator, anyone teaching an assigned class, or staff with institution-wide reports access. */
async function assertCanSee(tx: Tx, a: StaffAccess, row: typeof s.assessments.$inferSelect) {
  if (row.createdBy === a.actorId || has(a, 'view_all_reports') || await teachesAnyAssignedClass(tx, a.actorId, row.id)) return
  fail('FORBIDDEN', 'You can only open assessments you created or that are assigned to your classes.')
}
async function assertCanEdit(tx: Tx, a: StaffAccess, row: typeof s.assessments.$inferSelect) {
  need(a, 'create_assessments')
  if (row.createdBy !== a.actorId && a.role === 'teacher') fail('FORBIDDEN', 'Only the author or a department head can change this assessment.')
}

const toRow = (d: z.output<typeof assessmentSchema>) => ({
  title: d.title, instructions: d.instructions, kind: d.kind, subjectId: d.subjectId, academicLevelId: d.academicLevelId, courseLevelId: d.courseLevelId,
  topicIds: d.topicIds, durationMinutes: d.durationMinutes, attemptsAllowed: d.attemptsAllowed, shuffleQuestions: d.shuffleQuestions,
  shuffleOptions: d.shuffleOptions, resultVisibility: d.resultVisibility, markingConfig: { negativeMark: d.negativeMark ?? 0 },
})

export async function createAssessment(actor: Actor, institutionId: string, input: AssessmentInput) {
  const a = staffAccess(actor, institutionId)
  need(a, 'create_assessments')
  const d = validated(assessmentSchema, input)
  return withContext(a.ctx, async tx => {
    let qualificationId: string | null = null
    if (d.subjectId) {
      const [sub] = await tx.select().from(s.subjects).where(eq(s.subjects.id, d.subjectId))
      if (!sub) fail('VALIDATION', 'Unknown subject.')
      qualificationId = sub!.qualificationId
    }
    const [row] = await tx.insert(s.assessments).values({ ...toRow(d), qualificationId, institutionId, createdBy: actor.id, status: 'draft' }).returning()
    await audit(tx, { actorId: actor.id, institutionId, action: 'assessment.created', entityType: 'assessment', entityId: row.id, after: row })
    return row
  })
}

export async function updateAssessment(actor: Actor, institutionId: string, id: string, input: AssessmentInput) {
  const a = staffAccess(actor, institutionId)
  const d = validated(assessmentSchema, input)
  return withContext(a.ctx, async tx => {
    const row = await loadAssessment(tx, a, id)
    await assertCanEdit(tx, a, row)
    if (row.status === 'archived' || row.status === 'closed') fail('INVALID_STATE', 'Closed assessments can’t be changed.')
    const [{ n }] = await tx.select({ n: sql<number>`count(*)::int` }).from(s.assessmentAttempts).where(eq(s.assessmentAttempts.assessmentId, id))
    if (n > 0 && (d.durationMinutes !== row.durationMinutes || d.negativeMark !== ((row.markingConfig as { negativeMark?: number }).negativeMark ?? null))) {
      fail('INVALID_STATE', 'Students have already started: duration and marking rules are locked.')
    }
    const [upd] = await tx.update(s.assessments).set(toRow(d)).where(eq(s.assessments.id, id)).returning()
    await audit(tx, { actorId: actor.id, institutionId, action: 'assessment.updated', entityType: 'assessment', entityId: id, before: row, after: upd })
    return upd
  })
}

/* ───────── Question picker ───────── */

export const pickerSchema = z.object({
  source: z.enum(['global', 'institution', 'mine', 'collection']).default('institution'),
  collectionId: optUuid.optional(), subjectId: optUuid.optional(), topicId: optUuid.optional(),
  type: z.preprocess(blankToNull, z.enum(QUESTION_TYPES).nullable()).optional(),
  difficulty: z.preprocess(blankToNull, z.coerce.number().int().min(1).max(5).nullable()).optional(),
  q: z.preprocess(blankToNull, z.string().trim().max(120).nullable()).optional(),
  page: z.coerce.number().int().min(1).max(500).default(1),
})

/** Published questions the institution may use: its own bank, plus SkillLens global questions its plan covers. */
export async function pickQuestions(actor: Actor, institutionId: string, input: z.input<typeof pickerSchema>) {
  const a = staffAccess(actor, institutionId)
  need(a, 'create_assessments')
  const f = validated(pickerSchema, input)
  const tiers = tiersUpTo(await institutionTier(institutionId))
  return withContext(a.ctx, async tx => {
    const conds: SQL[] = [isNotNull(s.questions.publishedVersionId), isNull(s.questions.deletedAt), eq(s.questionBanks.status, 'active')]
    if (f.source === 'global') conds.push(isNull(s.questions.institutionId), inArray(s.questionBanks.accessTier, tiers))
    else if (f.source === 'institution') conds.push(eq(s.questions.institutionId, institutionId))
    else if (f.source === 'mine') conds.push(eq(s.questions.institutionId, institutionId), eq(s.questions.authorId, actor.id))
    else {
      if (!f.collectionId) fail('VALIDATION', 'Choose a collection.')
      conds.push(sql`${s.questions.id} in (select question_id from question_collection_items where collection_id = ${f.collectionId})`)
      // Collections may contain global questions; keep the tier rule for them.
      conds.push(or(eq(s.questions.institutionId, institutionId), and(isNull(s.questions.institutionId), inArray(s.questionBanks.accessTier, tiers)))!)
    }
    if (f.subjectId) conds.push(eq(s.questions.subjectId, f.subjectId))
    if (f.topicId) conds.push(eq(s.questions.topicId, f.topicId))
    if (f.type) conds.push(eq(s.questions.type, f.type))
    if (f.difficulty) conds.push(eq(s.questions.difficulty, f.difficulty))
    if (f.q) conds.push(or(ilike(s.questions.searchText, `%${f.q.toLowerCase().replace(/[%_]/g, '')}%`), eq(s.questions.publicId, f.q.toUpperCase()))!)
    const pageSize = 20
    const rows = await tx.select({
      id: s.questions.id, publicId: s.questions.publicId, type: s.questions.type, difficulty: s.questions.difficulty, marks: s.questions.marks,
      estimatedSeconds: s.questions.estimatedSeconds, institutionId: s.questions.institutionId,
      title: s.questionVersions.title, body: s.questionVersions.body, topic: s.topics.name, subject: s.subjects.name, bank: s.questionBanks.name,
    }).from(s.questions).innerJoin(s.questionBanks, eq(s.questionBanks.id, s.questions.bankId))
      .innerJoin(s.questionVersions, eq(s.questionVersions.id, s.questions.publishedVersionId))
      .leftJoin(s.topics, eq(s.topics.id, s.questions.topicId)).leftJoin(s.subjects, eq(s.subjects.id, s.questions.subjectId))
      .where(and(...conds)).orderBy(asc(s.topics.name), asc(s.questions.difficulty), desc(s.questions.publishedAt))
      .limit(pageSize + 1).offset((f.page - 1) * pageSize)
    return { rows: rows.slice(0, pageSize), hasMore: rows.length > pageSize, page: f.page }
  })
}

export async function addQuestions(actor: Actor, institutionId: string, assessmentId: string, questionIds: string[]) {
  const a = staffAccess(actor, institutionId)
  const tiers = tiersUpTo(await institutionTier(institutionId))
  return withContext(a.ctx, async tx => {
    const row = await loadAssessment(tx, a, assessmentId)
    await assertCanEdit(tx, a, row)
    await assertNoAttempts(tx, assessmentId)
    const ids = [...new Set(questionIds)].slice(0, 200)
    const qs = await tx.select({ q: s.questions, bank: s.questionBanks }).from(s.questions).innerJoin(s.questionBanks, eq(s.questionBanks.id, s.questions.bankId))
      .where(and(inArray(s.questions.id, ids), isNotNull(s.questions.publishedVersionId), isNull(s.questions.deletedAt)))
    const allowed = qs.filter(({ q, bank }) => q.institutionId === institutionId || (q.institutionId === null && tiers.includes(bank.accessTier)))
    if (allowed.length !== ids.length) fail('VALIDATION', 'Some questions are not published or not available to your institution.')
    const existing = await tx.select().from(s.assessmentQuestions).where(eq(s.assessmentQuestions.assessmentId, assessmentId))
    let order = existing.reduce((m, x) => Math.max(m, x.sortOrder), -1)
    for (const { q } of allowed) {
      if (existing.some(e => e.questionId === q.id)) continue
      // Pin the exact published version so later edits never change a set test.
      await tx.insert(s.assessmentQuestions).values({ assessmentId, questionId: q.id, versionId: q.publishedVersionId, institutionId, sortOrder: ++order })
    }
    await audit(tx, { actorId: actor.id, institutionId, action: 'assessment.questions_added', entityType: 'assessment', entityId: assessmentId, after: { questionIds: ids } })
    return { added: allowed.filter(({ q }) => !existing.some(e => e.questionId === q.id)).length }
  })
}

async function assertNoAttempts(tx: Tx, assessmentId: string) {
  const [{ n }] = await tx.select({ n: sql<number>`count(*)::int` }).from(s.assessmentAttempts).where(eq(s.assessmentAttempts.assessmentId, assessmentId))
  if (n > 0) fail('INVALID_STATE', 'Students have already started this assessment, so its questions are locked.')
}

export async function updateAssessmentQuestions(actor: Actor, institutionId: string, assessmentId: string, items: { questionId: string; marksOverride: number | null; section?: string | null }[], remove: string[] = []) {
  const a = staffAccess(actor, institutionId)
  return withContext(a.ctx, async tx => {
    const row = await loadAssessment(tx, a, assessmentId)
    await assertCanEdit(tx, a, row)
    await assertNoAttempts(tx, assessmentId)
    if (remove.length) await tx.delete(s.assessmentQuestions).where(and(eq(s.assessmentQuestions.assessmentId, assessmentId), inArray(s.assessmentQuestions.questionId, remove)))
    for (const [i, it] of items.entries()) {
      if (it.marksOverride !== null && (!(it.marksOverride >= 0) || it.marksOverride > 1000)) fail('VALIDATION', 'Marks must be between 0 and 1000.')
      await tx.update(s.assessmentQuestions).set({ sortOrder: i, marksOverride: it.marksOverride === null ? null : String(it.marksOverride), section: it.section ?? null })
        .where(and(eq(s.assessmentQuestions.assessmentId, assessmentId), eq(s.assessmentQuestions.questionId, it.questionId)))
    }
  })
}

/* ───────── Assigning and scheduling ───────── */

export const assignSchema = z.object({
  classIds: z.array(z.string().uuid()).min(1, 'Choose at least one class.').max(50),
  opensAt: z.coerce.date({ error: 'Choose a start time.' }),
  dueAt: z.coerce.date({ error: 'Choose an end time.' }),
})

export async function assignAssessment(actor: Actor, institutionId: string, assessmentId: string, input: z.input<typeof assignSchema>) {
  const a = staffAccess(actor, institutionId)
  need(a, 'assign_assessments')
  const d = validated(assignSchema, input)
  if (d.dueAt <= d.opensAt) fail('VALIDATION', 'The end time must be after the start time.', { dueAt: ['Must be after the start.'] })
  return withContext(a.ctx, async tx => {
    const row = await loadAssessment(tx, a, assessmentId)
    await assertCanSee(tx, a, row)
    if (row.status === 'archived' || row.status === 'closed') fail('INVALID_STATE', 'This assessment is closed.')
    const qs = await tx.select().from(s.assessmentQuestions).where(eq(s.assessmentQuestions.assessmentId, assessmentId))
    if (!qs.length) fail('INVALID_STATE', 'Add at least one question before assigning.')
    const classes = await tx.select().from(s.classGroups).where(and(inArray(s.classGroups.id, d.classIds), eq(s.classGroups.institutionId, institutionId)))
    if (classes.length !== new Set(d.classIds).size) fail('VALIDATION', 'Unknown class.')
    if (!has(a, 'manage_classes')) {
      const mine = await tx.select().from(s.classMembers).where(and(inArray(s.classMembers.classId, d.classIds), eq(s.classMembers.userId, actor.id)))
      if (mine.filter(m => m.role !== 'student').length !== classes.length) fail('FORBIDDEN', 'You can only assign to classes you teach.')
    }
    const rows = []
    for (const c of classes) {
      const [existing] = await tx.select().from(s.assessmentAssignments).where(and(eq(s.assessmentAssignments.assessmentId, assessmentId), eq(s.assessmentAssignments.classId, c.id)))
      rows.push(existing
        ? (await tx.update(s.assessmentAssignments).set({ opensAt: d.opensAt, dueAt: d.dueAt }).where(eq(s.assessmentAssignments.id, existing.id)).returning())[0]
        : (await tx.insert(s.assessmentAssignments).values({ assessmentId, institutionId, classId: c.id, opensAt: d.opensAt, dueAt: d.dueAt, createdBy: actor.id }).returning())[0])
    }
    await tx.update(s.assessments).set({ status: d.opensAt > new Date() ? 'scheduled' : 'published' }).where(eq(s.assessments.id, assessmentId))
    // Tell the students.
    const students = await tx.select({ userId: s.classMembers.userId }).from(s.classMembers).where(and(inArray(s.classMembers.classId, d.classIds), eq(s.classMembers.role, 'student')))
    const uniqueStudents = [...new Set(students.map(x => x.userId))]
    if (uniqueStudents.length) {
      await tx.insert(s.notifications).values(uniqueStudents.map(userId => ({
        userId, kind: 'assessment_assigned', title: `New assessment: ${row.title}`,
        body: `Opens ${d.opensAt.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' })}, due ${d.dueAt.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' })}.`,
        link: '/app/assessments',
      })))
    }
    await audit(tx, { actorId: actor.id, institutionId, action: 'assessment.assigned', entityType: 'assessment', entityId: assessmentId, after: { classIds: d.classIds, opensAt: d.opensAt, dueAt: d.dueAt } })
    return rows
  })
}

export async function unassign(actor: Actor, institutionId: string, assignmentId: string) {
  const a = staffAccess(actor, institutionId)
  need(a, 'assign_assessments')
  return withContext(a.ctx, async tx => {
    const [as] = await tx.select().from(s.assessmentAssignments).where(and(eq(s.assessmentAssignments.id, assignmentId), eq(s.assessmentAssignments.institutionId, institutionId)))
    if (!as) fail('NOT_FOUND', 'Assignment not found.')
    const [{ n }] = await tx.select({ n: sql<number>`count(*)::int` }).from(s.assessmentAttempts).where(eq(s.assessmentAttempts.assignmentId, assignmentId))
    if (n > 0) fail('INVALID_STATE', 'Students have already attempted this; close the assessment instead.')
    await tx.delete(s.assessmentAssignments).where(eq(s.assessmentAssignments.id, assignmentId))
  })
}

export async function setAssessmentStatus(actor: Actor, institutionId: string, id: string, status: 'closed' | 'archived' | 'draft') {
  const a = staffAccess(actor, institutionId)
  return withContext(a.ctx, async tx => {
    const row = await loadAssessment(tx, a, id)
    await assertCanEdit(tx, a, row)
    const [upd] = await tx.update(s.assessments).set({ status }).where(eq(s.assessments.id, id)).returning()
    await audit(tx, { actorId: actor.id, institutionId, action: `assessment.${status}`, entityType: 'assessment', entityId: id })
    return upd
  })
}

export async function releaseResults(actor: Actor, institutionId: string, id: string) {
  const a = staffAccess(actor, institutionId)
  need(a, 'release_results')
  return withContext(a.ctx, async tx => {
    const row = await loadAssessment(tx, a, id)
    await assertCanSee(tx, a, row)
    const [upd] = await tx.update(s.assessments).set({ resultsReleasedAt: new Date() }).where(eq(s.assessments.id, id)).returning()
    const attempts = await tx.select({ userId: s.assessmentAttempts.userId }).from(s.assessmentAttempts).where(eq(s.assessmentAttempts.assessmentId, id))
    const users = [...new Set(attempts.map(x => x.userId))]
    if (users.length) await tx.insert(s.notifications).values(users.map(userId => ({ userId, kind: 'results_released', title: `Results released: ${row.title}`, link: '/app/assessments' })))
    await audit(tx, { actorId: actor.id, institutionId, action: 'assessment.results_released', entityType: 'assessment', entityId: id })
    return upd
  })
}

/* ───────── Reading ───────── */

export async function listAssessments(actor: Actor, institutionId: string, filter: { status?: string | null; q?: string | null } = {}) {
  const a = staffAccess(actor, institutionId)
  return withContext(a.ctx, async tx => {
    const rows = await tx.select({ x: s.assessments, subject: s.subjects.name, author: s.users.fullName }).from(s.assessments)
      .leftJoin(s.subjects, eq(s.subjects.id, s.assessments.subjectId)).leftJoin(s.users, eq(s.users.id, s.assessments.createdBy))
      .where(eq(s.assessments.institutionId, institutionId)).orderBy(desc(s.assessments.updatedAt))
    const ids = rows.map(r => r.x.id)
    if (!ids.length) return []
    // One transaction = one connection: run these one after another.
    const qs = await tx.select({ assessmentId: s.assessmentQuestions.assessmentId, n: sql<number>`count(*)::int`, marks: sql<number>`coalesce(sum(coalesce(${s.assessmentQuestions.marksOverride}, ${s.questions.marks})), 0)::float` })
        .from(s.assessmentQuestions).innerJoin(s.questions, eq(s.questions.id, s.assessmentQuestions.questionId)).where(inArray(s.assessmentQuestions.assessmentId, ids)).groupBy(s.assessmentQuestions.assessmentId)
    const asg = await tx.select({ a: s.assessmentAssignments, className: s.classGroups.name }).from(s.assessmentAssignments).leftJoin(s.classGroups, eq(s.classGroups.id, s.assessmentAssignments.classId)).where(inArray(s.assessmentAssignments.assessmentId, ids))
    const att = await tx.select({ assessmentId: s.assessmentAttempts.assessmentId, status: s.assessmentAttempts.status, n: sql<number>`count(*)::int` }).from(s.assessmentAttempts)
        .where(inArray(s.assessmentAttempts.assessmentId, ids)).groupBy(s.assessmentAttempts.assessmentId, s.assessmentAttempts.status)
    const myClasses = await tx.select({ classId: s.classMembers.classId }).from(s.classMembers).where(and(eq(s.classMembers.userId, actor.id), sql`${s.classMembers.role} <> 'student'`))
    const myClassIds = new Set(myClasses.map(c => c.classId))
    const now = Date.now()
    return rows
      .filter(({ x }) => has(a, 'view_all_reports') || x.createdBy === actor.id || asg.some(g => g.a.assessmentId === x.id && g.a.classId && myClassIds.has(g.a.classId)))
      .filter(({ x }) => !filter.status || x.status === filter.status)
      .filter(({ x }) => !filter.q || x.title.toLowerCase().includes(filter.q.toLowerCase()))
      .map(({ x, subject, author }) => {
        const g = asg.filter(y => y.a.assessmentId === x.id)
        const opens = g.map(y => y.a.opensAt?.getTime() ?? 0)
        const dues = g.map(y => y.a.dueAt?.getTime() ?? 0)
        const counts = (st: string) => att.filter(y => y.assessmentId === x.id && y.status === st).reduce((m, y) => m + y.n, 0)
        const phase = x.status === 'draft' ? 'draft' : x.status === 'archived' || x.status === 'closed' ? 'closed'
          : !g.length ? 'draft' : Math.min(...opens) > now ? 'upcoming' : Math.max(...dues) < now ? 'completed' : 'live'
        return {
          ...x, subject, author, phase,
          questionCount: qs.find(y => y.assessmentId === x.id)?.n ?? 0,
          totalMarks: qs.find(y => y.assessmentId === x.id)?.marks ?? 0,
          classes: g.map(y => ({ assignmentId: y.a.id, classId: y.a.classId, name: y.className, opensAt: y.a.opensAt, dueAt: y.a.dueAt })),
          opensAt: g.length ? new Date(Math.min(...opens)) : null,
          dueAt: g.length ? new Date(Math.max(...dues)) : null,
          inProgress: counts('in_progress'), awaitingMarking: counts('submitted'), graded: counts('graded') + counts('expired'),
        }
      })
  })
}

export async function getAssessment(actor: Actor, institutionId: string, id: string) {
  const a = staffAccess(actor, institutionId)
  return withContext(a.ctx, async tx => {
    const row = await loadAssessment(tx, a, id)
    await assertCanSee(tx, a, row)
    const questions = await tx.select({
      aq: s.assessmentQuestions, q: s.questions, title: s.questionVersions.title, topic: s.topics.name,
    }).from(s.assessmentQuestions).innerJoin(s.questions, eq(s.questions.id, s.assessmentQuestions.questionId))
      .innerJoin(s.questionVersions, eq(s.questionVersions.id, s.assessmentQuestions.versionId)).leftJoin(s.topics, eq(s.topics.id, s.questions.topicId))
      .where(eq(s.assessmentQuestions.assessmentId, id)).orderBy(asc(s.assessmentQuestions.sortOrder))
    const assignments = await tx.select({ a: s.assessmentAssignments, className: s.classGroups.name }).from(s.assessmentAssignments)
      .leftJoin(s.classGroups, eq(s.classGroups.id, s.assessmentAssignments.classId)).where(eq(s.assessmentAssignments.assessmentId, id))
    const [{ n: attempts }] = await tx.select({ n: sql<number>`count(*)::int` }).from(s.assessmentAttempts).where(eq(s.assessmentAttempts.assessmentId, id))
    const canEdit = has(a, 'create_assessments') && (row.createdBy === actor.id || a.role !== 'teacher')
    return {
      assessment: row, attempts, canEdit, locked: attempts > 0,
      canAssign: has(a, 'assign_assessments'), canMark: has(a, 'mark_submissions'), canRelease: has(a, 'release_results'),
      questions: questions.map(x => ({
        questionId: x.q.id, publicId: x.q.publicId, type: x.q.type, difficulty: x.q.difficulty, title: x.title, topic: x.topic,
        institutionOwned: x.q.institutionId !== null, defaultMarks: Number(x.q.marks), marksOverride: x.aq.marksOverride === null ? null : Number(x.aq.marksOverride),
        section: x.aq.section, estimatedSeconds: x.q.estimatedSeconds,
      })),
      assignments: assignments.map(x => ({ id: x.a.id, classId: x.a.classId, className: x.className, opensAt: x.a.opensAt, dueAt: x.a.dueAt })),
    }
  })
}

/* ───────── Submissions and marking ───────── */

/** Every student assigned the assessment (through their classes), with their latest attempt. */
export async function listSubmissions(actor: Actor, institutionId: string, assessmentId: string) {
  const a = staffAccess(actor, institutionId)
  return withContext(a.ctx, async tx => {
    const row = await loadAssessment(tx, a, assessmentId)
    await assertCanSee(tx, a, row)
    const visible = await visibleStudentIds(tx, a)
    const assigned = await tx.select({ userId: s.classMembers.userId, className: s.classGroups.name, assignmentId: s.assessmentAssignments.id, dueAt: s.assessmentAssignments.dueAt })
      .from(s.assessmentAssignments).innerJoin(s.classMembers, and(eq(s.classMembers.classId, s.assessmentAssignments.classId), eq(s.classMembers.role, 'student')))
      .innerJoin(s.classGroups, eq(s.classGroups.id, s.assessmentAssignments.classId)).where(eq(s.assessmentAssignments.assessmentId, assessmentId))
    const userIds = [...new Set(assigned.map(x => x.userId))].filter(id => !visible || visible.includes(id) || row.createdBy === actor.id)
    if (!userIds.length) return { assessment: row, rows: [] }
    const users = await tx.select({ id: s.users.id, fullName: s.users.fullName, email: s.users.email }).from(s.users).where(inArray(s.users.id, userIds))
    const attempts = await tx.select().from(s.assessmentAttempts).where(and(eq(s.assessmentAttempts.assessmentId, assessmentId), inArray(s.assessmentAttempts.userId, userIds))).orderBy(desc(s.assessmentAttempts.startedAt))
    const pending = await tx.select({ attemptId: s.studentResponses.attemptId, n: sql<number>`count(*)::int` }).from(s.studentResponses)
      .where(and(inArray(s.studentResponses.attemptId, attempts.map(x => x.id).concat('00000000-0000-0000-0000-000000000000')), eq(s.studentResponses.markingStatus, 'pending_manual'))).groupBy(s.studentResponses.attemptId)
    return {
      assessment: row,
      rows: users.map(u => {
        const mine = attempts.filter(x => x.userId === u.id)
        const latest = mine[0] ?? null
        const as = assigned.find(x => x.userId === u.id)!
        return {
          userId: u.id, fullName: u.fullName, email: u.email, className: as.className, attempts: mine.length,
          attemptId: latest?.id ?? null, status: latest?.status ?? (as.dueAt && as.dueAt < new Date() ? 'missed' : 'not_started'),
          score: latest?.score === null || latest?.score === undefined ? null : Number(latest.score), maxScore: latest ? Number(latest.maxScore ?? 0) : null,
          submittedAt: latest?.submittedAt ?? null, pendingMarks: pending.find(p => p.attemptId === latest?.id)?.n ?? 0,
        }
      }).sort((x, y) => x.fullName.localeCompare(y.fullName)),
    }
  })
}

export async function getSubmission(actor: Actor, institutionId: string, attemptId: string) {
  const a = staffAccess(actor, institutionId)
  return withContext(a.ctx, async tx => {
    const [att] = await tx.select().from(s.assessmentAttempts).where(and(eq(s.assessmentAttempts.id, attemptId), eq(s.assessmentAttempts.institutionId, institutionId)))
    if (!att?.assessmentId) fail('NOT_FOUND', 'Submission not found.')
    const row = await loadAssessment(tx, a, att!.assessmentId!)
    await assertCanSee(tx, a, row)
    const visible = await visibleStudentIds(tx, a)
    if (visible && !visible.includes(att!.userId) && row.createdBy !== actor.id) fail('FORBIDDEN', 'This student is not in your classes.')
    const [student] = await tx.select({ fullName: s.users.fullName, email: s.users.email }).from(s.users).where(eq(s.users.id, att!.userId))
    const items = await tx.select({ aq: s.attemptQuestions, q: s.questions, v: s.questionVersions }).from(s.attemptQuestions)
      .innerJoin(s.questions, eq(s.questions.id, s.attemptQuestions.questionId)).innerJoin(s.questionVersions, eq(s.questionVersions.id, s.attemptQuestions.versionId))
      .where(eq(s.attemptQuestions.attemptId, attemptId)).orderBy(asc(s.attemptQuestions.sortOrder))
    const responses = await tx.select().from(s.studentResponses).where(eq(s.studentResponses.attemptId, attemptId))
    const options = items.length ? await tx.select().from(s.answerOptions).where(inArray(s.answerOptions.versionId, items.map(i => i.v.id))).orderBy(asc(s.answerOptions.sortOrder)) : []
    return {
      assessment: row, attempt: att!, student: student!, canMark: has(a, 'mark_submissions'),
      items: items.map(({ aq, q, v }) => {
        const r = responses.find(x => x.questionId === q.id)
        return {
          questionId: q.id, publicId: q.publicId, type: q.type, maxScore: Number(aq.maxScore), title: v.title, body: v.body, stimulus: v.stimulus,
          markScheme: v.markScheme, workedSolution: v.workedSolution, correctAnswer: v.correctAnswer, answerConfig: v.answerConfig,
          options: options.filter(o => o.versionId === v.id).map(o => ({ id: o.id, label: o.label, content: o.content, isCorrect: o.isCorrect, matchKey: o.matchKey })),
          response: r ? { id: r.id, value: r.response, score: r.score === null ? null : Number(r.score), isCorrect: r.isCorrect, markingStatus: r.markingStatus, feedback: r.feedback, timeSpentMs: r.timeSpentMs } : null,
        }
      }),
    }
  })
}

export const markSchema = z.object({
  score: z.coerce.number().min(-100).max(1000),
  feedback: z.preprocess(blankToNull, z.string().trim().max(5000).nullable()).optional(),
})

/** A teacher's mark is authoritative; it replaces any automatic or AI-suggested mark for that answer. */
export async function markResponseByTeacher(actor: Actor, institutionId: string, attemptId: string, questionId: string, input: z.input<typeof markSchema>) {
  const a = staffAccess(actor, institutionId)
  need(a, 'mark_submissions')
  const d = validated(markSchema, input)
  await getSubmission(actor, institutionId, attemptId) // visibility checks
  return withContext(a.ctx, async tx => {
    const [r] = await tx.select().from(s.studentResponses).where(and(eq(s.studentResponses.attemptId, attemptId), eq(s.studentResponses.questionId, questionId)))
    if (!r) fail('NOT_FOUND', 'The student did not answer this question.')
    const max = Number(r!.maxScore)
    if (d.score > max) fail('VALIDATION', `The maximum for this question is ${max}.`, { score: [`At most ${max}.`] })
    await tx.update(s.studentResponses).set({
      score: String(d.score), isCorrect: d.score >= max, markingStatus: 'teacher_marked', feedback: d.feedback, markedBy: actor.id, markedAt: new Date(),
    }).where(eq(s.studentResponses.id, r!.id))
    const summary = await recomputeAttempt(tx, attemptId, actor.id)
    await audit(tx, { actorId: actor.id, institutionId, action: 'response.marked', entityType: 'student_response', entityId: r!.id, before: { score: r!.score }, after: { score: d.score } })
    return summary
  })
}

export async function setAttemptFeedback(actor: Actor, institutionId: string, attemptId: string, feedback: string) {
  const a = staffAccess(actor, institutionId)
  need(a, 'mark_submissions')
  await getSubmission(actor, institutionId, attemptId)
  return withContext(a.ctx, tx => tx.update(s.assessmentAttempts).set({ feedback: feedback.trim().slice(0, 5000) || null }).where(eq(s.assessmentAttempts.id, attemptId)).returning())
}

async function recomputeAttempt(tx: Tx, attemptId: string, markerId: string) {
  const responses = await tx.select().from(s.studentResponses).where(eq(s.studentResponses.attemptId, attemptId))
  const score = Math.max(0, responses.reduce((m, r) => m + Number(r.score ?? 0), 0))
  const pending = responses.filter(r => r.markingStatus === 'pending_manual').length
  const [att] = await tx.select().from(s.assessmentAttempts).where(eq(s.assessmentAttempts.id, attemptId))
  const closed = att.status !== 'in_progress'
  await tx.update(s.assessmentAttempts).set({
    score: String(score),
    ...(closed && att.status !== 'expired' ? { status: pending ? 'submitted' as const : 'graded' as const } : {}),
    ...(closed && !pending ? { gradedBy: markerId, gradedAt: new Date() } : {}),
  }).where(eq(s.assessmentAttempts.id, attemptId))
  return { score, pending }
}
