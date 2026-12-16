import { sql } from 'drizzle-orm'
import { boolean,
  check, date, index, integer, jsonb, pgEnum, pgTable, smallint, text, uniqueIndex, uuid,
} from 'drizzle-orm/pg-core'
import { users } from './auth'
import { createdAt, id, recordStatus, ts, updatedAt } from './common'

export const boardCategory = pgEnum('board_category', [
  'international_curriculum', 'indian_national_board', 'indian_state_board',
  'uk_qualification', 'us_qualification', 'competitive_exam', 'language_test', 'other',
])

/**
 * How results are expressed for a qualification. The concrete scale (grade boundaries,
 * section ranges, band steps) lives in `scoring_config` so each exam is modelled faithfully.
 */
export const scoringSystem = pgEnum('scoring_system', [
  'ib_1_7',            // IB DP / MYP subject grades 1–7 (+ core points)
  'percentage',        // CBSE, ICSE, ISC, state boards
  'letter_grade',      // IGCSE A*–G / 9–1, A Level A*–E
  'ap_1_5',            // Advanced Placement 1–5
  'scaled_score',      // SAT 400–1600, GRE, GMAT … (range + sections in config)
  'composite_score',   // ACT 1–36
  'band_score',        // IELTS 0–9 in half bands
  'marks_rank',        // JEE, NEET, CUET, CLAT: raw marks with negative marking → rank/percentile
  'custom',
])

export const educationBoards = pgTable('education_boards', {
  id: id(),
  code: text('code').notNull(),
  name: text('name').notNull(),
  shortName: text('short_name'),
  country: text('country'),
  category: boardCategory('category').notNull(),
  description: text('description'),
  website: text('website'),
  status: recordStatus('status').notNull().default('active'),
  sortOrder: integer('sort_order').notNull().default(0),
  createdBy: uuid('created_by').references(() => users.id),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
  archivedAt: ts('archived_at'),
}, t => [uniqueIndex('education_boards_code_uq').on(sql`lower(${t.code})`)])

export const qualifications = pgTable('qualifications', {
  id: id(),
  boardId: uuid('board_id').notNull().references(() => educationBoards.id, { onDelete: 'restrict' }),
  code: text('code').notNull(),
  name: text('name').notNull(),
  description: text('description'),
  scoringSystem: scoringSystem('scoring_system').notNull(),
  scoringConfig: jsonb('scoring_config').$type<Record<string, unknown>>().notNull().default({}),
  hasCourseLevels: boolean('has_course_levels').notNull().default(false),
  status: recordStatus('status').notNull().default('active'),
  sortOrder: integer('sort_order').notNull().default(0),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
  archivedAt: ts('archived_at'),
}, t => [uniqueIndex('qualifications_board_code_uq').on(t.boardId, sql`lower(${t.code})`)])

