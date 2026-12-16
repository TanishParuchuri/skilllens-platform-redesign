import { and, asc, desc, eq, ilike, inArray, isNull, or, sql, type SQL } from 'drizzle-orm'
import { z } from 'zod'
import { withContext, type Tx } from '@/db'
import * as s from '@/db/schema'
import { audit } from '@/server/audit'
import { fail } from '@/server/errors'
import { publicId } from '@/server/security/crypto'
import { can, contentContext, hasSchoolPermission, institutionRole, requireSchoolPermission, type Actor } from '@/server/permissions'
import { QUESTION_TYPES, validateAnswerDefinition, type AnswerDefinition, type QuestionType } from '@/lib/question-types'

type Status = (typeof s.contentStatus.enumValues)[number]

function validated<S extends z.ZodType>(schema: S, input: unknown): z.output<S> {
  const r = schema.safeParse(input)
  if (!r.success) {
    const fieldErrors: Record<string, string[]> = {}
    for (const i of r.error.issues) (fieldErrors[i.path.join('.') || '_'] ??= []).push(i.message)
    fail('VALIDATION', 'Please correct the highlighted fields.', fieldErrors)
  }
  return r.data as z.output<S>
}

const uuidOrNull = z.preprocess(v => (v === '' ? null : v), z.string().uuid().nullable().optional())

/* ───────────────────────── Banks ───────────────────────── */

export const bankSchema = z.object({
  name: z.string().trim().min(3).max(160),
  slug: z.string().trim().toLowerCase().regex(/^[a-z0-9-]{3,80}$/, 'Use 3–80 lowercase letters, numbers and dashes.'),
  description: z.string().trim().max(2000).optional().nullable(),
  institutionId: uuidOrNull,
  qualificationId: uuidOrNull,
  subjectId: uuidOrNull,
  accessTier: z.enum(['free', 'plus', 'pro']).default('free'),
})

export async function createBank(actor: Actor, input: z.input<typeof bankSchema>) {
  const d = validated(bankSchema, input)
  const institutionId = d.institutionId ?? null
  const ctx = contentContext(actor, institutionId, 'write')
  if (institutionId) requireSchoolPermission(actor, institutionId, 'create_question_banks')
  return withContext(ctx, async tx => {
    try {
      const [bank] = await tx.insert(s.questionBanks).values({
        ownerType: institutionId ? 'institution' : 'global',
        institutionId, name: d.name, slug: d.slug, description: d.description ?? null,
        qualificationId: d.qualificationId ?? null, subjectId: d.subjectId ?? null,
        // Institution content is only ever visible inside its institution; tiers apply to global content.
        accessTier: institutionId ? 'free' : d.accessTier,
        status: 'active', createdBy: actor.id,
      }).returning()
      await audit(tx, { actorId: actor.id, institutionId, action: 'question_bank.created', entityType: 'question_bank', entityId: bank.id, after: bank })
      return bank
    } catch (e) {
      if ((e as { cause?: { code?: string } }).cause?.code === '23505' || (e as { code?: string }).code === '23505') {
        fail('CONFLICT', 'A bank with this slug already exists.', { slug: ['Already used.'] })
      }
      throw e
    }
  })
}

export async function updateBank(actor: Actor, bankId: string, input: Partial<z.input<typeof bankSchema>> & { status?: 'active' | 'archived' | 'draft' }) {
  const bank = await getBank(actor, bankId)
  const ctx = contentContext(actor, bank.institutionId, 'write')
  const d = validated(bankSchema.partial().extend({ status: z.enum(['draft', 'active', 'archived']).optional() }), input)
  return withContext(ctx, async tx => {
    const [row] = await tx.update(s.questionBanks).set({
      ...(d.name !== undefined && { name: d.name }),
      ...(d.description !== undefined && { description: d.description }),
      ...(d.qualificationId !== undefined && { qualificationId: d.qualificationId }),
      ...(d.subjectId !== undefined && { subjectId: d.subjectId }),
      ...(d.accessTier !== undefined && !bank.institutionId && { accessTier: d.accessTier }),
      ...(d.status !== undefined && { status: d.status }),
    }).where(eq(s.questionBanks.id, bankId)).returning()
    await audit(tx, { actorId: actor.id, institutionId: bank.institutionId, action: 'question_bank.updated', entityType: 'question_bank', entityId: bankId, before: bank, after: row })
    return row
  })
}

