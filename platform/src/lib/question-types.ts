/**
 * Every question type, how it is answered and how it is marked.
 *
 * "Presentation" types (passage, case study, diagram, image, graph, listening, custom) describe
 * what the student sees; they declare a `responseFormat` in answer_config that decides how the
 * answer is captured and marked. That keeps marking logic in one place for all 20 types.
 */
export const QUESTION_TYPES = [
  'mcq_single', 'mcq_multiple', 'true_false', 'fill_blank', 'numerical', 'short_answer', 'long_answer',
  'essay', 'match_following', 'assertion_reason', 'case_study', 'passage_based', 'diagram_based',
  'image_based', 'graph_interpretation', 'coding', 'listening', 'speaking', 'structured', 'custom',
] as const
export type QuestionType = (typeof QUESTION_TYPES)[number]

export const RESPONSE_FORMATS = [
  'mcq_single', 'mcq_multiple', 'true_false', 'fill_blank', 'numerical', 'short_answer', 'long_answer', 'match_following',
] as const
export type ResponseFormat = (typeof RESPONSE_FORMATS)[number] | 'essay' | 'coding' | 'speaking' | 'structured'

export const TYPE_INFO: Record<QuestionType, { label: string; format: ResponseFormat | 'from_config'; needs?: ('stimulus' | 'asset' | 'audio')[] }> = {
  mcq_single: { label: 'Multiple choice (one answer)', format: 'mcq_single' },
  mcq_multiple: { label: 'Multiple select', format: 'mcq_multiple' },
  true_false: { label: 'True or false', format: 'true_false' },
  fill_blank: { label: 'Fill in the blanks', format: 'fill_blank' },
  numerical: { label: 'Numerical response', format: 'numerical' },
  short_answer: { label: 'Short answer', format: 'short_answer' },
  long_answer: { label: 'Long answer', format: 'long_answer' },
  essay: { label: 'Essay', format: 'essay' },
  match_following: { label: 'Match the following', format: 'match_following' },
  assertion_reason: { label: 'Assertion and reasoning', format: 'mcq_single' },
  case_study: { label: 'Case-study based', format: 'from_config', needs: ['stimulus'] },
  passage_based: { label: 'Passage based', format: 'from_config', needs: ['stimulus'] },
  diagram_based: { label: 'Diagram based', format: 'from_config', needs: ['asset'] },
  image_based: { label: 'Image based', format: 'from_config', needs: ['asset'] },
  graph_interpretation: { label: 'Graph interpretation', format: 'from_config', needs: ['asset'] },
  coding: { label: 'Coding', format: 'coding' },
  listening: { label: 'Listening', format: 'from_config', needs: ['audio'] },
  speaking: { label: 'Speaking assessment', format: 'speaking' },
  structured: { label: 'Structured exam question (multi-part)', format: 'structured' },
  custom: { label: 'Custom', format: 'from_config' },
}

/** Formats a human (teacher/examiner) must mark. AI may only *suggest* a mark for these. */
export const MANUAL_FORMATS: ResponseFormat[] = ['long_answer', 'essay', 'speaking', 'structured', 'coding']

export type OptionDef = { id?: string; label: string; content: string; isCorrect: boolean; matchKey?: string | null; feedback?: string | null }

export type AnswerDefinition = {
  type: QuestionType
  options: OptionDef[]
  correctAnswer: Record<string, unknown>
  answerConfig: Record<string, unknown>
  markScheme?: string | null
  stimulus?: string | null
  assets?: { assetId: string; role: string }[]
}

export function resolveFormat(type: QuestionType, answerConfig: Record<string, unknown>): ResponseFormat {
  const f = TYPE_INFO[type].format
  if (f !== 'from_config') return f
  const cfg = answerConfig.responseFormat
  return (typeof cfg === 'string' && (RESPONSE_FORMATS as readonly string[]).includes(cfg) ? cfg : 'short_answer') as ResponseFormat
}

/**
 * Structural checks. `forPublish` adds the stricter rules that must hold before students see it.
 * Returns human-readable problems (empty = valid).
 */
