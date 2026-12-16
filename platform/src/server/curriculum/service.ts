import { and, asc, eq, ne, type SQL } from 'drizzle-orm'
import type { PgTable } from 'drizzle-orm/pg-core'
import { z } from 'zod'
import { db, type DbOrTx } from '@/db'
import * as s from '@/db/schema'
import { audit } from '@/server/audit'
import { AppError, fail } from '@/server/errors'
import { LEVELS, type FieldDef, type LevelKey } from '@/lib/curriculum-levels'
import { can, type Actor } from '@/server/permissions'

function assertCanManage(actor: Actor) {
  if (!can.manageCurriculum(actor)) fail('FORBIDDEN', 'Only SkillLens curriculum administrators can change the curriculum.')
}

/* eslint-disable @typescript-eslint/no-explicit-any */
type AnyTable = PgTable & Record<string, any>

export const TABLES: Record<LevelKey, AnyTable> = {
  board: s.educationBoards as AnyTable,
  qualification: s.qualifications as AnyTable,
  academic_level: s.academicLevels as AnyTable,
  exam_session: s.examinationSessions as AnyTable,
  paper: s.papers as AnyTable,
  subject: s.subjects as AnyTable,
  course_level: s.courseLevels as AnyTable,
  unit: s.curriculumUnits as AnyTable,
  topic: s.topics as AnyTable,
  subtopic: s.subtopics as AnyTable,
  objective: s.learningObjectives as AnyTable,
  academic_year: s.academicYears as AnyTable,
}

const SELECT_ENUMS: Record<string, readonly string[]> = {
  category: s.boardCategory.enumValues,
  scoringSystem: s.scoringSystem.enumValues,
}