/** Banks the actor can manage: all global banks for content staff, plus their institutions' banks. */
export async function listManageableBanks(actor: Actor) {
  const out: (typeof s.questionBanks.$inferSelect)[] = []
  if (can.editGlobalContent(actor)) {
    out.push(...await withContext({ userId: actor.id }, tx =>
      tx.select().from(s.questionBanks).where(isNull(s.questionBanks.institutionId)).orderBy(asc(s.questionBanks.name))))
  }
  for (const m of actor.memberships.filter(m => m.status === 'active' && m.role !== 'student')) {
    out.push(...await withContext(contentContext(actor, m.institutionId, 'read'), tx =>
      tx.select().from(s.questionBanks).where(eq(s.questionBanks.institutionId, m.institutionId)).orderBy(asc(s.questionBanks.name))))
  }
  return [...new Map(out.map(b => [b.id, b])).values()]
}

export async function getBank(actor: Actor, bankId: string) {
  // Read in the actor's widest context; RLS hides other institutions' banks entirely.
  for (const ctx of readContexts(actor)) {
    const [bank] = await withContext(ctx, tx => tx.select().from(s.questionBanks).where(eq(s.questionBanks.id, bankId)).limit(1))
    if (bank) {
      if (!bank.institutionId && !can.editGlobalContent(actor)) fail('FORBIDDEN', 'You cannot manage this bank.')
      if (bank.institutionId) contentContext(actor, bank.institutionId, 'read')
      return bank
    }
  }
  return fail('NOT_FOUND', 'Question bank not found.')
}

function readContexts(actor: Actor) {
  const ctxs = [{ userId: actor.id } as const] as Parameters<typeof withContext>[0][]
  for (const m of actor.memberships.filter(m => m.status === 'active' && m.role !== 'student')) {
    ctxs.push(contentContext(actor, m.institutionId, 'read'))
  }
  return ctxs
}

/* ───────────────────────── Questions ───────────────────────── */

const optionSchema = z.object({
  label: z.string().trim().min(1).max(8),
  content: z.string().trim().min(1, 'Option text is required.').max(4000),
  isCorrect: z.boolean().default(false),
  matchKey: z.string().trim().max(40).optional().nullable(),
  feedback: z.string().trim().max(2000).optional().nullable(),
})

export const contentSchema = z.object({
  title: z.string().trim().min(3, 'Give the question a short title.').max(200),
  body: z.string().trim().min(1, 'The question body is required.').max(20000),
  stimulus: z.string().trim().max(40000).optional().nullable(),
  options: z.array(optionSchema).max(12).default([]),
  correctAnswer: z.record(z.string(), z.unknown()).default({}),
  answerConfig: z.record(z.string(), z.unknown()).default({}),
  markScheme: z.string().trim().max(20000).optional().nullable(),
  workedSolution: z.string().trim().max(40000).optional().nullable(),
  explanation: z.string().trim().max(20000).optional().nullable(),
  hints: z.array(z.string().trim().min(1).max(1000)).max(5).default([]),
  assets: z.array(z.object({ assetId: z.string().uuid(), role: z.string().max(30), alt: z.string().max(300).optional() })).max(10).default([]),
  changeNote: z.string().trim().max(500).optional().nullable(),
})

export const classificationSchema = z.object({
  difficulty: z.coerce.number().int().min(1).max(5).default(3),
  marks: z.coerce.number().min(0).max(1000).default(1),
  estimatedSeconds: z.coerce.number().int().min(5).max(4 * 3600).default(90),
  qualificationId: uuidOrNull, subjectId: uuidOrNull, courseLevelId: uuidOrNull, paperId: uuidOrNull,
  unitId: uuidOrNull, topicId: uuidOrNull, subtopicId: uuidOrNull,
  academicYearId: uuidOrNull, examinationSessionId: uuidOrNull,
  source: z.string().trim().max(300).optional().nullable(),
  licenseStatus: z.enum(['original', 'licensed', 'public_domain', 'institution_owned', 'pending_review']).default('original'),
  tags: z.array(z.string().trim().toLowerCase().min(1).max(40)).max(20).default([]),
  objectiveIds: z.array(z.string().uuid()).max(20).default([]),
})

