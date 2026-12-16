import { auditLogs } from '@/db/schema'
import type { DbOrTx } from '@/db'

export type AuditInput = {
  actorId?: string | null
  institutionId?: string | null
  action: string
  entityType: string
  entityId?: string | null
  before?: Record<string, unknown> | null
  after?: Record<string, unknown> | null
  ip?: string | null
}

/** Append-only (a trigger forbids UPDATE/DELETE on audit_logs). */
export async function audit(tx: DbOrTx, e: AuditInput) {
  await tx.insert(auditLogs).values({
    actorId: e.actorId ?? null,
    institutionId: e.institutionId ?? null,
    action: e.action,
    entityType: e.entityType,
    entityId: e.entityId ?? null,
    before: e.before ?? null,
    after: e.after ?? null,
    ip: e.ip ?? null,
  })
}
