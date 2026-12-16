/*
 * Demo school for a TEST deployment, so the platform can be tried without email or CAPTCHA keys.
 * Usage: npm run db:seed:demo   (after npm run db:seed)
 *
 * - Refuses to run on a production deployment (NODE_ENV=production without APP_STAGE=staging).
 * - Every demo account uses DEMO_PASSWORD and an address at demo.test (a reserved test domain).
 * - Goes through the same services the app uses (institution sign-up, invitations, classes,
 *   assessments, a submitted attempt), so what you see is real platform behaviour on demo rows.
 * - Idempotent: if the demo school exists it only prints the logins.
 */
import 'dotenv/config'
import './seed-demo-guard'
import { and, eq, isNull, sql } from 'drizzle-orm'
import { asSystem, pool } from './index'
import * as s from './schema'
import { hashPassword, verifyPassword } from '../server/security/password'
import { createInstitution } from '../server/onboarding/organisations'
import { chooseBoard, completeOnboarding, saveAcademicProfile, savePreferences } from '../server/onboarding/service'
import { acceptInvitation, inviteMember } from '../server/school/people'
import { createClass, saveDepartment } from '../server/school/classes'
import { addQuestions, assignAssessment, createAssessment } from '../server/school/assessments'
import { startAssessment } from '../server/school/student-assessments'
import { finishAttempt, submitAnswer } from '../server/practice/service'
import type { Actor } from '../server/permissions'

export const DEMO_DOMAIN = 'demo.test'
const ACCOUNTS = {
  admin: { email: `admin@${DEMO_DOMAIN}`, name: 'Demo School Admin', type: 'institution' },
  teacher: { email: `teacher@${DEMO_DOMAIN}`, name: 'Demo Teacher', type: 'teacher' },
  student: { email: `student@${DEMO_DOMAIN}`, name: 'Demo Student', type: 'student' },
  student2: { email: `student2@${DEMO_DOMAIN}`, name: 'Demo Student Two', type: 'student' },
  student3: { email: `student3@${DEMO_DOMAIN}`, name: 'Demo Student Three', type: 'student' },
} as const

const one = async <T>(p: Promise<T[]>) => (await p)[0]

async function actorFor(userId: string): Promise<Actor> {
  return asSystem(async tx => ({
    id: userId,
    roles: (await tx.select().from(s.userRoles).where(eq(s.userRoles.userId, userId))).map(r => r.role),
    memberships: (await tx.select().from(s.institutionMemberships).where(eq(s.institutionMemberships.userId, userId)))
      .map(m => ({ institutionId: m.institutionId, role: m.role, status: m.status, permissions: m.permissions })),
  }))
}

/** A verified account, as if it had registered and entered the emailed code. */
async function account(a: (typeof ACCOUNTS)[keyof typeof ACCOUNTS], passwordHash: string) {
  return asSystem(async tx => {
    const [u] = await tx.insert(s.users).values({
      email: a.email, fullName: a.name, passwordHash, userType: a.type, emailVerifiedAt: new Date(), passwordChangedAt: new Date(),
    }).returning()
    await tx.insert(s.userProfiles).values({ userId: u.id, onboardingStep: a.type === 'student' ? 'board' : 'done', onboardingCompletedAt: a.type === 'teacher' ? new Date() : null })
    if (a.type === 'teacher') await tx.insert(s.teachers).values({ userId: u.id })
    return u
  })
}

async function onboardStudent(userId: string, ib: { boardId: string; qualificationId: string; subjectId: string }) {
  await chooseBoard(userId, ib.boardId)
  await saveAcademicProfile(userId, { qualificationId: ib.qualificationId, subjects: [{ subjectId: ib.subjectId }] })
  await savePreferences(userId, {
    preparationLevel: 'some_preparation', weeklyStudyHours: 6, preferredStudyDays: [1, 3, 5], sessionLengthMinutes: 45,
    preferredTime: 'evening', subjectConfidence: [{ subjectId: ib.subjectId, confidence: 3, needsImprovement: true }],
  })
  await completeOnboarding(userId)
}

/**
 * Keep every demo account (including the platform admin at demo.test) on the CURRENT DEMO_PASSWORD
 * and unlocked, so changing DEMO_PASSWORD on the host and restarting is all it takes to get in.
 * Hashes are only rewritten when they don't match, so restarts don't sign anyone out.
 */
async function syncDemoLogins(password: string) {
  const demo = await asSystem(tx => tx.select().from(s.users).where(sql`lower(${s.users.email}) like ${`%@${DEMO_DOMAIN}`}`))
  let changed = 0
  for (const u of demo) {
    const matches = Boolean(u.passwordHash) && await verifyPassword(u.passwordHash!, password)
    const reset = matches ? {} : { passwordHash: await hashPassword(password), passwordChangedAt: new Date() }
    await asSystem(tx => tx.update(s.users).set({ failedLoginCount: 0, lockedUntil: null, ...reset }).where(eq(s.users.id, u.id)))
    if (!matches) changed++
  }
  if (changed) console.log(`  set ${changed} demo account password${changed === 1 ? '' : 's'} to the current DEMO_PASSWORD`)
  const missing = Object.values(ACCOUNTS).filter(a => !demo.some(u => u.email.toLowerCase() === a.email))
  if (missing.length) console.warn(`  warning: demo accounts missing: ${missing.map(a => a.email).join(', ')}`)
}

function printLogins(password: 'from DEMO_PASSWORD' | string) {
  console.log('\nDemo logins (password: %s):', password)
  console.log(`  School administrator  ${ACCOUNTS.admin.email}`)
  console.log(`  Teacher               ${ACCOUNTS.teacher.email}`)
  console.log(`  Student               ${ACCOUNTS.student.email}   (has an open test to take)`)
  console.log(`  Student               ${ACCOUNTS.student2.email}  (already submitted, waiting for marking)`)
}

