import { and, asc, eq, inArray, sql } from 'drizzle-orm'
import { z } from 'zod'
import { withContext, type Tx } from '@/db'
import * as s from '@/db/schema'
import { audit } from '@/server/audit'
import { fail } from '@/server/errors'
import type { Actor } from '@/server/permissions'
import { has, need, staffAccess, type StaffAccess } from './access'

const blankToNull = (v: unknown) => (v === '' || v === undefined ? null : v)
const optUuid = z.preprocess(blankToNull, z.string().uuid().nullable()).optional()

function validated<S extends z.ZodType>(schema: S, input: unknown): z.output<S> {
  const r = schema.safeParse(input)
  if (!r.success) {
    const fieldErrors: Record<string, string[]> = {}
    for (const i of r.error.issues) (fieldErrors[i.path.join('.') || '_'] ??= []).push(i.message)
    fail('VALIDATION', r.error.issues[0]?.message ?? 'Please correct the highlighted fields.', fieldErrors)
  }
  return r.data as z.output<S>
}
const isUnique = (e: unknown) => (e as { code?: string; cause?: { code?: string } }).code === '23505' || (e as { cause?: { code?: string } }).cause?.code === '23505'

/* ───────── Departments ───────── */

export async function listDepartments(actor: Actor, institutionId: string) {
  const a = staffAccess(actor, institutionId)
  return withContext(a.ctx, async tx => {
    const deps = await tx.select().from(s.departments).where(eq(s.departments.institutionId, institutionId)).orderBy(asc(s.departments.name))
    const counts = await tx.select({ departmentId: s.institutionMemberships.departmentId, role: s.institutionMemberships.role, n: sql<number>`count(*)::int` })
      .from(s.institutionMemberships).where(and(eq(s.institutionMemberships.institutionId, institutionId), eq(s.institutionMemberships.status, 'active')))
      .groupBy(s.institutionMemberships.departmentId, s.institutionMemberships.role)
    return deps.map(d => ({
      ...d,
      students: counts.filter(c => c.departmentId === d.id && c.role === 'student').reduce((x, c) => x + c.n, 0),
      staff: counts.filter(c => c.departmentId === d.id && c.role !== 'student').reduce((x, c) => x + c.n, 0),
    }))
  })
}

const nameSchema = z.object({ name: z.string().trim().min(2, 'Enter a name.').max(120) })

export async function saveDepartment(actor: Actor, institutionId: string, input: { id?: string | null; name: string }) {
  const a = staffAccess(actor, institutionId)
  need(a, 'manage_departments')
  const d = validated(nameSchema, input)
  return withContext(a.ctx, async tx => {
    try {
      const [row] = input.id
        ? await tx.update(s.departments).set({ name: d.name }).where(and(eq(s.departments.id, input.id), eq(s.departments.institutionId, institutionId))).returning()
        : await tx.insert(s.departments).values({ institutionId, name: d.name }).returning()
      if (!row) fail('NOT_FOUND', 'Department not found.')
      await audit(tx, { actorId: actor.id, institutionId, action: input.id ? 'department.renamed' : 'department.created', entityType: 'department', entityId: row.id, after: row })
      return row
    } catch (e) {
      if (isUnique(e)) fail('CONFLICT', 'A department with this name already exists.', { name: ['Already exists.'] })
      throw e
    }
  })
}

export async function deleteDepartment(actor: Actor, institutionId: string, id: string) {
  const a = staffAccess(actor, institutionId)
  need(a, 'manage_departments')
  return withContext(a.ctx, async tx => {
    const del = await tx.delete(s.departments).where(and(eq(s.departments.id, id), eq(s.departments.institutionId, institutionId))).returning()
    if (!del.length) fail('NOT_FOUND', 'Department not found.')
    await audit(tx, { actorId: actor.id, institutionId, action: 'department.deleted', entityType: 'department', entityId: id, before: del[0] })
  })
}

/* ───────── Classes and batches ───────── */

export const classSchema = z.object({
  name: z.string().trim().min(1, 'Enter a name.').max(120),
  kind: z.enum(['class', 'batch']).default('class'),
  code: z.preprocess(blankToNull, z.string().trim().max(30).nullable()).optional(),
  description: z.preprocess(blankToNull, z.string().trim().max(1000).nullable()).optional(),
  departmentId: optUuid, academicYearId: optUuid, subjectId: optUuid, qualificationId: optUuid, academicLevelId: optUuid,
})

async function teachesClass(tx: Tx, userId: string, classId: string) {
  const [m] = await tx.select().from(s.classMembers).where(and(eq(s.classMembers.classId, classId), eq(s.classMembers.userId, userId)))
  return Boolean(m && m.role !== 'student')
}

