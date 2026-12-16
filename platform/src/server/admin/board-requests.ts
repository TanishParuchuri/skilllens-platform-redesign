import { desc, eq } from 'drizzle-orm'
import { db } from '@/db'
import * as s from '@/db/schema'
import { audit } from '@/server/audit'
import { createNode } from '@/server/curriculum/service'
import { fail } from '@/server/errors'
import { can, type Actor } from '@/server/permissions'

function assertAdmin(actor: Actor) {
  if (!can.manageCurriculum(actor)) fail('FORBIDDEN', 'You do not have permission to review board requests.')
}

export async function listBoardRequests(actor: Actor, status?: 'pending' | 'approved' | 'rejected' | 'merged') {
  assertAdmin(actor)
  return db.select({ req: s.boardRequests, user: { fullName: s.users.fullName, email: s.users.email } })
    .from(s.boardRequests).leftJoin(s.users, eq(s.users.id, s.boardRequests.userId))
    .where(status ? eq(s.boardRequests.status, status) : undefined)
    .orderBy(desc(s.boardRequests.createdAt))
}

export async function getBoardRequest(actor: Actor, id: string) {
  assertAdmin(actor)
  const [row] = await db.select({ req: s.boardRequests, user: { fullName: s.users.fullName, email: s.users.email } })
    .from(s.boardRequests).leftJoin(s.users, eq(s.users.id, s.boardRequests.userId))
    .where(eq(s.boardRequests.id, id)).limit(1)
  if (!row) fail('NOT_FOUND', 'Request not found.')
  return row!
}

/**
 * Resolve a request: create a new board from it, link it to an existing board (merge),
 * or reject it. The requesting student is notified in-app either way.
 */
export async function resolveBoardRequest(
  actor: Actor, id: string,
  decision: { action: 'create'; board: Record<string, unknown>; note?: string } | { action: 'merge'; boardId: string; note?: string } | { action: 'reject'; note: string },
) {
  assertAdmin(actor)
  const { req } = await getBoardRequest(actor, id)
  if (req.status !== 'pending') fail('INVALID_STATE', 'This request has already been resolved.')
  let boardId: string | null = null
  if (decision.action === 'create') boardId = (await createNode(actor, 'board', null, decision.board)).id
  if (decision.action === 'merge') {
    const [b] = await db.select().from(s.educationBoards).where(eq(s.educationBoards.id, decision.boardId)).limit(1)
    if (!b) fail('NOT_FOUND', 'Board not found.')
    boardId = b!.id
  }
  const status = decision.action === 'create' ? 'approved' : decision.action === 'merge' ? 'merged' : 'rejected'
  return db.transaction(async tx => {
    const [row] = await tx.update(s.boardRequests).set({
      status, reviewedBy: actor.id, reviewedAt: new Date(), resolutionNote: decision.note ?? null, resultingBoardId: boardId,
    }).where(eq(s.boardRequests.id, id)).returning()
    if (req.userId) {
      await tx.insert(s.notifications).values({
        userId: req.userId, kind: 'board_request_resolved',
        title: status === 'rejected' ? `We can't add ${req.boardName} yet` : `${req.boardName} is now available`,
        body: decision.note ?? (status === 'rejected' ? 'Thanks for the suggestion — we’ve recorded it for future curriculum planning.' : 'You can now select it in your academic profile.'),
        link: status === 'rejected' ? null : '/app/profile',
      })
    }
    await audit(tx, { actorId: actor.id, action: `board_request.${status}`, entityType: 'board_request', entityId: id, before: { status: 'pending' }, after: { status, boardId } })
    return row
  })
}
