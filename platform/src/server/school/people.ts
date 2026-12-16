import { and, desc, eq, inArray, isNull, sql } from 'drizzle-orm'
import { z } from 'zod'
import { asSystem, withContext, type Tx } from '@/db'
import * as s from '@/db/schema'
import { audit } from '@/server/audit'
import { sendEmail } from '@/server/email'
import { templates } from '@/server/email/templates'
import { env } from '@/server/env'
import { fail } from '@/server/errors'
import { randomToken, sha256 } from '@/server/security/crypto'
import { rateLimit } from '@/server/security/rateLimit'
import type { Actor } from '@/server/permissions'
import { ALL_PERMISSIONS, type SchoolPermission } from '@/lib/school-permissions'
import { getInstitution, need, staffAccess, type StaffAccess } from './access'

const INVITE_DAYS = 14

function validated<S extends z.ZodType>(schema: S, input: unknown): z.output<S> {
  const r = schema.safeParse(input)
  if (!r.success) {
    const fieldErrors: Record<string, string[]> = {}
    for (const i of r.error.issues) (fieldErrors[i.path.join('.') || '_'] ??= []).push(i.message)
    fail('VALIDATION', r.error.issues[0]?.message ?? 'Please correct the highlighted fields.', fieldErrors)
  }
  return r.data as z.output<S>
}
const blankToNull = (v: unknown) => (v === '' || v === undefined ? null : v)
const optUuid = z.preprocess(blankToNull, z.string().uuid().nullable()).optional()

export const inviteSchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email address.'),
  fullName: z.preprocess(blankToNull, z.string().trim().min(2).max(120).nullable()).optional(),
  role: z.enum(['student', 'teacher', 'department_head', 'institution_admin']),
  departmentId: optUuid,
  academicYearId: optUuid,
  externalId: z.preprocess(blankToNull, z.string().trim().max(60).nullable()).optional(),
  classIds: z.array(z.string().uuid()).max(20).default([]),
  permissions: z.array(z.enum(ALL_PERMISSIONS as [SchoolPermission, ...SchoolPermission[]])).nullable().optional(),
})
export type InviteInput = z.input<typeof inviteSchema>

/** Department, classes and academic year must belong to this institution (never trust ids from the browser). */
async function checkRefs(tx: Tx, a: StaffAccess, d: { departmentId?: string | null; classIds?: string[]; academicYearId?: string | null }) {
  if (d.departmentId) {
    const [dep] = await tx.select().from(s.departments).where(and(eq(s.departments.id, d.departmentId), eq(s.departments.institutionId, a.institutionId)))
    if (!dep) fail('VALIDATION', 'Unknown department.', { departmentId: ['Not part of this institution.'] })
  }
  if (d.classIds?.length) {
    const cls = await tx.select({ id: s.classGroups.id }).from(s.classGroups).where(and(inArray(s.classGroups.id, d.classIds), eq(s.classGroups.institutionId, a.institutionId)))
    if (cls.length !== new Set(d.classIds).size) fail('VALIDATION', 'Unknown class.', { classIds: ['Not part of this institution.'] })
  }
  if (d.academicYearId) {
    const [y] = await tx.select().from(s.academicYears).where(eq(s.academicYears.id, d.academicYearId))
    if (!y) fail('VALIDATION', 'Unknown academic year.')
  }
}

function permForRole(role: string): SchoolPermission {
  return role === 'student' ? 'manage_students' : 'manage_teachers'
}

