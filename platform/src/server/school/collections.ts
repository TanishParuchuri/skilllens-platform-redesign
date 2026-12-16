import { and, asc, eq, inArray, isNotNull, isNull, or, sql } from 'drizzle-orm'
import { z } from 'zod'
import { withContext } from '@/db'
import * as s from '@/db/schema'
import { audit } from '@/server/audit'
import { fail } from '@/server/errors'
import type { Actor } from '@/server/permissions'
import { need, staffAccess } from './access'

const schema = z.object({
  name: z.string().trim().min(2, 'Give the collection a name.').max(120),
  description: z.string().trim().max(1000).optional().nullable(),
  subjectId: z.preprocess(v => (v === '' ? null : v), z.string().uuid().nullable()).optional(),
  visibility: z.enum(['private', 'institution']).default('private'),
})

/** Collections the actor owns, plus ones colleagues shared with the institution. */
export async function listCollections(actor: Actor, institutionId: string) {
  const a = staffAccess(actor, institutionId)
  return withContext(a.ctx, async tx => {
    const rows = await tx.select({ c: s.questionCollections, owner: s.users.fullName, subject: s.subjects.name }).from(s.questionCollections)
      .leftJoin(s.users, eq(s.users.id, s.questionCollections.ownerId)).leftJoin(s.subjects, eq(s.subjects.id, s.questionCollections.subjectId))
      .where(eq(s.questionCollections.institutionId, institutionId)).orderBy(asc(s.questionCollections.name))
    const counts = rows.length ? await tx.select({ id: s.questionCollectionItems.collectionId, n: sql<number>`count(*)::int` }).from(s.questionCollectionItems)
      .where(inArray(s.questionCollectionItems.collectionId, rows.map(r => r.c.id))).groupBy(s.questionCollectionItems.collectionId) : []
    return rows.map(r => ({ ...r.c, owner: r.owner, subject: r.subject, mine: r.c.ownerId === actor.id, count: counts.find(x => x.id === r.c.id)?.n ?? 0 }))
  })
}

export async function saveCollection(actor: Actor, institutionId: string, input: z.input<typeof schema> & { id?: string }) {
  const a = staffAccess(actor, institutionId)
  need(a, 'create_question_banks')
  const r = schema.safeParse(input)
  if (!r.success) fail('VALIDATION', r.error.issues[0].message)
  const d = r.data!
  return withContext(a.ctx, async tx => {
    const [row] = input.id
      ? await tx.update(s.questionCollections).set({ ...d, subjectId: d.subjectId ?? null }).where(and(eq(s.questionCollections.id, input.id), eq(s.questionCollections.ownerId, actor.id))).returning()
      : await tx.insert(s.questionCollections).values({ ...d, subjectId: d.subjectId ?? null, institutionId, ownerId: actor.id }).returning()
    if (!row) fail('FORBIDDEN', 'Only the owner can change a collection.')
    await audit(tx, { actorId: actor.id, institutionId, action: input.id ? 'collection.updated' : 'collection.created', entityType: 'collection', entityId: row.id, after: { name: row.name, visibility: row.visibility } })
    return row
  })
}

/** Add published questions the institution may use (its own, or global ones) to a collection the actor owns. */
export async function addToCollection(actor: Actor, institutionId: string, collectionId: string, questionIds: string[]) {
  const a = staffAccess(actor, institutionId)
  return withContext(a.ctx, async tx => {
    const [c] = await tx.select().from(s.questionCollections).where(and(eq(s.questionCollections.id, collectionId), eq(s.questionCollections.ownerId, actor.id)))
    if (!c) fail('FORBIDDEN', 'Only the owner can add to a collection.')
    const ids = [...new Set(questionIds)].slice(0, 200)
    const ok = await tx.select({ id: s.questions.id }).from(s.questions).where(and(inArray(s.questions.id, ids), isNotNull(s.questions.publishedVersionId),
      or(eq(s.questions.institutionId, institutionId), isNull(s.questions.institutionId))))
    if (ok.length !== ids.length) fail('VALIDATION', 'Only published questions available to your institution can be added.')
    const [{ max }] = await tx.select({ max: sql<number>`coalesce(max(${s.questionCollectionItems.sortOrder}), -1)::int` }).from(s.questionCollectionItems).where(eq(s.questionCollectionItems.collectionId, collectionId))
    let i = max
    for (const id of ids) await tx.insert(s.questionCollectionItems).values({ collectionId, questionId: id, institutionId, sortOrder: ++i }).onConflictDoNothing()
    return { added: ids.length }
  })
}

export async function removeFromCollection(actor: Actor, institutionId: string, collectionId: string, questionId: string) {
  const a = staffAccess(actor, institutionId)
  return withContext(a.ctx, async tx => {
    const [c] = await tx.select().from(s.questionCollections).where(and(eq(s.questionCollections.id, collectionId), eq(s.questionCollections.ownerId, actor.id)))
    if (!c) fail('FORBIDDEN', 'Only the owner can change a collection.')
    await tx.delete(s.questionCollectionItems).where(and(eq(s.questionCollectionItems.collectionId, collectionId), eq(s.questionCollectionItems.questionId, questionId)))
  })
}
