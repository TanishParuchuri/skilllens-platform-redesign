/* Seed reference data. Idempotent: safe to run repeatedly. Usage: npm run db:seed */
import 'dotenv/config'
import { and, eq, sql } from 'drizzle-orm'
import { asSystem, pool, type Tx } from './index'
import * as s from './schema'
import { ACHIEVEMENTS, BOARDS, PLANS, SAMPLE_TREES } from './seed-data'
import { hashPassword } from '../server/security/password'
import { createQuestion, transitionQuestion } from '../server/questions/service'
import type { Actor } from '../server/permissions'
import type { CreateQuestionInput } from '../server/questions/service'

const one = async <T>(p: Promise<T[]>) => (await p)[0]

async function seedAdmin(tx: Tx) {
  const email = process.env.SEED_ADMIN_EMAIL?.toLowerCase()
  // On a test deployment (APP_STAGE=staging) the platform administrator shares the demo password.
  const password = process.env.SEED_ADMIN_PASSWORD || (process.env.APP_STAGE === 'staging' ? process.env.DEMO_PASSWORD : undefined)
  if (!email || !password) throw new Error('Set SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD to seed the first administrator.')
  let admin = await one(tx.select().from(s.users).where(sql`lower(${s.users.email}) = ${email}`))
  if (!admin) {
    admin = await one(tx.insert(s.users).values({
      email, fullName: 'SkillLens Administrator', passwordHash: await hashPassword(password), userType: 'staff',
      emailVerifiedAt: new Date(), passwordChangedAt: new Date(),
    }).returning())
    await tx.insert(s.userProfiles).values({ userId: admin.id, onboardingStep: 'done', onboardingCompletedAt: new Date() })
    console.log(`  created administrator ${email}`)
  }
  await tx.insert(s.userRoles).values({ userId: admin.id, role: 'super_admin' }).onConflictDoNothing()
  return admin
}

async function seedCurriculum(tx: Tx, adminId: string) {
  for (const [i, b] of BOARDS.entries()) {
    let board = await one(tx.select().from(s.educationBoards).where(sql`lower(${s.educationBoards.code}) = lower(${b.code})`))
    board ??= await one(tx.insert(s.educationBoards).values({
      code: b.code, name: b.name, shortName: b.shortName, category: b.category as never, country: b.country, website: b.website, sortOrder: i, createdBy: adminId,
    }).returning())
    for (const [j, q] of b.qualifications.entries()) {
      let qual = await one(tx.select().from(s.qualifications).where(and(eq(s.qualifications.boardId, board.id), sql`lower(${s.qualifications.code}) = lower(${q.code})`)))
      qual ??= await one(tx.insert(s.qualifications).values({
        boardId: board.id, code: q.code, name: q.name, scoringSystem: q.scoringSystem as never, scoringConfig: q.scoringConfig ?? {},
        hasCourseLevels: q.hasCourseLevels ?? false, description: q.description, sortOrder: j,
      }).returning())
      for (const [k, name] of (q.levels ?? []).entries()) {
        await tx.insert(s.academicLevels).values({ qualificationId: qual.id, name, sortOrder: k }).onConflictDoNothing()
      }
      for (const ses of q.sessions ?? []) {
        await tx.insert(s.examinationSessions).values({ qualificationId: qual.id, name: ses.name, year: ses.year, month: ses.month }).onConflictDoNothing()
      }
      for (const [k, sub] of (q.subjects ?? []).entries()) {
        let subject = await one(tx.select().from(s.subjects).where(and(eq(s.subjects.qualificationId, qual.id), sql`lower(${s.subjects.code}) = lower(${sub.code})`)))
        subject ??= await one(tx.insert(s.subjects).values({ qualificationId: qual.id, code: sub.code, name: sub.name, subjectGroup: sub.group, sortOrder: k }).returning())
        for (const [m, [code, name]] of (sub.levels ?? []).entries()) {
          await tx.insert(s.courseLevels).values({ subjectId: subject.id, code, name, sortOrder: m }).onConflictDoNothing()
        }
      }
      for (const [k, p] of (q.papers ?? []).entries()) {
        const exists = await one(tx.select().from(s.papers).where(and(eq(s.papers.qualificationId, qual.id), eq(s.papers.code, p.code))))
        if (!exists) await tx.insert(s.papers).values({ qualificationId: qual.id, code: p.code, name: p.name, durationMinutes: p.durationMinutes, totalMarks: p.totalMarks, markingConfig: p.markingConfig ?? {}, sortOrder: k })
      }
    }
  }
  for (const [label, starts, ends] of [['2025–26', '2025-04-01', '2026-03-31'], ['2026–27', '2026-04-01', '2027-03-31'], ['2027–28', '2027-04-01', '2028-03-31']]) {
    await tx.insert(s.academicYears).values({ label, startsOn: starts, endsOn: ends }).onConflictDoNothing()
  }
}

