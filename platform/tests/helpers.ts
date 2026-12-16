import { eq } from 'drizzle-orm'
import { asSystem } from '@/db'
import * as s from '@/db/schema'
import { registerAccount, verifyEmailByOtp } from '@/server/auth/service'
import { createNode } from '@/server/curriculum/service'
import { createBank, createQuestion, transitionQuestion, type CreateQuestionInput } from '@/server/questions/service'
import type { Actor, InstitutionRole } from '@/server/permissions'

let n = 0
export const uniq = (p = 'x') => `${p}${Date.now().toString(36)}${(n++).toString(36)}`
export const STRONG_PASSWORD = 'Str0ng!Passw0rd'

export async function registerUser(userType: 'student' | 'teacher' | 'institution' | 'recruiter' = 'student', overrides: Partial<{ email: string; fullName: string }> = {}) {
  return registerAccount({
    userType, fullName: overrides.fullName ?? 'Test User', email: overrides.email ?? `${uniq('u')}@example.com`,
    phone: '+91 98765 43210', password: STRONG_PASSWORD, confirmPassword: STRONG_PASSWORD, acceptTerms: true, captchaToken: 'pass',
  }, { ip: `10.0.${n % 250}.${(n * 7) % 250}` })
}

export async function verifiedUser(userType: 'student' | 'teacher' | 'institution' | 'recruiter' = 'student') {
  const r = await registerUser(userType)
  await verifyEmailByOtp(r.user.id, r.verification.otp!)
  return r.user
}

/** Rebuild the Actor exactly as the app does from the database. */
export async function actorFor(userId: string): Promise<Actor> {
  return asSystem(async tx => ({
    id: userId,
    roles: (await tx.select().from(s.userRoles).where(eq(s.userRoles.userId, userId))).map(r => r.role),
    memberships: (await tx.select().from(s.institutionMemberships).where(eq(s.institutionMemberships.userId, userId)))
      .map(m => ({ institutionId: m.institutionId, role: m.role, status: m.status, permissions: m.permissions })),
  }))
}

export async function makeAdmin(role: Actor['roles'][number] = 'super_admin') {
  const u = await verifiedUser('student')
  await asSystem(tx => tx.insert(s.userRoles).values({ userId: u.id, role }))
  return actorFor(u.id)
}

export async function makeInstitution(name: string, members: { userId: string; role: InstitutionRole }[]) {
  return asSystem(async tx => {
    const [inst] = await tx.insert(s.institutions).values({ name, slug: uniq('school-') }).returning()
    for (const m of members) await tx.insert(s.institutionMemberships).values({ institutionId: inst.id, userId: m.userId, role: m.role })
    return inst
  })
}

/** Board → qualification → subject → unit → topic, built through the real curriculum service. */
export async function makeCurriculum(admin: Actor) {
  const board = await createNode(admin, 'board', null, { code: uniq('B'), name: `Board ${uniq()}`, category: 'other' })
  const qualification = await createNode(admin, 'qualification', board.id, { code: 'Q1', name: 'Qualification 1', scoringSystem: 'percentage' })
  const level = await createNode(admin, 'academic_level', qualification.id, { name: 'Class 12' })
  const session = await createNode(admin, 'exam_session', qualification.id, { name: 'March 2027', year: 2027, month: 3 })
  const subject = await createNode(admin, 'subject', qualification.id, { code: 'MATH', name: 'Mathematics' })
  const unit = await createNode(admin, 'unit', subject.id, { name: 'Calculus' })
  const topic = await createNode(admin, 'topic', unit.id, { name: 'Integration' })
  const topic2 = await createNode(admin, 'topic', unit.id, { name: 'Differentiation' })
  return { board, qualification, level, session, subject, unit, topic, topic2 }
}

export function mcq(bankId: string, subjectId: string, topicId: string, title = 'What is 2 + 2?'): CreateQuestionInput {
  return {
    bankId, type: 'mcq_single',
    classification: { subjectId, topicId, difficulty: 2, marks: 1 },
    content: {
      title, body: `${title} Choose one answer from the options below for this practice item.`,
      options: [{ label: 'A', content: '3', isCorrect: false }, { label: 'B', content: '4', isCorrect: true }, { label: 'C', content: '5', isCorrect: false }],
      explanation: 'Two plus two is four.', workedSolution: '2 + 2 = 4',
    },
  }
}

export async function publish(actor: Actor, questionId: string) {
  for (const to of ['in_review', 'approved', 'published'] as const) await transitionQuestion(actor, questionId, to)
}

export async function globalBankWithQuestions(admin: Actor, cur: Awaited<ReturnType<typeof makeCurriculum>>, count = 3, tier: 'free' | 'plus' | 'pro' = 'free') {
  const bank = await createBank(admin, { name: `Global ${uniq()}`, slug: uniq('bank-'), subjectId: cur.subject.id, accessTier: tier })
  const ids: string[] = []
  for (let i = 0; i < count; i++) {
    const { question } = await createQuestion(admin, mcq(bank.id, cur.subject.id, cur.topic.id, `Question ${i} ${uniq()} – what is two plus two?`))
    await publish(admin, question.id)
    ids.push(question.id)
  }
  return { bank, ids }
}
