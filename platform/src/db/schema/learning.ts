import { sql } from 'drizzle-orm'
import { boolean,
  check, date, index, integer, jsonb, numeric, pgEnum, pgTable, primaryKey, smallint, text, uniqueIndex, uuid,
} from 'drizzle-orm/pg-core'
import { users } from './auth'
import { accessTier, contentStatus, createdAt, id, licenseStatus, ts, updatedAt } from './common'
import {
  academicLevels, academicYears, courseLevels, educationBoards, examinationSessions, qualifications, subjects, topics,
} from './curriculum'
import { mediaAssets } from './questions'
import { institutions } from './tenancy'

/** Collected during onboarding; editable later. */
export const studentAcademicProfiles = pgTable('student_academic_profiles', {
  userId: uuid('user_id').primaryKey().references(() => users.id, { onDelete: 'cascade' }),
  boardId: uuid('board_id').references(() => educationBoards.id, { onDelete: 'set null' }),
  qualificationId: uuid('qualification_id').references(() => qualifications.id, { onDelete: 'set null' }),
  academicLevelId: uuid('academic_level_id').references(() => academicLevels.id, { onDelete: 'set null' }),
  academicYearId: uuid('academic_year_id').references(() => academicYears.id, { onDelete: 'set null' }),
  examinationSessionId: uuid('examination_session_id').references(() => examinationSessions.id, { onDelete: 'set null' }),
  expectedExamDate: date('expected_exam_date'),
  schoolName: text('school_name'),
  institutionId: uuid('institution_id').references(() => institutions.id, { onDelete: 'set null' }),
  /** Set when the student chose "My board is not listed". */
  pendingBoardRequestId: uuid('pending_board_request_id'),
  preparationLevel: text('preparation_level'),
  targetScore: text('target_score'),
  weeklyStudyHours: smallint('weekly_study_hours'),
  preferredStudyDays: smallint('preferred_study_days').array().notNull().default(sql`'{}'::smallint[]`),
  studyPreferences: jsonb('study_preferences').$type<Record<string, unknown>>().notNull().default({}),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, t => [check('sap_hours_ck', sql`${t.weeklyStudyHours} is null or ${t.weeklyStudyHours} between 0 and 112`)])

export const studentSubjectProfiles = pgTable('student_subject_profiles', {
  id: id(),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  subjectId: uuid('subject_id').notNull().references(() => subjects.id, { onDelete: 'cascade' }),
  courseLevelId: uuid('course_level_id').references(() => courseLevels.id, { onDelete: 'set null' }),
  targetGrade: text('target_grade'),
  confidence: smallint('confidence'),
  needsImprovement: boolean('needs_improvement').notNull().default(false),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, t => [
  uniqueIndex('ssp_user_subject_uq').on(t.userId, t.subjectId),
  check('ssp_confidence_ck', sql`${t.confidence} is null or ${t.confidence} between 1 and 5`),
])

export const studySessions = pgTable('study_sessions', {
  id: id(),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  subjectId: uuid('subject_id').references(() => subjects.id, { onDelete: 'set null' }),
  source: text('source').notNull(), // practice | resource | planner | mock
  refId: uuid('ref_id'),
  startedAt: ts('started_at').notNull(),
  endedAt: ts('ended_at'),
  activeSeconds: integer('active_seconds').notNull().default(0),
  createdAt: createdAt(),
}, t => [index('study_sessions_user_idx').on(t.userId, t.startedAt)])

export const studentStreaks = pgTable('student_streaks', {
  userId: uuid('user_id').primaryKey().references(() => users.id, { onDelete: 'cascade' }),
  currentStreak: integer('current_streak').notNull().default(0),
  longestStreak: integer('longest_streak').notNull().default(0),
  lastActiveDate: date('last_active_date'),
  freezesAvailable: integer('freezes_available').notNull().default(0),
  weeklyGoalDays: smallint('weekly_goal_days').notNull().default(5),
  updatedAt: updatedAt(),
})

/** One row per day with qualifying study activity — feeds the activity calendar and streaks. */
export const activityDays = pgTable('activity_days', {
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  day: date('day').notNull(),
  questionsAnswered: integer('questions_answered').notNull().default(0),
  correctAnswers: integer('correct_answers').notNull().default(0),
  activeSeconds: integer('active_seconds').notNull().default(0),
  usedFreeze: boolean('used_freeze').notNull().default(false),
}, t => [primaryKey({ columns: [t.userId, t.day] })])

export const xpReason = pgEnum('xp_reason', [
  'question_correct', 'question_improved', 'topic_set_completed', 'mock_completed', 'score_improved',
  'daily_challenge', 'streak_milestone', 'achievement', 'admin_adjustment',
])

/** Append-only XP ledger. The unique key stops the same action being rewarded twice. */
export const xpEvents = pgTable('xp_events', {
  id: id(),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  amount: integer('amount').notNull(),
  reason: xpReason('reason').notNull(),
  refKey: text('ref_key').notNull(),
  createdAt: createdAt(),
}, t => [
  uniqueIndex('xp_events_dedupe_uq').on(t.userId, t.reason, t.refKey),
  index('xp_events_user_idx').on(t.userId, t.createdAt),
])

export const studentXp = pgTable('student_xp', {
  userId: uuid('user_id').primaryKey().references(() => users.id, { onDelete: 'cascade' }),
  totalXp: integer('total_xp').notNull().default(0),
  level: integer('level').notNull().default(1),
  updatedAt: updatedAt(),
})

export const achievements = pgTable('achievements', {
  id: id(),
  code: text('code').notNull(),
  name: text('name').notNull(),
  description: text('description').notNull(),
  icon: text('icon'),
  criteria: jsonb('criteria').$type<Record<string, unknown>>().notNull(),
  xpReward: integer('xp_reward').notNull().default(0),
  createdAt: createdAt(),
}, t => [uniqueIndex('achievements_code_uq').on(t.code)])

export const studentAchievements = pgTable('student_achievements', {
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  achievementId: uuid('achievement_id').notNull().references(() => achievements.id, { onDelete: 'cascade' }),
  earnedAt: ts('earned_at').notNull().defaultNow(),
}, t => [primaryKey({ columns: [t.userId, t.achievementId] })])

/** Rolling per-topic performance, recomputed on each response. */
export const topicMastery = pgTable('topic_mastery', {
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  topicId: uuid('topic_id').notNull().references(() => topics.id, { onDelete: 'cascade' }),
  subjectId: uuid('subject_id').references(() => subjects.id, { onDelete: 'cascade' }),
  attempted: integer('attempted').notNull().default(0),
  correct: integer('correct').notNull().default(0),
  scoreEarned: numeric('score_earned', { precision: 10, scale: 2 }).notNull().default('0'),
  scorePossible: numeric('score_possible', { precision: 10, scale: 2 }).notNull().default('0'),
  lastAttemptAt: ts('last_attempt_at'),
}, t => [primaryKey({ columns: [t.userId, t.topicId] })])

export const predictionConfidence = pgEnum('prediction_confidence', ['insufficient', 'low', 'medium', 'high'])

export const predictedGrades = pgTable('predicted_grades', {
  id: id(),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  qualificationId: uuid('qualification_id').notNull().references(() => qualifications.id, { onDelete: 'cascade' }),
  subjectId: uuid('subject_id').references(() => subjects.id, { onDelete: 'cascade' }),
  courseLevelId: uuid('course_level_id').references(() => courseLevels.id, { onDelete: 'set null' }),
  /** Expressed in the qualification's scoring system, e.g. "6", "82%", "1350". */
  predicted: text('predicted'),
  rangeLow: text('range_low'),
  rangeHigh: text('range_high'),
  confidence: predictionConfidence('confidence').notNull(),
  evidence: jsonb('evidence').$type<Record<string, unknown>>().notNull(),
  uncertainties: jsonb('uncertainties').$type<string[]>().notNull().default([]),
  nextSteps: jsonb('next_steps').$type<string[]>().notNull().default([]),
  modelVersion: text('model_version').notNull(),
  createdAt: createdAt(),
}, t => [index('predicted_grades_user_idx').on(t.userId, t.createdAt)])

export const resourceKind = pgEnum('resource_kind', [
  'revision_note', 'topic_summary', 'formula_sheet', 'flashcard_deck', 'concept_explanation', 'diagram',
  'video', 'worked_example', 'practice_exercise', 'past_paper', 'mock_paper', 'study_guide',
])

export const revisionResources = pgTable('revision_resources', {
  id: id(),
  institutionId: uuid('institution_id').references(() => institutions.id, { onDelete: 'cascade' }),
  kind: resourceKind('kind').notNull(),
  title: text('title').notNull(),
  summary: text('summary'),
  body: text('body'),
  fileAssetId: uuid('file_asset_id').references(() => mediaAssets.id, { onDelete: 'set null' }),
  externalUrl: text('external_url'),
  downloadable: boolean('downloadable').notNull().default(false),
  qualificationId: uuid('qualification_id').references(() => qualifications.id, { onDelete: 'set null' }),
  subjectId: uuid('subject_id').references(() => subjects.id, { onDelete: 'set null' }),
  courseLevelId: uuid('course_level_id').references(() => courseLevels.id, { onDelete: 'set null' }),
  academicYearId: uuid('academic_year_id').references(() => academicYears.id, { onDelete: 'set null' }),
  topicId: uuid('topic_id').references(() => topics.id, { onDelete: 'set null' }),
  accessTier: accessTier('access_tier').notNull().default('free'),
  status: contentStatus('status').notNull().default('draft'),
  source: text('source'),
  licenseStatus: licenseStatus('license_status').notNull().default('original'),
  authorId: uuid('author_id').references(() => users.id),
  reviewerId: uuid('reviewer_id').references(() => users.id),
  publishedAt: ts('published_at'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, t => [index('resources_lookup_idx').on(t.subjectId, t.topicId, t.status)])

export const flashcards = pgTable('flashcards', {
  id: id(),
  resourceId: uuid('resource_id').notNull().references(() => revisionResources.id, { onDelete: 'cascade' }),
  institutionId: uuid('institution_id').references(() => institutions.id, { onDelete: 'cascade' }),
  front: text('front').notNull(),
  back: text('back').notNull(),
  sortOrder: integer('sort_order').notNull().default(0),
})

export const resourceInteractions = pgTable('resource_interactions', {
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  resourceId: uuid('resource_id').notNull().references(() => revisionResources.id, { onDelete: 'cascade' }),
  bookmarked: boolean('bookmarked').notNull().default(false),
  lastViewedAt: ts('last_viewed_at'),
  viewCount: integer('view_count').notNull().default(0),
}, t => [primaryKey({ columns: [t.userId, t.resourceId] })])

export const planStatus = pgEnum('plan_status', ['active', 'superseded', 'archived'])
export const taskStatus = pgEnum('task_status', ['pending', 'done', 'missed', 'skipped'])
export const taskKind = pgEnum('task_kind', ['learn', 'revise', 'practice', 'mock_test', 'spaced_review'])

export const studyPlans = pgTable('study_plans', {
  id: id(),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  status: planStatus('status').notNull().default('active'),
  startsOn: date('starts_on').notNull(),
  endsOn: date('ends_on').notNull(),
  /** Inputs used to generate the plan, kept for reproducibility. */
  params: jsonb('params').$type<Record<string, unknown>>().notNull(),
  generatorVersion: text('generator_version').notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, t => [index('study_plans_user_idx').on(t.userId, t.status)])

export const studyPlanTasks = pgTable('study_plan_tasks', {
  id: id(),
  planId: uuid('plan_id').notNull().references(() => studyPlans.id, { onDelete: 'cascade' }),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  day: date('day').notNull(),
  subjectId: uuid('subject_id').references(() => subjects.id, { onDelete: 'set null' }),
  topicId: uuid('topic_id').references(() => topics.id, { onDelete: 'set null' }),
  kind: taskKind('kind').notNull(),
  minutes: integer('minutes').notNull(),
  status: taskStatus('status').notNull().default('pending'),
  isManual: boolean('is_manual').notNull().default(false),
  completedAt: ts('completed_at'),
  sortOrder: integer('sort_order').notNull().default(0),
}, t => [index('plan_tasks_user_day_idx').on(t.userId, t.day)])