/** Build a sample syllabus tree; returns topic/subtopic ids by name. */
async function seedTree(tx: Tx, tree: (typeof SAMPLE_TREES)[keyof typeof SAMPLE_TREES]) {
  const board = await one(tx.select().from(s.educationBoards).where(eq(s.educationBoards.code, tree.board)))
  const qual = await one(tx.select().from(s.qualifications).where(and(eq(s.qualifications.boardId, board.id), eq(s.qualifications.code, tree.qualification))))
  const subject = await one(tx.select().from(s.subjects).where(and(eq(s.subjects.qualificationId, qual.id), eq(s.subjects.code, tree.subject))))
  const hl = await one(tx.select().from(s.courseLevels).where(and(eq(s.courseLevels.subjectId, subject.id), eq(s.courseLevels.code, 'HL'))))
  const ids: Record<string, string> = { qualificationId: qual.id, subjectId: subject.id }
  for (const [i, u] of tree.units.entries()) {
    let unit = await one(tx.select().from(s.curriculumUnits).where(and(eq(s.curriculumUnits.subjectId, subject.id), eq(s.curriculumUnits.name, u.name))))
    unit ??= await one(tx.insert(s.curriculumUnits).values({ subjectId: subject.id, code: 'code' in u ? u.code : null, name: u.name, sortOrder: i }).returning())
    ids[`unit:${u.name}`] = unit.id
    for (const [j, t] of u.topics.entries()) {
      let topic = await one(tx.select().from(s.topics).where(and(eq(s.topics.unitId, unit.id), eq(s.topics.name, t.name))))
      topic ??= await one(tx.insert(s.topics).values({
        unitId: unit.id, code: 'code' in t ? (t.code as string) : null, name: t.name, sortOrder: j,
        courseLevelId: 'hl' in t && t.hl && hl ? hl.id : null,
      }).returning())
      ids[`topic:${t.name}`] = topic.id
      for (const [k, st] of t.subtopics.entries()) {
        let sub = await one(tx.select().from(s.subtopics).where(and(eq(s.subtopics.topicId, topic.id), eq(s.subtopics.name, st))))
        sub ??= await one(tx.insert(s.subtopics).values({ topicId: topic.id, name: st, sortOrder: k }).returning())
        ids[`subtopic:${st}`] = sub.id
      }
    }
  }
  return ids
}

async function seedPlans(tx: Tx) {
  for (const p of PLANS) {
    await tx.insert(s.subscriptionPlans).values({
      code: p.code, audience: p.audience, tier: p.tier, name: p.name,
      description: 'Launch pricing hypothesis — validate willingness to pay and delivery cost before publishing.',
      monthlyPricePaise: p.monthly, yearlyPricePaise: p.yearly,
      includedSeats: 'includedSeats' in p ? p.includedSeats : null,
      isCustomPricing: 'custom' in p ? p.custom : false,
      features: [...p.features], entitlements: p.entitlements as never, sortOrder: p.sortOrder,
    }).onConflictDoNothing()
  }
}

