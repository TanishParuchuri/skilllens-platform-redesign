import 'server-only'
import { asc, eq, sql } from 'drizzle-orm'
import { db } from '@/db'
import * as s from '@/db/schema'
import { listClasses, listDepartments } from '@/server/school/classes'
import type { Portal } from './context'

export async function lookups(p: Portal) {
  const [classes, departments, years, subjects] = await Promise.all([
    listClasses(p.actor, p.institution.id),
    listDepartments(p.actor, p.institution.id),
    db.select({ id: s.academicYears.id, label: s.academicYears.label }).from(s.academicYears).where(eq(s.academicYears.status, 'active')).orderBy(asc(s.academicYears.startsOn)),
    db.select({ id: s.subjects.id, name: s.subjects.name, qualification: s.qualifications.name, board: s.educationBoards.shortName })
      .from(s.subjects).innerJoin(s.qualifications, eq(s.qualifications.id, s.subjects.qualificationId)).innerJoin(s.educationBoards, eq(s.educationBoards.id, s.qualifications.boardId))
      .where(sql`${s.subjects.status} = 'active'`).orderBy(asc(s.educationBoards.sortOrder), asc(s.qualifications.sortOrder), asc(s.subjects.sortOrder)),
  ])
  return {
    classes: classes.map(c => ({ id: c.id, name: c.name, kind: c.kind })),
    departments: departments.map(d => ({ id: d.id, name: d.name })),
    years,
    subjects: subjects.map(x => ({ id: x.id, label: `${x.board} · ${x.qualification} · ${x.name}` })),
  }
}
export type Lookups = Awaited<ReturnType<typeof lookups>>
