import { and, eq, inArray } from 'drizzle-orm'
import Papa from 'papaparse'
import { withContext } from '@/db'
import * as s from '@/db/schema'
import { audit } from '@/server/audit'
import { fail } from '@/server/errors'
import { contentContext, type Actor } from '@/server/permissions'
import { QUESTION_TYPES, type QuestionType } from '@/lib/question-types'
import { createQuestion, getBank, type CreateQuestionInput } from './service'

/**
 * Bulk import format (CSV, or the first sheet of an XLSX). One row per question.
 * Required: type, title, body. Options: option_a … option_f. `correct` holds the answer:
 *   mcq_single "B" · mcq_multiple "A;C" · true_false "true" · numerical "9.81" (+ tolerance, unit)
 *   fill_blank "answer1|alt1;answer2" · short_answer "accepted|alternative"
 */
export const IMPORT_COLUMNS = [
  'type', 'title', 'body', 'option_a', 'option_b', 'option_c', 'option_d', 'option_e', 'option_f', 'correct', 'tolerance', 'unit',
  'difficulty', 'marks', 'estimated_seconds', 'unit_name', 'topic', 'subtopic', 'explanation', 'worked_solution', 'mark_scheme',
  'hints', 'tags', 'source', 'license_status',
] as const

export type ImportRowResult = { row: number; title: string; type: string; ok: boolean; errors: string[] }

export async function parseUpload(file: File): Promise<Record<string, string>[]> {
  if (file.size > 5 * 1024 * 1024) fail('VALIDATION', 'Files must be 5 MB or smaller.')
  const name = file.name.toLowerCase()
  if (name.endsWith('.csv')) {
    const parsed = Papa.parse<Record<string, string>>(await file.text(), { header: true, skipEmptyLines: 'greedy', transformHeader: h => h.trim().toLowerCase() })
    return parsed.data
  }
  if (name.endsWith('.xlsx')) {
    const ExcelJS = (await import('exceljs')).default
    const wb = new ExcelJS.Workbook()
    await wb.xlsx.load(Buffer.from(await file.arrayBuffer()) as never)
    const ws = wb.worksheets[0]
    if (!ws) return []
    const headers: string[] = []
    ws.getRow(1).eachCell((c, col) => { headers[col] = String(c.text ?? '').trim().toLowerCase() })
    const rows: Record<string, string>[] = []
    ws.eachRow((r, idx) => {
      if (idx === 1) return
      const o: Record<string, string> = {}
      r.eachCell({ includeEmpty: true }, (c, col) => { if (headers[col]) o[headers[col]] = String(c.text ?? '').trim() })
      if (Object.values(o).some(Boolean)) rows.push(o)
    })
    return rows
  }
  return fail('VALIDATION', 'Upload a .csv or .xlsx file.')
}

const LETTERS = ['a', 'b', 'c', 'd', 'e', 'f']
const split = (v: string | undefined, sep: string) => (v ?? '').split(sep).map(x => x.trim()).filter(Boolean)

