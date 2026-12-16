'use server'
import { cookies } from 'next/headers'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { requireUser } from '@/server/auth/current'
import { actorFrom } from '@/server/auth/actor'
import { fail, toResult, type ActionResult } from '@/server/errors'
import { parseUpload } from '@/server/questions/import'
import { createBank } from '@/server/questions/service'
import { staffInstitutions } from '@/server/school/access'
import {
  addQuestions, assignAssessment, createAssessment, markResponseByTeacher, pickQuestions, releaseResults, setAssessmentStatus,
  setAttemptFeedback, unassign, updateAssessment, updateAssessmentQuestions,
} from '@/server/school/assessments'
import { addToClass, createClass, deleteDepartment, removeFromClass, saveDepartment, updateClass } from '@/server/school/classes'
import { addToCollection, removeFromCollection, saveCollection } from '@/server/school/collections'
import { importStudents, inviteMember, resendInvitation, revokeInvitation, setMemberActive, updateMember } from '@/server/school/people'
import { INSTITUTION_COOKIE } from './context'

const actor = async () => actorFrom(await requireUser())
const str = (fd: FormData, k: string) => (fd.get(k) ?? '').toString()
const refresh = () => { revalidatePath('/school', 'layout'); revalidatePath('/teach', 'layout') }
const done = <T,>(r: ActionResult<T>) => { if (r.ok) refresh(); return r }

export async function switchInstitutionAction(institutionId: string) {
  const a = await actor()
  if (!(await staffInstitutions(a)).some(i => i.id === institutionId)) return
  ;(await cookies()).set(INSTITUTION_COOKIE, institutionId, { httpOnly: true, sameSite: 'lax', path: '/', maxAge: 365 * 86_400 })
  refresh()
}

/* People */
export async function inviteAction(inst: string, _: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return done(await toResult(async () => {
    await inviteMember(await actor(), inst, {
      email: str(fd, 'email'), fullName: str(fd, 'fullName'), role: str(fd, 'role') as 'student',
      departmentId: str(fd, 'departmentId'), academicYearId: str(fd, 'academicYearId'), externalId: str(fd, 'externalId'),
      classIds: fd.getAll('classIds').map(String).filter(Boolean),
      permissions: fd.get('customPermissions') === 'on' ? fd.getAll('permissions').map(String) as never : null,
    })
  }, 'Invitation sent.'))
}
export async function resendInviteAction(inst: string, id: string) { return done(await toResult(async () => { await resendInvitation(await actor(), inst, id) }, 'Invitation resent.')) }
export async function revokeInviteAction(inst: string, id: string) { return done(await toResult(async () => { await revokeInvitation(await actor(), inst, id) }, 'Invitation revoked.')) }
export async function setMemberActiveAction(inst: string, id: string, active: boolean) { return done(await toResult(async () => { await setMemberActive(await actor(), inst, id, active) })) }
export async function updateMemberAction(inst: string, id: string, payload: unknown) {
  return done(await toResult(async () => { await updateMember(await actor(), inst, id, payload as never) }, 'Saved.'))
}
export async function importStudentsAction(inst: string, _: unknown, fd: FormData) {
  return done(await toResult(async () => {
    const file = fd.get('file')
    if (!(file instanceof File) || !file.size) fail('VALIDATION', 'Choose a CSV or XLSX file.')
    const r = await importStudents(await actor(), inst, await parseUpload(file as File), fd.get('commit') === '1')
    return { committed: r.committed, results: r.results, invited: 'invited' in r ? r.invited : 0 }
  }))
}

/* Departments and classes */
export async function saveDepartmentAction(inst: string, id: string | null, _: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return done(await toResult(async () => { await saveDepartment(await actor(), inst, { id, name: str(fd, 'name') }) }, 'Saved.'))
}
export async function deleteDepartmentAction(inst: string, id: string) { return done(await toResult(async () => { await deleteDepartment(await actor(), inst, id) })) }
export async function createClassAction(inst: string, base: string, _: ActionResult | null, fd: FormData): Promise<ActionResult> {
  let id = ''
  const r = await toResult(async () => {
    id = (await createClass(await actor(), inst, Object.fromEntries([...fd.entries()].map(([k, v]) => [k, String(v)])) as never)).id
  })
  if (r.ok) { refresh(); redirect(`${base}/classes/${id}`) }
  return r
}
export async function updateClassAction(inst: string, id: string, _: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return done(await toResult(async () => { await updateClass(await actor(), inst, id, Object.fromEntries([...fd.entries()].map(([k, v]) => [k, String(v)])) as never) }, 'Saved.'))
}
export async function archiveClassAction(inst: string, id: string, archived: boolean) { return done(await toResult(async () => { await updateClass(await actor(), inst, id, { status: archived ? 'archived' : 'active' }) })) }
export async function addToClassAction(inst: string, classId: string, userIds: string[], role: 'student' | 'teacher') {
  return done(await toResult(async () => addToClass(await actor(), inst, classId, userIds, role)))
}
export async function removeFromClassAction(inst: string, classId: string, userId: string) { return done(await toResult(async () => { await removeFromClass(await actor(), inst, classId, userId) })) }