export function validateAnswerDefinition(def: AnswerDefinition, forPublish = false): string[] {
  const p: string[] = []
  const format = resolveFormat(def.type, def.answerConfig)
  const correct = def.options.filter(o => o.isCorrect)
  const info = TYPE_INFO[def.type]
  if (info.format === 'from_config' && !def.answerConfig.responseFormat) p.push('Choose how this question is answered (response format).')
  switch (format) {
    case 'mcq_single':
      if (def.options.length < 2) p.push('Add at least two options.')
      if (correct.length !== 1) p.push('Mark exactly one option as correct.')
      break
    case 'mcq_multiple':
      if (def.options.length < 2) p.push('Add at least two options.')
      if (correct.length < 1) p.push('Mark at least one option as correct.')
      break
    case 'true_false':
      if (typeof def.correctAnswer.value !== 'boolean') p.push('Choose whether the statement is true or false.')
      break
    case 'numerical': {
      const v = def.correctAnswer.value
      if (typeof v !== 'number' || !Number.isFinite(v)) p.push('Enter the correct numerical value.')
      const tol = def.correctAnswer.tolerance
      if (tol !== undefined && (typeof tol !== 'number' || tol < 0)) p.push('Tolerance must be zero or positive.')
      break
    }
    case 'fill_blank': {
      const blanks = def.correctAnswer.blanks
      if (!Array.isArray(blanks) || blanks.length === 0) p.push('Add accepted answers for each blank.')
      else if (blanks.some(b => !Array.isArray((b as { accepted?: unknown }).accepted) || !(b as { accepted: unknown[] }).accepted.length)) p.push('Every blank needs at least one accepted answer.')
      break
    }
    case 'match_following': {
      const right = def.answerConfig.right
      if (!Array.isArray(right) || right.length < 2) p.push('Add at least two right-hand items.')
      if (def.options.length < 2) p.push('Add at least two left-hand items.')
      const keys = new Set(Array.isArray(right) ? right.map(r => (r as { key: string }).key) : [])
      if (def.options.some(o => !o.matchKey || !keys.has(o.matchKey))) p.push('Pair every left-hand item with a right-hand item.')
      break
    }
    case 'coding': {
      const tests = def.answerConfig.testCases
      if (!def.answerConfig.language) p.push('Choose a programming language.')
      if (forPublish && (!Array.isArray(tests) || tests.length === 0)) p.push('Add at least one test case.')
      break
    }
  }
  if (forPublish) {
    if (MANUAL_FORMATS.includes(format) && !def.markScheme?.trim()) p.push('Add a mark scheme: this type is marked by a teacher.')
    if (format === 'short_answer' && !Array.isArray(def.correctAnswer.accepted) && !def.markScheme?.trim()) {
      p.push('Add accepted answers or a mark scheme.')
    }
    if (info.needs?.includes('stimulus') && !def.stimulus?.trim()) p.push('Add the passage or case study text.')
    if (info.needs?.includes('asset') && !(def.assets ?? []).length) p.push('Attach the diagram, image or graph.')
    if (info.needs?.includes('audio') && !(def.assets ?? []).some(a => a.role === 'audio')) p.push('Attach the audio recording.')
  }
  return p
}

/** Accepts "1,234.5", "1234,5" (decimal comma) and "1 234". Ambiguous input is treated conventionally. */
export function parseNumber(input: string) {
  let t = input.trim().replace(/[\s\u00a0]/g, '')
  if (!t) return NaN
  if (t.includes('.') && t.includes(',')) t = t.replace(/,/g, '')
  else if ((t.match(/,/g) ?? []).length === 1 && !/,\d{3}$/.test(t)) t = t.replace(',', '.')
  else t = t.replace(/,/g, '')
  return /^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(t) ? Number(t) : NaN
}

const norm = (s: string, caseSensitive: boolean) => {
  const t = s.normalize('NFKC').trim().replace(/\s+/g, ' ')
  return caseSensitive ? t : t.toLowerCase()
}

export type MarkResult = { status: 'auto_marked' | 'pending_manual'; isCorrect: boolean | null; score: number | null }