const SOURCE = 'SkillLens sample (original)'

function sampleQuestions(ids: Record<string, Record<string, string>>): (Omit<CreateQuestionInput, 'bankId'> & { bank: string })[] {
  const phy = ids.ibPhysics, math = ids.cbseMaths, sat = ids.satMath
  const base = (tree: Record<string, string>, topic: string, subtopic?: string) => ({
    qualificationId: tree.qualificationId, subjectId: tree.subjectId, topicId: tree[`topic:${topic}`],
    subtopicId: subtopic ? tree[`subtopic:${subtopic}`] : null, source: SOURCE, licenseStatus: 'original' as const,
  })
  return [
    { bank: 'ib-dp-physics-sample', type: 'mcq_single',
      classification: { ...base(phy, 'Forces and momentum', 'Conservation of momentum'), difficulty: 2, marks: 1, estimatedSeconds: 75, tags: ['momentum'] },
      content: { title: 'Trolleys coupling together',
        body: 'A trolley of mass $2.0\\,\\text{kg}$ moving at $3.0\\,\\text{m s}^{-1}$ collides with and sticks to a stationary trolley of mass $1.0\\,\\text{kg}$. What is the speed of the trolleys immediately after the collision?',
        options: [{ label: 'A', content: '$1.0\\,\\text{m s}^{-1}$', isCorrect: false }, { label: 'B', content: '$1.5\\,\\text{m s}^{-1}$', isCorrect: false }, { label: 'C', content: '$2.0\\,\\text{m s}^{-1}$', isCorrect: true }, { label: 'D', content: '$3.0\\,\\text{m s}^{-1}$', isCorrect: false }],
        explanation: 'Momentum is conserved in the collision because no external horizontal force acts on the pair of trolleys.',
        workedSolution: 'Total momentum before: $2.0 \\times 3.0 = 6.0\\,\\text{kg m s}^{-1}$.\n\nAfter the collision both trolleys move together with mass $3.0\\,\\text{kg}$, so $v = \\dfrac{6.0}{3.0} = 2.0\\,\\text{m s}^{-1}$.',
        hints: ['What quantity is conserved when no external force acts?', 'After sticking together, the trolleys share one velocity.'] } },
    { bank: 'ib-dp-physics-sample', type: 'numerical',
      classification: { ...base(phy, 'Forces and momentum', 'Momentum and impulse'), difficulty: 3, marks: 2, estimatedSeconds: 120, tags: ['impulse'] },
      content: { title: 'Impulse on a ball',
        body: 'A ball of mass $0.15\\,\\text{kg}$ hits a wall at $12\\,\\text{m s}^{-1}$ and rebounds along the same line at $8.0\\,\\text{m s}^{-1}$. Calculate the magnitude of the impulse on the ball, in $\\text{N s}$.',
        correctAnswer: { value: 3.0, tolerance: 0.05, unit: 'N s' },
        markScheme: 'M1: change of velocity = 12 − (−8.0) = 20 m s⁻¹ (direction reversal recognised).\nA1: impulse = 0.15 × 20 = 3.0 N s.',
        workedSolution: 'Take the initial direction as positive. $\\Delta p = m(v - u) = 0.15 \\times (-8.0 - 12) = -3.0\\,\\text{N s}$, so the magnitude is $3.0\\,\\text{N s}$.',
        explanation: 'The common mistake is to subtract the speeds (12 − 8) and forget that the velocity changes direction.' } },
    { bank: 'ib-dp-physics-sample', type: 'true_false',
      classification: { ...base(phy, 'Kinematics', 'Projectile motion'), difficulty: 1, marks: 1, estimatedSeconds: 30 },
      content: { title: 'Horizontal velocity of a projectile', body: 'Ignoring air resistance, the horizontal component of a projectile\'s velocity stays constant during its flight.',
        correctAnswer: { value: true }, explanation: 'With no air resistance the only force is gravity, which acts vertically, so there is no horizontal acceleration.' } },
    { bank: 'ib-dp-physics-sample', type: 'long_answer',
      classification: { ...base(phy, 'Work, energy and power', 'Power and efficiency'), difficulty: 4, marks: 4, estimatedSeconds: 360 },
      content: { title: 'Efficiency of an electric winch',
        body: 'An electric winch lifts a $50\\,\\text{kg}$ crate through a vertical height of $6.0\\,\\text{m}$ in $12\\,\\text{s}$ at constant speed. The electrical power input to the winch is $400\\,\\text{W}$.\n\n(a) Calculate the useful power output of the winch.\n\n(b) Determine the efficiency of the winch and suggest one reason why it is less than 100%.',
        markScheme: '(a) M1: useful work = mgh = 50 × 9.8 × 6.0 = 2940 J. A1: P = 2940 / 12 ≈ 245 W (accept 250 W with g = 10).\n(b) A1: efficiency = 245 / 400 ≈ 0.61 (61%). R1: any valid energy loss, e.g. friction in gears/bearings or heating in the motor coils.',
        workedSolution: 'Useful power $= \\dfrac{mgh}{t} = \\dfrac{50 \\times 9.8 \\times 6.0}{12} \\approx 245\\,\\text{W}$. Efficiency $= \\dfrac{245}{400} \\approx 61\\%$.' } },
    { bank: 'cbse-12-maths-sample', type: 'mcq_single',
      classification: { ...base(math, 'Integrals', 'Definite integrals'), difficulty: 2, marks: 1, estimatedSeconds: 90, tags: ['definite-integral'] },
      content: { title: 'Definite integral of a polynomial', body: 'The value of $\\displaystyle\\int_{0}^{2} (3x^{2} + 1)\\,dx$ is',
        options: [{ label: 'A', content: '$8$', isCorrect: false }, { label: 'B', content: '$10$', isCorrect: true }, { label: 'C', content: '$12$', isCorrect: false }, { label: 'D', content: '$14$', isCorrect: false }],
        workedSolution: '$\\displaystyle\\int_0^2 (3x^2 + 1)\\,dx = \\big[x^3 + x\\big]_0^2 = (8 + 2) - 0 = 10$.' } },
    { bank: 'cbse-12-maths-sample', type: 'fill_blank',
      classification: { ...base(math, 'Integrals', 'Indefinite integrals'), difficulty: 2, marks: 1, estimatedSeconds: 60 },
      content: { title: 'Antiderivative of the exponential', body: '$\\displaystyle\\int e^{2x}\\,dx = \\_\\_\\_\\_ + C$ (write your answer using e^(2x) notation)',
        correctAnswer: { blanks: [{ accepted: ['e^(2x)/2', '(1/2)e^(2x)', '0.5e^(2x)', '1/2 e^(2x)'] }] },
        explanation: 'Differentiate your answer to check: $\\frac{d}{dx}\\left(\\tfrac{1}{2}e^{2x}\\right) = e^{2x}$.' } },
    { bank: 'cbse-12-maths-sample', type: 'mcq_multiple',
      classification: { ...base(math, 'Matrices'), difficulty: 3, marks: 2, estimatedSeconds: 120 },
      content: { title: 'Properties of matrix multiplication', body: 'For square matrices $A$, $B$ and $C$ of the same order, which of the following are **always** true?',
        options: [{ label: 'A', content: '$AB = BA$', isCorrect: false }, { label: 'B', content: '$(AB)C = A(BC)$', isCorrect: true }, { label: 'C', content: '$A(B + C) = AB + AC$', isCorrect: true }, { label: 'D', content: '$(AB)^{T} = A^{T}B^{T}$', isCorrect: false }],
        explanation: 'Matrix multiplication is associative and distributive but not commutative, and $(AB)^T = B^T A^T$.' } },
    { bank: 'sat-math-sample', type: 'mcq_single',
      classification: { ...base(sat, 'Linear equations in one variable'), difficulty: 1, marks: 1, estimatedSeconds: 60 },
      content: { title: 'Solve a linear equation', body: 'If $5x - 7 = 3x + 9$, what is the value of $x$?',
        options: [{ label: 'A', content: '$1$', isCorrect: false }, { label: 'B', content: '$4$', isCorrect: false }, { label: 'C', content: '$8$', isCorrect: true }, { label: 'D', content: '$16$', isCorrect: false }],
        workedSolution: 'Subtract $3x$ from both sides: $2x - 7 = 9$. Add 7: $2x = 16$, so $x = 8$.' } },
    { bank: 'sat-math-sample', type: 'numerical',
      classification: { ...base(sat, 'Percentages'), difficulty: 2, marks: 1, estimatedSeconds: 75 },
      content: { title: 'Successive percentage change', body: 'The price of a jacket is increased by $20\\%$ and the new price is then decreased by $20\\%$. The final price is what percent of the original price?',
        correctAnswer: { value: 96, tolerance: 0 },
        workedSolution: '$1.20 \\times 0.80 = 0.96$, so the final price is $96\\%$ of the original.' } },
  ]
}

