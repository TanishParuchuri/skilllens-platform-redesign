import { sql } from 'drizzle-orm'
import {
  boolean, check, index, integer, jsonb, numeric, pgEnum, pgTable, primaryKey, smallint, text, uniqueIndex, uuid,
} from 'drizzle-orm/pg-core'
import { users } from './auth'
import { accessTier, contentStatus, createdAt, deletedAt, id, licenseStatus, recordStatus, ts, updatedAt } from './common'
import {
  academicYears, courseLevels, curriculumUnits, examinationSessions, learningObjectives, papers, qualifications,
  subjects, subtopics, topics,
} from './curriculum'
import { institutions } from './tenancy'

export const bankOwnerType = pgEnum('bank_owner_type', ['global', 'institution'])

export const questionType = pgEnum('question_type', [
  'mcq_single', 'mcq_multiple', 'true_false', 'fill_blank', 'numerical', 'short_answer', 'long_answer',
  'essay', 'match_following', 'assertion_reason', 'case_study', 'passage_based', 'diagram_based',
  'image_based', 'graph_interpretation', 'coding', 'listening', 'speaking', 'structured', 'custom',
])

/** A question bank module, e.g. "SAT Advanced Mathematics" (global) or "Grade 10 Physics – DPS" (institution). */
export const questionBanks = pgTable('question_banks', {
  id: id(),
  ownerType: bankOwnerType('owner_type').notNull(),
  institutionId: uuid('institution_id').references(() => institutions.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  slug: text('slug').notNull(),
  description: text('description'),
  qualificationId: uuid('qualification_id').references(() => qualifications.id, { onDelete: 'set null' }),
  subjectId: uuid('subject_id').references(() => subjects.id, { onDelete: 'set null' }),
  accessTier: accessTier('access_tier').notNull().default('free'),
  status: recordStatus('status').notNull().default('draft'),
  createdBy: uuid('created_by').references(() => users.id),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, t => [
  uniqueIndex('question_banks_slug_uq').on(sql`coalesce(${t.institutionId}, '00000000-0000-0000-0000-000000000000'::uuid)`, t.slug),
  check('question_banks_owner_ck', sql`(${t.ownerType} = 'global' and ${t.institutionId} is null) or (${t.ownerType} = 'institution' and ${t.institutionId} is not null)`),
])

export const questions = pgTable('questions', {
  id: id(),
  /** Human-friendly stable reference, e.g. Q-7KD2M9. */
  publicId: text('public_id').notNull(),
  bankId: uuid('bank_id').notNull().references(() => questionBanks.id, { onDelete: 'restrict' }),
  /** Denormalised from the bank for Row Level Security. null = global content. */
  institutionId: uuid('institution_id').references(() => institutions.id, { onDelete: 'cascade' }),
  type: questionType('type').notNull(),
  status: contentStatus('status').notNull().default('draft'),
  difficulty: smallint('difficulty').notNull().default(3),
  marks: numeric('marks', { precision: 6, scale: 2 }).notNull().default('1'),
  estimatedSeconds: integer('estimated_seconds').notNull().default(90),
  qualificationId: uuid('qualification_id').references(() => qualifications.id, { onDelete: 'set null' }),
  subjectId: uuid('subject_id').references(() => subjects.id, { onDelete: 'set null' }),
  courseLevelId: uuid('course_level_id').references(() => courseLevels.id, { onDelete: 'set null' }),
  paperId: uuid('paper_id').references(() => papers.id, { onDelete: 'set null' }),
  unitId: uuid('unit_id').references(() => curriculumUnits.id, { onDelete: 'set null' }),
  topicId: uuid('topic_id').references(() => topics.id, { onDelete: 'set null' }),
  subtopicId: uuid('subtopic_id').references(() => subtopics.id, { onDelete: 'set null' }),
  academicYearId: uuid('academic_year_id').references(() => academicYears.id, { onDelete: 'set null' }),
  examinationSessionId: uuid('examination_session_id').references(() => examinationSessions.id, { onDelete: 'set null' }),
  currentVersionId: uuid('current_version_id'),
  publishedVersionId: uuid('published_version_id'),
  latestVersionNo: integer('latest_version_no').notNull().default(0),
  source: text('source'),
  licenseStatus: licenseStatus('license_status').notNull().default('original'),
  authorId: uuid('author_id').references(() => users.id),
  reviewerId: uuid('reviewer_id').references(() => users.id),
  /** Normalised text of the working version, for search and duplicate detection (pg_trgm). */
  searchText: text('search_text').notNull().default(''),
  publishedAt: ts('published_at'),
  archivedAt: ts('archived_at'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
  deletedAt: deletedAt(),
}, t => [
  uniqueIndex('questions_public_id_uq').on(t.publicId),
  index('questions_bank_idx').on(t.bankId),
  index('questions_inst_idx').on(t.institutionId),
  index('questions_practice_idx').on(t.subjectId, t.topicId, t.status, t.difficulty),
  index('questions_search_trgm_idx').using('gin', sql`${t.searchText} gin_trgm_ops`),
  check('questions_difficulty_ck', sql`${t.difficulty} between 1 and 5`),
  check('questions_marks_ck', sql`${t.marks} >= 0`),
])

/**
 * Immutable snapshots of question content. A trigger (see migrations) rejects UPDATE and DELETE,
 * so a version that students have seen can never be silently rewritten.
 */
export const questionVersions = pgTable('question_versions', {
  id: id(),
  questionId: uuid('question_id').notNull().references(() => questions.id, { onDelete: 'cascade' }),
  institutionId: uuid('institution_id').references(() => institutions.id, { onDelete: 'cascade' }),
  versionNo: integer('version_no').notNull(),
  title: text('title').notNull(),
  /** Markdown with $…$ / $$…$$ LaTeX and \ce{} chemistry. Never rendered as raw HTML. */
  body: text('body').notNull(),
  /** Shared stimulus for passage / case-study / listening questions. */
  stimulus: text('stimulus'),
  /** Type-specific answer definition, e.g. { value: 9.8, tolerance: 0.05 } or { blanks: [...] }. */
  correctAnswer: jsonb('correct_answer').$type<Record<string, unknown>>().notNull().default({}),
  /** Type-specific configuration: match pairs, code test cases, audio asset, rubric … */
  answerConfig: jsonb('answer_config').$type<Record<string, unknown>>().notNull().default({}),
  markScheme: text('mark_scheme'),
  workedSolution: text('worked_solution'),
  explanation: text('explanation'),
  hints: jsonb('hints').$type<string[]>().notNull().default([]),
  assets: jsonb('assets').$type<{ assetId: string; role: string; alt?: string }[]>().notNull().default([]),
  changeNote: text('change_note'),
  createdBy: uuid('created_by').references(() => users.id),
  createdAt: createdAt(),
}, t => [
  uniqueIndex('question_versions_q_no_uq').on(t.questionId, t.versionNo),
  index('question_versions_inst_idx').on(t.institutionId),
])

export const answerOptions = pgTable('answer_options', {
  id: id(),
  versionId: uuid('version_id').notNull().references(() => questionVersions.id, { onDelete: 'cascade' }),
  institutionId: uuid('institution_id').references(() => institutions.id, { onDelete: 'cascade' }),
  label: text('label').notNull(),
  content: text('content').notNull(),
  isCorrect: boolean('is_correct').notNull().default(false),
  /** For match-the-following: the key of the right-hand item this option pairs with. */
  matchKey: text('match_key'),
  feedback: text('feedback'),
  sortOrder: integer('sort_order').notNull().default(0),
}, t => [index('answer_options_version_idx').on(t.versionId)])

export const questionStatusHistory = pgTable('question_status_history', {
  id: id(),
  questionId: uuid('question_id').notNull().references(() => questions.id, { onDelete: 'cascade' }),
  institutionId: uuid('institution_id').references(() => institutions.id, { onDelete: 'cascade' }),
  versionId: uuid('version_id').references(() => questionVersions.id),
  fromStatus: contentStatus('from_status'),
  toStatus: contentStatus('to_status').notNull(),
  actorId: uuid('actor_id').references(() => users.id),
  note: text('note'),
  createdAt: createdAt(),
}, t => [index('qsh_question_idx').on(t.questionId, t.createdAt)])

export const reviewDecision = pgEnum('review_decision', ['approve', 'request_changes', 'reject'])

export const questionReviews = pgTable('question_reviews', {
  id: id(),
  questionId: uuid('question_id').notNull().references(() => questions.id, { onDelete: 'cascade' }),
  institutionId: uuid('institution_id').references(() => institutions.id, { onDelete: 'cascade' }),
  versionId: uuid('version_id').notNull().references(() => questionVersions.id),
  reviewerId: uuid('reviewer_id').notNull().references(() => users.id),
  decision: reviewDecision('decision').notNull(),
  comment: text('comment'),
  createdAt: createdAt(),
})

export const questionLearningObjectives = pgTable('question_learning_objectives', {
  questionId: uuid('question_id').notNull().references(() => questions.id, { onDelete: 'cascade' }),
  objectiveId: uuid('objective_id').notNull().references(() => learningObjectives.id, { onDelete: 'cascade' }),
}, t => [primaryKey({ columns: [t.questionId, t.objectiveId] })])

export const questionTags = pgTable('question_tags', {
  questionId: uuid('question_id').notNull().references(() => questions.id, { onDelete: 'cascade' }),
  tag: text('tag').notNull(),
}, t => [primaryKey({ columns: [t.questionId, t.tag] }), index('question_tags_tag_idx').on(t.tag)])

export const mediaAssets = pgTable('media_assets', {
  id: id(),
  institutionId: uuid('institution_id').references(() => institutions.id, { onDelete: 'cascade' }),
  ownerId: uuid('owner_id').references(() => users.id, { onDelete: 'set null' }),
  kind: text('kind').notNull(), // image | diagram | pdf | audio | video | file
  storageKey: text('storage_key').notNull(),
  mimeType: text('mime_type').notNull(),
  sizeBytes: integer('size_bytes').notNull(),
  sha256: text('sha256').notNull(),
  originalName: text('original_name'),
  licenseStatus: licenseStatus('license_status').notNull().default('original'),
  createdAt: createdAt(),
}, t => [uniqueIndex('media_assets_key_uq').on(t.storageKey), index('media_assets_inst_idx').on(t.institutionId)])

export const collectionVisibility = pgEnum('collection_visibility', ['private', 'institution'])

export const questionCollections = pgTable('question_collections', {
  id: id(),
  institutionId: uuid('institution_id').references(() => institutions.id, { onDelete: 'cascade' }),
  ownerId: uuid('owner_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  description: text('description'),
  /** private = only the owner; institution = shared with the institution's authorised staff. */
  visibility: collectionVisibility('visibility').notNull().default('private'),
  subjectId: uuid('subject_id').references(() => subjects.id, { onDelete: 'set null' }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
})

export const questionCollectionItems = pgTable('question_collection_items', {
  collectionId: uuid('collection_id').notNull().references(() => questionCollections.id, { onDelete: 'cascade' }),
  questionId: uuid('question_id').notNull().references(() => questions.id, { onDelete: 'cascade' }),
  institutionId: uuid('institution_id').references(() => institutions.id, { onDelete: 'cascade' }),
  sortOrder: integer('sort_order').notNull().default(0),
}, t => [primaryKey({ columns: [t.collectionId, t.questionId] })])

export const issueStatus = pgEnum('issue_status', ['open', 'acknowledged', 'resolved', 'dismissed'])

export const questionReports = pgTable('question_reports', {
  id: id(),
  questionId: uuid('question_id').notNull().references(() => questions.id, { onDelete: 'cascade' }),
  versionId: uuid('version_id').references(() => questionVersions.id),
  institutionId: uuid('institution_id').references(() => institutions.id, { onDelete: 'cascade' }),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  reason: text('reason').notNull(),
  details: text('details'),
  status: issueStatus('status').notNull().default('open'),
  resolvedBy: uuid('resolved_by').references(() => users.id),
  resolvedAt: ts('resolved_at'),
  createdAt: createdAt(),
}, t => [index('question_reports_status_idx').on(t.status)])
