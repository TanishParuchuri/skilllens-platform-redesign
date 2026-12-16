import { eq, sql } from 'drizzle-orm'
import { describe, expect, it } from 'vitest'
import { asSystem, withContext } from '@/db'
import * as s from '@/db/schema'
import {
  createBank, createQuestion, getBank, getQuestionForEditor, listQuestions, saveQuestion, transitionQuestion,
} from '@/server/questions/service'
import { actorFor, makeAdmin, makeCurriculum, makeInstitution, mcq, publish, uniq, verifiedUser } from './helpers'

describe('question workflow and versioning', () => {
  it('moves through draft → in review → approved → published → archived and records history', async () => {
    const admin = await makeAdmin()
    const cur = await makeCurriculum(admin)
    const bank = await createBank(admin, { name: 'Bank', slug: uniq('b-'), subjectId: cur.subject.id })
    const { question } = await createQuestion(admin, mcq(bank.id, cur.subject.id, cur.topic.id))
    expect(question.status).toBe('draft')
    await expect(transitionQuestion(admin, question.id, 'published')).rejects.toMatchObject({ code: 'INVALID_STATE' })
    await publish(admin, question.id)
    await transitionQuestion(admin, question.id, 'archived')
    const ed = await getQuestionForEditor(admin, question.id)
    expect(ed.history.map(h => h.toStatus)).toEqual(['archived', 'published', 'approved', 'in_review', 'draft'])
    expect(ed.question.publishedVersionId).toBeNull()
  })

  it('never overwrites a published version: edits create a new version and the old one stays live', async () => {
    const admin = await makeAdmin()
    const cur = await makeCurriculum(admin)
    const bank = await createBank(admin, { name: 'Bank', slug: uniq('b-'), subjectId: cur.subject.id })
    const input = mcq(bank.id, cur.subject.id, cur.topic.id)
    const { question, version: v1 } = await createQuestion(admin, input)
    await publish(admin, question.id)
    const edited = await saveQuestion(admin, question.id, {
      classification: input.classification,
      content: { ...input.content, title: 'Edited title for version two', changeNote: 'Clarified wording' },
    })
    expect(edited.version.versionNo).toBe(2)
    expect(edited.question.status).toBe('draft')
    expect(edited.question.publishedVersionId).toBe(v1.id)
    const ed = await getQuestionForEditor(admin, question.id, 1)
    expect(ed.version.title).toBe(input.content.title)
    // The database itself refuses to change a stored version, even for trusted code.
    const err = await asSystem(tx => tx.update(s.questionVersions).set({ title: 'x' }).where(eq(s.questionVersions.id, v1.id))).catch(e => e)
    expect(String(err.cause ?? err)).toMatch(/immutable/)
  })

  it('validates answer definitions per type and requires a mark scheme before publishing manual types', async () => {
    const admin = await makeAdmin()
    const cur = await makeCurriculum(admin)
    const bank = await createBank(admin, { name: 'Bank', slug: uniq('b-'), subjectId: cur.subject.id })
    const bad = mcq(bank.id, cur.subject.id, cur.topic.id)
    bad.content.options = bad.content.options!.map(o => ({ ...o, isCorrect: false }))
    await expect(createQuestion(admin, bad)).rejects.toMatchObject({ code: 'VALIDATION' })
    const { question } = await createQuestion(admin, {
      bankId: bank.id, type: 'essay', classification: { subjectId: cur.subject.id },
      content: { title: 'Essay prompt', body: 'Discuss the role of limits in calculus.' },
    })
    await expect(transitionQuestion(admin, question.id, 'in_review')).rejects.toMatchObject({ code: 'VALIDATION' })
  })

  it('flags likely duplicates', async () => {
    const admin = await makeAdmin()
    const cur = await makeCurriculum(admin)
    const bank = await createBank(admin, { name: 'Bank', slug: uniq('b-'), subjectId: cur.subject.id })
    const q = mcq(bank.id, cur.subject.id, cur.topic.id, 'Evaluate the integral of 3x squared plus one from zero to two')
    await createQuestion(admin, q)
    const second = await createQuestion(admin, q)
    expect(second.duplicates.length).toBeGreaterThan(0)
  })

  it('requires a second reviewer for content staff who are not admins', async () => {
    const editor = await makeAdmin('content_reviewer')
    const cur = await makeCurriculum(await makeAdmin())
    const bank = await createBank(editor, { name: 'Bank', slug: uniq('b-'), subjectId: cur.subject.id })
    const { question } = await createQuestion(editor, mcq(bank.id, cur.subject.id, cur.topic.id))
    await transitionQuestion(editor, question.id, 'in_review')
    await expect(transitionQuestion(editor, question.id, 'approved')).rejects.toMatchObject({ code: 'FORBIDDEN' })
    await transitionQuestion(await makeAdmin('content_reviewer'), question.id, 'approved')
  })
})