function toInput(r: Record<string, string>, bankId: string, subjectId: string | null, topicIds: Map<string, { unitId: string; topicId: string }>, subtopicIds: Map<string, string>): { input?: CreateQuestionInput; errors: string[] } {
  const errors: string[] = []
  const type = (r.type ?? '').trim().toLowerCase() as QuestionType
  if (!QUESTION_TYPES.includes(type)) errors.push(`Unknown type "${r.type}".`)
  if (!r.title?.trim()) errors.push('Missing title.')
  if (!r.body?.trim()) errors.push('Missing body.')
  const optionTexts = LETTERS.map(l => r[`option_${l}`]?.trim()).filter((x): x is string => Boolean(x))
  const correct = (r.correct ?? '').trim()
  const content: CreateQuestionInput['content'] = {
    title: r.title?.trim() ?? '', body: r.body?.trim() ?? '',
    explanation: r.explanation || null, workedSolution: r.worked_solution || null, markScheme: r.mark_scheme || null,
    hints: split(r.hints, '|'), options: [], correctAnswer: {}, answerConfig: {},
  }
  if (['mcq_single', 'mcq_multiple', 'assertion_reason'].includes(type)) {
    const correctLetters = split(correct.toLowerCase(), ';')
    content.options = optionTexts.map((t, i) => ({ label: LETTERS[i].toUpperCase(), content: t, isCorrect: correctLetters.includes(LETTERS[i]) }))
    if (correctLetters.some(l => !LETTERS.slice(0, optionTexts.length).includes(l))) errors.push(`"correct" refers to a missing option (${correct}).`)
  } else if (type === 'true_false') {
    if (!['true', 'false'].includes(correct.toLowerCase())) errors.push('For true_false, "correct" must be true or false.')
    content.correctAnswer = { value: correct.toLowerCase() === 'true' }
  } else if (type === 'numerical') {
    const v = Number(correct)
    if (!Number.isFinite(v)) errors.push('For numerical, "correct" must be a number.')
    content.correctAnswer = { value: v, tolerance: r.tolerance ? Number(r.tolerance) : 0, ...(r.unit ? { unit: r.unit } : {}) }
  } else if (type === 'fill_blank') {
    content.correctAnswer = { blanks: split(correct, ';').map(b => ({ accepted: split(b, '|') })) }
  } else if (type === 'short_answer' && correct) {
    content.correctAnswer = { accepted: split(correct, '|') }
  }
  let topicId: string | null = null, unitId: string | null = null, subtopicId: string | null = null
  if (r.topic?.trim()) {
    const hit = topicIds.get(r.topic.trim().toLowerCase())
    if (!hit) errors.push(`Topic "${r.topic}" was not found in this bank's subject.`)
    else { topicId = hit.topicId; unitId = hit.unitId }
  }
  if (r.subtopic?.trim()) {
    subtopicId = subtopicIds.get(`${topicId}:${r.subtopic.trim().toLowerCase()}`) ?? null
    if (!subtopicId) errors.push(`Subtopic "${r.subtopic}" was not found under that topic.`)
  }
  const num = (v: string | undefined, d: number) => (v?.trim() ? Number(v) : d)
  return {
    errors,
    input: errors.length ? undefined : {
      bankId, type, content,
      classification: {
        subjectId, unitId, topicId, subtopicId,
        difficulty: num(r.difficulty, 3), marks: num(r.marks, 1), estimatedSeconds: num(r.estimated_seconds, 90),
        tags: split(r.tags, ';'), source: r.source || null,
        licenseStatus: (r.license_status || 'original') as 'original',
      },
    },
  }
}

/**
 * Validate every row; when `commit` is true and all rows are valid, create every question in
 * ONE transaction (all or nothing) as drafts that then go through the normal review workflow.
 */