async function main() {
  console.log('Seeding SkillLens…')
  const admin = await asSystem(async tx => {
    const a = await seedAdmin(tx)
    await seedCurriculum(tx, a.id)
    await seedPlans(tx)
    for (const ach of ACHIEVEMENTS) await tx.insert(s.achievements).values(ach).onConflictDoNothing()
    return a
  })
  const ids = await asSystem(async tx => ({
    ibPhysics: await seedTree(tx, SAMPLE_TREES.ibPhysics),
    cbseMaths: await seedTree(tx, SAMPLE_TREES.cbseMaths),
    satMath: await seedTree(tx, SAMPLE_TREES.satMath),
  }))
  const banks = await asSystem(async tx => {
    const want = [
      { slug: 'ib-dp-physics-sample', name: 'IB DP Physics — sample bank', tree: ids.ibPhysics, tier: 'free' as const },
      { slug: 'cbse-12-maths-sample', name: 'CBSE Class 12 Mathematics — sample bank', tree: ids.cbseMaths, tier: 'free' as const },
      { slug: 'sat-math-sample', name: 'SAT Math — sample bank', tree: ids.satMath, tier: 'free' as const },
    ]
    const out: Record<string, string> = {}
    for (const b of want) {
      let bank = await one(tx.select().from(s.questionBanks).where(and(sql`${s.questionBanks.institutionId} is null`, eq(s.questionBanks.slug, b.slug))))
      bank ??= await one(tx.insert(s.questionBanks).values({
        ownerType: 'global', name: b.name, slug: b.slug, qualificationId: b.tree.qualificationId, subjectId: b.tree.subjectId,
        accessTier: b.tier, status: 'active', createdBy: admin.id, description: 'Original sample questions written by SkillLens to demonstrate the platform.',
      }).returning())
      out[b.slug] = bank.id
    }
    return out
  })
  const actor: Actor = { id: admin.id, roles: ['super_admin'], memberships: [] }
  const existing = await asSystem(tx => tx.select({ n: sql<number>`count(*)::int` }).from(s.questions).where(sql`${s.questions.source} = ${SOURCE}`))
  if (existing[0].n === 0) {
    for (const q of sampleQuestions(ids)) {
      const { bank, ...rest } = q
      const created = await createQuestion(actor, { ...rest, bankId: banks[bank] })
      for (const to of ['in_review', 'approved', 'published'] as const) {
        await transitionQuestion(actor, created.question.id, to, to === 'published' ? 'Seeded sample' : undefined)
      }
    }
    console.log(`  published ${sampleQuestions(ids).length} original sample questions`)
  }
  console.log('Done.')
}

main().catch(e => { console.error(e); process.exitCode = 1 }).finally(() => pool.end())