export async function canManageClass(tx: Tx, a: StaffAccess, classId: string) {
  return has(a, 'manage_classes') || (has(a, 'manage_own_classes') && await teachesClass(tx, a.actorId, classId))
}

async function checkClassRefs(tx: Tx, institutionId: string, d: z.output<typeof classSchema>) {
  if (d.departmentId) {
    const [dep] = await tx.select().from(s.departments).where(and(eq(s.departments.id, d.departmentId), eq(s.departments.institutionId, institutionId)))
    if (!dep) fail('VALIDATION', 'Unknown department.')
  }
}

export async function createClass(actor: Actor, institutionId: string, input: z.input<typeof classSchema>) {
  const a = staffAccess(actor, institutionId)
  if (!has(a, 'manage_classes') && !has(a, 'manage_own_classes')) fail('FORBIDDEN', 'You do not have permission to create classes.')
  const d = validated(classSchema, input)
  return withContext(a.ctx, async tx => {
    await checkClassRefs(tx, institutionId, d)
    const [row] = await tx.insert(s.classGroups).values({ ...d, institutionId, createdBy: actor.id }).returning()
    // Teachers who create a class teach it.
    if (a.role !== 'institution_admin') await tx.insert(s.classMembers).values({ classId: row.id, userId: actor.id, institutionId, role: 'teacher' })
    await audit(tx, { actorId: actor.id, institutionId, action: 'class.created', entityType: 'class', entityId: row.id, after: row })
    return row
  })
}

export async function updateClass(actor: Actor, institutionId: string, classId: string, input: Partial<z.input<typeof classSchema>> & { status?: 'active' | 'archived' }) {
  const a = staffAccess(actor, institutionId)
  const d = validated(classSchema.partial().extend({ status: z.enum(['active', 'archived']).optional() }), input)
  return withContext(a.ctx, async tx => {
    if (!(await canManageClass(tx, a, classId))) fail('FORBIDDEN', 'You can only manage classes you teach.')
    if (d.departmentId) await checkClassRefs(tx, institutionId, d as z.output<typeof classSchema>)
    const [row] = await tx.update(s.classGroups).set(d).where(and(eq(s.classGroups.id, classId), eq(s.classGroups.institutionId, institutionId))).returning()
    if (!row) fail('NOT_FOUND', 'Class not found.')
    await audit(tx, { actorId: actor.id, institutionId, action: 'class.updated', entityType: 'class', entityId: classId, after: row })
    return row
  })
}

/** Classes the actor can see: all of them with manage_classes/view_all_students, otherwise the ones they teach. */
export async function listClasses(actor: Actor, institutionId: string, opts: { includeArchived?: boolean; mineOnly?: boolean } = {}) {
  const a = staffAccess(actor, institutionId)
  return withContext(a.ctx, async tx => {
    const classes = await tx.select({ c: s.classGroups, department: s.departments.name, subject: s.subjects.name, year: s.academicYears.label })
      .from(s.classGroups).leftJoin(s.departments, eq(s.departments.id, s.classGroups.departmentId))
      .leftJoin(s.subjects, eq(s.subjects.id, s.classGroups.subjectId)).leftJoin(s.academicYears, eq(s.academicYears.id, s.classGroups.academicYearId))
      .where(eq(s.classGroups.institutionId, institutionId)).orderBy(asc(s.classGroups.name))
    const members = await tx.select({ cm: s.classMembers, name: s.users.fullName }).from(s.classMembers).innerJoin(s.users, eq(s.users.id, s.classMembers.userId))
      .where(eq(s.classMembers.institutionId, institutionId))
    const seeAll = !opts.mineOnly && (has(a, 'manage_classes') || has(a, 'view_all_students'))
    return classes
      .filter(({ c }) => (opts.includeArchived || c.status !== 'archived') && (seeAll || members.some(m => m.cm.classId === c.id && m.cm.userId === actor.id && m.cm.role !== 'student')))
      .map(({ c, department, subject, year }) => ({
        ...c, department, subject, year,
        students: members.filter(m => m.cm.classId === c.id && m.cm.role === 'student').length,
        teachers: members.filter(m => m.cm.classId === c.id && m.cm.role !== 'student').map(m => ({ userId: m.cm.userId, name: m.name })),
        iTeach: members.some(m => m.cm.classId === c.id && m.cm.userId === actor.id && m.cm.role !== 'student'),
      }))
  })
}

