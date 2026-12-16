import type { Actor } from '@/server/permissions'
import type { CurrentUser } from './current'

/** The service-layer identity for a signed-in user (roles, memberships and staff permissions from the database). */
export function actorFrom(u: Pick<CurrentUser, 'id' | 'roles' | 'memberships'>): Actor {
  return {
    id: u.id,
    roles: u.roles,
    memberships: u.memberships.map(m => ({ institutionId: m.institutionId, role: m.role, status: m.status, permissions: m.permissions })),
  }
}
