import { eq } from 'drizzle-orm'
import { describe, expect, it } from 'vitest'
import { db, withContext } from '@/db'
import * as s from '@/db/schema'
import { createBank, createQuestion } from '@/server/questions/service'
import {
  finishAttempt, getAttempt, practiceCatalogue, startPractice, studentAnalytics, submitAnswer, toggleBookmark,
} from '@/server/practice/service'
import { actorFor, globalBankWithQuestions, makeAdmin, makeCurriculum, makeInstitution, mcq, publish, uniq, verifiedUser } from './helpers'

async function setup(count = 3) {
  const admin = await makeAdmin()
  const cur = await makeCurriculum(admin)
  const { bank, ids } = await globalBankWithQuestions(admin, cur, count)
  const student = await actorFor((await verifiedUser()).id)
  return { admin, cur, bank, ids, student }
}

const correctOption = async (attemptQuestion: { questionId: string; view: { options: { id: string; content: string }[] } }) =>
  attemptQuestion.view.options.find(o => o.content === '4')!.id

describe('student practice', () => {
  it('serves only published questions and never leaks answers before submission', async () => {
    const { admin, cur, bank, student } = await setup(2)
    const { question: draft } = await createQuestion(admin, mcq(bank.id, cur.subject.id, cur.topic.id, `Draft only ${uniq()} not yet published`))
    const attempt = await startPractice(student, { subjectId: cur.subject.id, count: 10 })
    const state = await getAttempt(student, attempt.id)
    expect(state.questions).toHaveLength(2)
    expect(state.questions.some(q => q.questionId === draft.id)).toBe(false)
    const json = JSON.stringify(state)
    expect(json).not.toContain('isCorrect')
    expect(json).not.toContain('Two plus two is four')
    expect(state.questions.every(q => q.solution === null)).toBe(true)
  })

  it('marks on the server, stores the response, then reveals the solution', async () => {
    const { cur, student } = await setup(1)
    const attempt = await startPractice(student, { subjectId: cur.subject.id, count: 1 })
    const [q] = (await getAttempt(student, attempt.id)).questions
    const wrong = q.view.options.find(o => o.content === '3')!.id
    const res = await submitAnswer(student, attempt.id, q.questionId, { optionId: wrong }, 4000)
    expect(res).toMatchObject({ result: { isCorrect: false, score: 0 } })
    expect((res as { solution: { explanation: string } }).solution.explanation).toBe('Two plus two is four.')
    await expect(submitAnswer(student, attempt.id, q.questionId, { optionId: await correctOption(q) })).rejects.toMatchObject({ code: 'INVALID_STATE' })
    const stored = await withContext({ userId: student.id }, tx => tx.select().from(s.studentResponses).where(eq(s.studentResponses.attemptId, attempt.id)))
    expect(stored).toHaveLength(1)
    expect(stored[0]).toMatchObject({ isCorrect: false, markingStatus: 'auto_marked', timeSpentMs: 4000 })
    await expect(submitAnswer(student, attempt.id, q.questionId, {})).rejects.toMatchObject({ code: 'VALIDATION' })
  })

  it('awards XP once per question and keeps a daily streak', async () => {
    const { cur, student } = await setup(1)
    for (let round = 0; round < 2; round++) {
      const attempt = await startPractice(student, { subjectId: cur.subject.id, count: 1 })
      const [q] = (await getAttempt(student, attempt.id)).questions
      const res = await submitAnswer(student, attempt.id, q.questionId, { optionId: await correctOption(q) }) as { xpGained: number; streak: number }
      expect(res.xpGained).toBe(round === 0 ? 7 : 0)
      expect(res.streak).toBe(1)
    }
    const stats = await studentAnalytics(student)
    expect(stats.totals).toMatchObject({ attempted: 2, correct: 2 })
    expect(stats.streak?.currentStreak).toBe(1)
    expect(stats.xp?.totalXp).toBe(17) // 7 for the question + 10 for the "First steps" achievement
    expect(stats.achievements.map(a => a.name)).toContain('First steps')
  })

  it('hides results in test mode until the attempt is submitted', async () => {
    const { cur, student } = await setup(2)
    const attempt = await startPractice(student, { subjectId: cur.subject.id, count: 2, mode: 'test', timeLimitMinutes: 10 })
    const state = await getAttempt(student, attempt.id)
    const res = await submitAnswer(student, attempt.id, state.questions[0].questionId, { optionId: await correctOption(state.questions[0]) })
    expect(res).toEqual({ saved: true })
    const mid = await getAttempt(student, attempt.id)
    expect(mid.questions[0].response).toEqual({ value: expect.any(Object), saved: true })
    expect(mid.questions[0].solution).toBeNull()
    await finishAttempt(student, attempt.id)
    const done = await getAttempt(student, attempt.id)
    expect(done.attempt.status).toBe('graded')
    expect(done.attempt.score).toBe(1)
    expect(done.questions[0].solution).not.toBeNull()
  })

  it('enforces plan entitlements on the server: free students do not get Pro-tier questions', async () => {
    const admin = await makeAdmin()
    const cur = await makeCurriculum(admin)
    await globalBankWithQuestions(admin, cur, 2, 'pro')
    const student = await actorFor((await verifiedUser()).id)
    await expect(startPractice(student, { subjectId: cur.subject.id })).rejects.toMatchObject({ code: 'NOT_FOUND' })
    expect((await practiceCatalogue(student, cur.subject.id)).total).toBe(0)
  })

  it('shows institution questions only to that institution’s students', async () => {
    const admin = await makeAdmin()
    const cur = await makeCurriculum(admin)
    const [instAdmin, insider, outsider] = await Promise.all([verifiedUser('institution'), verifiedUser(), verifiedUser()])
    const school = await makeInstitution('School', [{ userId: instAdmin.id, role: 'institution_admin' }, { userId: insider.id, role: 'student' }])
    const schoolAdmin = await actorFor(instAdmin.id)
    const bank = await createBank(schoolAdmin, { name: 'Private', slug: uniq('p-'), institutionId: school.id, subjectId: cur.subject.id })
    const { question } = await createQuestion(schoolAdmin, mcq(bank.id, cur.subject.id, cur.topic.id))
    await publish(schoolAdmin, question.id)
    const a = await startPractice(await actorFor(insider.id), { subjectId: cur.subject.id })
    expect((await getAttempt(await actorFor(insider.id), a.id)).questions[0].questionId).toBe(question.id)
    await expect(startPractice(await actorFor(outsider.id), { subjectId: cur.subject.id })).rejects.toMatchObject({ code: 'NOT_FOUND' })
  })

  it('lets students bookmark questions they were served and practise from bookmarks', async () => {
    const { cur, student, ids } = await setup(3)
    const a = await startPractice(student, { subjectId: cur.subject.id, count: 3 })
    const [q] = (await getAttempt(student, a.id)).questions
    expect(await toggleBookmark(student, q.questionId, 'bookmark')).toEqual({ on: true })
    const b = await startPractice(student, { subjectId: cur.subject.id, source: 'bookmarked' })
    const st = await getAttempt(student, b.id)
    expect(st.questions.map(x => x.questionId)).toEqual([q.questionId])
    const other = await actorFor((await verifiedUser()).id)
    await expect(toggleBookmark(other, ids[0], 'bookmark')).rejects.toMatchObject({ code: 'NOT_FOUND' })
    const others = await db.select().from(s.studentBookmarks).where(eq(s.studentBookmarks.userId, other.id))
    expect(others).toHaveLength(0)
  })

  it('keeps one student’s attempts invisible to another', async () => {
    const { cur, student } = await setup(1)
    const attempt = await startPractice(student, { subjectId: cur.subject.id })
    const other = await actorFor((await verifiedUser()).id)
    await expect(getAttempt(other, attempt.id)).rejects.toMatchObject({ code: 'NOT_FOUND' })
  })
})