/** Create (or refresh) an invitation inside an existing transaction. Returns the raw token for the email. */
async function writeInvitation(tx: Tx, a: StaffAccess, d: z.output<typeof inviteSchema>) {
  await checkRefs(tx, a, d)
  // Already an active member with this role?
  const [existingUser] = await tx.select({ id: s.users.id }).from(s.users).where(sql`lower(${s.users.email}) = ${d.email}`).limit(1)
  if (existingUser) {
    const [m] = await tx.select().from(s.institutionMemberships).where(and(
      eq(s.institutionMemberships.institutionId, a.institutionId), eq(s.institutionMemberships.userId, existingUser.id),
      eq(s.institutionMemberships.role, d.role), eq(s.institutionMemberships.status, 'active'),
    ))
    if (m) return { skipped: 'Already an active member.' as const }
  }
  const token = randomToken(32)
  const expiresAt = new Date(Date.now() + INVITE_DAYS * 86_400_000)
  const values = {
    fullName: d.fullName, departmentId: d.departmentId, academicYearId: d.academicYearId, externalId: d.externalId,
    classIds: d.classIds, permissions: d.role === 'student' || d.role === 'institution_admin' ? null : d.permissions ?? null,
    tokenHash: sha256(token), expiresAt, invitedBy: a.actorId, lastSentAt: new Date(), status: 'pending' as const,
  }
  const [pending] = await tx.select().from(s.institutionInvitations).where(and(
    eq(s.institutionInvitations.institutionId, a.institutionId), sql`lower(${s.institutionInvitations.email}) = ${d.email}`,
    eq(s.institutionInvitations.role, d.role), eq(s.institutionInvitations.status, 'pending'),
  ))
  const [inv] = pending
    ? await tx.update(s.institutionInvitations).set(values).where(eq(s.institutionInvitations.id, pending.id)).returning()
    : await tx.insert(s.institutionInvitations).values({ ...values, institutionId: a.institutionId, email: d.email, role: d.role }).returning()
  await audit(tx, { actorId: a.actorId, institutionId: a.institutionId, action: 'invitation.sent', entityType: 'invitation', entityId: inv.id, after: { email: d.email, role: d.role } })
  return { invitation: inv, token }
}

async function emailInvitation(institutionName: string, inviterName: string, inv: { email: string; fullName: string | null; role: string }, token: string) {
  const url = `${env.APP_URL}/invite/${encodeURIComponent(token)}`
  const t = templates.invitation(inv.fullName ?? '', institutionName, inviterName, inv.role, url)
  await sendEmail({ to: inv.email, template: 'invitation', ...t, secrets: [token, encodeURIComponent(token)] })
}

async function inviterName(actorId: string) {
  const [u] = await asSystem(tx => tx.select({ n: s.users.fullName }).from(s.users).where(eq(s.users.id, actorId)))
  return u?.n ?? 'Your institution'
}

export async function inviteMember(actor: Actor, institutionId: string, input: InviteInput) {
  const a = staffAccess(actor, institutionId)
  const d = validated(inviteSchema, input)
  need(a, permForRole(d.role))
  if (d.role === 'institution_admin' && a.role !== 'institution_admin') fail('FORBIDDEN', 'Only institution administrators can invite administrators.')
  await rateLimit(`invite:${institutionId}`, 500, 3600)
  const res = await withContext(a.ctx, tx => writeInvitation(tx, a, d))
  if ('skipped' in res) fail('CONFLICT', `${d.email} is already an active ${d.role.replace('_', ' ')} here.`)
  const inst = await getInstitution(institutionId)
  await emailInvitation(inst.name, await inviterName(actor.id), res.invitation!, res.token!)
  return { invitationId: res.invitation!.id, _token: res.token! }
}

export async function resendInvitation(actor: Actor, institutionId: string, invitationId: string) {
  const a = staffAccess(actor, institutionId)
  return withContext(a.ctx, async tx => {
    const [inv] = await tx.select().from(s.institutionInvitations).where(and(eq(s.institutionInvitations.id, invitationId), eq(s.institutionInvitations.institutionId, institutionId)))
    if (!inv) fail('NOT_FOUND', 'Invitation not found.')
    need(a, permForRole(inv!.role))
    if (inv!.status !== 'pending') fail('INVALID_STATE', 'Only pending invitations can be resent.')
    if (inv!.lastSentAt && Date.now() - inv!.lastSentAt.getTime() < 60_000) fail('RATE_LIMITED', 'Please wait a minute before resending.')
    const token = randomToken(32)
    await tx.update(s.institutionInvitations).set({ tokenHash: sha256(token), lastSentAt: new Date(), expiresAt: new Date(Date.now() + INVITE_DAYS * 86_400_000) }).where(eq(s.institutionInvitations.id, inv!.id))
    const inst = await getInstitution(institutionId)
    await emailInvitation(inst.name, await inviterName(actor.id), inv!, token)
    return { _token: token }
  })
}

