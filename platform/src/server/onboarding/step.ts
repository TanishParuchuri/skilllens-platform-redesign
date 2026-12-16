import { eq } from 'drizzle-orm'
import { db } from '@/db'
import * as s from '@/db/schema'
import { fail } from '@/server/errors'
import { STUDENT_STEPS } from './service'

/** Let a student step back to edit an earlier answer (never forward past unfinished steps). */
export async function setOnboardingStep(userId: string, step: (typeof STUDENT_STEPS)[number]) {
  const [p] = await db.select().from(s.userProfiles).where(eq(s.userProfiles.userId, userId)).limit(1)
  if (!p) fail('NOT_FOUND', 'Profile not found.')
  const current = STUDENT_STEPS.indexOf(p!.onboardingStep as never)
  const target = STUDENT_STEPS.indexOf(step)
  if (target < 0 || (current >= 0 && target > current)) fail('INVALID_STATE', 'Finish the current step first.')
  await db.update(s.userProfiles).set({ onboardingStep: step }).where(eq(s.userProfiles.userId, userId))
}
