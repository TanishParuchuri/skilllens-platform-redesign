'use server'
import { redirect } from 'next/navigation'
import { requireUser } from '@/server/auth/current'
import { toResult, type ActionResult } from '@/server/errors'
import { finishAttempt, reportIssue, startPractice, submitAnswer, toggleBookmark } from '@/server/practice/service'
import { startAssessment, toggleFlag } from '@/server/school/student-assessments'

async function student() {
  const u = await requireUser()
  return { id: u.id, memberships: u.memberships.map(m => ({ institutionId: m.institutionId, role: m.role, status: m.status })) }
}

export async function startPracticeAction(payload: unknown): Promise<ActionResult> {
  let id = ''
  const res = await toResult(async () => { id = (await startPractice(await student(), payload as never)).id })
  if (res.ok) redirect(`/app/practice/${id}`)
  return res
}

export async function submitAnswerAction(attemptId: string, questionId: string, response: unknown, timeSpentMs: number) {
  return toResult(async () => submitAnswer(await student(), attemptId, questionId, response, timeSpentMs))
}

export async function finishAttemptAction(attemptId: string): Promise<ActionResult> {
  return toResult(async () => { await finishAttempt(await student(), attemptId) })
}

export async function bookmarkAction(questionId: string, kind: 'bookmark' | 'revisit') {
  return toResult(async () => toggleBookmark(await student(), questionId, kind))
}

export async function reportAction(questionId: string, reason: string, details: string): Promise<ActionResult> {
  return toResult(async () => { await reportIssue(await student(), questionId, { reason: reason as never, details }) }, 'Thanks — our content team will review this question.')
}

export async function startAssessmentAction(assignmentId: string): Promise<ActionResult> {
  let id = ''
  const res = await toResult(async () => { id = (await startAssessment(await student(), assignmentId)).id })
  if (res.ok) redirect(`/app/assessments/attempt/${id}`)
  return res
}

export async function toggleFlagAction(attemptId: string, questionId: string) {
  return toResult(async () => toggleFlag(await student(), attemptId, questionId))
}