export async function revokeInvitation(actor: Actor, institutionId: string, invitationId: string) {
  const a = staffAccess(actor, institutionId)
  return withContext(a.ctx, async tx => {
    const [inv] = await tx.select().from(s.institutionInvitations).where(and(eq(s.institutionInvitations.id, invitationId), eq(s.institutionInvitations.institutionId, institutionId)))
    if (!inv) fail('NOT_FOUND', 'Invitation not found.')
    need(a, permForRole(inv!.role))
    await tx.update(s.institutionInvitations).set({ status: 'revoked' }).where(eq(s.institutionInvitations.id, inv!.id))
    await audit(tx, { actorId: actor.id, institutionId, action: 'invitation.revoked', entityType: 'invitation', entityId: inv!.id })
  })
}

/* ───────── Accepting an invitation ───────── */

/** Public preview for the /invite page. Reveals only the institution, role and a masked email. */
export async function invitationPreview(token: string) {
  if (!token || token.length > 128) return null
  const [row] = await asSystem(tx => tx.select({ inv: s.institutionInvitations, inst: s.institutions.name })
    .from(s.institutionInvitations).innerJoin(s.institutions, eq(s.institutions.id, s.institutionInvitations.institutionId))
    .where(eq(s.institutionInvitations.tokenHash, sha256(token))).limit(1))
  if (!row) return null
  const [name, domain] = row.inv.email.split('@')
  const expired = row.inv.expiresAt < new Date()
  return {
    institution: row.inst, role: row.inv.role, fullName: row.inv.fullName, email: row.inv.email,
    maskedEmail: `${name.slice(0, 2)}${'•'.repeat(Math.max(1, name.length - 2))}@${domain}`,
    status: row.inv.status === 'pending' && expired ? 'expired' : row.inv.status,
  }
}

export async function acceptInvitation(token: string, userId: string) {
  return asSystem(async tx => {
    const [inv] = await tx.select().from(s.institutionInvitations).where(eq(s.institutionInvitations.tokenHash, sha256(token))).for('update').limit(1)
    if (!inv) fail('NOT_FOUND', 'This invitation link is not valid.')
    if (inv!.status !== 'pending') fail('INVALID_STATE', `This invitation has already been ${inv!.status}.`)
    if (inv!.expiresAt < new Date()) fail('INVALID_STATE', 'This invitation has expired. Ask your institution to send a new one.')
    const [u] = await tx.select().from(s.users).where(eq(s.users.id, userId))
    if (!u?.emailVerifiedAt) fail('EMAIL_NOT_VERIFIED', 'Verify your email before joining.')
    if (u!.email.toLowerCase() !== inv!.email.toLowerCase()) fail('FORBIDDEN', `This invitation was sent to a different email address. Log in as ${inv!.email} to accept it.`)
    const staff = inv!.role !== 'student'
    if (staff && u!.userType === 'student') fail('FORBIDDEN', 'This is a staff invitation; it needs a teacher or institution account.')
    if (!staff && u!.userType !== 'student') fail('FORBIDDEN', 'This is a student invitation; it needs a student account.')
    const [m] = await tx.insert(s.institutionMemberships).values({
      institutionId: inv!.institutionId, userId, role: inv!.role, departmentId: inv!.departmentId, invitedBy: inv!.invitedBy,
      permissions: inv!.permissions, academicYearId: inv!.academicYearId, externalId: inv!.externalId,
    }).onConflictDoUpdate({
      target: [s.institutionMemberships.institutionId, s.institutionMemberships.userId, s.institutionMemberships.role],
      set: { status: 'active', deactivatedAt: null, departmentId: inv!.departmentId, permissions: inv!.permissions, academicYearId: inv!.academicYearId, externalId: inv!.externalId },
    }).returning()
    for (const classId of inv!.classIds) {
      await tx.insert(s.classMembers).values({ classId, userId, institutionId: inv!.institutionId, role: inv!.role === 'student' ? 'student' : 'teacher' }).onConflictDoNothing()
    }
    await tx.update(s.institutionInvitations).set({ status: 'accepted', acceptedAt: new Date(), acceptedUserId: userId }).where(eq(s.institutionInvitations.id, inv!.id))
    if (staff) {
      // Staff don't need the student onboarding: their profile is the institution's.
      await tx.update(s.userProfiles).set({ onboardingStep: 'done', onboardingCompletedAt: sql`coalesce(${s.userProfiles.onboardingCompletedAt}, now())` }).where(eq(s.userProfiles.userId, userId))
    }
    await audit(tx, { actorId: userId, institutionId: inv!.institutionId, action: 'invitation.accepted', entityType: 'membership', entityId: m.id, after: { role: inv!.role } })
    return { institutionId: inv!.institutionId, role: inv!.role }
  })
}

