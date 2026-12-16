import { and, eq, inArray, sql } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '@/db'
import * as s from '@/db/schema'
import { audit } from '@/server/audit'
import { sendEmail } from '@/server/email'
import { templates } from '@/server/email/templates'
import { env } from '@/server/env'
import { fail } from '@/server/errors'

export const STUDENT_STEPS = ['board', 'academic', 'preferences', 'review'] as const
export type StudentStep = (typeof STUDENT_STEPS)[number]

function validated<S extends z.ZodType>(schema: S, input: unknown): z.output<S> {
  const r = schema.safeParse(input)
  if (!r.success) {
    const fieldErrors: Record<string, string[]> = {}
    for (const i of r.error.issues) (fieldErrors[i.path.join('.') || '_'] ??= []).push(i.message)
    fail('VALIDATION', 'Please correct the highlighted fields.', fieldErrors)
  }
  return r.data as z.output<S>
}

async function loadStudent(userId: string) {
  const [u] = await db.select().from(s.users).where(eq(s.users.id, userId)).limit(1)
  if (!u) fail('NOT_FOUND', 'Account not found.')
  if (!u!.emailVerifiedAt) fail('EMAIL_NOT_VERIFIED', 'Verify your email first.')
  if (u!.userType !== 'student') fail('FORBIDDEN', 'This step is for student accounts.')
  return u!
}

const setStep = (userId: string, step: string) =>
  db.update(s.userProfiles).set({ onboardingStep: step }).where(eq(s.userProfiles.userId, userId))

/* ── Step 3: board ── */

export async function chooseBoard(userId: string, boardId: string) {
  await loadStudent(userId)
  const [board] = await db.select().from(s.educationBoards)
    .where(and(eq(s.educationBoards.id, boardId), eq(s.educationBoards.status, 'active'))).limit(1)
  if (!board) fail('VALIDATION', 'Choose one of the listed boards.', { boardId: ['Not available.'] })
  await db.insert(s.studentAcademicProfiles).values({ userId, boardId })
    .onConflictDoUpdate({
      target: s.studentAcademicProfiles.userId,
      set: { boardId, qualificationId: null, academicLevelId: null, examinationSessionId: null, pendingBoardRequestId: null },
    })
  await setStep(userId, 'academic')
  return board!
}

export const boardRequestSchema = z.object({
  boardName: z.string().trim().min(2, 'Enter the board name.').max(160),
  country: z.string().trim().min(2, 'Enter the country.').max(80),
  qualification: z.string().trim().max(160).optional().or(z.literal('')),
  gradeOrClass: z.string().trim().max(80).optional().or(z.literal('')),
  examinationSystem: z.string().trim().max(160).optional().or(z.literal('')),
  details: z.string().trim().max(2000).optional().or(z.literal('')),
  suggestions: z.string().trim().max(2000).optional().or(z.literal('')),
})

/** "My board is not listed": stored for admins, who are notified. The student can continue meanwhile. */
export async function requestBoard(userId: string, input: z.input<typeof boardRequestSchema>) {
  const user = await loadStudent(userId)
  const d = validated(boardRequestSchema, input)
  const blank = (v?: string) => (v ? v : null)
  return db.transaction(async tx => {
    const [req] = await tx.insert(s.boardRequests).values({
      userId, boardName: d.boardName, country: d.country, qualification: blank(d.qualification),
      gradeOrClass: blank(d.gradeOrClass), examinationSystem: blank(d.examinationSystem),
      details: blank(d.details), suggestions: blank(d.suggestions),
    }).returning()
    await tx.insert(s.studentAcademicProfiles).values({ userId, pendingBoardRequestId: req.id })
      .onConflictDoUpdate({ target: s.studentAcademicProfiles.userId, set: { pendingBoardRequestId: req.id, boardId: null, qualificationId: null } })
    // Notify every platform admin in-app.
    const admins = await tx.select({ userId: s.userRoles.userId }).from(s.userRoles)
      .where(inArray(s.userRoles.role, ['super_admin', 'admin']))
    if (admins.length) {
      await tx.insert(s.notifications).values(admins.map(a => ({
        userId: a.userId, kind: 'board_request', title: `New board request: ${d.boardName}`,
        body: `${user.fullName} (${d.country}) asked for ${d.boardName}${d.qualification ? ` – ${d.qualification}` : ''}.`,
        link: `/admin/board-requests/${req.id}`,
      })))
    }
    await audit(tx, { actorId: userId, action: 'board_request.created', entityType: 'board_request', entityId: req.id, after: req })
    await tx.update(s.userProfiles).set({ onboardingStep: 'preferences' }).where(eq(s.userProfiles.userId, userId))
    return req
  })
}

/* ── Step 4: academic profile ── */

