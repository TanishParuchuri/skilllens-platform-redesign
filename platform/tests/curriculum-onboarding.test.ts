import { eq } from 'drizzle-orm'
import { describe, expect, it } from 'vitest'
import { db } from '@/db'
import * as s from '@/db/schema'
import { resolveBoardRequest, listBoardRequests } from '@/server/admin/board-requests'
import { activeBoards, boardCatalogue, createNode, setNodeStatus } from '@/server/curriculum/service'
import {
  chooseBoard, completeOnboarding, requestBoard, saveAcademicProfile, savePreferences,
} from '@/server/onboarding/service'
import { actorFor, makeAdmin, makeCurriculum, uniq, verifiedUser } from './helpers'

describe('dynamic curriculum', () => {
  it('lets an admin build a full hierarchy that students then see, with no code changes', async () => {
    const admin = await makeAdmin()
    const cur = await makeCurriculum(admin)
    const sub = await createNode(admin, 'subtopic', cur.topic.id, { name: 'Definite integrals' })
    await createNode(admin, 'objective', cur.topic.id, { statement: 'Evaluate definite integrals of polynomials.' })
    expect(sub.topicId).toBe(cur.topic.id)
    expect((await activeBoards()).some(b => b.id === cur.board.id)).toBe(true)
    const cat = await boardCatalogue(cur.board.id)
    expect(cat[0].subjects[0].name).toBe('Mathematics')
    expect(cat[0].sessions[0].name).toBe('March 2027')
  })

  it('validates exam-specific scoring config and rejects duplicate codes', async () => {
    const admin = await makeAdmin()
    const cur = await makeCurriculum(admin)
    await expect(createNode(admin, 'qualification', cur.board.id, { code: 'q1', name: 'Again', scoringSystem: 'percentage' }))
      .rejects.toMatchObject({ code: 'CONFLICT' })
    await expect(createNode(admin, 'qualification', cur.board.id, { code: 'Q2', name: 'Bad', scoringSystem: 'percentage', scoringConfig: '{not json' }))
      .rejects.toMatchObject({ code: 'VALIDATION' })
    const sat = await createNode(admin, 'qualification', cur.board.id, { code: 'SATX', name: 'SAT-like', scoringSystem: 'scaled_score', scoringConfig: '{"min":400,"max":1600}' })
    expect(sat.scoringConfig).toEqual({ min: 400, max: 1600 })
  })

  it('archives instead of deleting, hiding the board from students', async () => {
    const admin = await makeAdmin()
    const cur = await makeCurriculum(admin)
    await setNodeStatus(admin, 'board', cur.board.id, 'archived')
    expect((await activeBoards()).some(b => b.id === cur.board.id)).toBe(false)
    await expect(createNode(admin, 'qualification', cur.board.id, { code: 'Z', name: 'Z', scoringSystem: 'custom' })).rejects.toMatchObject({ code: 'INVALID_STATE' })
    await setNodeStatus(admin, 'board', cur.board.id, 'active')
    expect((await activeBoards()).some(b => b.id === cur.board.id)).toBe(true)
  })

  it('refuses curriculum changes from non-admins', async () => {
    const student = await actorFor((await verifiedUser()).id)
    await expect(createNode(student, 'board', null, { code: uniq('X'), name: 'Hack', category: 'other' })).rejects.toMatchObject({ code: 'FORBIDDEN' })
  })
})

describe('student onboarding', () => {
  it('saves board, academic profile and preferences, validating every id against the board', async () => {
    const admin = await makeAdmin()
    const cur = await makeCurriculum(admin)
    const other = await makeCurriculum(admin)
    const student = await verifiedUser()
    await chooseBoard(student.id, cur.board.id)
    await expect(saveAcademicProfile(student.id, { qualificationId: other.qualification.id, subjects: [{ subjectId: other.subject.id }] }))
      .rejects.toMatchObject({ code: 'VALIDATION' })
    await expect(saveAcademicProfile(student.id, { qualificationId: cur.qualification.id, subjects: [{ subjectId: other.subject.id }] }))
      .rejects.toMatchObject({ code: 'VALIDATION' })
    await saveAcademicProfile(student.id, {
      qualificationId: cur.qualification.id, academicLevelId: cur.level.id, examinationSessionId: cur.session.id,
      expectedExamDate: '2027-03-01', subjects: [{ subjectId: cur.subject.id, targetGrade: '95' }],
    })
    await savePreferences(student.id, {
      preparationLevel: 'some_preparation', weeklyStudyHours: 10, preferredStudyDays: [1, 3, 5],
      sessionLengthMinutes: 45, preferredTime: 'evening', subjectConfidence: [{ subjectId: cur.subject.id, confidence: 2, needsImprovement: true }],
    })
    await completeOnboarding(student.id)
    const [p] = await db.select().from(s.userProfiles).where(eq(s.userProfiles.userId, student.id))
    expect(p.onboardingCompletedAt).toBeInstanceOf(Date)
    const [sub] = await db.select().from(s.studentSubjectProfiles).where(eq(s.studentSubjectProfiles.userId, student.id))
    expect(sub).toMatchObject({ confidence: 2, needsImprovement: true, targetGrade: '95' })
  })

  it('stores "my board is not listed" requests and shows them to administrators', async () => {
    const admin = await makeAdmin()
    const student = await verifiedUser()
    const req = await requestBoard(student.id, { boardName: 'Goa Board', country: 'India', qualification: 'HSSC', gradeOrClass: 'Class 12' })
    const pending = await listBoardRequests(admin, 'pending')
    expect(pending.some(r => r.req.id === req.id)).toBe(true)
    const [note] = await db.select().from(s.notifications).where(eq(s.notifications.userId, admin.id))
    expect(note.title).toContain('Goa Board')
    await expect(listBoardRequests(await actorFor(student.id))).rejects.toMatchObject({ code: 'FORBIDDEN' })

    const resolved = await resolveBoardRequest(admin, req.id, { action: 'create', board: { code: uniq('GBSHSE'), name: 'Goa Board of Secondary and Higher Secondary Education', category: 'indian_state_board' } })
    expect(resolved.status).toBe('approved')
    expect((await activeBoards()).some(b => b.id === resolved.resultingBoardId)).toBe(true)
    const studentNotes = await db.select().from(s.notifications).where(eq(s.notifications.userId, student.id))
    expect(studentNotes.some(n => n.kind === 'board_request_resolved')).toBe(true)
  })
})