export const createQuestionSchema = z.object({
  bankId: z.string().uuid(),
  type: z.enum(QUESTION_TYPES),
  classification: classificationSchema,
  content: contentSchema,
})

export type CreateQuestionInput = z.input<typeof createQuestionSchema>

const normaliseText = (...parts: (string | null | undefined)[]) =>
  parts.filter(Boolean).join(' ').toLowerCase().replace(/\$[^$]*\$/g, m => m.replace(/\s+/g, '')).replace(/\s+/g, ' ').trim().slice(0, 8000)

function definitionOf(type: QuestionType, c: z.output<typeof contentSchema>): AnswerDefinition {
  return { type, options: c.options, correctAnswer: c.correctAnswer, answerConfig: c.answerConfig, markScheme: c.markScheme, stimulus: c.stimulus, assets: c.assets }
}

/** Curriculum ids must form a consistent chain (topic in unit in subject …). */
async function checkClassification(tx: Tx, c: z.output<typeof classificationSchema>) {
  const one = async <T>(q: Promise<T[]>) => (await q)[0]
  if (c.subtopicId) {
    const st = await one(tx.select().from(s.subtopics).where(eq(s.subtopics.id, c.subtopicId)))
    if (!st) fail('VALIDATION', 'Unknown subtopic.')
    if (c.topicId && st!.topicId !== c.topicId) fail('VALIDATION', 'Subtopic does not belong to the topic.')
    c.topicId ??= st!.topicId
  }
  if (c.topicId) {
    const t = await one(tx.select().from(s.topics).where(eq(s.topics.id, c.topicId)))
    if (!t) fail('VALIDATION', 'Unknown topic.')
    if (c.unitId && t!.unitId !== c.unitId) fail('VALIDATION', 'Topic does not belong to the unit.')
    c.unitId ??= t!.unitId
  }
  if (c.unitId) {
    const u = await one(tx.select().from(s.curriculumUnits).where(eq(s.curriculumUnits.id, c.unitId)))
    if (!u) fail('VALIDATION', 'Unknown unit.')
    if (c.subjectId && u!.subjectId !== c.subjectId) fail('VALIDATION', 'Unit does not belong to the subject.')
    c.subjectId ??= u!.subjectId
  }
  if (c.subjectId) {
    const sub = await one(tx.select().from(s.subjects).where(eq(s.subjects.id, c.subjectId)))
    if (!sub) fail('VALIDATION', 'Unknown subject.')
    if (c.qualificationId && sub!.qualificationId !== c.qualificationId) fail('VALIDATION', 'Subject does not belong to the qualification.')
    c.qualificationId ??= sub!.qualificationId
  }
  if (c.courseLevelId) {
    const cl = await one(tx.select().from(s.courseLevels).where(eq(s.courseLevels.id, c.courseLevelId)))
    if (!cl || (c.subjectId && cl.subjectId !== c.subjectId)) fail('VALIDATION', 'Course level does not belong to the subject.')
  }
  return c
}

async function writeVersion(tx: Tx, q: { id: string; institutionId: string | null; latestVersionNo: number }, content: z.output<typeof contentSchema>, actorId: string) {
  const versionNo = q.latestVersionNo + 1
  const [v] = await tx.insert(s.questionVersions).values({
    questionId: q.id, institutionId: q.institutionId, versionNo, title: content.title, body: content.body,
    stimulus: content.stimulus ?? null, correctAnswer: content.correctAnswer, answerConfig: content.answerConfig,
    markScheme: content.markScheme ?? null, workedSolution: content.workedSolution ?? null, explanation: content.explanation ?? null,
    hints: content.hints, assets: content.assets, changeNote: content.changeNote ?? null, createdBy: actorId,
  }).returning()
  if (content.options.length) {
    await tx.insert(s.answerOptions).values(content.options.map((o, i) => ({
      versionId: v.id, institutionId: q.institutionId, label: o.label, content: o.content, isCorrect: o.isCorrect,
      matchKey: o.matchKey ?? null, feedback: o.feedback ?? null, sortOrder: i,
    })))
  }
  return v
}