/** Pending invitations addressed to this user's email (shown after sign-in). */
export async function pendingInvitationsFor(email: string) {
  return asSystem(tx => tx.select({ id: s.institutionInvitations.id, role: s.institutionInvitations.role, institution: s.institutions.name, expiresAt: s.institutionInvitations.expiresAt })
    .from(s.institutionInvitations).innerJoin(s.institutions, eq(s.institutions.id, s.institutionInvitations.institutionId))
    .where(and(sql`lower(${s.institutionInvitations.email}) = ${email.toLowerCase()}`, eq(s.institutionInvitations.status, 'pending'), sql`${s.institutionInvitations.expiresAt} > now()`)))
}

/* ───────── Directory: students and staff ───────── */

export const directoryFilterSchema = z.object({
  q: z.preprocess(blankToNull, z.string().trim().max(120).nullable()).optional(),
  classId: optUuid.optional(), departmentId: optUuid.optional(), academicYearId: optUuid.optional(),
  status: z.preprocess(blankToNull, z.enum(['active', 'invited', 'deactivated', 'unverified']).nullable()).optional(),
})

export type DirectoryRow = {
  key: string; kind: 'member' | 'invitation'; id: string; userId: string | null; fullName: string | null; email: string
  role: string; status: 'active' | 'invited' | 'deactivated' | 'expired' | 'revoked'; emailVerified: boolean | null
  externalId: string | null; departmentId: string | null; academicYearId: string | null; classIds: string[]
  permissions: string[] | null; lastLoginAt: Date | null; joinedAt: Date
}

/**
 * Members and invitations in one list. Students are visible to staff with view_all_students
 * or manage_students; teachers without it see only students in classes they teach.
 */
