import { eq } from 'drizzle-orm'
import { z } from 'zod'
import { asSystem, db } from '@/db'
import * as s from '@/db/schema'
import { audit } from '@/server/audit'
import { fail } from '@/server/errors'
import { randomToken } from '@/server/security/crypto'

function validated<S extends z.ZodType>(schema: S, input: unknown): z.output<S> {
  const r = schema.safeParse(input)
  if (!r.success) {
    const fieldErrors: Record<string, string[]> = {}
    for (const i of r.error.issues) (fieldErrors[i.path.join('.') || '_'] ??= []).push(i.message)
    fail('VALIDATION', 'Please correct the highlighted fields.', fieldErrors)
  }
  return r.data as z.output<S>
}

async function verifiedOf(userId: string, type: 'institution' | 'teacher' | 'recruiter') {
  const [u] = await db.select().from(s.users).where(eq(s.users.id, userId)).limit(1)
  if (!u?.emailVerifiedAt) fail('EMAIL_NOT_VERIFIED', 'Verify your email first.')
  if (u!.userType !== type) fail('FORBIDDEN', 'This step is for a different account type.')
  return u!
}

const done = (tx: Parameters<Parameters<typeof asSystem>[0]>[0], userId: string) =>
  tx.update(s.userProfiles).set({ onboardingStep: 'done', onboardingCompletedAt: new Date() }).where(eq(s.userProfiles.userId, userId))

export const institutionSchema = z.object({
  name: z.string().trim().min(3, 'Enter the institution’s name.').max(200),
  type: z.enum(['school', 'junior_college', 'college', 'university', 'coaching_centre', 'other']),
  city: z.string().trim().min(2, 'Enter the city.').max(120),
  country: z.string().trim().length(2).default('IN'),
  website: z.string().trim().url('Enter a full URL, e.g. https://school.edu.in').max(300).optional().or(z.literal('')),
})

/** A verified institution account creates its tenant and becomes its first administrator. */
export async function createInstitution(userId: string, input: z.input<typeof institutionSchema>) {
  await verifiedOf(userId, 'institution')
  const d = validated(institutionSchema, input)
  return asSystem(async tx => {
    const existing = await tx.select().from(s.institutionMemberships).where(eq(s.institutionMemberships.userId, userId))
    if (existing.some(m => m.role === 'institution_admin')) fail('CONFLICT', 'You have already set up an institution.')
    const slug = `${d.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48)}-${randomToken(3).toLowerCase().replace(/[^a-z0-9]/g, '')}`
    const [inst] = await tx.insert(s.institutions).values({
      name: d.name, slug, type: d.type, city: d.city, country: d.country, website: d.website || null, createdBy: userId,
    }).returning()
    await tx.insert(s.institutionMemberships).values({ institutionId: inst.id, userId, role: 'institution_admin' })
    await done(tx, userId)
    await audit(tx, { actorId: userId, institutionId: inst.id, action: 'institution.created', entityType: 'institution', entityId: inst.id, after: inst })
    return inst
  })
}

export const teacherSchema = z.object({
  headline: z.string().trim().max(160).optional().or(z.literal('')),
  subjects: z.string().trim().max(400).optional().or(z.literal('')),
})

export async function saveTeacherProfile(userId: string, input: z.input<typeof teacherSchema>) {
  await verifiedOf(userId, 'teacher')
  const d = validated(teacherSchema, input)
  const subjects = (d.subjects ?? '').split(',').map(x => x.trim()).filter(Boolean).slice(0, 20)
  await asSystem(async tx => {
    await tx.insert(s.teachers).values({ userId, headline: d.headline || null, subjects })
      .onConflictDoUpdate({ target: s.teachers.userId, set: { headline: d.headline || null, subjects } })
    await done(tx, userId)
  })
}

export const companySchema = z.object({
  companyName: z.string().trim().min(2, 'Enter the company name.').max(200),
  website: z.string().trim().url('Enter a full URL, e.g. https://company.com').max(300),
  industry: z.string().trim().max(120).optional().or(z.literal('')),
  jobTitle: z.string().trim().max(120).optional().or(z.literal('')),
})

/** Companies start unverified: SkillLens reviews them before recruiters can see any candidate data. */
export async function saveRecruiterCompany(userId: string, input: z.input<typeof companySchema>) {
  await verifiedOf(userId, 'recruiter')
  const d = validated(companySchema, input)
  await asSystem(async tx => {
    const [company] = await tx.insert(s.recruiterCompanies).values({ name: d.companyName, website: d.website, industry: d.industry || null, status: 'draft' }).returning()
    await tx.insert(s.recruiters).values({ userId, companyId: company.id, jobTitle: d.jobTitle || null })
      .onConflictDoUpdate({ target: s.recruiters.userId, set: { companyId: company.id, jobTitle: d.jobTitle || null } })
    await done(tx, userId)
    await audit(tx, { actorId: userId, action: 'recruiter_company.submitted', entityType: 'recruiter_company', entityId: company.id, after: company })
  })
}
