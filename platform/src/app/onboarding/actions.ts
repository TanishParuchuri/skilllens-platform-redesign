'use server'
import { redirect } from 'next/navigation'
import { requireUser } from '@/server/auth/current'
import { toResult, type ActionResult } from '@/server/errors'
import {
  chooseBoard, completeOnboarding, requestBoard, saveAcademicProfile, savePreferences,
} from '@/server/onboarding/service'
import { createInstitution, saveRecruiterCompany, saveTeacherProfile } from '@/server/onboarding/organisations'
import { setOnboardingStep } from '@/server/onboarding/step'

const fields = (fd: FormData) => Object.fromEntries([...fd.entries()].map(([k, v]) => [k, String(v)]))

export async function chooseBoardAction(boardId: string): Promise<ActionResult> {
  return toResult(async () => { await chooseBoard((await requireUser()).id, boardId) })
}

export async function requestBoardAction(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return toResult(async () => { await requestBoard((await requireUser()).id, fields(fd) as never) })
}

export async function saveAcademicAction(payload: unknown): Promise<ActionResult> {
  return toResult(async () => { await saveAcademicProfile((await requireUser()).id, payload as never) })
}

export async function savePreferencesAction(payload: unknown): Promise<ActionResult> {
  return toResult(async () => { await savePreferences((await requireUser()).id, payload as never) })
}

export async function goToStepAction(step: 'board' | 'academic' | 'preferences' | 'review'): Promise<ActionResult> {
  return toResult(async () => { await setOnboardingStep((await requireUser()).id, step) })
}

export async function completeAction(): Promise<ActionResult> {
  const res = await toResult(async () => { await completeOnboarding((await requireUser()).id) })
  if (res.ok) redirect('/app?welcome=1')
  return res
}

export async function createInstitutionAction(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const res = await toResult(async () => { await createInstitution((await requireUser()).id, fields(fd) as never) })
  if (res.ok) redirect('/school?welcome=1')
  return res
}

export async function teacherAction(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const res = await toResult(async () => { await saveTeacherProfile((await requireUser()).id, fields(fd) as never) })
  if (res.ok) redirect('/school?welcome=1')
  return res
}

export async function recruiterAction(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const res = await toResult(async () => { await saveRecruiterCompany((await requireUser()).id, fields(fd) as never) })
  if (res.ok) redirect('/recruit?welcome=1')
  return res
}