export async function directory(actor: Actor, institutionId: string, kind: 'students' | 'staff', input: z.input<typeof directoryFilterSchema> = {}) {
  const a = staffAccess(actor, institutionId)
  const f = validated(directoryFilterSchema, input)
  if (kind === 'staff') need(a, 'manage_teachers')
  const roles = kind === 'students' ? ['student'] as const : ['teacher', 'department_head', 'institution_admin'] as const
  return withContext(a.ctx, async tx => {
    const members = await tx.select({ m: s.institutionMemberships, u: s.users }).from(s.institutionMemberships)
      .innerJoin(s.users, eq(s.users.id, s.institutionMemberships.userId))
      .where(and(eq(s.institutionMemberships.institutionId, institutionId), inArray(s.institutionMemberships.role, [...roles]), isNull(s.users.deletedAt)))
    const classLinks = await tx.select().from(s.classMembers).where(eq(s.classMembers.institutionId, institutionId))
    const invitations = (kind === 'students' ? a.perms.has('manage_students') : true)
      ? await tx.select().from(s.institutionInvitations).where(and(eq(s.institutionInvitations.institutionId, institutionId), inArray(s.institutionInvitations.role, [...roles]), inArray(s.institutionInvitations.status, ['pending'])))
      : []
    let visibleStudentIds: Set<string> | null = null
    if (kind === 'students' && !a.perms.has('view_all_students') && !a.perms.has('manage_students')) {
      const mine = classLinks.filter(c => c.userId === actor.id && c.role !== 'student').map(c => c.classId)
      visibleStudentIds = new Set(classLinks.filter(c => mine.includes(c.classId) && c.role === 'student').map(c => c.userId))
    }
    const rows: DirectoryRow[] = [
      ...members.filter(({ m }) => !visibleStudentIds || visibleStudentIds.has(m.userId)).map(({ m, u }) => ({
        key: `m-${m.id}`, kind: 'member' as const, id: m.id, userId: u.id, fullName: u.fullName, email: u.email, role: m.role,
        status: m.status === 'active' ? 'active' as const : 'deactivated' as const, emailVerified: Boolean(u.emailVerifiedAt),
        externalId: m.externalId, departmentId: m.departmentId, academicYearId: m.academicYearId,
        classIds: classLinks.filter(c => c.userId === u.id).map(c => c.classId), permissions: m.permissions, lastLoginAt: u.lastLoginAt, joinedAt: m.createdAt,
      })),
      ...invitations.map(i => ({
        key: `i-${i.id}`, kind: 'invitation' as const, id: i.id, userId: null, fullName: i.fullName, email: i.email, role: i.role,
        status: i.expiresAt < new Date() ? 'expired' as const : 'invited' as const, emailVerified: null,
        externalId: i.externalId, departmentId: i.departmentId, academicYearId: i.academicYearId, classIds: i.classIds,
        permissions: i.permissions, lastLoginAt: null, joinedAt: i.createdAt,
      })),
    ]
    const q = f.q?.toLowerCase()
    return rows.filter(r =>
      (!q || r.email.toLowerCase().includes(q) || (r.fullName ?? '').toLowerCase().includes(q) || (r.externalId ?? '').toLowerCase().includes(q))
      && (!f.classId || r.classIds.includes(f.classId))
      && (!f.departmentId || r.departmentId === f.departmentId)
      && (!f.academicYearId || r.academicYearId === f.academicYearId)
      && (!f.status || (f.status === 'unverified' ? r.emailVerified === false : f.status === 'invited' ? r.status === 'invited' || r.status === 'expired' : r.status === f.status)),
    ).sort((x, y) => (x.fullName ?? x.email).localeCompare(y.fullName ?? y.email))
  })
}

export const memberUpdateSchema = z.object({
  departmentId: optUuid.optional(), academicYearId: optUuid.optional(),
  externalId: z.preprocess(blankToNull, z.string().trim().max(60).nullable()).optional(),
  classIds: z.array(z.string().uuid()).max(30).optional(),
  role: z.enum(['teacher', 'department_head']).optional(),
  permissions: z.array(z.enum(ALL_PERMISSIONS as [SchoolPermission, ...SchoolPermission[]])).nullable().optional(),
})