async function setTagsAndObjectives(tx: Tx, questionId: string, c: z.output<typeof classificationSchema>) {
  await tx.delete(s.questionTags).where(eq(s.questionTags.questionId, questionId))
  if (c.tags.length) await tx.insert(s.questionTags).values([...new Set(c.tags)].map(tag => ({ questionId, tag })))
  await tx.delete(s.questionLearningObjectives).where(eq(s.questionLearningObjectives.questionId, questionId))
  if (c.objectiveIds.length) {
    await tx.insert(s.questionLearningObjectives).values([...new Set(c.objectiveIds)].map(objectiveId => ({ questionId, objectiveId })))
  }
}

export async function findDuplicates(tx: Tx, text: string, opts: { subjectId?: string | null; excludeId?: string; threshold?: number } = {}) {
  if (text.length < 20) return []
  const conds: SQL[] = [sql`similarity(${s.questions.searchText}, ${text}) > ${opts.threshold ?? 0.6}`, isNull(s.questions.deletedAt)]
  if (opts.subjectId) conds.push(eq(s.questions.subjectId, opts.subjectId))
  if (opts.excludeId) conds.push(sql`${s.questions.id} <> ${opts.excludeId}`)
  return tx.select({
    id: s.questions.id, publicId: s.questions.publicId, status: s.questions.status,
    similarity: sql<number>`round(similarity(${s.questions.searchText}, ${text})::numeric, 2)`,
  }).from(s.questions).where(and(...conds)).orderBy(desc(sql`similarity(${s.questions.searchText}, ${text})`)).limit(5)
}

export async function createQuestion(actor: Actor, input: CreateQuestionInput, tx0?: Tx) {
  const d = validated(createQuestionSchema, input)
  const problems = validateAnswerDefinition(definitionOf(d.type, d.content))
  if (problems.length) fail('VALIDATION', problems[0], { content: problems })
  const bank = await getBank(actor, d.bankId)
  if (bank.status === 'archived') fail('INVALID_STATE', 'This bank is archived.')
  if (bank.institutionId) requireSchoolPermission(actor, bank.institutionId, 'author_questions')
  const run = async (tx: Tx) => {
    const cls = await checkClassification(tx, d.classification)
    const searchText = normaliseText(d.content.title, d.content.body, d.content.stimulus, ...d.content.options.map(o => o.content))
    const duplicates = await findDuplicates(tx, searchText, { subjectId: cls.subjectId })
    const [q] = await tx.insert(s.questions).values({
      publicId: publicId('Q'), bankId: bank.id, institutionId: bank.institutionId, type: d.type, status: 'draft',
      difficulty: cls.difficulty, marks: String(cls.marks), estimatedSeconds: cls.estimatedSeconds,
      qualificationId: cls.qualificationId ?? bank.qualificationId, subjectId: cls.subjectId ?? bank.subjectId,
      courseLevelId: cls.courseLevelId ?? null, paperId: cls.paperId ?? null, unitId: cls.unitId ?? null, topicId: cls.topicId ?? null,
      subtopicId: cls.subtopicId ?? null, academicYearId: cls.academicYearId ?? null, examinationSessionId: cls.examinationSessionId ?? null,
      source: cls.source ?? null, licenseStatus: bank.institutionId && cls.licenseStatus === 'original' ? 'institution_owned' : cls.licenseStatus,
      authorId: actor.id, searchText,
    }).returning()
    const v = await writeVersion(tx, { id: q.id, institutionId: q.institutionId, latestVersionNo: 0 }, d.content, actor.id)
    await tx.update(s.questions).set({ currentVersionId: v.id, latestVersionNo: 1 }).where(eq(s.questions.id, q.id))
    await setTagsAndObjectives(tx, q.id, cls)
    await tx.insert(s.questionStatusHistory).values({ questionId: q.id, institutionId: q.institutionId, versionId: v.id, fromStatus: null, toStatus: 'draft', actorId: actor.id, note: 'Created' })
    await audit(tx, { actorId: actor.id, institutionId: q.institutionId, action: 'question.created', entityType: 'question', entityId: q.id, after: { publicId: q.publicId, type: q.type, bankId: bank.id } })
    return { question: { ...q, currentVersionId: v.id, latestVersionNo: 1 }, version: v, duplicates }
  }
  return tx0 ? run(tx0) : withContext(contentContext(actor, bank.institutionId, 'write'), run)
}

