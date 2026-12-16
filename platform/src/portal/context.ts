import 'server-only'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { requirePageUser } from '@/server/auth/current'
import { actorFrom } from '@/server/auth/actor'
import { staffAccess, staffInstitutions } from '@/server/school/access'

export const INSTITUTION_COOKIE = 'sl_inst'

/**
 * Resolve the signed-in staff member and the institution they are working in. The chosen institution
 * comes from a cookie but is always re-checked against their live memberships.
 */
export async function portal(kind: 'school' | 'teach') {
  const user = await requirePageUser({ verified: true })
  const actor = actorFrom(user)
  const institutions = await staffInstitutions(actor)
  if (!institutions.length) redirect(user.userType === 'student' ? '/app' : '/pending')
  const wanted = (await cookies()).get(INSTITUTION_COOKIE)?.value
  const inst = institutions.find(i => i.id === wanted) ?? institutions[0]
  const access = staffAccess(actor, inst.id)
  if (kind === 'school' && access.role === 'teacher') redirect('/teach')
  return { user, actor, institution: inst, institutions, access, base: kind === 'school' ? '/school' : '/teach' }
}

export type Portal = Awaited<ReturnType<typeof portal>>