export async function getClass(actor: Actor, institutionId: string, classId: string) {
  const a = staffAccess(actor, institutionId)
  return withContext(a.ctx, async tx => {
    const [c] = await tx.select().from(s.classGroups).where(and(eq(s.classGroups.id, classId), eq(s.classGroups.institutionId, institutionId)))
    if (!c) fail('NOT_FOUND', 'Class not found.')
    const teaches = await teachesClass(tx, actor.id, classId)
    if (!teaches && !has(a, 'manage_classes') && !has(a, 'view_all_students')) fail('FORBIDDEN', 'You can only open classes you teach.')
    const roster = await tx.select({ cm: s.classMembers, u: s.users, m: s.institutionMemberships }).from(s.classMembers)
      .innerJoin(s.users, eq(s.users.id, s.classMembers.userId))
      .leftJoin(s.institutionMemberships, and(eq(s.institutionMemberships.userId, s.classMembers.userId), eq(s.institutionMemberships.institutionId, institutionId), eq(s.institutionMemberships.role, s.classMembers.role)))
      .where(eq(s.classMembers.classId, classId)).orderBy(asc(s.users.fullName))
    return {
      class: c!, canManage: await canManageClass(tx, a, classId),
      students: roster.filter(r => r.cm.role === 'student').map(r => ({ userId: r.u.id, membershipId: r.m?.id ?? null, fullName: r.u.fullName, email: r.u.email, externalId: r.m?.externalId ?? null, active: r.m?.status === 'active', lastLoginAt: r.u.lastLoginAt })),
      teachers: roster.filter(r => r.cm.role !== 'student').map(r => ({ userId: r.u.id, fullName: r.u.fullName, email: r.u.email })),
    }
  })
}

/** Add active members (students or teachers) of the institution to a class. */
export async function addToClass(actor: Actor, institutionId: string, classId: string, userIds: string[], role: 'student' | 'teacher') {
  const a = staffAccess(actor, institutionId)
  if (role === 'teacher' && !has(a, 'manage_classes')) fail('FORBIDDEN', 'Only staff who manage all classes can assign teachers.')
  return withContext(a.ctx, async tx => {
    if (!(await canManageClass(tx, a, classId))) fail('FORBIDDEN', 'You can only manage classes you teach.')
    const ids = [...new Set(userIds)]
    if (!ids.length) return { added: 0 }
    const valid = await tx.select({ userId: s.institutionMemberships.userId }).from(s.institutionMemberships).where(and(
      eq(s.institutionMemberships.institutionId, institutionId), inArray(s.institutionMemberships.userId, ids), eq(s.institutionMemberships.status, 'active'),
      role === 'student' ? eq(s.institutionMemberships.role, 'student') : inArray(s.institutionMemberships.role, ['teacher', 'department_head', 'institution_admin']),
    ))
    if (valid.length !== ids.length) fail('VALIDATION', 'Some of those people are not active members of this institution.')
    for (const userId of ids) await tx.insert(s.classMembers).values({ classId, userId, institutionId, role }).onConflictDoNothing()
    await audit(tx, { actorId: actor.id, institutionId, action: 'class.members_added', entityType: 'class', entityId: classId, after: { userIds: ids, role } })
    return { added: ids.length }
  })
}

export async function removeFromClass(actor: Actor, institutionId: string, classId: string, userId: string) {
  const a = staffAccess(actor, institutionId)
  return withContext(a.ctx, async tx => {
    if (!(await canManageClass(tx, a, classId))) fail('FORBIDDEN', 'You can only manage classes you teach.')
    await tx.delete(s.classMembers).where(and(eq(s.classMembers.classId, classId), eq(s.classMembers.userId, userId), eq(s.classMembers.institutionId, institutionId)))
    await audit(tx, { actorId: actor.id, institutionId, action: 'class.member_removed', entityType: 'class', entityId: classId, after: { userId } })
  })
}

/** User ids of students the actor may see (whole institution, or only their classes). */
export async function visibleStudentIds(tx: Tx, a: StaffAccess): Promise<string[] | null> {
  if (has(a, 'view_all_students') || has(a, 'manage_students') || has(a, 'view_all_reports')) return null
  const mine = await tx.select({ classId: s.classMembers.classId }).from(s.classMembers).where(and(eq(s.classMembers.userId, a.actorId), sql`${s.classMembers.role} <> 'student'`))
  if (!mine.length) return []
  const rows = await tx.select({ userId: s.classMembers.userId }).from(s.classMembers)
    .where(and(inArray(s.classMembers.classId, mine.map(m => m.classId)), eq(s.classMembers.role, 'student')))
  return [...new Set(rows.map(r => r.userId))]
}