async function loadQuestionForWrite(actor: Actor, questionId: string) {
  for (const ctx of readContexts(actor)) {
    const [q] = await withContext(ctx, tx => tx.select().from(s.questions).where(and(eq(s.questions.id, questionId), isNull(s.questions.deletedAt))).limit(1))
    if (q) return { q, ctx: contentContext(actor, q.institutionId, 'write') }
  }
  return fail('NOT_FOUND', 'Question not found.')
}

/**
 * Save edits as a new immutable version. If the question was in review, approved or published,
 * the new working version goes back to draft; any published version stays live until the new one is published.
 */
export async function saveQuestion(actor: Actor, questionId: string, input: { classification: z.input<typeof classificationSchema>; content: z.input<typeof contentSchema> }) {
  const cls0 = validated(classificationSchema, input.classification)
  const content = validated(contentSchema, input.content)
  const { q, ctx } = await loadQuestionForWrite(actor, questionId)
  if (q.status === 'archived') fail('INVALID_STATE', 'Restore this question before editing it.')
  if (q.institutionId) requireSchoolPermission(actor, q.institutionId, 'author_questions')
  const problems = validateAnswerDefinition(definitionOf(q.type as QuestionType, content))
  if (problems.length) fail('VALIDATION', problems[0], { content: problems })
  return withContext(ctx, async tx => {
    const cls = await checkClassification(tx, cls0)
    const v = await writeVersion(tx, q, content, actor.id)
    const searchText = normaliseText(content.title, content.body, content.stimulus, ...content.options.map(o => o.content))
    const newStatus: Status = 'draft'
    const [row] = await tx.update(s.questions).set({
      currentVersionId: v.id, latestVersionNo: v.versionNo, status: newStatus, searchText,
      difficulty: cls.difficulty, marks: String(cls.marks), estimatedSeconds: cls.estimatedSeconds,
      qualificationId: cls.qualificationId ?? null, subjectId: cls.subjectId ?? null, courseLevelId: cls.courseLevelId ?? null,
      paperId: cls.paperId ?? null, unitId: cls.unitId ?? null, topicId: cls.topicId ?? null, subtopicId: cls.subtopicId ?? null,
      academicYearId: cls.academicYearId ?? null, examinationSessionId: cls.examinationSessionId ?? null,
      source: cls.source ?? null, licenseStatus: cls.licenseStatus,
    }).where(eq(s.questions.id, q.id)).returning()
    await setTagsAndObjectives(tx, q.id, cls)
    if (q.status !== 'draft') {
      await tx.insert(s.questionStatusHistory).values({ questionId: q.id, institutionId: q.institutionId, versionId: v.id, fromStatus: q.status, toStatus: 'draft', actorId: actor.id, note: `Edited (v${v.versionNo})` })
    }
    await audit(tx, { actorId: actor.id, institutionId: q.institutionId, action: 'question.version_created', entityType: 'question', entityId: q.id, after: { versionNo: v.versionNo, changeNote: content.changeNote ?? null } })
    return { question: row, version: v }
  })
}

const TRANSITIONS: Record<Status, Status[]> = {
  draft: ['in_review', 'archived'],
  in_review: ['approved', 'draft', 'archived'],
  approved: ['published', 'draft', 'archived'],
  published: ['archived'],
  archived: ['draft'],
}

function mayTransition(actor: Actor, q: typeof s.questions.$inferSelect, to: Status) {
  if (q.institutionId === null) {
    if (to === 'approved' || to === 'published') return can.publishGlobalContent(actor)
    return can.editGlobalContent(actor)
  }
  const role = institutionRole(actor, q.institutionId)
  if (!role || role === 'student') return false
  if (to === 'approved' || to === 'published') return hasSchoolPermission(actor, q.institutionId, 'publish_questions')
  return hasSchoolPermission(actor, q.institutionId, 'author_questions')
}

/** Workflow steps this actor may take next (for showing buttons; the server re-checks on use). */
export function allowedTransitions(actor: Actor, q: typeof s.questions.$inferSelect): Status[] {
  return TRANSITIONS[q.status].filter(to => mayTransition(actor, q, to))
}

