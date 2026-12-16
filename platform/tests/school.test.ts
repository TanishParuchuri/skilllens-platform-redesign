import { eq, sql } from 'drizzle-orm'
import { describe, expect, it } from 'vitest'
import { asSystem, db, withContext } from '@/db'
import * as s from '@/db/schema'
import { verifyEmailByOtp } from '@/server/auth/service'
import { createInstitution } from '@/server/onboarding/organisations'
import { getAttempt, finishAttempt, submitAnswer } from '@/server/practice/service'
import { createBank, createQuestion } from '@/server/questions/service'
import {
  addQuestions, assignAssessment, createAssessment, getAssessment, getSubmission, listAssessments, listSubmissions,
  markResponseByTeacher, pickQuestions, releaseResults,
} from '@/server/school/assessments'
import { addToClass, createClass, getClass, listClasses, saveDepartment } from '@/server/school/classes'
import { acceptInvitation, directory, importStudents, inviteMember, revokeInvitation, setMemberActive, updateMember } from '@/server/school/people'
import { assessmentComparison, assessmentItemAnalysis, classReport, exportReport, schoolDashboard, studentReport } from '@/server/school/reports'
import { myAssessments, startAssessment, toggleFlag } from '@/server/school/student-assessments'
import { readMedia, uploadMedia } from '@/server/storage/media'
import { addToCollection, listCollections, saveCollection } from '@/server/school/collections'
import { actorFor, globalBankWithQuestions, makeAdmin, makeCurriculum, mcq, publish, registerUser, uniq } from './helpers'

async function verified(type: 'student' | 'teacher' | 'institution', email = `${uniq('p')}@example.com`) {
  const r = await registerUser(type, { email })
  await verifyEmailByOtp(r.user.id, r.verification.otp!)
  return r.user
}

/** A school created through the real sign-up path, with a teacher and a student who accepted invitations. */
async function school(name = 'Springfield High') {
  const adminUser = await verified('institution')
  const inst = await createInstitution(adminUser.id, { name, type: 'school', city: 'Pune', country: 'IN' })
  const admin = await actorFor(adminUser.id)
  const teacherEmail = `${uniq('t')}@example.com`
  const tInv = await inviteMember(admin, inst.id, { email: teacherEmail, fullName: 'Tara Teacher', role: 'teacher' })
  const teacherUser = await verified('teacher', teacherEmail)
  await acceptInvitation(tInv._token, teacherUser.id)
  const teacher = await actorFor(teacherUser.id)
  const cls = await createClass(teacher, inst.id, { name: `10-A ${uniq()}`, kind: 'class' })
  const studentEmail = `${uniq('s')}@example.com`
  const sInv = await inviteMember(admin, inst.id, { email: studentEmail, fullName: 'Sam Student', role: 'student', classIds: [cls.id], externalId: 'R-01' })
  const studentUser = await verified('student', studentEmail)
  await acceptInvitation(sInv._token, studentUser.id)
  return { inst, admin, teacher, cls, student: await actorFor(studentUser.id), studentUser, adminUser }
}

