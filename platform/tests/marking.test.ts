import { describe, expect, it } from 'vitest'
import { markResponse, studentView, validateAnswerDefinition, type AnswerDefinition } from '@/lib/question-types'

const d = (p: Partial<AnswerDefinition>): AnswerDefinition => ({ type: 'mcq_single', options: [], correctAnswer: {}, answerConfig: {}, ...p })

describe('marking engine', () => {
  it('marks numerical answers within tolerance, including relative tolerance', () => {
    const def = d({ type: 'numerical', correctAnswer: { value: 9.81, tolerance: 0.02 } })
    expect(markResponse(def, 2, { value: 9.8 })).toMatchObject({ isCorrect: true, score: 2 })
    expect(markResponse(def, 2, { value: '9,81' })).toMatchObject({ isCorrect: true })
    expect(markResponse(d({ type: 'numerical', correctAnswer: { value: 1500 } }), 1, { value: '1,500' })).toMatchObject({ isCorrect: true })
    expect(markResponse(def, 2, { value: '9.8abc' })).toMatchObject({ isCorrect: false })
    expect(markResponse(def, 2, { value: 9.7 })).toMatchObject({ isCorrect: false, score: 0 })
    const rel = d({ type: 'numerical', correctAnswer: { value: 1000, relativeTolerance: 0.01 } })
    expect(markResponse(rel, 1, { value: 1009 })).toMatchObject({ isCorrect: true })
  })

  it('applies negative marking only to wrong answers, not to blanks', () => {
    const def = d({ options: [{ id: 'a', label: 'A', content: '1', isCorrect: true }, { id: 'b', label: 'B', content: '2', isCorrect: false }] })
    expect(markResponse(def, 4, { optionId: 'b' }, { negativeMark: -1 })).toMatchObject({ score: -1 })
    expect(markResponse(def, 4, {}, { negativeMark: -1 })).toMatchObject({ score: 0 })
    expect(markResponse(def, 4, { optionId: 'a' }, { negativeMark: -1 })).toMatchObject({ score: 4 })
  })

  it('supports multiple select with optional partial credit', () => {
    const opts = ['a', 'b', 'c', 'd'].map((id, i) => ({ id, label: id, content: id, isCorrect: i < 2 }))
    expect(markResponse(d({ type: 'mcq_multiple', options: opts }), 2, { optionIds: ['a', 'b'] })).toMatchObject({ isCorrect: true, score: 2 })
    expect(markResponse(d({ type: 'mcq_multiple', options: opts }), 2, { optionIds: ['a'] })).toMatchObject({ isCorrect: false, score: 0 })
    expect(markResponse(d({ type: 'mcq_multiple', options: opts, answerConfig: { partialCredit: true } }), 2, { optionIds: ['a'] })).toMatchObject({ score: 1 })
  })

  it('marks fill-in-the-blank case-insensitively by default and match-the-following by pairs', () => {
    const fb = d({ type: 'fill_blank', correctAnswer: { blanks: [{ accepted: ['Mitochondria'] }, { accepted: ['ATP'] }] } })
    expect(markResponse(fb, 2, { blanks: [' mitochondria ', 'atp'] })).toMatchObject({ isCorrect: true })
    expect(markResponse(fb, 2, { blanks: ['nucleus', 'atp'] })).toMatchObject({ isCorrect: false })
    const m = d({ type: 'match_following', options: [{ id: 'x', label: '1', content: 'H2O', isCorrect: false, matchKey: 'w' }, { id: 'y', label: '2', content: 'NaCl', isCorrect: false, matchKey: 's' }], answerConfig: { right: [{ key: 'w', content: 'Water' }, { key: 's', content: 'Salt' }] } })
    expect(markResponse(m, 2, { pairs: { x: 'w', y: 's' } })).toMatchObject({ isCorrect: true })
    expect(markResponse(m, 2, { pairs: { x: 's', y: 'w' } })).toMatchObject({ isCorrect: false })
  })

  it('sends essays, long answers and unmatched short answers to a teacher', () => {
    expect(markResponse(d({ type: 'essay' }), 10, { text: 'An essay' })).toEqual({ status: 'pending_manual', isCorrect: null, score: null })
    expect(markResponse(d({ type: 'short_answer', correctAnswer: { accepted: ['photosynthesis'] } }), 1, { text: 'Photosynthesis' })).toMatchObject({ isCorrect: true })
    expect(markResponse(d({ type: 'short_answer', correctAnswer: { accepted: ['photosynthesis'] } }), 1, { text: 'light reaction' }).status).toBe('pending_manual')
  })

  it('derives marking for presentation types from their response format', () => {
    const passage = d({ type: 'passage_based', stimulus: 'Text', answerConfig: { responseFormat: 'true_false' }, correctAnswer: { value: false } })
    expect(markResponse(passage, 1, { value: false })).toMatchObject({ isCorrect: true })
    expect(validateAnswerDefinition({ ...passage, stimulus: '' }, true)).toContain('Add the passage or case study text.')
  })

  it('never exposes correctness in the student view', () => {
    const def = { ...d({ options: [{ id: 'a', label: 'A', content: '1', isCorrect: true, feedback: 'Yes' }] }), title: 't', body: 'b' }
    const v = studentView(def)
    expect(JSON.stringify(v)).not.toMatch(/isCorrect|feedback|Yes/)
  })
})

describe('media uploads', () => {
  it('identifies files by their real signature, not by name', async () => {
    const { sniff } = await import('@/server/storage/media')
    expect(sniff(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]))?.mime).toBe('image/png')
    expect(sniff(Buffer.from('%PDF-1.7 ...'))?.mime).toBe('application/pdf')
    expect(sniff(Buffer.from('<svg onload="alert(1)"></svg>'))).toBeNull()
    expect(sniff(Buffer.from('<html><script>x</script></html>'))).toBeNull()
  })
})
