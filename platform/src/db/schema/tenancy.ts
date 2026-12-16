import { sql } from 'drizzle-orm'
import { index, jsonb, pgEnum, pgTable, primaryKey, text, uniqueIndex, uuid } from 'drizzle-orm/pg-core'
import { users } from './auth'
import { createdAt, deletedAt, id, recordStatus, ts, updatedAt } from './common'

export const institutionType = pgEnum('institution_type', [
  'school', 'junior_college', 'college', 'university', 'coaching_centre', 'other',
])
export const institutionRole = pgEnum('institution_role', [
  'institution_admin', 'department_head', 'teacher', 'student',
])
export const membershipStatus = pgEnum('membership_status', ['invited', 'active', 'removed'])

export const institutions = pgTable('institutions', {
  id: id(),
  name: text('name').notNull(),
  slug: text('slug').notNull(),
  type: institutionType('type').notNull().default('school'),
  country: text('country').notNull().default('IN'),
  city: text('city'),
  website: text('website'),
  gstin: text('gstin'),
  status: recordStatus('status').notNull().default('active'),
  settings: jsonb('settings').$type<Record<string, unknown>>().notNull().default({}),
  createdBy: uuid('created_by').references(() => users.id),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
  deletedAt: deletedAt(),
}, t => [uniqueIndex('institutions_slug_uq').on(t.slug)])

export const departments = pgTable('departments', {
  id: id(),
  institutionId: uuid('institution_id').notNull().references(() => institutions.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, t => [uniqueIndex('departments_inst_name_uq').on(t.institutionId, sql`lower(${t.name})`)])

export const institutionMemberships = pgTable('institution_memberships', {
  id: id(),
  institutionId: uuid('institution_id').notNull().references(() => institutions.id, { onDelete: 'cascade' }),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  role: institutionRole('role').notNull(),
  departmentId: uuid('department_id').references(() => departments.id, { onDelete: 'set null' }),
  status: membershipStatus('status').notNull().default('active'),
  invitedBy: uuid('invited_by').references(() => users.id),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, t => [
  uniqueIndex('memberships_inst_user_role_uq').on(t.institutionId, t.userId, t.role),
  index('memberships_user_idx').on(t.userId),
])

/** A teaching group: a class/section/batch within an institution. */
export const classGroups = pgTable('class_groups', {
  id: id(),
  institutionId: uuid('institution_id').notNull().references(() => institutions.id, { onDelete: 'cascade' }),
  departmentId: uuid('department_id').references(() => departments.id, { onDelete: 'set null' }),
  name: text('name').notNull(),
  academicYearId: uuid('academic_year_id'),
  qualificationId: uuid('qualification_id'),
  academicLevelId: uuid('academic_level_id'),
  status: recordStatus('status').notNull().default('active'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, t => [index('class_groups_inst_idx').on(t.institutionId)])

export const classMembers = pgTable('class_members', {
  classId: uuid('class_id').notNull().references(() => classGroups.id, { onDelete: 'cascade' }),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  institutionId: uuid('institution_id').notNull().references(() => institutions.id, { onDelete: 'cascade' }),
  role: institutionRole('role').notNull(),
  createdAt: createdAt(),
}, t => [primaryKey({ columns: [t.classId, t.userId] }), index('class_members_user_idx').on(t.userId)])

export const teachers = pgTable('teachers', {
  userId: uuid('user_id').primaryKey().references(() => users.id, { onDelete: 'cascade' }),
  headline: text('headline'),
  subjects: text('subjects').array().notNull().default(sql`'{}'::text[]`),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
})

export const recruiterCompanies = pgTable('recruiter_companies', {
  id: id(),
  name: text('name').notNull(),
  website: text('website'),
  industry: text('industry'),
  gstin: text('gstin'),
  verifiedAt: ts('verified_at'),
  verifiedBy: uuid('verified_by').references(() => users.id),
  status: recordStatus('status').notNull().default('draft'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
})

export const recruiters = pgTable('recruiters', {
  userId: uuid('user_id').primaryKey().references(() => users.id, { onDelete: 'cascade' }),
  companyId: uuid('company_id').references(() => recruiterCompanies.id, { onDelete: 'set null' }),
  jobTitle: text('job_title'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
})