describe('school registration and invitations', () => {
  it('creates an isolated institution with its creator as administrator', async () => {
    const t = await school()
    expect(t.admin.memberships).toEqual([expect.objectContaining({ institutionId: t.inst.id, role: 'institution_admin', status: 'active' })])
    await expect(createInstitution(t.adminUser.id, { name: 'Second', type: 'school', city: 'Mumbai', country: 'IN' })).rejects.toMatchObject({ code: 'CONFLICT' })
  })

  it('lets teachers join only with the invited, verified email and the right account type', async () => {
    const t = await school()
    const email = `${uniq('t2')}@example.com`
    const inv = await inviteMember(t.admin, t.inst.id, { email, role: 'teacher' })
    const stranger = await verified('teacher')
    await expect(acceptInvitation(inv._token, stranger.id)).rejects.toMatchObject({ code: 'FORBIDDEN' })
    const wrongType = await verified('student', `${uniq('x')}@example.com`)
    const inv2 = await inviteMember(t.admin, t.inst.id, { email: wrongType.email, role: 'teacher' })
    await expect(acceptInvitation(inv2._token, wrongType.id)).rejects.toMatchObject({ code: 'FORBIDDEN' })
    await revokeInvitation(t.admin, t.inst.id, inv.invitationId)
    const real = await verified('teacher', email)
    await expect(acceptInvitation(inv._token, real.id)).rejects.toMatchObject({ code: 'INVALID_STATE' })
    // Invitation emails never store the token.
    const [mail] = await db.select().from(s.emailOutbox).where(eq(s.emailOutbox.toEmail, email))
    expect(mail.htmlBody).not.toContain(inv._token)
  })

  it('applies teacher permissions: defaults, revocation and grants by the administrator', async () => {
    const t = await school()
    await expect(inviteMember(t.teacher, t.inst.id, { email: `${uniq()}@example.com`, role: 'student' })).rejects.toMatchObject({ code: 'FORBIDDEN' })
    const [m] = await asSystem(tx => tx.select().from(s.institutionMemberships).where(eq(s.institutionMemberships.userId, t.teacher.id)))
    await updateMember(t.admin, t.inst.id, m.id, { permissions: ['manage_students', 'view_reports'] })
    const teacher = await actorFor(t.teacher.id)
    await inviteMember(teacher, t.inst.id, { email: `${uniq()}@example.com`, role: 'student' })
    await expect(createAssessment(teacher, t.inst.id, { title: 'Not allowed any more' })).rejects.toMatchObject({ code: 'FORBIDDEN' })
    await expect(updateMember(teacher, t.inst.id, m.id, { permissions: null })).rejects.toMatchObject({ code: 'FORBIDDEN' })
  })
})

describe('student management', () => {
  it('imports a roster: validates every row first, then invites all-or-nothing', async () => {
    const t = await school()
    const dep = await saveDepartment(t.admin, t.inst.id, { name: 'Science' })
    const [year] = await asSystem(tx => tx.insert(s.academicYears).values({ label: uniq('Y'), startsOn: '2026-04-01', endsOn: '2027-03-31' }).returning())
    const rows = [
      { full_name: 'Asha Rao', email: `${uniq('a')}@example.com`, roll_number: '11', class: t.cls.name, department: 'Science', academic_year: year.label },
      { full_name: 'Bad Row', email: 'not-an-email', roll_number: '', class: 'Nope', department: '', academic_year: '' },
    ]
    const dry = await importStudents(t.admin, t.inst.id, rows, true)
    expect(dry.committed).toBe(false)
    expect(dry.results[1].errors).toEqual(expect.arrayContaining(['Invalid email.', 'Class "Nope" doesn\'t exist yet. Create it first.']))
    const before = await asSystem(tx => tx.select().from(s.institutionInvitations).where(eq(s.institutionInvitations.institutionId, t.inst.id)))
    const ok = await importStudents(t.admin, t.inst.id, [rows[0]], true)
    expect(ok).toMatchObject({ committed: true, invited: 1 })
    const after = await asSystem(tx => tx.select().from(s.institutionInvitations).where(eq(s.institutionInvitations.institutionId, t.inst.id)))
    expect(after.length).toBe(before.length + 1)
    const st = await verified('student', rows[0].email)
    await acceptInvitation(ok._tokens![0].token, st.id)
    const [m] = await asSystem(tx => tx.select().from(s.institutionMemberships).where(eq(s.institutionMemberships.userId, st.id)))
    expect(m).toMatchObject({ departmentId: dep.id, academicYearId: year.id, externalId: '11', role: 'student' })
    expect((await getClass(t.admin, t.inst.id, t.cls.id)).students.map(x => x.userId)).toContain(st.id)
  })

  it('shows registration status and lets admins deactivate and reactivate students', async () => {
    const t = await school()
    await inviteMember(t.admin, t.inst.id, { email: `${uniq('pending')}@example.com`, role: 'student' })
    const rows = await directory(t.admin, t.inst.id, 'students')
    expect(rows.some(r => r.kind === 'invitation' && r.status === 'invited')).toBe(true)
    const me = rows.find(r => r.userId === t.student.id)!
    expect(me).toMatchObject({ status: 'active', emailVerified: true, externalId: 'R-01' })
    await setMemberActive(t.admin, t.inst.id, me.id, false)
    expect((await myAssessments(await actorFor(t.student.id)))).toEqual([])
    expect((await directory(t.admin, t.inst.id, 'students', { status: 'deactivated' })).map(r => r.userId)).toContain(t.student.id)
    await setMemberActive(t.admin, t.inst.id, me.id, true)
  })

  it('limits teachers to students in their own classes', async () => {
    const t = await school()
    const otherInv = await inviteMember(t.admin, t.inst.id, { email: `${uniq('o')}@example.com`, role: 'student' })
    const other = await verified('student', (await asSystem(tx => tx.select().from(s.institutionInvitations).where(eq(s.institutionInvitations.id, otherInv.invitationId))))[0].email)
    await acceptInvitation(otherInv._token, other.id)
    const seen = (await directory(t.teacher, t.inst.id, 'students')).map(r => r.userId)
    expect(seen).toContain(t.student.id)
    expect(seen).not.toContain(other.id)
    await expect(studentReport(t.teacher, t.inst.id, other.id)).rejects.toMatchObject({ code: 'FORBIDDEN' })
  })
})

