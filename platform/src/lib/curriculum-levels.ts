/**
 * Shared description of every curriculum level: which fields it has, its parent and its children.
 * Used by the generic admin CMS (UI) and by the server service (validation), so adding a field
 * here is enough for it to appear in the admin panel.
 */
export type FieldType = 'text' | 'textarea' | 'number' | 'select' | 'json' | 'date' | 'checkbox' | 'ref'

export type FieldDef = {
  name: string
  label: string
  type: FieldType
  required?: boolean
  options?: { value: string; label: string }[]
  /** For type 'ref': which sibling level supplies options (resolved from the same parent context). */
  ref?: LevelKey
  help?: string
  placeholder?: string
}

export type LevelKey =
  | 'board' | 'qualification' | 'academic_level' | 'exam_session' | 'paper' | 'subject' | 'course_level'
  | 'unit' | 'topic' | 'subtopic' | 'objective' | 'academic_year'

export type LevelDef = {
  key: LevelKey
  label: string
  plural: string
  parent: LevelKey | null
  /** Column on this level that points to the parent. */
  parentField: string | null
  children: LevelKey[]
  titleField: 'name' | 'statement' | 'label'
  fields: FieldDef[]
}

export const BOARD_CATEGORIES = [
  { value: 'international_curriculum', label: 'International curriculum' },
  { value: 'indian_national_board', label: 'Indian national board' },
  { value: 'indian_state_board', label: 'Indian state board' },
  { value: 'uk_qualification', label: 'UK qualification' },
  { value: 'us_qualification', label: 'US qualification' },
  { value: 'competitive_exam', label: 'Competitive / entrance exam' },
  { value: 'language_test', label: 'Language test' },
  { value: 'other', label: 'Other' },
]

export const SCORING_SYSTEMS = [
  { value: 'ib_1_7', label: 'IB grades 1–7' },
  { value: 'percentage', label: 'Percentage' },
  { value: 'letter_grade', label: 'Letter / numbered grades (A*–G, 9–1, A*–E)' },
  { value: 'ap_1_5', label: 'AP scores 1–5' },
  { value: 'scaled_score', label: 'Scaled score (e.g. SAT 400–1600)' },
  { value: 'composite_score', label: 'Composite score (e.g. ACT 1–36)' },
  { value: 'band_score', label: 'Band score (e.g. IELTS 0–9)' },
  { value: 'marks_rank', label: 'Marks with negative marking → rank/percentile' },
  { value: 'custom', label: 'Custom' },
]

const code = (required = true): FieldDef => ({ name: 'code', label: 'Code', type: 'text', required, placeholder: 'e.g. PHY' })
const name: FieldDef = { name: 'name', label: 'Name', type: 'text', required: true }
const sortOrder: FieldDef = { name: 'sortOrder', label: 'Sort order', type: 'number' }