export async function importQuestions(actor: Actor, bankId: string, rows: Record<string, string>[], commit: boolean) {
  if (!rows.length) fail('VALIDATION', 'The file has no question rows.')
  if (rows.length > 1000) fail('VALIDATION', 'Import at most 1,000 questions at a time.')
  const bank = await getBank(actor, bankId)
  const ctx = contentContext(actor, bank.institutionId, 'write')
  const subjectId = bank.subjectId
  return withContext(ctx, async tx => {
    const topicIds = new Map<string, { unitId: string; topicId: string }>()
    const subtopicIds = new Map<string, string>()
    if (subjectId) {
      const units = await tx.select().from(s.curriculumUnits).where(eq(s.curriculumUnits.subjectId, subjectId))
      const topics = units.length ? await tx.select().from(s.topics).where(inArray(s.topics.unitId, units.map(u => u.id))) : []
      for (const t of topics) { topicIds.set(t.name.toLowerCase(), { unitId: t.unitId, topicId: t.id }); if (t.code) topicIds.set(t.code.toLowerCase(), { unitId: t.unitId, topicId: t.id }) }
      const subs = topics.length ? await tx.select().from(s.subtopics).where(inArray(s.subtopics.topicId, topics.map(t => t.id))) : []
      for (const st of subs) subtopicIds.set(`${st.topicId}:${st.name.toLowerCase()}`, st.id)
    }
    const prepared = rows.map((r, i) => ({ i, r, ...toInput(r, bankId, subjectId, topicIds, subtopicIds) }))
    const results: ImportRowResult[] = prepared.map(p => ({ row: p.i + 2, title: p.r.title ?? '', type: p.r.type ?? '', ok: !p.errors.length, errors: p.errors }))
    if (!commit || results.some(r => !r.ok)) return { committed: false, results }
    for (const p of prepared) {
      try {
        await createQuestion(actor, p.input!, tx)
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e)
        results[p.i] = { ...results[p.i], ok: false, errors: [msg] }
        // Abort the whole import so nothing partial is saved.
        throw Object.assign(new Error('IMPORT_ABORTED'), { results })
      }
    }
    await audit(tx, { actorId: actor.id, institutionId: bank.institutionId, action: 'question.bulk_imported', entityType: 'question_bank', entityId: bankId, after: { count: rows.length } })
    return { committed: true, results }
  }).catch(e => {
    if (e instanceof Error && e.message === 'IMPORT_ABORTED') return { committed: false, results: (e as Error & { results: ImportRowResult[] }).results }
    throw e
  })
}

/** Export published questions of a bank as CSV in the same format (authorised members only). */
export async function exportBankCsv(actor: Actor, bankId: string) {
  const bank = await getBank(actor, bankId)
  return withContext(contentContext(actor, bank.institutionId, 'read'), async tx => {
    const qs = await tx.select({ q: s.questions, v: s.questionVersions, topic: s.topics.name, subtopic: s.subtopics.name })
      .from(s.questions).innerJoin(s.questionVersions, eq(s.questionVersions.id, s.questions.publishedVersionId))
      .leftJoin(s.topics, eq(s.topics.id, s.questions.topicId)).leftJoin(s.subtopics, eq(s.subtopics.id, s.questions.subtopicId))
      .where(and(eq(s.questions.bankId, bankId)))
    const rows = []
    for (const { q, v, topic, subtopic } of qs) {
      const opts = await tx.select().from(s.answerOptions).where(eq(s.answerOptions.versionId, v.id))
      const ca = v.correctAnswer as Record<string, unknown>
      const correct = opts.length ? opts.filter(o => o.isCorrect).map(o => o.label).join(';')
        : 'value' in ca ? String(ca.value) : Array.isArray(ca.blanks) ? (ca.blanks as { accepted: string[] }[]).map(b => b.accepted.join('|')).join(';')
        : Array.isArray(ca.accepted) ? (ca.accepted as string[]).join('|') : ''
      const row: Record<string, string> = {
        type: q.type, title: v.title, body: v.body, correct, tolerance: ca.tolerance !== undefined ? String(ca.tolerance) : '', unit: String(ca.unit ?? ''),
        difficulty: String(q.difficulty), marks: String(q.marks), estimated_seconds: String(q.estimatedSeconds), unit_name: '', topic: topic ?? '', subtopic: subtopic ?? '',
        explanation: v.explanation ?? '', worked_solution: v.workedSolution ?? '', mark_scheme: v.markScheme ?? '', hints: v.hints.join('|'), tags: '', source: q.source ?? '', license_status: q.licenseStatus,
      }
      opts.forEach((o, i) => { if (i < 6) row[`option_${LETTERS[i]}`] = o.content })
      rows.push(row)
    }
    await audit(tx, { actorId: actor.id, institutionId: bank.institutionId, action: 'question.exported', entityType: 'question_bank', entityId: bankId, after: { count: rows.length } })
    // Neutralise spreadsheet formula injection (cells starting with = + - @).
    const safe = (v: string) => (/^[=+\-@\t\r]/.test(v) ? `'${v}` : v)
    return Papa.unparse({ fields: [...IMPORT_COLUMNS], data: rows.map(r => IMPORT_COLUMNS.map(c => safe(r[c] ?? ''))) })
  })
}