async function assessmentSetup() {
  const t = await school()
  const sysAdmin = await makeAdmin()
  const cur = await makeCurriculum(sysAdmin)
  const { ids: globalIds } = await globalBankWithQuestions(sysAdmin, cur, 1)
  const bank = await createBank(t.teacher, { name: 'Our bank', slug: uniq('our-'), institutionId: t.inst.id, subjectId: cur.subject.id })
  const { question: mine } = await createQuestion(t.teacher, mcq(bank.id, cur.subject.id, cur.topic.id, 'School question: what is two plus two?'))
  await publish(t.admin, mine.id)
  const { question: essay } = await createQuestion(t.teacher, {
    bankId: bank.id, type: 'essay', classification: { subjectId: cur.subject.id, topicId: cur.topic.id, marks: 4 },
    content: { title: 'Explain integration', body: 'Explain what a definite integral represents.', markScheme: '2 marks: area under curve; 2 marks: limit of sums.' },
  })
  await publish(t.admin, essay.id)
  return { ...t, cur, globalIds, mine, essay }
}

describe('assessments', () => {
  it('builds from global, institution and own questions, then assigns to a class', async () => {
    const t = await assessmentSetup()
    const a = await createAssessment(t.teacher, t.inst.id, { title: 'Unit test 1', subjectId: t.cur.subject.id, durationMinutes: 30, resultVisibility: 'manual', negativeMark: 0.25 })
    expect((await pickQuestions(t.teacher, t.inst.id, { source: 'global', subjectId: t.cur.subject.id })).rows.map(r => r.id)).toContain(t.globalIds[0])
    expect((await pickQuestions(t.teacher, t.inst.id, { source: 'mine' })).rows.map(r => r.id)).toEqual(expect.arrayContaining([t.mine.id, t.essay.id]))
    await addQuestions(t.teacher, t.inst.id, a.id, [t.globalIds[0], t.mine.id, t.essay.id])
    await expect(assignAssessment(t.teacher, t.inst.id, a.id, { classIds: [t.cls.id], opensAt: new Date(Date.now() + 3600_000), dueAt: new Date(Date.now() - 1000) }))
      .rejects.toMatchObject({ code: 'VALIDATION' })
    await assignAssessment(t.teacher, t.inst.id, a.id, { classIds: [t.cls.id], opensAt: new Date(Date.now() - 60_000), dueAt: new Date(Date.now() + 3600_000) })
    const detail = await getAssessment(t.teacher, t.inst.id, a.id)
    expect(detail.questions).toHaveLength(3)
    expect(detail.assignments[0].className).toBe(t.cls.name)
    expect((await listAssessments(t.teacher, t.inst.id))[0]).toMatchObject({ id: a.id, phase: 'live', totalMarks: 6 })
  })

  it('runs the full exam: hidden answers, flags, autosave, negative marking, teacher marking and manual release', async () => {
    const t = await assessmentSetup()
    const a = await createAssessment(t.teacher, t.inst.id, { title: 'Release test', durationMinutes: 20, resultVisibility: 'manual', negativeMark: 0.25 })
    await addQuestions(t.teacher, t.inst.id, a.id, [t.mine.id, t.essay.id, t.globalIds[0]])
    await assignAssessment(t.teacher, t.inst.id, a.id, { classIds: [t.cls.id], opensAt: new Date(Date.now() - 60_000), dueAt: new Date(Date.now() + 3600_000) })
    const st = t.student
    const [listed] = await myAssessments(st)
    expect(listed).toMatchObject({ title: 'Release test', state: 'open', questionCount: 3 })
    const attempt = await startAssessment(st, listed.assignmentId)
    expect((await startAssessment(st, listed.assignmentId)).id).toBe(attempt.id) // resume, not a second attempt
    const state = await getAttempt(st, attempt.id)
    expect(JSON.stringify(state)).not.toMatch(/isCorrect|markScheme|area under curve/)
    const byTitle = (x: string) => state.questions.find(q => q.view.title.includes(x))!
    const mcqQ = byTitle('School question')
    const wrong = mcqQ.view.options.find(o => o.content === '3')!.id
    expect(await submitAnswer(st, attempt.id, mcqQ.questionId, { optionId: wrong })).toEqual({ saved: true })
    expect(await toggleFlag(st, attempt.id, mcqQ.questionId)).toEqual({ flagged: true })
    await submitAnswer(st, attempt.id, byTitle('Explain').questionId, { text: 'It is the area under the curve, the limit of Riemann sums.' })
    const g = state.questions.find(q => q.questionId === t.globalIds[0])!
    await submitAnswer(st, attempt.id, g.questionId, { optionId: g.view.options.find(o => o.content === '4')!.id })
    // Clearing an answer removes it.
    await submitAnswer(st, attempt.id, g.questionId, {})
    await submitAnswer(st, attempt.id, g.questionId, { optionId: g.view.options.find(o => o.content === '4')!.id })
    await finishAttempt(st, attempt.id)
    const closed = await getAttempt(st, attempt.id)
    expect(closed.attempt.status).toBe('submitted') // essay still to mark
    expect(closed.attempt.score).toBeNull()
    expect(closed.questions.every(q => q.solution === null)).toBe(true)
    expect((await myAssessments(st))[0].state).toBe('submitted')

    const subs = await listSubmissions(t.teacher, t.inst.id, a.id)
    expect(subs.rows[0]).toMatchObject({ userId: st.id, status: 'submitted', pendingMarks: 1 })
    const sub = await getSubmission(t.teacher, t.inst.id, attempt.id)
    expect(sub.items.find(i => i.type === 'mcq_single' && i.title.includes('School'))!.response!.score).toBe(-0.25)
    await expect(markResponseByTeacher(t.teacher, t.inst.id, attempt.id, t.essay.id, { score: 9, feedback: '' })).rejects.toMatchObject({ code: 'VALIDATION' })
    expect(await markResponseByTeacher(t.teacher, t.inst.id, attempt.id, t.essay.id, { score: 3, feedback: 'Good, mention the limit.' })).toEqual({ score: 3.75, pending: 0 })
    expect((await getAttempt(st, attempt.id)).attempt.score).toBeNull() // still not released
    await releaseResults(t.teacher, t.inst.id, a.id)
    const released = await getAttempt(st, attempt.id)
    expect(released.attempt).toMatchObject({ status: 'graded', score: 3.75 })
    expect(released.questions.find(q => q.questionId === t.essay.id)!.response).toMatchObject({ score: 3, feedback: 'Good, mention the limit.' })
    expect((await myAssessments(st))[0]).toMatchObject({ state: 'results', score: 3.75 })
  })

  it('enforces windows and attempt limits on the server', async () => {
    const t = await assessmentSetup()
    const a = await createAssessment(t.teacher, t.inst.id, { title: 'Window', attemptsAllowed: 1, resultVisibility: 'after_submission' })
    await addQuestions(t.teacher, t.inst.id, a.id, [t.mine.id])
    await assignAssessment(t.teacher, t.inst.id, a.id, { classIds: [t.cls.id], opensAt: new Date(Date.now() + 3600_000), dueAt: new Date(Date.now() + 7200_000) })
    const [up] = await myAssessments(t.student)
    expect(up.state).toBe('upcoming')
    await expect(startAssessment(t.student, up.assignmentId)).rejects.toMatchObject({ code: 'INVALID_STATE' })
    await asSystem(tx => tx.update(s.assessmentAssignments).set({ opensAt: new Date(Date.now() - 1000) }).where(eq(s.assessmentAssignments.id, up.assignmentId)))
    const at = await startAssessment(t.student, up.assignmentId)
    await finishAttempt(t.student, at.id)
    await expect(startAssessment(t.student, up.assignmentId)).rejects.toMatchObject({ code: 'INVALID_STATE' })
    expect((await getAttempt(t.student, at.id)).attempt.status).toBe('graded') // after_submission: visible
    // Questions are locked once students have started.
    await expect(addQuestions(t.teacher, t.inst.id, a.id, [t.essay.id])).rejects.toMatchObject({ code: 'INVALID_STATE' })
  })
})