/** Edit a member's institution profile (department, year, roll number, classes; staff role and permissions). */
export async function updateMember(actor: Actor, institutionId: string, membershipId: string, input: z.input<typeof memberUpdateSchema>) {
  const a = staffAccess(actor, institutionId)
  const d = validated(memberUpdateSchema, input)
  // Memberships are only writable by institution admins at the database level; a department head can be
  // granted manage_students, so after the permission check below this runs on the trusted path with
  // every statement explicitly filtered to this institution.
  return withContext({ ...a.ctx, bypass: true }, async tx => {
    const [m] = await tx.select().from(s.institutionMemberships).where(and(eq(s.institutionMemberships.id, membershipId), eq(s.institutionMemberships.institutionId, institutionId)))
    if (!m) fail('NOT_FOUND', 'Member not found.')
    need(a, permForRole(m!.role))
    if (m!.role === 'institution_admin' && (d.role || d.permissions !== undefined)) fail('INVALID_STATE', 'Administrators always have every permission.')
    if (m!.userId === actor.id && (d.role || d.permissions !== undefined)) fail('FORBIDDEN', 'You cannot change your own role or permissions.')
    await checkRefs(tx, a, { departmentId: d.departmentId, classIds: d.classIds, academicYearId: d.academicYearId })
    const [row] = await tx.update(s.institutionMemberships).set({
      ...(d.departmentId !== undefined && { departmentId: d.departmentId }),
      ...(d.academicYearId !== undefined && { academicYearId: d.academicYearId }),
      ...(d.externalId !== undefined && { externalId: d.externalId }),
      ...(d.role && m!.role !== 'student' && { role: d.role }),
      ...(d.permissions !== undefined && m!.role !== 'student' && { permissions: d.permissions }),
    }).where(eq(s.institutionMemberships.id, m!.id)).returning()
    if (d.classIds) {
      const role = m!.role === 'student' ? 'student' : 'teacher'
      const current = await tx.select().from(s.classMembers).where(and(eq(s.classMembers.userId, m!.userId), eq(s.classMembers.institutionId, institutionId)))
      const remove = current.filter(c => !d.classIds!.includes(c.classId)).map(c => c.classId)
      if (remove.length) await tx.delete(s.classMembers).where(and(eq(s.classMembers.userId, m!.userId), inArray(s.classMembers.classId, remove)))
      for (const classId of d.classIds.filter(id => !current.some(c => c.classId === id))) {
        await tx.insert(s.classMembers).values({ classId, userId: m!.userId, institutionId, role }).onConflictDoNothing()
      }
    }
    await audit(tx, { actorId: actor.id, institutionId, action: 'membership.updated', entityType: 'membership', entityId: m!.id, before: m!, after: row })
    return row
  })
}

/** Deactivate (or reactivate) a member's access to this institution. Their SkillLens account and history are kept. */
export async function setMemberActive(actor: Actor, institutionId: string, membershipId: string, active: boolean) {
  const a = staffAccess(actor, institutionId)
  return withContext({ ...a.ctx, bypass: true }, async tx => {
    const [m] = await tx.select().from(s.institutionMemberships).where(and(eq(s.institutionMemberships.id, membershipId), eq(s.institutionMemberships.institutionId, institutionId)))
    if (!m) fail('NOT_FOUND', 'Member not found.')
    need(a, permForRole(m!.role))
    if (m!.userId === actor.id) fail('FORBIDDEN', 'You cannot deactivate yourself.')
    if (!active && m!.role === 'institution_admin') {
      const [{ n }] = await tx.select({ n: sql<number>`count(*)::int` }).from(s.institutionMemberships)
        .where(and(eq(s.institutionMemberships.institutionId, institutionId), eq(s.institutionMemberships.role, 'institution_admin'), eq(s.institutionMemberships.status, 'active')))
      if (n <= 1) fail('INVALID_STATE', 'An institution needs at least one active administrator.')
    }
    const [row] = await tx.update(s.institutionMemberships).set({ status: active ? 'active' : 'removed', deactivatedAt: active ? null : new Date() }).where(eq(s.institutionMemberships.id, m!.id)).returning()
    await audit(tx, { actorId: actor.id, institutionId, action: active ? 'membership.reactivated' : 'membership.deactivated', entityType: 'membership', entityId: m!.id })
    return row
  })
}

/* ───────── Bulk student import ───────── */

export const STUDENT_IMPORT_COLUMNS = ['full_name', 'email', 'roll_number', 'class', 'department', 'academic_year'] as const
export type StudentImportRow = { row: number; email: string; fullName: string; ok: boolean; errors: string[]; note?: string }

/**
 * Validate a student roster; when `commit` is true and every row is valid, create all invitations in one
 * transaction and then email them. Class and department are matched by name or code; academic year by label.
 */
