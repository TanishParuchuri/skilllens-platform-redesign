import { sql } from 'drizzle-orm'
import { boolean, check, index, integer, jsonb, numeric, pgEnum, pgTable, text, uniqueIndex, uuid } from 'drizzle-orm/pg-core'
import { users } from './auth'
import { createdAt, id, recordStatus, ts, updatedAt } from './common'
import { recruiterCompanies } from './tenancy'

/** Career database. Every factual claim carries a source and a last-verified date. */
export const careers = pgTable('careers', {
  id: id(),
  slug: text('slug').notNull(),
  name: text('name').notNull(),
  cluster: text('cluster').notNull(),
  summary: text('summary').notNull(),
  /** Dimension weights used by the compatibility engine, e.g. { maths: 0.9, communication: 0.4 }. */
  profileWeights: jsonb('profile_weights').$type<Record<string, number>>().notNull(),
  suggestedSubjects: text('suggested_subjects').array().notNull().default(sql`'{}'::text[]`),
  relevantDegrees: text('relevant_degrees').array().notNull().default(sql`'{}'::text[]`),
  keySkills: text('key_skills').array().notNull().default(sql`'{}'::text[]`),
  entryRoutes: text('entry_routes'),
  qualificationsNote: text('qualifications_note'),
  activities: text('activities').array().notNull().default(sql`'{}'::text[]`),
  sourceUrl: text('source_url'),
  lastVerifiedAt: ts('last_verified_at'),
  status: recordStatus('status').notNull().default('draft'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, t => [uniqueIndex('careers_slug_uq').on(t.slug)])

export const careerProfiles = pgTable('career_profiles', {
  userId: uuid('user_id').primaryKey().references(() => users.id, { onDelete: 'cascade' }),
  interests: text('interests').array().notNull().default(sql`'{}'::text[]`),
  skills: text('skills').array().notNull().default(sql`'{}'::text[]`),
  strengths: text('strengths').array().notNull().default(sql`'{}'::text[]`),
  improvementAreas: text('improvement_areas').array().notNull().default(sql`'{}'::text[]`),
  workEnvironments: text('work_environments').array().notNull().default(sql`'{}'::text[]`),
  higherEducationPreferences: jsonb('higher_education_preferences').$type<Record<string, unknown>>().notNull().default({}),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
})

export const careerAssessments = pgTable('career_assessments', {
  id: id(),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  instrumentVersion: text('instrument_version').notNull(),
  /** Item responses; the instrument itself is versioned so results stay interpretable. */
  responses: jsonb('responses').$type<Record<string, unknown>>().notNull(),
  dimensionScores: jsonb('dimension_scores').$type<Record<string, number>>(),
  completedAt: ts('completed_at'),
  createdAt: createdAt(),
}, t => [index('career_assessments_user_idx').on(t.userId)])

export const careerRecommendations = pgTable('career_recommendations', {
  id: id(),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  assessmentId: uuid('assessment_id').notNull().references(() => careerAssessments.id, { onDelete: 'cascade' }),
  careerId: uuid('career_id').notNull().references(() => careers.id, { onDelete: 'cascade' }),
  compatibility: integer('compatibility').notNull(),
  reasons: jsonb('reasons').$type<string[]>().notNull(),
  strengths: jsonb('strengths').$type<string[]>().notNull(),
  gaps: jsonb('gaps').$type<string[]>().notNull(),
  engineVersion: text('engine_version').notNull(),
  createdAt: createdAt(),
}, t => [
  index('career_recs_user_idx').on(t.userId, t.createdAt),
  check('career_recs_score_ck', sql`${t.compatibility} between 0 and 100`),
])

export const universities = pgTable('universities', {
  id: id(),
  name: text('name').notNull(),
  country: text('country').notNull(),
  city: text('city'),
  website: text('website'),
  sourceUrl: text('source_url').notNull(),
  lastVerifiedAt: ts('last_verified_at').notNull(),
  status: recordStatus('status').notNull().default('active'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
})

export const courseKind = pgEnum('course_kind', [
  'degree', 'diploma', 'foundation', 'online_certification', 'professional_qualification', 'skill_course', 'career_programme',
])

export const courses = pgTable('courses', {
  id: id(),
  universityId: uuid('university_id').references(() => universities.id, { onDelete: 'cascade' }),
  provider: text('provider').notNull(),
  name: text('name').notNull(),
  kind: courseKind('kind').notNull(),
  subjectArea: text('subject_area').notNull(),
  country: text('country'),
  durationMonths: integer('duration_months'),
  mode: text('mode'), // full_time | part_time | online | hybrid
  entryRequirements: text('entry_requirements'),
  tuitionMin: numeric('tuition_min', { precision: 12, scale: 2 }),
  tuitionMax: numeric('tuition_max', { precision: 12, scale: 2 }),
  currency: text('currency'),
  careerSlugs: text('career_slugs').array().notNull().default(sql`'{}'::text[]`),
  /** Required: we never show course facts we cannot source. */
  sourceUrl: text('source_url').notNull(),
  lastVerifiedAt: ts('last_verified_at').notNull(),
  status: recordStatus('status').notNull().default('active'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, t => [index('courses_area_idx').on(t.subjectArea, t.country)])

export const opportunityKind = pgEnum('opportunity_kind', [
  'internship', 'apprenticeship', 'entry_level', 'vocational', 'certification_linked', 'volunteer',
])
export const opportunitySource = pgEnum('opportunity_source', ['recruiter', 'verified_feed'])

/** Only created by authorised recruiters or imported from a verified feed. Never invented. */
export const jobOpportunities = pgTable('job_opportunities', {
  id: id(),
  companyId: uuid('company_id').references(() => recruiterCompanies.id, { onDelete: 'cascade' }),
  postedBy: uuid('posted_by').references(() => users.id, { onDelete: 'set null' }),
  source: opportunitySource('source').notNull(),
  sourceRef: text('source_ref'),
  title: text('title').notNull(),
  kind: opportunityKind('kind').notNull(),
  description: text('description').notNull(),
  location: text('location'),
  remote: boolean('remote').notNull().default(false),
  requiredSkills: text('required_skills').array().notNull().default(sql`'{}'::text[]`),
  eligibility: text('eligibility'),
  applyUrl: text('apply_url'),
  status: recordStatus('status').notNull().default('draft'),
  verifiedAt: ts('verified_at'),
  expiresAt: ts('expires_at'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, t => [index('job_opps_status_idx').on(t.status, t.kind)])