describe('reports', () => {
  it('reports real figures for the institution, class, student and assessments, and exports CSV', async () => {
    const t = await assessmentSetup()
    const a = await createAssessment(t.teacher, t.inst.id, { title: 'Reported test', resultVisibility: 'immediate' })
    await addQuestions(t.teacher, t.inst.id, a.id, [t.mine.id])
    await assignAssessment(t.teacher, t.inst.id, a.id, { classIds: [t.cls.id], opensAt: new Date(Date.now() - 60_000), dueAt: new Date(Date.now() + 3600_000) })
    const [x] = await myAssessments(t.student)
    const at = await startAssessment(t.student, x.assignmentId)
    const st = await getAttempt(t.student, at.id)
    await submitAnswer(t.student, at.id, st.questions[0].questionId, { optionId: st.questions[0].view.options.find(o => o.content === '4')!.id })
    await finishAttempt(t.student, at.id)

    const d = await schoolDashboard(t.admin, t.inst.id)
    expect(d).toMatchObject({ students: 1, teachers: 2, live: 1, averagePercent: 100, scope: 'institution' })
    const cmp = await assessmentComparison(t.admin, t.inst.id)
    expect(cmp.find(c => c.id === a.id)).toMatchObject({ assigned: 1, submitted: 1, participation: 100, averagePercent: 100 })
    expect((await assessmentItemAnalysis(t.teacher, t.inst.id, a.id))[0]).toMatchObject({ answered: 1, correct: 1, facility: 100 })
    const cr = await classReport(t.teacher, t.inst.id, t.cls.id)
    expect(cr.students[0]).toMatchObject({ userId: t.student.id, completed: 1, averagePercent: 100 })
    expect((await studentReport(t.admin, t.inst.id, t.student.id)).attempts[0].percent).toBe(100)
    const csv = await exportReport(t.teacher, t.inst.id, 'class', t.cls.id)
    expect(csv).toContain(t.studentUser.email)
    expect(csv.split('\n')[0]).toContain('Reported test')
  })
})