/** Mark a student response. Pure function: the server passes the stored definition, never the client's. */
export function markResponse(def: AnswerDefinition, maxScore: number, response: Record<string, unknown>, marking: { negativeMark?: number } = {}): MarkResult {
  const format = resolveFormat(def.type, def.answerConfig)
  const neg = marking.negativeMark ?? 0
  const wrong = (): MarkResult => ({ status: 'auto_marked', isCorrect: false, score: neg })
  const right = (): MarkResult => ({ status: 'auto_marked', isCorrect: true, score: maxScore })
  const correctIds = def.options.filter(o => o.isCorrect).map(o => o.id)

  switch (format) {
    case 'mcq_single': {
      const sel = response.optionId
      if (typeof sel !== 'string') return { status: 'auto_marked', isCorrect: false, score: 0 }
      return correctIds.includes(sel) ? right() : wrong()
    }
    case 'mcq_multiple': {
      const sel = Array.isArray(response.optionIds) ? [...new Set(response.optionIds.map(String))] : []
      if (!sel.length) return { status: 'auto_marked', isCorrect: false, score: 0 }
      const exact = sel.length === correctIds.length && sel.every(id => correctIds.includes(id))
      if (exact) return right()
      if (def.answerConfig.partialCredit === true) {
        const hits = sel.filter(id => correctIds.includes(id)).length
        const misses = sel.length - hits
        const fraction = Math.max(0, (hits - misses) / correctIds.length)
        return { status: 'auto_marked', isCorrect: false, score: Math.round(fraction * maxScore * 100) / 100 }
      }
      return wrong()
    }
    case 'true_false':
      if (typeof response.value !== 'boolean') return { status: 'auto_marked', isCorrect: false, score: 0 }
      return response.value === def.correctAnswer.value ? right() : wrong()
    case 'numerical': {
      const raw = typeof response.value === 'number' ? response.value : parseNumber(String(response.value ?? ''))
      if (!Number.isFinite(raw) || response.value === '' || response.value == null) return { status: 'auto_marked', isCorrect: false, score: 0 }
      const target = Number(def.correctAnswer.value)
      const abs = Number(def.correctAnswer.tolerance ?? 0)
      const rel = Number(def.correctAnswer.relativeTolerance ?? 0)
      const allowed = Math.max(abs, Math.abs(target) * rel, 1e-9)
      return Math.abs(raw - target) <= allowed ? right() : wrong()
    }
    case 'fill_blank': {
      const blanks = (def.correctAnswer.blanks as { accepted: string[] }[]) ?? []
      const given = Array.isArray(response.blanks) ? response.blanks.map(String) : []
      const cs = def.answerConfig.caseSensitive === true
      const correctCount = blanks.filter((b, i) => given[i] !== undefined && b.accepted.some(a => norm(a, cs) === norm(given[i], cs))).length
      if (correctCount === blanks.length) return right()
      if (def.answerConfig.partialCredit === true && blanks.length) {
        return { status: 'auto_marked', isCorrect: false, score: Math.round((correctCount / blanks.length) * maxScore * 100) / 100 }
      }
      return given.some(g => g.trim()) ? wrong() : { status: 'auto_marked', isCorrect: false, score: 0 }
    }
    case 'match_following': {
      const pairs = (response.pairs ?? {}) as Record<string, string>
      const ok = def.options.every(o => o.id && pairs[o.id] === o.matchKey)
      if (ok) return right()
      if (def.answerConfig.partialCredit === true) {
        const n = def.options.filter(o => o.id && pairs[o.id] === o.matchKey).length
        return { status: 'auto_marked', isCorrect: false, score: Math.round((n / def.options.length) * maxScore * 100) / 100 }
      }
      return wrong()
    }
    case 'short_answer': {
      const accepted = def.correctAnswer.accepted
      const text = typeof response.text === 'string' ? response.text : ''
      if (Array.isArray(accepted) && accepted.length) {
        const cs = def.answerConfig.caseSensitive === true
        return accepted.some(a => norm(String(a), cs) === norm(text, cs)) ? right() : { status: 'pending_manual', isCorrect: null, score: null }
      }
      return { status: 'pending_manual', isCorrect: null, score: null }
    }
    default:
      // long answer, essay, structured, speaking, coding: a teacher marks these.
      return { status: 'pending_manual', isCorrect: null, score: null }
  }
}

/** What a student may see before answering: no correctness flags, no answers, no solutions. */
export function studentView(def: AnswerDefinition & { title: string; body: string }) {
  const format = resolveFormat(def.type, def.answerConfig)
  const cfg = def.answerConfig
  const safeConfig: Record<string, unknown> = { responseFormat: format }
  if (format === 'match_following') safeConfig.right = cfg.right
  if (format === 'fill_blank') safeConfig.blankCount = Array.isArray(def.correctAnswer.blanks) ? def.correctAnswer.blanks.length : 1
  if (format === 'numerical' && def.correctAnswer.unit) safeConfig.unit = def.correctAnswer.unit
  if (format === 'coding') {
    safeConfig.language = cfg.language
    safeConfig.starterCode = cfg.starterCode
    safeConfig.sampleTests = Array.isArray(cfg.testCases) ? (cfg.testCases as { hidden?: boolean }[]).filter(t => !t.hidden) : []
  }
  return {
    type: def.type,
    format,
    title: def.title,
    body: def.body,
    stimulus: def.stimulus ?? null,
    assets: def.assets ?? [],
    options: ['mcq_single', 'mcq_multiple', 'match_following'].includes(format)
      ? def.options.map(o => ({ id: o.id!, label: o.label, content: o.content }))
      : [],
    config: safeConfig,
  }
}