export const academicSchema = z.object({
  qualificationId: z.string().uuid('Choose your programme or exam.'),
  academicLevelId: z.string().uuid().optional().nullable(),
  academicYearId: z.string().uuid().optional().nullable(),
  examinationSessionId: z.string().uuid().optional().nullable(),
  expectedExamDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable().or(z.literal('')),
  schoolName: z.string().trim().max(200).optional().nullable(),
  subjects: z.array(z.object({
    subjectId: z.string().uuid(),
    courseLevelId: z.string().uuid().optional().nullable(),
    targetGrade: z.string().trim().max(20).optional().nullable(),
  })).min(1, 'Choose at least one subject.').max(15),
})

export async function saveAcademicProfile(userId: string, input: z.input<typeof academicSchema>) {
  await loadStudent(userId)
  const d = validated(academicSchema, input)
  const [profile] = await db.select().from(s.studentAcademicProfiles).where(eq(s.studentAcademicProfiles.userId, userId)).limit(1)
  if (!profile?.boardId) fail('INVALID_STATE', 'Choose your board first.')

  // Everything must belong to the chosen board / qualification — never trust ids from the client.
  const [q] = await db.select().from(s.qualifications)
    .where(and(eq(s.qualifications.id, d.qualificationId), eq(s.qualifications.boardId, profile!.boardId!), eq(s.qualifications.status, 'active'))).limit(1)
  if (!q) fail('VALIDATION', 'That programme is not part of your board.', { qualificationId: ['Invalid choice.'] })
  if (d.academicLevelId) {
    const [lvl] = await db.select().from(s.academicLevels).where(and(eq(s.academicLevels.id, d.academicLevelId), eq(s.academicLevels.qualificationId, q!.id))).limit(1)
    if (!lvl) fail('VALIDATION', 'Choose a valid class or grade.', { academicLevelId: ['Invalid choice.'] })
  }
  if (d.examinationSessionId) {
    const [ses] = await db.select().from(s.examinationSessions).where(and(eq(s.examinationSessions.id, d.examinationSessionId), eq(s.examinationSessions.qualificationId, q!.id))).limit(1)
    if (!ses) fail('VALIDATION', 'Choose a valid exam session.', { examinationSessionId: ['Invalid choice.'] })
  }
  const subjectIds = [...new Set(d.subjects.map(x => x.subjectId))]
  const subs = await db.select().from(s.subjects).where(and(inArray(s.subjects.id, subjectIds), eq(s.subjects.qualificationId, q!.id), eq(s.subjects.status, 'active')))
  if (subs.length !== subjectIds.length) fail('VALIDATION', 'One of the subjects is not part of this programme.', { subjects: ['Invalid subject.'] })
  const levelIds = d.subjects.map(x => x.courseLevelId).filter((x): x is string => Boolean(x))
  if (levelIds.length) {
    const lvls = await db.select().from(s.courseLevels).where(inArray(s.courseLevels.id, levelIds))
    for (const x of d.subjects) {
      if (x.courseLevelId && !lvls.some(l => l.id === x.courseLevelId && l.subjectId === x.subjectId)) {
        fail('VALIDATION', 'A course level does not match its subject.', { subjects: ['Invalid level.'] })
      }
    }
  }

  await db.transaction(async tx => {
    await tx.update(s.studentAcademicProfiles).set({
      qualificationId: q!.id,
      academicLevelId: d.academicLevelId ?? null,
      academicYearId: d.academicYearId ?? null,
      examinationSessionId: d.examinationSessionId ?? null,
      expectedExamDate: d.expectedExamDate || null,
      schoolName: d.schoolName || null,
    }).where(eq(s.studentAcademicProfiles.userId, userId))
    // Replace the subject list, keeping confidence/targets for subjects that stay.
    await tx.delete(s.studentSubjectProfiles).where(and(
      eq(s.studentSubjectProfiles.userId, userId),
      sql`${s.studentSubjectProfiles.subjectId} not in (${sql.join(subjectIds.map(id => sql`${id}::uuid`), sql`, `)})`,
    ))
    for (const x of d.subjects) {
      await tx.insert(s.studentSubjectProfiles).values({ userId, subjectId: x.subjectId, courseLevelId: x.courseLevelId ?? null, targetGrade: x.targetGrade || null })
        .onConflictDoUpdate({ target: [s.studentSubjectProfiles.userId, s.studentSubjectProfiles.subjectId], set: { courseLevelId: x.courseLevelId ?? null, targetGrade: x.targetGrade || null } })
    }
    await tx.update(s.userProfiles).set({ onboardingStep: 'preferences' }).where(eq(s.userProfiles.userId, userId))
  })
}

/* ── Step 5: preparation preferences ── */

export const preferencesSchema = z.object({
  preparationLevel: z.enum(['just_starting', 'some_preparation', 'well_prepared', 'revising']),
  targetScore: z.string().trim().max(60).optional().nullable(),
  weeklyStudyHours: z.coerce.number().int().min(1, 'At least 1 hour.').max(80, 'At most 80 hours.'),
  preferredStudyDays: z.array(z.coerce.number().int().min(0).max(6)).min(1, 'Pick at least one day.'),
  sessionLengthMinutes: z.coerce.number().int().refine(v => [25, 45, 60, 90].includes(v)),
  preferredTime: z.enum(['morning', 'afternoon', 'evening', 'night', 'flexible']),
  subjectConfidence: z.array(z.object({
    subjectId: z.string().uuid(),
    confidence: z.coerce.number().int().min(1).max(5),
    needsImprovement: z.boolean().default(false),
  })).default([]),
})