function fieldSchema(f: FieldDef): z.ZodType {
  const emptyToNull = (v: unknown) => (v === '' || v === undefined ? null : v)
  let base: z.ZodType
  switch (f.type) {
    case 'number':
      base = z.preprocess(emptyToNull, z.coerce.number().int().min(-100000).max(100000).nullable())
      break
    case 'checkbox':
      return z.preprocess(v => v === true || v === 'on' || v === 'true', z.boolean())
    case 'json':
      return z.preprocess(v => {
        if (v === '' || v == null) return {}
        if (typeof v === 'string') {
          try { return JSON.parse(v) } catch { return Symbol('invalid') }
        }
        return v
      }, z.record(z.string(), z.unknown(), { error: 'Must be a valid JSON object.' }))
    case 'select':
      base = z.preprocess(emptyToNull, z.enum(SELECT_ENUMS[f.name] as [string, ...string[]]).nullable())
      break
    case 'date':
      base = z.preprocess(emptyToNull, z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD.').nullable())
      break
    case 'ref':
      base = z.preprocess(emptyToNull, z.string().uuid().nullable())
      break
    default:
      base = z.preprocess(v => (typeof v === 'string' ? v.trim() : v), z.preprocess(emptyToNull, z.string().max(f.type === 'textarea' ? 5000 : 200).nullable()))
  }
  return f.required
    ? base.refine(v => v !== null && v !== undefined, { message: `${f.label} is required.` })
    : base
}

export function parseLevelInput(level: LevelKey, input: Record<string, unknown>, partial = false) {
  const def = LEVELS[level]
  const shape: Record<string, z.ZodType> = {}
  for (const f of def.fields) shape[f.name] = partial ? fieldSchema(f).optional() : fieldSchema(f)
  const r = z.object(shape).safeParse(input)
  if (!r.success) {
    const fieldErrors: Record<string, string[]> = {}
    for (const i of r.error.issues) (fieldErrors[String(i.path[0] ?? '_')] ??= []).push(i.message)
    fail('VALIDATION', 'Please correct the highlighted fields.', fieldErrors)
  }
  const out = r.data as Record<string, unknown>
  for (const k of Object.keys(out)) if (out[k] === undefined) delete out[k]
  return out
}

export async function getNode(level: LevelKey, id: string, tx: DbOrTx = db) {
  const t = TABLES[level]
  const [row] = await tx.select().from(t).where(eq(t.id, id)).limit(1)
  return (row as Record<string, any>) ?? null
}

export async function listChildren(level: LevelKey, parentId: string | null, opts: { includeArchived?: boolean } = {}) {
  const def = LEVELS[level]
  const t = TABLES[level]
  const conds: SQL[] = []
  if (def.parentField) {
    if (!parentId) fail('VALIDATION', `${def.label} needs a parent.`)
    conds.push(eq(t[def.parentField], parentId!))
  }
  if (!opts.includeArchived) conds.push(ne(t.status, 'archived'))
  const order = 'sortOrder' in t ? [asc(t.sortOrder), asc(t[def.titleField])] : [asc(t[def.titleField])]
  return (await db.select().from(t).where(conds.length ? and(...conds) : undefined).orderBy(...order)) as Record<string, any>[]
}

/** Walk up from a node to the board, for breadcrumbs. */
export async function ancestry(level: LevelKey, id: string) {
  const trail: { level: LevelKey; id: string; title: string }[] = []
  let cur: { level: LevelKey; id: string } | null = { level, id }
  while (cur) {
    const node = await getNode(cur.level, cur.id)
    if (!node) break
    const def: (typeof LEVELS)[LevelKey] = LEVELS[cur.level]
    trail.unshift({ level: cur.level, id: cur.id, title: String(node[def.titleField]) })
    cur = def.parent && def.parentField ? { level: def.parent, id: node[def.parentField] } : null
  }
  return trail
}

/** Ensure 'ref' fields point at nodes that belong to the same subtree (e.g. HL of *this* subject). */
async function checkRefs(level: LevelKey, parentId: string | null, data: Record<string, unknown>) {
  for (const f of LEVELS[level].fields.filter(f => f.type === 'ref')) {
    const v = data[f.name]
    if (!v) continue
    const allowed = await refOptions(level, parentId, f.ref!)
    if (!allowed.some(o => o.value === v)) fail('VALIDATION', `${f.label} does not belong here.`, { [f.name]: ['Invalid choice.'] })
  }
}

/** Options for a 'ref' field, resolved from the node's parent context. */
export async function refOptions(level: LevelKey, parentId: string | null, ref: LevelKey) {
  if (!parentId) return []
  let subjectId: string | null = null
  let qualificationId: string | null = null
  if (level === 'unit') subjectId = parentId
  if (level === 'topic') subjectId = (await getNode('unit', parentId))?.subjectId ?? null
  if (level === 'paper') qualificationId = parentId
  if (ref === 'course_level' && subjectId) {
    return (await listChildren('course_level', subjectId)).map(r => ({ value: r.id as string, label: r.name as string }))
  }
  if (ref === 'subject' && qualificationId) {
    return (await listChildren('subject', qualificationId)).map(r => ({ value: r.id as string, label: r.name as string }))
  }
  return []
}

export async function createNode(actor: Actor, level: LevelKey, parentId: string | null, input: Record<string, unknown>) {
  assertCanManage(actor)
  const actorId = actor.id
  const def = LEVELS[level]
  const data = parseLevelInput(level, input)
  // Blank optional fields fall back to database defaults on create.
  for (const k of Object.keys(data)) if (data[k] === null) delete data[k]
  if (def.parent) {
    if (!parentId) fail('VALIDATION', `${def.label} needs a parent ${LEVELS[def.parent].label.toLowerCase()}.`)
    const parent = await getNode(def.parent, parentId!)
    if (!parent) fail('NOT_FOUND', 'Parent not found.')
    if (parent!.status === 'archived') fail('INVALID_STATE', 'You cannot add to an archived item. Restore it first.')
    data[def.parentField!] = parentId
  }
  await checkRefs(level, parentId, data)
  if (level === 'board') data.createdBy = actorId
  const t = TABLES[level]
  try {
    return await db.transaction(async tx => {
      const [row] = (await tx.insert(t).values(data as any).returning()) as Record<string, any>[]
      await audit(tx, { actorId, action: `curriculum.${level}.created`, entityType: level, entityId: row.id, after: row })
      return row
    })
  } catch (e) {
    throw translateDbError(e, def.label)
  }
}

export async function updateNode(actor: Actor, level: LevelKey, id: string, input: Record<string, unknown>) {
  assertCanManage(actor)
  const actorId = actor.id
  const def = LEVELS[level]
  const before = await getNode(level, id)
  if (!before) fail('NOT_FOUND', `${def.label} not found.`)
  const data = parseLevelInput(level, input, true)
  if (data.sortOrder === null) data.sortOrder = 0
  await checkRefs(level, def.parentField ? before![def.parentField] : null, data)
  const t = TABLES[level]
  try {
    return await db.transaction(async tx => {
      const [row] = (await tx.update(t).set(data as any).where(eq(t.id, id)).returning()) as Record<string, any>[]
      await audit(tx, { actorId, action: `curriculum.${level}.updated`, entityType: level, entityId: id, before: before!, after: row })
      return row
    })
  } catch (e) {
    throw translateDbError(e, def.label)
  }
}

/** Archive keeps history intact (questions, profiles and results keep pointing at it) but hides it from students. */
export async function setNodeStatus(actor: Actor, level: LevelKey, id: string, status: 'active' | 'archived') {
  assertCanManage(actor)
  const actorId = actor.id
  const t = TABLES[level]
  const before = await getNode(level, id)
  if (!before) fail('NOT_FOUND', 'Not found.')
  const patch: Record<string, unknown> = { status }
  if ('archivedAt' in t) patch.archivedAt = status === 'archived' ? new Date() : null
  return db.transaction(async tx => {
    const [row] = (await tx.update(t).set(patch as any).where(eq(t.id, id)).returning()) as Record<string, any>[]
    await audit(tx, { actorId, action: `curriculum.${level}.${status === 'archived' ? 'archived' : 'restored'}`, entityType: level, entityId: id, before: { status: before!.status }, after: { status } })
    return row
  })
}

function translateDbError(e: unknown, label: string) {
  const err = e as { code?: string; cause?: { code?: string } }
  const code = err.code ?? err.cause?.code
  if (code === '23505') return new AppError('CONFLICT', `A ${label.toLowerCase()} with this code or name already exists here.`)
  return e
}

/* ── Read models for onboarding and practice (active items only) ── */

export async function activeBoards() {
  return db.select().from(s.educationBoards).where(eq(s.educationBoards.status, 'active')).orderBy(asc(s.educationBoards.sortOrder), asc(s.educationBoards.name))
}

export async function boardCatalogue(boardId: string) {
  const quals = await db.select().from(s.qualifications)
    .where(and(eq(s.qualifications.boardId, boardId), eq(s.qualifications.status, 'active')))
    .orderBy(asc(s.qualifications.sortOrder), asc(s.qualifications.name))
  return Promise.all(quals.map(async q => {
    const [levels, sessions, subjects] = await Promise.all([
      db.select().from(s.academicLevels).where(and(eq(s.academicLevels.qualificationId, q.id), eq(s.academicLevels.status, 'active'))).orderBy(asc(s.academicLevels.sortOrder)),
      db.select().from(s.examinationSessions).where(and(eq(s.examinationSessions.qualificationId, q.id), eq(s.examinationSessions.status, 'active'))).orderBy(asc(s.examinationSessions.year), asc(s.examinationSessions.month)),
      db.select().from(s.subjects).where(and(eq(s.subjects.qualificationId, q.id), eq(s.subjects.status, 'active'))).orderBy(asc(s.subjects.sortOrder), asc(s.subjects.name)),
    ])
    const subjectsWithLevels = await Promise.all(subjects.map(async sub => ({
      ...sub,
      courseLevels: await db.select().from(s.courseLevels).where(and(eq(s.courseLevels.subjectId, sub.id), eq(s.courseLevels.status, 'active'))).orderBy(asc(s.courseLevels.sortOrder)),
    })))
    return { ...q, levels, sessions, subjects: subjectsWithLevels }
  }))
}

export async function activeAcademicYears() {
  return db.select().from(s.academicYears).where(eq(s.academicYears.status, 'active')).orderBy(asc(s.academicYears.startsOn))
}