describe('tenant isolation between schools', () => {
  it('never lets School B see School A’s students, classes, assessments, submissions or invitations', async () => {
    const A = await assessmentSetup()
    const B = await school('Shelbyville High')
    const a = await createAssessment(A.teacher, A.inst.id, { title: 'A only' })
    await addQuestions(A.teacher, A.inst.id, a.id, [A.mine.id])
    await assignAssessment(A.teacher, A.inst.id, a.id, { classIds: [A.cls.id], opensAt: new Date(Date.now() - 1000), dueAt: new Date(Date.now() + 3600_000) })
    const [asg] = await myAssessments(A.student)
    const attempt = await startAssessment(A.student, asg.assignmentId)

    // Service level: using A's ids with B's institution, or A's institution with B's staff.
    await expect(getAssessment(B.admin, A.inst.id, a.id)).rejects.toMatchObject({ code: 'FORBIDDEN' })
    await expect(getAssessment(B.admin, B.inst.id, a.id)).rejects.toMatchObject({ code: 'NOT_FOUND' })
    await expect(getSubmission(B.admin, B.inst.id, attempt.id)).rejects.toMatchObject({ code: 'NOT_FOUND' })
    await expect(directory(B.admin, A.inst.id, 'students')).rejects.toMatchObject({ code: 'FORBIDDEN' })
    await expect(getClass(B.admin, B.inst.id, A.cls.id)).rejects.toMatchObject({ code: 'NOT_FOUND' })
    await expect(addToClass(B.admin, B.inst.id, B.cls.id, [A.student.id], 'student')).rejects.toMatchObject({ code: 'VALIDATION' })
    await expect(addQuestions(B.teacher, B.inst.id, (await createAssessment(B.teacher, B.inst.id, { title: 'B test' })).id, [A.mine.id])).rejects.toMatchObject({ code: 'VALIDATION' })
    expect((await listClasses(B.admin, B.inst.id)).some(c => c.id === A.cls.id)).toBe(false)
    expect((await pickQuestions(B.teacher, B.inst.id, { source: 'institution' })).rows).toHaveLength(0)
    // A student of School B can't start School A's assignment.
    await expect(startAssessment(B.student, asg.assignmentId)).rejects.toMatchObject({ code: 'NOT_FOUND' })

    // Database level: B's context sees nothing of A.
    const ctxB = { userId: B.admin.id, institutionId: B.inst.id, institutionRole: 'institution_admin' as const }
    for (const [table, col] of [['assessments', 'id'], ['assessment_attempts', 'id'], ['institution_invitations', 'institution_id'], ['class_groups', 'id'], ['student_responses', 'attempt_id']] as const) {
      const val = table === 'assessments' ? a.id : table === 'assessment_attempts' || table === 'student_responses' ? attempt.id : table === 'class_groups' ? A.cls.id : A.inst.id
      const r = await withContext(ctxB, tx => tx.execute(sql`select count(*)::int as n from ${sql.identifier(table)} where ${sql.identifier(col)} = ${val}`))
      expect([table, r.rows[0].n]).toEqual([table, 0])
    }
    const memberships = await withContext(ctxB, tx => tx.execute(sql`select count(*)::int as n from institution_memberships where institution_id = ${A.inst.id}`))
    expect(memberships.rows[0].n).toBe(0)
  })
})