/** Move a question through draft → in_review → approved → published → archived. */
export async function transitionQuestion(actor: Actor, questionId: string, to: Status, note?: string) {
  const { q, ctx } = await loadQuestionForWrite(actor, questionId)
  if (!TRANSITIONS[q.status].includes(to)) fail('INVALID_STATE', `A ${q.status.replace('_', ' ')} question cannot move to ${to.replace('_', ' ')}.`)
  if (!mayTransition(actor, q, to)) fail('FORBIDDEN', 'You do not have permission for this step.')
  // Reviewers may not approve their own work (platform admins may, for small teams).
  if (to === 'approved' && q.authorId === actor.id && !can.adminPlatform(actor) && institutionRole(actor, q.institutionId ?? '') !== 'institution_admin') {
    fail('FORBIDDEN', 'Another reviewer must approve a question you wrote.')
  }
  return withContext(ctx, async tx => {
    const [v] = await tx.select().from(s.questionVersions).where(eq(s.questionVersions.id, q.currentVersionId!)).limit(1)
    if (to === 'in_review' || to === 'approved' || to === 'published') {
      const opts = await tx.select().from(s.answerOptions).where(eq(s.answerOptions.versionId, v.id)).orderBy(asc(s.answerOptions.sortOrder))
      const problems = validateAnswerDefinition({
        type: q.type as QuestionType, options: opts, correctAnswer: v.correctAnswer, answerConfig: v.answerConfig,
        markScheme: v.markScheme, stimulus: v.stimulus, assets: v.assets,
      }, true)
      if (problems.length) fail('VALIDATION', `Not ready yet: ${problems.join(' ')}`, { content: problems })
    }
    const patch: Partial<typeof s.questions.$inferInsert> = { status: to }
    if (to === 'published') { patch.publishedVersionId = v.id; patch.publishedAt = new Date() }
    if (to === 'approved') patch.reviewerId = actor.id
    if (to === 'archived') { patch.archivedAt = new Date(); patch.publishedVersionId = null }
    if (to === 'draft' && q.status === 'archived') patch.archivedAt = null
    const [row] = await tx.update(s.questions).set(patch).where(eq(s.questions.id, q.id)).returning()
    if (q.status === 'in_review' && (to === 'approved' || to === 'draft')) {
      await tx.insert(s.questionReviews).values({ questionId: q.id, institutionId: q.institutionId, versionId: v.id, reviewerId: actor.id, decision: to === 'approved' ? 'approve' : 'request_changes', comment: note ?? null })
    }
    await tx.insert(s.questionStatusHistory).values({ questionId: q.id, institutionId: q.institutionId, versionId: v.id, fromStatus: q.status, toStatus: to, actorId: actor.id, note: note ?? null })
    await audit(tx, { actorId: actor.id, institutionId: q.institutionId, action: `question.${to}`, entityType: 'question', entityId: q.id, before: { status: q.status }, after: { status: to, versionNo: v.versionNo } })
    return row
  })
}

/* ───────────────────────── Reading (CMS) ───────────────────────── */

export const listFilterSchema = z.object({
  bankId: uuidOrNull, subjectId: uuidOrNull, topicId: uuidOrNull,
  status: z.enum(s.contentStatus.enumValues).optional().nullable().or(z.literal('')),
  type: z.enum(QUESTION_TYPES).optional().nullable().or(z.literal('')),
  difficulty: z.coerce.number().int().min(1).max(5).optional().nullable().or(z.literal('')),
  q: z.string().trim().max(200).optional().nullable(),
  page: z.coerce.number().int().min(1).max(10000).default(1),
})

