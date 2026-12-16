import 'server-only'
import { asc, eq, sql } from 'drizzle-orm'
import { db } from '@/db'
import * as s from '@/db/schema'
import type { Actor } from '@/server/permissions'
import { listManageableBanks } from '@/server/questions/service'

export async function editorLookups(actor: Actor) {
  const [banks, subjects] = await Promise.all([
    listManageableBanks(actor),
    db.select({ id: s.subjects.id, name: s.subjects.name, qualification: s.qualifications.name, board: s.educationBoards.shortName })
      .from(s.subjects).innerJoin(s.qualifications, eq(s.qualifications.id, s.subjects.qualificationId)).innerJoin(s.educationBoards, eq(s.educationBoards.id, s.qualifications.boardId))
      .where(sql`${s.subjects.status} = 'active'`).orderBy(asc(s.educationBoards.sortOrder), asc(s.qualifications.sortOrder), asc(s.subjects.sortOrder)),
  ])
  return {
    banks: banks.filter(b => b.status !== 'archived').map(b => ({ id: b.id, name: b.name, subjectId: b.subjectId, institutionId: b.institutionId })),
    subjects: subjects.map(x => ({ id: x.id, label: `${x.board} · ${x.qualification} · ${x.name}` })),
  }
}
