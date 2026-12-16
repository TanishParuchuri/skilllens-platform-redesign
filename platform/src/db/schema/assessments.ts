import { sql } from 'drizzle-orm'
import {
  boolean, check, index, integer, jsonb, numeric, pgEnum, pgTable, primaryKey, text, uniqueIndex, uuid,
} from 'drizzle-orm/pg-core'
import { users } from './auth'
import { createdAt, id, ts, updatedAt } from './common'
import { papers, qualifications, subjects } from './curriculum'
import { questions, questionVersions } from './questions'
import { classGroups, institutions } from './tenancy'

export const assessmentKind = pgEnum('assessment_kind', ['practice_set', 'quiz', 'test', 'mock_exam', 'homework', 'daily_challenge'])
export const assessmentStatus = pgEnum('assessment_status', ['draft', 'scheduled', 'published', 'closed', 'archived'])
export const resultVisibility = pgEnum('result_visibility', ['immediate', 'after_submission', 'after_due', 'manual'])

export const assessments = pgTable('assessments', {
  id: id(),
  /** null = a SkillLens global assessment (e.g. a mock exam). */
  institutionId: uuid('institution_id').references(() => institutions.id, { onDelete: 'cascade' }),
  title: text('title').notNull(),
  instructions: text('instructions'),
  kind: assessmentKind('kind').notNull(),
  qualificationId: uuid('qualification_id').references(() => qualifications.id, { onDelete: 'set null' }),
  subjectId: uuid('subject_id').references(() => subjects.id, { onDelete: 'set null' }),
  paperId: uuid('paper_id').references(() => papers.id, { onDelete: 'set null' }),
  academicLevelId: uuid('academic_level_id'),
  courseLevelId: uuid('course_level_id'),
  topicIds: uuid('topic_ids').array().notNull().default(sql`'{}'::uuid[]`),
  durationMinutes: integer('duration_minutes'),
  shuffleQuestions: boolean('shuffle_questions').notNull().default(false),
  shuffleOptions: boolean('shuffle_options').notNull().default(false),
  resultVisibility: resultVisibility('result_visibility').notNull().default('after_submission'),
  attemptsAllowed: integer('attempts_allowed').notNull().default(1),
  /** Marking rules for this assessment, e.g. negative marking. Defaults to the paper's config. */
  markingConfig: jsonb('marking_config').$type<Record<string, unknown>>().notNull().default({}),
  status: assessmentStatus('status').notNull().default('draft'),
  /** For result_visibility = manual: when the teacher released results. */
  resultsReleasedAt: ts('results_released_at'),
  createdBy: uuid('created_by').notNull().references(() => users.id),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, t => [index('assessments_inst_idx').on(t.institutionId, t.status)])

export const assessmentQuestions = pgTable('assessment_questions', {
  assessmentId: uuid('assessment_id').notNull().references(() => assessments.id, { onDelete: 'cascade' }),
  questionId: uuid('question_id').notNull().references(() => questions.id, { onDelete: 'restrict' }),
  /** The exact version used, pinned when the assessment is published. */
  versionId: uuid('version_id').references(() => questionVersions.id),
  institutionId: uuid('institution_id').references(() => institutions.id, { onDelete: 'cascade' }),
  section: text('section'),
  sortOrder: integer('sort_order').notNull().default(0),
  marksOverride: numeric('marks_override', { precision: 6, scale: 2 }),
}, t => [primaryKey({ columns: [t.assessmentId, t.questionId] })])

export const assessmentAssignments = pgTable('assessment_assignments', {
  id: id(),
  assessmentId: uuid('assessment_id').notNull().references(() => assessments.id, { onDelete: 'cascade' }),
  institutionId: uuid('institution_id').notNull().references(() => institutions.id, { onDelete: 'cascade' }),
  classId: uuid('class_id').references(() => classGroups.id, { onDelete: 'cascade' }),
  userId: uuid('user_id').references(() => users.id, { onDelete: 'cascade' }),
  opensAt: ts('opens_at'),
  dueAt: ts('due_at'),
  createdBy: uuid('created_by').notNull().references(() => users.id),
  createdAt: createdAt(),
}, t => [
  index('assignments_assessment_idx').on(t.assessmentId),
  check('assignments_target_ck', sql`${t.classId} is not null or ${t.userId} is not null`),
])

export const attemptMode = pgEnum('attempt_mode', ['practice', 'timed_practice', 'test', 'mock', 'daily_challenge'])
export const attemptStatus = pgEnum('attempt_status', ['in_progress', 'submitted', 'graded', 'expired', 'abandoned'])

export const assessmentAttempts = pgTable('assessment_attempts', {
  id: id(),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  institutionId: uuid('institution_id').references(() => institutions.id, { onDelete: 'cascade' }),
  assessmentId: uuid('assessment_id').references(() => assessments.id, { onDelete: 'set null' }),
  assignmentId: uuid('assignment_id').references(() => assessmentAssignments.id, { onDelete: 'set null' }),
  mode: attemptMode('mode').notNull(),
  /** For custom practice: the filters used to build the set (subject, topics, difficulty …). */
  filters: jsonb('filters').$type<Record<string, unknown>>().notNull().default({}),
  status: attemptStatus('status').notNull().default('in_progress'),
  timeLimitSeconds: integer('time_limit_seconds'),
  startedAt: ts('started_at').notNull().defaultNow(),
  submittedAt: ts('submitted_at'),
  score: numeric('score', { precision: 8, scale: 2 }),
  maxScore: numeric('max_score', { precision: 8, scale: 2 }),
  attemptNo: integer('attempt_no').notNull().default(1),
  feedback: text('feedback'),
  gradedBy: uuid('graded_by').references(() => users.id),
  gradedAt: ts('graded_at'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, t => [index('attempts_user_idx').on(t.userId, t.startedAt), index('attempts_inst_idx').on(t.institutionId)])

/** The ordered, version-pinned questions served in an attempt. */
export const attemptQuestions = pgTable('attempt_questions', {
  attemptId: uuid('attempt_id').notNull().references(() => assessmentAttempts.id, { onDelete: 'cascade' }),
  questionId: uuid('question_id').notNull().references(() => questions.id, { onDelete: 'restrict' }),
  versionId: uuid('version_id').notNull().references(() => questionVersions.id),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  institutionId: uuid('institution_id').references(() => institutions.id, { onDelete: 'cascade' }),
  sortOrder: integer('sort_order').notNull(),
  maxScore: numeric('max_score', { precision: 6, scale: 2 }).notNull(),
  /** "Mark for review" in the exam interface. */
  flagged: boolean('flagged').notNull().default(false),
}, t => [primaryKey({ columns: [t.attemptId, t.questionId] })])

export const markingStatus = pgEnum('marking_status', ['auto_marked', 'pending_manual', 'teacher_marked', 'ai_suggested'])

export const studentResponses = pgTable('student_responses', {
  id: id(),
  attemptId: uuid('attempt_id').notNull().references(() => assessmentAttempts.id, { onDelete: 'cascade' }),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  institutionId: uuid('institution_id').references(() => institutions.id, { onDelete: 'cascade' }),
  questionId: uuid('question_id').notNull().references(() => questions.id, { onDelete: 'restrict' }),
  versionId: uuid('version_id').notNull().references(() => questionVersions.id),
  response: jsonb('response').$type<Record<string, unknown>>().notNull(),
  isCorrect: boolean('is_correct'),
  score: numeric('score', { precision: 6, scale: 2 }),
  maxScore: numeric('max_score', { precision: 6, scale: 2 }).notNull(),
  markingStatus: markingStatus('marking_status').notNull(),
  /** AI suggestion kept separate from the authoritative score; never shown as an examiner grade. */
  aiSuggestedScore: numeric('ai_suggested_score', { precision: 6, scale: 2 }),
  aiFeedback: text('ai_feedback'),
  feedback: text('feedback'),
  markedBy: uuid('marked_by').references(() => users.id),
  markedAt: ts('marked_at'),
  timeSpentMs: integer('time_spent_ms'),
  submittedAt: ts('submitted_at').notNull().defaultNow(),
}, t => [
  uniqueIndex('responses_attempt_question_uq').on(t.attemptId, t.questionId),
  index('responses_user_idx').on(t.userId, t.submittedAt),
  index('responses_question_idx').on(t.questionId),
])

export const bookmarkKind = pgEnum('bookmark_kind', ['bookmark', 'revisit'])

export const studentBookmarks = pgTable('student_bookmarks', {
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  questionId: uuid('question_id').notNull().references(() => questions.id, { onDelete: 'cascade' }),
  kind: bookmarkKind('kind').notNull().default('bookmark'),
  note: text('note'),
  createdAt: createdAt(),
}, t => [primaryKey({ columns: [t.userId, t.questionId, t.kind] })])