export async function listQuestions(actor: Actor, input: z.input<typeof listFilterSchema>) {
  const f = validated(listFilterSchema, input)
  const banks = await listManageableBanks(actor)
  const bankIds = f.bankId ? banks.filter(b => b.id === f.bankId).map(b => b.id) : banks.map(b => b.id)
  if (!bankIds.length) return { rows: [], total: 0, page: 1, pageSize: 25, banks }
  const conds: SQL[] = [inArray(s.questions.bankId, bankIds), isNull(s.questions.deletedAt)]
  if (f.subjectId) conds.push(eq(s.questions.subjectId, f.subjectId))
  if (f.topicId) conds.push(eq(s.questions.topicId, f.topicId))
  if (f.status) conds.push(eq(s.questions.status, f.status))
  if (f.type) conds.push(eq(s.questions.type, f.type))
  if (f.difficulty) conds.push(eq(s.questions.difficulty, Number(f.difficulty)))
  if (f.q) conds.push(or(ilike(s.questions.searchText, `%${f.q.toLowerCase().replace(/[%_]/g, '')}%`), eq(s.questions.publicId, f.q.toUpperCase()))!)
  const pageSize = 25
  // Each institution's rows are only visible in its own context, so query per context and merge.
  const results = await Promise.all(readContexts(actor).map(ctx => withContext(ctx, async tx => {
    const rows = await tx.select({
      id: s.questions.id, publicId: s.questions.publicId, type: s.questions.type, status: s.questions.status,
      difficulty: s.questions.difficulty, marks: s.questions.marks, updatedAt: s.questions.updatedAt,
      latestVersionNo: s.questions.latestVersionNo, publishedVersionId: s.questions.publishedVersionId,
      bankId: s.questions.bankId, institutionId: s.questions.institutionId,
      title: s.questionVersions.title, subject: s.subjects.name, topic: s.topics.name,
    }).from(s.questions)
      .innerJoin(s.questionVersions, eq(s.questionVersions.id, s.questions.currentVersionId))
      .leftJoin(s.subjects, eq(s.subjects.id, s.questions.subjectId))
      .leftJoin(s.topics, eq(s.topics.id, s.questions.topicId))
      .where(and(...conds))
      .orderBy(desc(s.questions.updatedAt))
    return rows
  })))
  const merged = [...new Map(results.flat().map(r => [r.id, r])).values()].sort((a, b) => +b.updatedAt - +a.updatedAt)
  return { rows: merged.slice((f.page - 1) * pageSize, f.page * pageSize), total: merged.length, page: f.page, pageSize, banks }
}

export async function getQuestionForEditor(actor: Actor, questionId: string, versionNo?: number) {
  const { q } = await loadQuestionForWrite(actor, questionId)
  const ctx = contentContext(actor, q.institutionId, 'read')
  return withContext(ctx, async tx => {
    const versions = await tx.select({
      id: s.questionVersions.id, versionNo: s.questionVersions.versionNo, title: s.questionVersions.title,
      changeNote: s.questionVersions.changeNote, createdAt: s.questionVersions.createdAt, createdBy: s.users.fullName,
    }).from(s.questionVersions).leftJoin(s.users, eq(s.users.id, s.questionVersions.createdBy))
      .where(eq(s.questionVersions.questionId, q.id)).orderBy(desc(s.questionVersions.versionNo))
    const target = versionNo ? versions.find(v => v.versionNo === versionNo) : versions.find(v => v.id === q.currentVersionId)
    if (!target) fail('NOT_FOUND', 'Version not found.')
    const [version] = await tx.select().from(s.questionVersions).where(eq(s.questionVersions.id, target!.id))
    const options = await tx.select().from(s.answerOptions).where(eq(s.answerOptions.versionId, version.id)).orderBy(asc(s.answerOptions.sortOrder))
    const tags = (await tx.select().from(s.questionTags).where(eq(s.questionTags.questionId, q.id))).map(t => t.tag)
    const objectiveIds = (await tx.select().from(s.questionLearningObjectives).where(eq(s.questionLearningObjectives.questionId, q.id))).map(o => o.objectiveId)
    const history = await tx.select({
      fromStatus: s.questionStatusHistory.fromStatus, toStatus: s.questionStatusHistory.toStatus, note: s.questionStatusHistory.note,
      createdAt: s.questionStatusHistory.createdAt, actor: s.users.fullName,
    }).from(s.questionStatusHistory).leftJoin(s.users, eq(s.users.id, s.questionStatusHistory.actorId))
      .where(eq(s.questionStatusHistory.questionId, q.id)).orderBy(desc(s.questionStatusHistory.createdAt))
    const [bank] = await tx.select().from(s.questionBanks).where(eq(s.questionBanks.id, q.bankId))
    return { question: q, bank, version, options, tags, objectiveIds, versions, history }
  })
}

export { normaliseText, definitionOf }
