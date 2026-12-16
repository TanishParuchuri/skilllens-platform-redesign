import { and, eq } from 'drizzle-orm'
import { asSystem, type DbContext } from '@/db'
import * as s from '@/db/schema'
import { fail } from '@/server/errors'
import { institutionRole, type Actor, type InstitutionRole } from '@/server/permissions'
import { effectivePermissions, type SchoolPermission } from '@/lib/school-permissions'

export type StaffAccess = {
  institutionId: string
  role: Exclude<InstitutionRole, 'student'>
  perms: Set<SchoolPermission>
  ctx: DbContext
  actorId: string
}

/** Resolve the actor's staff access to an institution, or refuse. All school services start here. */
export function staffAccess(actor: Actor, institutionId: string): StaffAccess {
  const role = institutionRole(actor, institutionId)
  if (!role || role === 'student') fail('FORBIDDEN', 'You are not a member of staff at this institution.')
  const m = actor.memberships.find(x => x.institutionId === institutionId && x.role === role && x.status === 'active')
  return {
    institutionId,
    role: role as StaffAccess['role'],
    perms: effectivePermissions(role!, m?.permissions),
    ctx: { userId: actor.id, institutionId, institutionRole: role },
    actorId: actor.id,
  }
}

export function need(a: StaffAccess, perm: SchoolPermission) {
  if (!a.perms.has(perm)) fail('FORBIDDEN', 'You do not have permission for this. Ask your institution administrator.')
}

export const has = (a: StaffAccess, perm: SchoolPermission) => a.perms.has(perm)

/** The institutions where the actor is staff, with names, for the portal switcher. */
export async function staffInstitutions(actor: Actor) {
  const ids = [...new Set(actor.memberships.filter(m => m.status === 'active' && m.role !== 'student').map(m => m.institutionId))]
  if (!ids.length) return []
  const rows = await asSystem(tx => tx.select().from(s.institutions))
  return rows.filter(r => ids.includes(r.id) && !r.deletedAt).map(r => ({ id: r.id, name: r.name, role: institutionRole(actor, r.id)! }))
}

export async function getInstitution(institutionId: string) {
  const [row] = await asSystem(tx => tx.select().from(s.institutions).where(and(eq(s.institutions.id, institutionId))).limit(1))
  if (!row) fail('NOT_FOUND', 'Institution not found.')
  return row!
}