export async function savePreferences(userId: string, input: z.input<typeof preferencesSchema>) {
  await loadStudent(userId)
  const d = validated(preferencesSchema, input)
  await db.transaction(async tx => {
    await tx.insert(s.studentAcademicProfiles).values({ userId })
      .onConflictDoNothing()
    await tx.update(s.studentAcademicProfiles).set({
      preparationLevel: d.preparationLevel,
      targetScore: d.targetScore || null,
      weeklyStudyHours: d.weeklyStudyHours,
      preferredStudyDays: [...new Set(d.preferredStudyDays)].sort(),
      studyPreferences: { sessionLengthMinutes: d.sessionLengthMinutes, preferredTime: d.preferredTime },
    }).where(eq(s.studentAcademicProfiles.userId, userId))
    for (const c of d.subjectConfidence) {
      await tx.update(s.studentSubjectProfiles).set({ confidence: c.confidence, needsImprovement: c.needsImprovement })
        .where(and(eq(s.studentSubjectProfiles.userId, userId), eq(s.studentSubjectProfiles.subjectId, c.subjectId)))
    }
    await tx.update(s.userProfiles).set({ onboardingStep: 'review' }).where(eq(s.userProfiles.userId, userId))
  })
}

/* ── Step 6: review & Step 7: complete ── */

export async function onboardingSummary(userId: string) {
  const [profile] = await db.select().from(s.studentAcademicProfiles).where(eq(s.studentAcademicProfiles.userId, userId)).limit(1)
  const subjects = await db.select({
    id: s.subjects.id, name: s.subjects.name, level: s.courseLevels.name, courseLevelId: s.studentSubjectProfiles.courseLevelId,
    targetGrade: s.studentSubjectProfiles.targetGrade, confidence: s.studentSubjectProfiles.confidence,
    needsImprovement: s.studentSubjectProfiles.needsImprovement,
  }).from(s.studentSubjectProfiles)
    .innerJoin(s.subjects, eq(s.subjects.id, s.studentSubjectProfiles.subjectId))
    .leftJoin(s.courseLevels, eq(s.courseLevels.id, s.studentSubjectProfiles.courseLevelId))
    .where(eq(s.studentSubjectProfiles.userId, userId))
  const [req] = profile?.pendingBoardRequestId
    ? await db.select().from(s.boardRequests).where(eq(s.boardRequests.id, profile.pendingBoardRequestId)).limit(1)
    : [null]
  const pick = async <T>(rows: Promise<{ v: T }[]>) => (await rows)[0]?.v ?? null
  return {
    profile,
    board: profile?.boardId ? await pick(db.select({ v: s.educationBoards.name }).from(s.educationBoards).where(eq(s.educationBoards.id, profile.boardId))) : null,
    qualification: profile?.qualificationId ? await pick(db.select({ v: s.qualifications.name }).from(s.qualifications).where(eq(s.qualifications.id, profile.qualificationId))) : null,
    academicLevel: profile?.academicLevelId ? await pick(db.select({ v: s.academicLevels.name }).from(s.academicLevels).where(eq(s.academicLevels.id, profile.academicLevelId))) : null,
    examinationSession: profile?.examinationSessionId ? await pick(db.select({ v: s.examinationSessions.name }).from(s.examinationSessions).where(eq(s.examinationSessions.id, profile.examinationSessionId))) : null,
    academicYear: profile?.academicYearId ? await pick(db.select({ v: s.academicYears.label }).from(s.academicYears).where(eq(s.academicYears.id, profile.academicYearId))) : null,
    subjects,
    boardRequest: req,
  }
}

export async function completeOnboarding(userId: string) {
  const user = await loadStudent(userId)
  const summary = await onboardingSummary(userId)
  const p = summary.profile
  if (!p) fail('INVALID_STATE', 'Complete the earlier steps first.')
  const boardDone = Boolean(p!.boardId && p!.qualificationId && summary.subjects.length) || Boolean(p!.pendingBoardRequestId)
  if (!boardDone) fail('INVALID_STATE', 'Choose your board, programme and subjects first.')
  if (!p!.weeklyStudyHours) fail('INVALID_STATE', 'Set your study preferences first.')
  await db.transaction(async tx => {
    await tx.update(s.userProfiles).set({ onboardingStep: 'done', onboardingCompletedAt: new Date() }).where(eq(s.userProfiles.userId, userId))
    await tx.insert(s.studentStreaks).values({ userId }).onConflictDoNothing()
    await tx.insert(s.studentXp).values({ userId }).onConflictDoNothing()
    await audit(tx, { actorId: userId, action: 'onboarding.completed', entityType: 'user', entityId: userId })
  })
  const t = templates.registrationComplete(user.fullName, `${env.APP_URL}/app`)
  await sendEmail({ to: user.email, userId, template: 'registration_complete', ...t })
}