async function main() {
  if (process.env.NODE_ENV === 'production' && process.env.APP_STAGE !== 'staging') {
    throw new Error('Refusing to create demo accounts on a production deployment. Set APP_STAGE=staging for a test deployment.')
  }
  const password = process.env.DEMO_PASSWORD?.trim()
  if (!password || password.length < 10) throw new Error('Set DEMO_PASSWORD (at least 10 characters) for the demo accounts.')

  const existing = await asSystem(tx => one(tx.select().from(s.users).where(sql`lower(${s.users.email}) = ${ACCOUNTS.admin.email}`)))
  if (existing) {
    console.log('Demo school already exists.')
    await syncDemoLogins(password)
    printLogins('from DEMO_PASSWORD')
    return
  }

  // The IB DP Physics sample bank from `npm run db:seed`.
  const ib = await asSystem(async tx => {
    const board = await one(tx.select().from(s.educationBoards).where(eq(s.educationBoards.code, 'IB')))
    const qual = board && await one(tx.select().from(s.qualifications).where(and(eq(s.qualifications.boardId, board.id), eq(s.qualifications.code, 'DP'))))
    const subject = qual && await one(tx.select().from(s.subjects).where(and(eq(s.subjects.qualificationId, qual.id), eq(s.subjects.code, 'PHY'))))
    const bank = await one(tx.select().from(s.questionBanks).where(and(isNull(s.questionBanks.institutionId), eq(s.questionBanks.slug, 'ib-dp-physics-sample'))))
    if (!board || !qual || !subject || !bank) throw new Error('Run `npm run db:seed` first: the demo uses the IB DP Physics sample bank.')
    const questions = await tx.select({ id: s.questions.id, type: s.questions.type }).from(s.questions)
      .where(and(eq(s.questions.bankId, bank.id), sql`${s.questions.publishedVersionId} is not null`))
    return { boardId: board.id, qualificationId: qual.id, subjectId: subject.id, questions }
  })

  console.log('Creating the demo school…')
  const hash = await hashPassword(password)
  const adminUser = await account(ACCOUNTS.admin, hash)
  const inst = await createInstitution(adminUser.id, { name: 'Demo School (test data)', type: 'school', city: 'Pune', country: 'IN' })
  const admin = await actorFor(adminUser.id)
  const science = await saveDepartment(admin, inst.id, { name: 'Science' })

  const teacherUser = await account(ACCOUNTS.teacher, hash)
  const tInv = await inviteMember(admin, inst.id, { email: teacherUser.email, fullName: teacherUser.fullName, role: 'teacher', departmentId: science.id })
  await acceptInvitation(tInv._token, teacherUser.id)
  const teacher = await actorFor(teacherUser.id)
  const cls = await createClass(teacher, inst.id, { name: 'Grade 11 Physics', kind: 'class', subjectId: ib.subjectId, departmentId: science.id })

  const students = []
  for (const [i, key] of (['student', 'student2', 'student3'] as const).entries()) {
    const u = await account(ACCOUNTS[key], hash)
    await onboardStudent(u.id, ib)
    const inv = await inviteMember(admin, inst.id, { email: u.email, fullName: u.fullName, role: 'student', classIds: [cls.id], departmentId: science.id, externalId: `D-0${i + 1}` })
    await acceptInvitation(inv._token, u.id)
    students.push(await actorFor(u.id))
  }

  const assessment = await createAssessment(teacher, inst.id, {
    title: 'Momentum and energy check', kind: 'test', subjectId: ib.subjectId, durationMinutes: 30,
    instructions: 'Answer every question. The last question is marked by your teacher.', resultVisibility: 'manual',
  })
  await addQuestions(teacher, inst.id, assessment.id, ib.questions.map(q => q.id))
  const now = new Date()
  now.setSeconds(0, 0)
  const [assignment] = await assignAssessment(teacher, inst.id, assessment.id, {
    classIds: [cls.id], opensAt: new Date(now.getTime() - 60_000), dueAt: new Date(now.getTime() + 30 * 24 * 3600_000),
  })

  // Student two has already sent in answers, so the teacher has a script to mark and reports have data.
  const s2 = students[1]
  const attempt = await startAssessment(s2, assignment.id)
  const items = await asSystem(tx => tx.select({ questionId: s.attemptQuestions.questionId, versionId: s.attemptQuestions.versionId, type: s.questions.type })
    .from(s.attemptQuestions).innerJoin(s.questions, eq(s.questions.id, s.attemptQuestions.questionId))
    .where(eq(s.attemptQuestions.attemptId, attempt.id)))
  for (const it of items) {
    const options = await asSystem(tx => tx.select().from(s.answerOptions).where(eq(s.answerOptions.versionId, it.versionId)))
    const answer =
      it.type === 'mcq_single' ? { optionId: options.find(o => o.isCorrect)!.id }
      : it.type === 'numerical' ? { value: 2.4 } // a common slip: subtracting the speeds
      : it.type === 'true_false' ? { value: true }
      : { text: 'Useful power = mgh / t = 50 × 9.8 × 6 / 12 = 245 W. Efficiency = 245 / 400 = 61%. Some energy is lost as heat from friction in the gears.' }
    await submitAnswer(s2, attempt.id, it.questionId, answer, 40_000)
  }
  await finishAttempt(s2, attempt.id)

  console.log('Done.')
  printLogins('from DEMO_PASSWORD')
}

main().catch(e => { console.error(e); process.exitCode = 1 }).finally(() => pool.end())