export const LEVELS: Record<LevelKey, LevelDef> = {
  board: {
    key: 'board', label: 'Board', plural: 'Boards & exam bodies', parent: null, parentField: null,
    children: ['qualification'], titleField: 'name',
    fields: [
      code(), name, { name: 'shortName', label: 'Short name', type: 'text' },
      { name: 'category', label: 'Category', type: 'select', required: true, options: BOARD_CATEGORIES },
      { name: 'country', label: 'Country', type: 'text', placeholder: 'e.g. IN, International' },
      { name: 'website', label: 'Official website', type: 'text' },
      { name: 'description', label: 'Description', type: 'textarea' }, sortOrder,
    ],
  },
  qualification: {
    key: 'qualification', label: 'Qualification / exam', plural: 'Qualifications & exams', parent: 'board', parentField: 'boardId',
    children: ['academic_level', 'exam_session', 'subject', 'paper'], titleField: 'name',
    fields: [
      code(), name,
      { name: 'scoringSystem', label: 'Scoring system', type: 'select', required: true, options: SCORING_SYSTEMS },
      { name: 'scoringConfig', label: 'Scoring configuration (JSON)', type: 'json', help: 'Grade scale, sections, score ranges, boundaries. Example: {"min":400,"max":1600,"sections":[{"code":"RW","min":200,"max":800}]}' },
      { name: 'hasCourseLevels', label: 'Subjects have course levels (e.g. SL/HL)', type: 'checkbox' },
      { name: 'description', label: 'Description', type: 'textarea' }, sortOrder,
    ],
  },
  academic_level: {
    key: 'academic_level', label: 'Academic level', plural: 'Academic levels (class / grade / year)', parent: 'qualification',
    parentField: 'qualificationId', children: [], titleField: 'name', fields: [name, sortOrder],
  },
  exam_session: {
    key: 'exam_session', label: 'Examination session', plural: 'Examination sessions', parent: 'qualification',
    parentField: 'qualificationId', children: [], titleField: 'name',
    fields: [
      { ...name, placeholder: 'e.g. May 2027' },
      { name: 'year', label: 'Year', type: 'number', required: true },
      { name: 'month', label: 'Month (1–12)', type: 'number' },
      { name: 'examStartDate', label: 'First exam date', type: 'date' },
      { name: 'examEndDate', label: 'Last exam date', type: 'date' },
    ],
  },
  paper: {
    key: 'paper', label: 'Paper / section', plural: 'Papers & sections', parent: 'qualification', parentField: 'qualificationId',
    children: [], titleField: 'name',
    fields: [
      code(), name,
      { name: 'subjectId', label: 'Subject (optional)', type: 'ref', ref: 'subject' },
      { name: 'durationMinutes', label: 'Duration (minutes)', type: 'number' },
      { name: 'totalMarks', label: 'Total marks', type: 'number' },
      { name: 'markingConfig', label: 'Marking rules (JSON)', type: 'json', help: 'Example: {"negativeMarking":{"mcq_single":-1},"calculatorAllowed":false}' },
      sortOrder,
    ],
  },
  subject: {
    key: 'subject', label: 'Subject', plural: 'Subjects', parent: 'qualification', parentField: 'qualificationId',
    children: ['course_level', 'unit'], titleField: 'name',
    fields: [code(), name, { name: 'subjectGroup', label: 'Subject group', type: 'text' }, { name: 'description', label: 'Description', type: 'textarea' }, sortOrder],
  },
  course_level: {
    key: 'course_level', label: 'Course level', plural: 'Course levels (SL/HL, Core/Extended…)', parent: 'subject',
    parentField: 'subjectId', children: [], titleField: 'name', fields: [code(), name, sortOrder],
  },
  unit: {
    key: 'unit', label: 'Unit', plural: 'Units', parent: 'subject', parentField: 'subjectId', children: ['topic'], titleField: 'name',
    fields: [
      code(false), name,
      { name: 'courseLevelId', label: 'Only for course level', type: 'ref', ref: 'course_level', help: 'Leave empty if the unit applies to every level.' },
      { name: 'firstExamYear', label: 'First exam year', type: 'number' },
      { name: 'lastExamYear', label: 'Last exam year', type: 'number' }, sortOrder,
    ],
  },
  topic: {
    key: 'topic', label: 'Topic', plural: 'Topics', parent: 'unit', parentField: 'unitId', children: ['subtopic', 'objective'], titleField: 'name',
    fields: [code(false), name, { name: 'courseLevelId', label: 'Only for course level', type: 'ref', ref: 'course_level' }, sortOrder],
  },
  subtopic: {
    key: 'subtopic', label: 'Subtopic', plural: 'Subtopics', parent: 'topic', parentField: 'topicId', children: [], titleField: 'name',
    fields: [code(false), name, sortOrder],
  },
  objective: {
    key: 'objective', label: 'Learning objective', plural: 'Learning objectives', parent: 'topic', parentField: 'topicId', children: [], titleField: 'statement',
    fields: [code(false), { name: 'statement', label: 'Statement', type: 'textarea', required: true }, sortOrder],
  },
  academic_year: {
    key: 'academic_year', label: 'Academic year', plural: 'Academic years', parent: null, parentField: null, children: [], titleField: 'label',
    fields: [
      { name: 'label', label: 'Label', type: 'text', required: true, placeholder: '2026–27' },
      { name: 'startsOn', label: 'Starts on', type: 'date', required: true },
      { name: 'endsOn', label: 'Ends on', type: 'date', required: true },
    ],
  },
}

export const isLevelKey = (v: string): v is LevelKey => v in LEVELS