describe('media', () => {
  it('stores school files privately: members can read them, other schools cannot', async () => {
    const A = await school()
    const B = await school('Other School')
    const png = new File([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3])], 'diagram.png', { type: 'image/png' })
    const up = await uploadMedia(A.teacher, A.inst.id, png)
    expect(up).toMatchObject({ kind: 'image', mimeType: 'image/png' })
    expect((await readMedia(A.student.id, up.id))?.body.length).toBe(11)
    expect(await readMedia(B.admin.id, up.id)).toBeNull()
    await expect(uploadMedia(A.student, A.inst.id, png)).rejects.toMatchObject({ code: 'FORBIDDEN' })
    const fake = new File(['<script>alert(1)</script>'], 'x.png', { type: 'image/png' })
    await expect(uploadMedia(A.teacher, A.inst.id, fake)).rejects.toMatchObject({ code: 'VALIDATION' })
  })
})

describe('question collections', () => {
  it('keeps private collections to their owner and shares institution collections with staff', async () => {
    const t = await assessmentSetup()
    const [t2u] = await Promise.all([verified('teacher', `${uniq('t3')}@example.com`)])
    const inv = await inviteMember(t.admin, t.inst.id, { email: t2u.email, role: 'teacher' })
    await acceptInvitation(inv._token, t2u.id)
    const colleague = await actorFor(t2u.id)
    const priv = await saveCollection(t.teacher, t.inst.id, { name: 'My private set' })
    const shared = await saveCollection(t.teacher, t.inst.id, { name: 'Department set', visibility: 'institution' })
    await addToCollection(t.teacher, t.inst.id, shared.id, [t.mine.id, t.globalIds[0]])
    const seen = (await listCollections(colleague, t.inst.id)).map(c => c.id)
    expect(seen).toContain(shared.id)
    expect(seen).not.toContain(priv.id)
    await expect(addToCollection(colleague, t.inst.id, shared.id, [t.essay.id])).rejects.toMatchObject({ code: 'FORBIDDEN' })
    // A colleague can build an assessment straight from the shared collection.
    const picked = await pickQuestions(colleague, t.inst.id, { source: 'collection', collectionId: shared.id })
    expect(picked.rows.map(r => r.id).sort()).toEqual([t.mine.id, t.globalIds[0]].sort())
  })
})