export async function importStudents(actor: Actor, institutionId: string, rows: Record<string, string>[], commit: boolean) {
  const a = staffAccess(actor, institutionId)
  need(a, 'manage_students')
  if (!rows.length) fail('VALIDATION', 'The file has no student rows.')
  if (rows.length > 2000) fail('VALIDATION', 'Import at most 2,000 students at a time.')
  const prepared = await withContext(a.ctx, async tx => {
    const classes = await tx.select().from(s.classGroups).where(eq(s.classGroups.institutionId, institutionId))
    const deps = await tx.select().from(s.departments).where(eq(s.departments.institutionId, institutionId))
    const years = await tx.select().from(s.academicYears)
    const seen = new Set<string>()
    return rows.map((r, i) => {
      const errors: string[] = []
      const email = (r.email ?? '').trim().toLowerCase()
      const fullName = (r.full_name ?? r.name ?? '').trim()
      if (!z.string().email().safeParse(email).success) errors.push('Invalid email.')
      if (seen.has(email)) errors.push('Duplicate email in this file.')
      seen.add(email)
      if (fullName.length < 2) errors.push('Missing full name.')
      const classIds: string[] = []
      for (const c of (r.class ?? '').split(';').map(x => x.trim()).filter(Boolean)) {
        const hit = classes.find(k => k.name.toLowerCase() === c.toLowerCase() || k.code?.toLowerCase() === c.toLowerCase())
        if (hit) classIds.push(hit.id); else errors.push(`Class "${c}" doesn't exist yet. Create it first.`)
      }
      let departmentId: string | null = null
      if (r.department?.trim()) {
        departmentId = deps.find(d => d.name.toLowerCase() === r.department.trim().toLowerCase())?.id ?? null
        if (!departmentId) errors.push(`Department "${r.department}" doesn't exist yet.`)
      }
      let academicYearId: string | null = null
      if (r.academic_year?.trim()) {
        const norm = (x: string) => x.replace(/[–—]/g, '-').trim()
        academicYearId = years.find(y => norm(y.label) === norm(r.academic_year))?.id ?? null
        if (!academicYearId) errors.push(`Unknown academic year "${r.academic_year}".`)
      }
      return { row: i + 2, email, fullName, errors, input: { email, fullName, role: 'student' as const, classIds, departmentId, academicYearId, externalId: (r.roll_number ?? '').trim() || null } }
    })
  })
  const results: StudentImportRow[] = prepared.map(p => ({ row: p.row, email: p.email, fullName: p.fullName, ok: !p.errors.length, errors: p.errors }))
  if (!commit || results.some(r => !r.ok)) return { committed: false, results }
  const sent = await withContext(a.ctx, async tx => {
    const out: { invitation: typeof s.institutionInvitations.$inferSelect; token: string }[] = []
    for (const [i, p] of prepared.entries()) {
      const res = await writeInvitation(tx, a, validated(inviteSchema, p.input))
      if ('skipped' in res) results[i].note = res.skipped
      else out.push({ invitation: res.invitation!, token: res.token! })
    }
    await audit(tx, { actorId: actor.id, institutionId, action: 'students.imported', entityType: 'institution', entityId: institutionId, after: { rows: rows.length, invited: out.length } })
    return out
  })
  const inst = await getInstitution(institutionId)
  const by = await inviterName(actor.id)
  for (const x of sent) await emailInvitation(inst.name, by, x.invitation, x.token)
  return { committed: true, results, invited: sent.length, _tokens: sent.map(x => ({ email: x.invitation.email, token: x.token })) }
}

export async function recentInvitations(actor: Actor, institutionId: string) {
  const a = staffAccess(actor, institutionId)
  return withContext(a.ctx, tx => tx.select().from(s.institutionInvitations).where(eq(s.institutionInvitations.institutionId, institutionId)).orderBy(desc(s.institutionInvitations.createdAt)).limit(50))
}
