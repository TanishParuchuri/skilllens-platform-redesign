'use server'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { asc, eq, inArray } from 'drizzle-orm'
import { db } from '@/db'
import * as s from '@/db/schema'
import { requireUser } from '@/server/auth/current'
import { actorFrom } from '@/server/auth/actor'
import { resolveBoardRequest } from '@/server/admin/board-requests'
import { createNode, setNodeStatus, updateNode } from '@/server/curriculum/service'
import { fail, toResult, type ActionResult } from '@/server/errors'
import type { Actor } from '@/server/permissions'
import { importQuestions, parseUpload } from '@/server/questions/import'
import { uploadMedia } from '@/server/storage/media'
import { createBank, createQuestion, saveQuestion, transitionQuestion, updateBank } from '@/server/questions/service'
import { isLevelKey, type LevelKey } from '@/lib/curriculum-levels'

async function actor(): Promise<Actor> {
  return actorFrom(await requireUser())
}
const fields = (fd: FormData) => Object.fromEntries([...fd.entries()].filter(([k]) => !k.startsWith('$')).map(([k, v]) => [k, String(v)]))
function level(l: string): LevelKey { if (!isLevelKey(l)) throw new Error('Unknown level'); return l }

/* Curriculum */
export async function createNodeAction(lvl: string, parentId: string | null, _: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const r = await toResult(async () => { await createNode(await actor(), level(lvl), parentId, fields(fd)) }, 'Added.')
  if (r.ok) revalidatePath('/admin/curriculum', 'layout')
  return r
}
export async function updateNodeAction(lvl: string, id: string, _: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const r = await toResult(async () => { await updateNode(await actor(), level(lvl), id, fields(fd)) }, 'Saved.')
  if (r.ok) revalidatePath('/admin/curriculum', 'layout')
  return r
}
export async function setNodeStatusAction(lvl: string, id: string, status: 'active' | 'archived'): Promise<ActionResult> {
  const r = await toResult(async () => { await setNodeStatus(await actor(), level(lvl), id, status) })
  if (r.ok) revalidatePath('/admin/curriculum', 'layout')
  return r
}

/* Board requests */
export async function resolveBoardRequestAction(id: string, _: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const a = fd.get('$action')
  const note = String(fd.get('$note') ?? '') || undefined
  const r = await toResult(async () => {
    if (a === 'create') await resolveBoardRequest(await actor(), id, { action: 'create', board: fields(fd), note })
    else if (a === 'merge') await resolveBoardRequest(await actor(), id, { action: 'merge', boardId: String(fd.get('$boardId')), note })
    else await resolveBoardRequest(await actor(), id, { action: 'reject', note: note ?? 'Not supported at the moment.' })
  }, 'Request resolved and the student has been notified.')
  if (r.ok) revalidatePath('/admin/board-requests')
  return r
}

/* Banks */
export async function createBankAction(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const r = await toResult(async () => { await createBank(await actor(), fields(fd) as never) }, 'Bank created.')
  if (r.ok) revalidatePath('/admin/banks')
  return r
}
export async function setBankStatusAction(id: string, status: 'active' | 'archived' | 'draft'): Promise<ActionResult> {
  const r = await toResult(async () => { await updateBank(await actor(), id, { status }) })
  if (r.ok) revalidatePath('/admin/banks')
  return r
}

/* Questions */
export async function createQuestionAction(payload: unknown, base = '/admin') {
  let id = ''
  const r = await toResult(async () => {
    const res = await createQuestion(await actor(), payload as never)
    id = res.question.id
    return { duplicates: res.duplicates }
  })
  if (r.ok) redirect(`${['/admin', '/school', '/teach'].includes(base) ? base : '/admin'}/questions/${id}?created=1${(r.data as { duplicates: unknown[] }).duplicates.length ? '&dupes=1' : ''}`)
  return r
}
export async function saveQuestionAction(id: string, payload: unknown): Promise<ActionResult> {
  const r = await toResult(async () => { await saveQuestion(await actor(), id, payload as never) }, 'Saved as a new version.')
  if (r.ok) revalidatePath(`/admin/questions/${id}`)
  return r
}
export async function transitionAction(id: string, to: string, note?: string): Promise<ActionResult> {
  const r = await toResult(async () => { await transitionQuestion(await actor(), id, to as never, note) })
  if (r.ok) revalidatePath(`/admin/questions/${id}`)
  return r
}

/** Curriculum tree for a subject, used by the question editor's classification pickers. */
export async function subjectTreeAction(subjectId: string) {
  await actor()
  const units = await db.select().from(s.curriculumUnits).where(eq(s.curriculumUnits.subjectId, subjectId)).orderBy(asc(s.curriculumUnits.sortOrder))
  const topics = units.length ? await db.select().from(s.topics).where(inArray(s.topics.unitId, units.map(u => u.id))).orderBy(asc(s.topics.sortOrder)) : []
  const subs = topics.length ? await db.select().from(s.subtopics).where(inArray(s.subtopics.topicId, topics.map(t => t.id))).orderBy(asc(s.subtopics.sortOrder)) : []
  const levels = await db.select().from(s.courseLevels).where(eq(s.courseLevels.subjectId, subjectId)).orderBy(asc(s.courseLevels.sortOrder))
  return {
    levels: levels.map(l => ({ id: l.id, name: l.name })),
    units: units.map(u => ({ id: u.id, name: u.name, topics: topics.filter(t => t.unitId === u.id).map(t => ({ id: t.id, name: t.name, subtopics: subs.filter(x => x.topicId === t.id).map(x => ({ id: x.id, name: x.name })) })) })),
  }
}

/* Import */
export async function importAction(_: unknown, fd: FormData) {
  return toResult(async () => {
    const file = fd.get('file')
    if (!(file instanceof File) || !file.size) fail('VALIDATION', 'Choose a CSV or XLSX file to upload.')
    const rows = await parseUpload(file as File)
    return importQuestions(await actor(), String(fd.get('bankId')), rows, fd.get('commit') === '1')
  })
}

/* Media */
export async function uploadMediaAction(institutionId: string | null, fd: FormData) {
  return toResult(async () => {
    const file = fd.get('file')
    if (!(file instanceof File)) fail('VALIDATION', 'Choose a file.')
    return uploadMedia(await actor(), institutionId, file as File)
  })
}
