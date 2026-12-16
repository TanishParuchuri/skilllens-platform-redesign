import type { DbContext } from '@/db'
import { fail } from '@/server/errors'
import { effectivePermissions, type SchoolPermission } from '@/lib/school-permissions'

export type PlatformRole = 'super_admin' | 'admin' | 'content_editor' | 'content_reviewer' | 'support' | 'finance'
export type InstitutionRole = 'institution_admin' | 'department_head' | 'teacher' | 'student'

/** The minimum identity the services need. Built from the session on the server, never from client input. */
export type Actor = {
  id: string
  roles: PlatformRole[]
  memberships: { institutionId: string; role: InstitutionRole; status: string; permissions?: string[] | null }[]
}

const any = (actor: Actor, roles: PlatformRole[]) => actor.roles.some(r => roles.includes(r))

export const can = {
  manageCurriculum: (a: Actor) => any(a, ['super_admin', 'admin', 'content_editor']),
  editGlobalContent: (a: Actor) => any(a, ['super_admin', 'admin', 'content_editor', 'content_reviewer']),
  reviewGlobalContent: (a: Actor) => any(a, ['super_admin', 'admin', 'content_reviewer']),
  publishGlobalContent: (a: Actor) => any(a, ['super_admin', 'admin', 'content_reviewer']),
  adminPlatform: (a: Actor) => any(a, ['super_admin', 'admin']),
}

const RANK: Record<InstitutionRole, number> = { student: 0, teacher: 1, department_head: 2, institution_admin: 3 }

/** The actor's highest active role in an institution, or null. */
export function institutionRole(a: Actor, institutionId: string): InstitutionRole | null {
  const roles = a.memberships.filter(m => m.institutionId === institutionId && m.status === 'active').map(m => m.role)
  if (!roles.length) return null
  return roles.sort((x, y) => RANK[y] - RANK[x])[0]
}

export function requireInstitutionRole(a: Actor, institutionId: string, min: InstitutionRole) {
  const role = institutionRole(a, institutionId)
  if (!role || RANK[role] < RANK[min]) fail('FORBIDDEN', 'You do not have permission for this institution.')
  return role!
}

/**
 * The RLS context for working on content owned by `institutionId` (null = global).
 * Global content can only be written by platform content staff, and only through bypass,
 * which the database otherwise refuses.
 */
export function contentContext(a: Actor, institutionId: string | null, mode: 'read' | 'write'): DbContext {
  if (institutionId === null) {
    if (mode === 'write' && !can.editGlobalContent(a)) fail('FORBIDDEN', 'Only SkillLens content staff can change global content.')
    return { userId: a.id, bypass: mode === 'write' }
  }
  const role = institutionRole(a, institutionId)
  if (!role) fail('FORBIDDEN', 'You are not a member of this institution.')
  if (mode === 'write' && RANK[role!] < RANK.teacher) fail('FORBIDDEN', 'Students cannot change question banks.')
  return { userId: a.id, institutionId, institutionRole: role }
}

/** Does the actor hold `perm` in this institution (via their highest active role and its permission set)? */
export function hasSchoolPermission(a: Actor, institutionId: string, perm: SchoolPermission) {
  const role = institutionRole(a, institutionId)
  if (!role || role === 'student') return false
  const m = a.memberships.find(x => x.institutionId === institutionId && x.role === role && x.status === 'active')
  return effectivePermissions(role, m?.permissions).has(perm)
}

export function requireSchoolPermission(a: Actor, institutionId: string, perm: SchoolPermission) {
  if (!hasSchoolPermission(a, institutionId, perm)) fail('FORBIDDEN', 'You do not have permission for this. Ask your institution administrator.')
}