describe('multi-tenancy', () => {
  async function twoSchools() {
    const admin = await makeAdmin()
    const cur = await makeCurriculum(admin)
    const [adminA, teacherA, studentA, adminB] = await Promise.all([verifiedUser('institution'), verifiedUser('teacher'), verifiedUser(), verifiedUser('institution')])
    const schoolA = await makeInstitution('School A', [{ userId: adminA.id, role: 'institution_admin' }, { userId: teacherA.id, role: 'teacher' }, { userId: studentA.id, role: 'student' }])
    const schoolB = await makeInstitution('School B', [{ userId: adminB.id, role: 'institution_admin' }])
    return {
      admin, cur, schoolA, schoolB,
      adminA: await actorFor(adminA.id), teacherA: await actorFor(teacherA.id), studentA: await actorFor(studentA.id), adminB: await actorFor(adminB.id),
    }
  }

  it('keeps a school’s private bank invisible to other schools, at the service and database level', async () => {
    const t = await twoSchools()
    const bank = await createBank(t.adminA, { name: 'A private', slug: uniq('a-'), institutionId: t.schoolA.id, subjectId: t.cur.subject.id })
    const { question } = await createQuestion(t.teacherA, mcq(bank.id, t.cur.subject.id, t.cur.topic.id, 'School A secret question about integrals'))

    await expect(getBank(t.adminB, bank.id)).rejects.toMatchObject({ code: 'NOT_FOUND' })
    await expect(getQuestionForEditor(t.adminB, question.id)).rejects.toMatchObject({ code: 'NOT_FOUND' })
    expect((await listQuestions(t.adminB, {})).rows.some(r => r.id === question.id)).toBe(false)
    expect((await listQuestions(t.teacherA, {})).rows.some(r => r.id === question.id)).toBe(true)

    // Even raw SQL in School B's context cannot see or touch School A's rows.
    const ctxB = { userId: t.adminB.id, institutionId: t.schoolB.id, institutionRole: 'institution_admin' as const }
    const seen = await withContext(ctxB, tx => tx.execute(sql`select count(*)::int as n from questions where id = ${question.id}`))
    expect(seen.rows[0].n).toBe(0)
    const versions = await withContext(ctxB, tx => tx.execute(sql`select count(*)::int as n from question_versions where question_id = ${question.id}`))
    expect(versions.rows[0].n).toBe(0)
    const upd = await withContext(ctxB, tx => tx.execute(sql`update questions set difficulty = 5 where id = ${question.id}`))
    expect(upd.rowCount).toBe(0)
    // Lying about the institution id does not help: the row's tenant must match the context.
    await expect(withContext(ctxB, tx => tx.insert(s.questionBanks).values({ ownerType: 'institution', institutionId: t.schoolA.id, name: 'x', slug: uniq('x-') })))
      .rejects.toThrow()
    // With no context at all, institution data is invisible (fail closed).
    const none = await withContext({}, tx => tx.execute(sql`select count(*)::int as n from questions where id = ${question.id}`))
    expect(none.rows[0].n).toBe(0)
  })

  it('stops teachers and schools from modifying global question banks', async () => {
    const t = await twoSchools()
    const globalBank = await createBank(t.admin, { name: 'Global', slug: uniq('g-'), subjectId: t.cur.subject.id })
    const { question } = await createQuestion(t.admin, mcq(globalBank.id, t.cur.subject.id, t.cur.topic.id))
    await expect(createQuestion(t.teacherA, mcq(globalBank.id, t.cur.subject.id, t.cur.topic.id))).rejects.toMatchObject({ code: 'FORBIDDEN' })
    await expect(saveQuestion(t.teacherA, question.id, { classification: {}, content: mcq('', '', '').content })).rejects.toMatchObject({ code: 'FORBIDDEN' })
    await expect(createBank(t.teacherA, { name: 'Sneaky', slug: uniq('s-') })).rejects.toMatchObject({ code: 'FORBIDDEN' })
    // Database level: a teacher context cannot update a global row.
    const ctx = { userId: t.teacherA.id, institutionId: t.schoolA.id, institutionRole: 'teacher' as const }
    const upd = await withContext(ctx, tx => tx.execute(sql`update questions set difficulty = 5 where id = ${question.id}`))
    expect(upd.rowCount).toBe(0)
  })

  it('lets only department heads or admins publish institution questions; students cannot edit', async () => {
    const t = await twoSchools()
    const bank = await createBank(t.adminA, { name: 'A bank', slug: uniq('a-'), institutionId: t.schoolA.id, subjectId: t.cur.subject.id })
    const { question } = await createQuestion(t.teacherA, mcq(bank.id, t.cur.subject.id, t.cur.topic.id))
    await transitionQuestion(t.teacherA, question.id, 'in_review')
    await expect(transitionQuestion(t.teacherA, question.id, 'approved')).rejects.toMatchObject({ code: 'FORBIDDEN' })
    await transitionQuestion(t.adminA, question.id, 'approved')
    await transitionQuestion(t.adminA, question.id, 'published')
    // Students cannot even see that the bank exists in the CMS.
    await expect(createQuestion(t.studentA, mcq(bank.id, t.cur.subject.id, t.cur.topic.id))).rejects.toMatchObject({ code: 'NOT_FOUND' })
  })
})