/* Question banks and collections */
export async function createSchoolBankAction(inst: string, _: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return done(await toResult(async () => {
    await createBank(await actor(), { name: str(fd, 'name'), slug: str(fd, 'slug'), subjectId: str(fd, 'subjectId') || null, description: str(fd, 'description') || null, institutionId: inst })
  }, 'Bank created.'))
}
export async function saveCollectionAction(inst: string, _: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return done(await toResult(async () => {
    await saveCollection(await actor(), inst, { id: str(fd, 'id') || undefined, name: str(fd, 'name'), subjectId: str(fd, 'subjectId') || null, visibility: (str(fd, 'visibility') || 'private') as 'private' })
  }, 'Saved.'))
}
export async function addToCollectionAction(inst: string, collectionId: string, ids: string[]) { return done(await toResult(async () => addToCollection(await actor(), inst, collectionId, ids))) }
export async function removeFromCollectionAction(inst: string, collectionId: string, qid: string) { return done(await toResult(async () => { await removeFromCollection(await actor(), inst, collectionId, qid) })) }

/* Assessments */
const assessmentFields = (fd: FormData) => ({
  title: str(fd, 'title'), instructions: str(fd, 'instructions'), kind: str(fd, 'kind') as 'test', subjectId: str(fd, 'subjectId'),
  academicLevelId: str(fd, 'academicLevelId'), durationMinutes: str(fd, 'durationMinutes'), attemptsAllowed: str(fd, 'attemptsAllowed') || 1,
  shuffleQuestions: fd.get('shuffleQuestions') === 'on', shuffleOptions: fd.get('shuffleOptions') === 'on',
  resultVisibility: str(fd, 'resultVisibility') as 'manual', negativeMark: str(fd, 'negativeMark'),
  topicIds: fd.getAll('topicIds').map(String).filter(Boolean),
})
export async function createAssessmentAction(inst: string, base: string, _: ActionResult | null, fd: FormData): Promise<ActionResult> {
  let id = ''
  const r = await toResult(async () => { id = (await createAssessment(await actor(), inst, assessmentFields(fd) as never)).id })
  if (r.ok) { refresh(); redirect(`${base}/assessments/${id}`) }
  return r
}
export async function updateAssessmentAction(inst: string, id: string, _: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return done(await toResult(async () => { await updateAssessment(await actor(), inst, id, assessmentFields(fd) as never) }, 'Settings saved.'))
}
export async function pickQuestionsAction(inst: string, filters: unknown) { return toResult(async () => pickQuestions(await actor(), inst, filters as never)) }
export async function addQuestionsAction(inst: string, id: string, qids: string[]) { return done(await toResult(async () => addQuestions(await actor(), inst, id, qids))) }
export async function updateAssessmentQuestionsAction(inst: string, id: string, items: { questionId: string; marksOverride: number | null }[], remove: string[]) {
  return done(await toResult(async () => { await updateAssessmentQuestions(await actor(), inst, id, items, remove) }, 'Saved.'))
}
export async function assignAction(inst: string, id: string, _: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return done(await toResult(async () => {
    // datetime-local values are in the browser's time zone; the form sends the offset alongside.
    const tz = Number(str(fd, 'tzOffset') || 0)
    const toDate = (v: string) => (v ? new Date(new Date(`${v}:00Z`).getTime() + tz * 60_000) : null)
    await assignAssessment(await actor(), inst, id, { classIds: fd.getAll('classIds').map(String), opensAt: toDate(str(fd, 'opensAt')) as Date, dueAt: toDate(str(fd, 'dueAt')) as Date })
  }, 'Assigned. Students have been notified.'))
}
export async function unassignAction(inst: string, assignmentId: string) { return done(await toResult(async () => { await unassign(await actor(), inst, assignmentId) })) }
export async function setAssessmentStatusAction(inst: string, id: string, status: 'closed' | 'archived' | 'draft') { return done(await toResult(async () => { await setAssessmentStatus(await actor(), inst, id, status) })) }
export async function releaseResultsAction(inst: string, id: string) { return done(await toResult(async () => { await releaseResults(await actor(), inst, id) }, 'Results released to students.')) }
export async function markAction(inst: string, attemptId: string, questionId: string, score: number, feedback: string) {
  return done(await toResult(async () => markResponseByTeacher(await actor(), inst, attemptId, questionId, { score, feedback })))
}
export async function attemptFeedbackAction(inst: string, attemptId: string, feedback: string) {
  return done(await toResult(async () => { await setAttemptFeedback(await actor(), inst, attemptId, feedback) }, 'Feedback saved.'))
}