/** Grade / class / programme year within a qualification, e.g. "Class 12", "DP Year 2". */
export const academicLevels = pgTable('academic_levels', {
  id: id(),
  qualificationId: uuid('qualification_id').notNull().references(() => qualifications.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  sortOrder: integer('sort_order').notNull().default(0),
  status: recordStatus('status').notNull().default('active'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, t => [uniqueIndex('academic_levels_q_name_uq').on(t.qualificationId, sql`lower(${t.name})`)])

export const academicYears = pgTable('academic_years', {
  id: id(),
  label: text('label').notNull(),
  startsOn: date('starts_on').notNull(),
  endsOn: date('ends_on').notNull(),
  status: recordStatus('status').notNull().default('active'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, t => [
  uniqueIndex('academic_years_label_uq').on(t.label),
  check('academic_years_range_ck', sql`${t.endsOn} > ${t.startsOn}`),
])

export const examinationSessions = pgTable('examination_sessions', {
  id: id(),
  qualificationId: uuid('qualification_id').notNull().references(() => qualifications.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  year: smallint('year').notNull(),
  month: smallint('month'),
  examStartDate: date('exam_start_date'),
  examEndDate: date('exam_end_date'),
  status: recordStatus('status').notNull().default('active'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, t => [
  uniqueIndex('exam_sessions_q_name_uq').on(t.qualificationId, sql`lower(${t.name})`),
  check('exam_sessions_month_ck', sql`${t.month} is null or ${t.month} between 1 and 12`),
])

export const subjects = pgTable('subjects', {
  id: id(),
  qualificationId: uuid('qualification_id').notNull().references(() => qualifications.id, { onDelete: 'restrict' }),
  code: text('code').notNull(),
  name: text('name').notNull(),
  subjectGroup: text('subject_group'),
  description: text('description'),
  status: recordStatus('status').notNull().default('active'),
  sortOrder: integer('sort_order').notNull().default(0),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
  archivedAt: ts('archived_at'),
}, t => [uniqueIndex('subjects_q_code_uq').on(t.qualificationId, sql`lower(${t.code})`)])

/** SL / HL, Core / Extended, Paper level … Optional per subject. */
export const courseLevels = pgTable('course_levels', {
  id: id(),
  subjectId: uuid('subject_id').notNull().references(() => subjects.id, { onDelete: 'cascade' }),
  code: text('code').notNull(),
  name: text('name').notNull(),
  sortOrder: integer('sort_order').notNull().default(0),
  status: recordStatus('status').notNull().default('active'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, t => [uniqueIndex('course_levels_s_code_uq').on(t.subjectId, sql`lower(${t.code})`)])

/** An examined component: "Paper 1", "Math – No Calculator", "Physics Section A"… */
export const papers = pgTable('papers', {
  id: id(),
  qualificationId: uuid('qualification_id').notNull().references(() => qualifications.id, { onDelete: 'cascade' }),
  subjectId: uuid('subject_id').references(() => subjects.id, { onDelete: 'cascade' }),
  courseLevelId: uuid('course_level_id').references(() => courseLevels.id, { onDelete: 'cascade' }),
  code: text('code').notNull(),
  name: text('name').notNull(),
  durationMinutes: integer('duration_minutes'),
  totalMarks: integer('total_marks'),
  /** e.g. { negativeMarking: { mcq: -1 }, sections: [...], calculatorAllowed: false } */
  markingConfig: jsonb('marking_config').$type<Record<string, unknown>>().notNull().default({}),
  sortOrder: integer('sort_order').notNull().default(0),
  status: recordStatus('status').notNull().default('active'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, t => [index('papers_q_idx').on(t.qualificationId, t.subjectId)])

export const curriculumUnits = pgTable('curriculum_units', {
  id: id(),
  subjectId: uuid('subject_id').notNull().references(() => subjects.id, { onDelete: 'restrict' }),
  /** null = applies to every course level of the subject (e.g. SL+HL core). */
  courseLevelId: uuid('course_level_id').references(() => courseLevels.id, { onDelete: 'set null' }),
  code: text('code'),
  name: text('name').notNull(),
  firstExamYear: smallint('first_exam_year'),
  lastExamYear: smallint('last_exam_year'),
  sortOrder: integer('sort_order').notNull().default(0),
  status: recordStatus('status').notNull().default('active'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
  archivedAt: ts('archived_at'),
}, t => [index('units_subject_idx').on(t.subjectId)])

export const topics = pgTable('topics', {
  id: id(),
  unitId: uuid('unit_id').notNull().references(() => curriculumUnits.id, { onDelete: 'restrict' }),
  courseLevelId: uuid('course_level_id').references(() => courseLevels.id, { onDelete: 'set null' }),
  code: text('code'),
  name: text('name').notNull(),
  sortOrder: integer('sort_order').notNull().default(0),
  status: recordStatus('status').notNull().default('active'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
  archivedAt: ts('archived_at'),
}, t => [index('topics_unit_idx').on(t.unitId)])

export const subtopics = pgTable('subtopics', {
  id: id(),
  topicId: uuid('topic_id').notNull().references(() => topics.id, { onDelete: 'restrict' }),
  code: text('code'),
  name: text('name').notNull(),
  sortOrder: integer('sort_order').notNull().default(0),
  status: recordStatus('status').notNull().default('active'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
  archivedAt: ts('archived_at'),
}, t => [index('subtopics_topic_idx').on(t.topicId)])

export const learningObjectives = pgTable('learning_objectives', {
  id: id(),
  topicId: uuid('topic_id').notNull().references(() => topics.id, { onDelete: 'cascade' }),
  subtopicId: uuid('subtopic_id').references(() => subtopics.id, { onDelete: 'cascade' }),
  code: text('code'),
  statement: text('statement').notNull(),
  sortOrder: integer('sort_order').notNull().default(0),
  status: recordStatus('status').notNull().default('active'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, t => [index('objectives_topic_idx').on(t.topicId)])

export const boardRequestStatus = pgEnum('board_request_status', ['pending', 'approved', 'rejected', 'merged'])

/** "My board is not listed" submissions from onboarding. */
export const boardRequests = pgTable('board_requests', {
  id: id(),
  userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
  boardName: text('board_name').notNull(),
  country: text('country').notNull(),
  qualification: text('qualification'),
  gradeOrClass: text('grade_or_class'),
  examinationSystem: text('examination_system'),
  details: text('details'),
  suggestions: text('suggestions'),
  status: boardRequestStatus('status').notNull().default('pending'),
  reviewedBy: uuid('reviewed_by').references(() => users.id),
  reviewedAt: ts('reviewed_at'),
  resolutionNote: text('resolution_note'),
  resultingBoardId: uuid('resulting_board_id').references(() => educationBoards.id, { onDelete: 'set null' }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, t => [index('board_requests_status_idx').on(t.status, t.createdAt)])
