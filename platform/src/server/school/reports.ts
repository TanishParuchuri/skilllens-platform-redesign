import { and, asc, desc, eq, gte, inArray, isNotNull, sql, type SQL } from 'drizzle-orm'
import Papa from 'papaparse'
import { withContext, type Tx } from '@/db'
import * as s from '@/db/schema'
import { audit } from '@/server/audit'
import { fail } from '@/server/errors'
import type { Actor } from '@/server/permissions'
import { has, need, staffAccess, type StaffAccess } from './access'
import { visibleStudentIds } from './classes'

/*
 * All figures come from this institution's own assessments (assessment_attempts / student_responses
 * with this institution_id). Students' personal practice is private to them and is not reported here.
 */

const pct = (n: number, d: number) => (d > 0 ? Math.round((n / d) * 1000) / 10 : null)
const closedStatuses = ['submitted', 'graded', 'expired'] as const

async function scope(tx: Tx, a: StaffAccess) {
  const ids = await visibleStudentIds(tx, a)
  const all = ids === null || has(a, 'view_all_reports')
  return { all, ids: all ? null : ids! }
}

function attemptScope(inst: string, sc: { all: boolean; ids: string[] | null }): SQL[] {
  const c: SQL[] = [eq(s.assessmentAttempts.institutionId, inst), isNotNull(s.assessmentAttempts.assessmentId)]
  if (!sc.all) c.push(sc.ids!.length ? inArray(s.assessmentAttempts.userId, sc.ids!) : sql`false`)
  return c
}
function responseScope(inst: string, sc: { all: boolean; ids: string[] | null }): SQL[] {
  const c: SQL[] = [eq(s.studentResponses.institutionId, inst)]
  if (!sc.all) c.push(sc.ids!.length ? inArray(s.studentResponses.userId, sc.ids!) : sql`false`)
  return c
}

export async function schoolDashboard(actor: Actor, institutionId: string) {
  const a = staffAccess(actor, institutionId)
  need(a, 'view_reports')
  return withContext(a.ctx, async tx => {
    const sc = await scope(tx, a)
    const now = new Date()
    const since30 = new Date(Date.now() - 30 * 86_400_000)
    const members = await tx.select({ role: s.institutionMemberships.role, status: s.institutionMemberships.status, userId: s.institutionMemberships.userId, departmentId: s.institutionMemberships.departmentId })
      .from(s.institutionMemberships).where(eq(s.institutionMemberships.institutionId, institutionId))
    const students = members.filter(m => m.role === 'student' && m.status === 'active' && (sc.all || sc.ids!.includes(m.userId)))
    const studentIds = students.map(m => m.userId)
    const active = studentIds.length ? await tx.select({ n: sql<number>`count(distinct ${s.activityDays.userId})::int` }).from(s.activityDays)
      .where(and(inArray(s.activityDays.userId, studentIds), gte(s.activityDays.day, since30.toISOString().slice(0, 10)))) : [{ n: 0 }]
    const [invites] = await tx.select({ n: sql<number>`count(*)::int` }).from(s.institutionInvitations)
      .where(and(eq(s.institutionInvitations.institutionId, institutionId), eq(s.institutionInvitations.status, 'pending'), eq(s.institutionInvitations.role, 'student')))
    const [deps] = await tx.select({ n: sql<number>`count(*)::int` }).from(s.departments).where(eq(s.departments.institutionId, institutionId))
    const classes = await tx.select({ kind: s.classGroups.kind, n: sql<number>`count(*)::int` }).from(s.classGroups)
      .where(and(eq(s.classGroups.institutionId, institutionId), eq(s.classGroups.status, 'active'))).groupBy(s.classGroups.kind)

    const asg = await tx.select({ asg: s.assessmentAssignments, title: s.assessments.title, status: s.assessments.status, className: s.classGroups.name })
      .from(s.assessmentAssignments).innerJoin(s.assessments, eq(s.assessments.id, s.assessmentAssignments.assessmentId))
      .leftJoin(s.classGroups, eq(s.classGroups.id, s.assessmentAssignments.classId))
      .where(and(eq(s.assessmentAssignments.institutionId, institutionId), sql`${s.assessments.status} <> 'archived'`))
    const upcoming = asg.filter(x => x.asg.opensAt && x.asg.opensAt > now)
    const live = asg.filter(x => (!x.asg.opensAt || x.asg.opensAt <= now) && (!x.asg.dueAt || x.asg.dueAt > now))
    const completed = asg.filter(x => x.asg.dueAt && x.asg.dueAt <= now)

    const attempts = await tx.select({ id: s.assessmentAttempts.id, userId: s.assessmentAttempts.userId, assessmentId: s.assessmentAttempts.assessmentId, assignmentId: s.assessmentAttempts.assignmentId,
      status: s.assessmentAttempts.status, score: s.assessmentAttempts.score, maxScore: s.assessmentAttempts.maxScore, submittedAt: s.assessmentAttempts.submittedAt })
      .from(s.assessmentAttempts).where(and(...attemptScope(institutionId, sc)))
    const closed = attempts.filter(x => (closedStatuses as readonly string[]).includes(x.status))
    const graded = closed.filter(x => x.status !== 'submitted' && Number(x.maxScore) > 0)
    const avg = graded.length ? Math.round(graded.reduce((m, x) => m + Number(x.score) / Number(x.maxScore), 0) / graded.length * 1000) / 10 : null
    const pendingMarking = closed.filter(x => x.status === 'submitted').length

    // Participation for assessments whose deadline has passed: students who submitted ÷ students assigned.
    const rosters = await tx.select({ classId: s.classMembers.classId, userId: s.classMembers.userId }).from(s.classMembers)
      .where(and(eq(s.classMembers.institutionId, institutionId), eq(s.classMembers.role, 'student')))
    let expected = 0, submitted = 0
    for (const x of completed) {
      const roster = rosters.filter(r => r.classId === x.asg.classId && (sc.all || sc.ids!.includes(r.userId))).map(r => r.userId)
      expected += roster.length
      submitted += roster.filter(u => closed.some(c => c.assignmentId === x.asg.id && c.userId === u)).length
    }

    const subject = await tx.select({ subject: s.subjects.name, answered: sql<number>`count(*)::int`, correct: sql<number>`count(*) filter (where ${s.studentResponses.isCorrect})::int`,
      earned: sql<number>`coalesce(sum(${s.studentResponses.score}),0)::float`, possible: sql<number>`coalesce(sum(${s.studentResponses.maxScore}),0)::float` })
      .from(s.studentResponses).innerJoin(s.questions, eq(s.questions.id, s.studentResponses.questionId)).innerJoin(s.subjects, eq(s.subjects.id, s.questions.subjectId))
      .where(and(...responseScope(institutionId, sc), sql`${s.studentResponses.markingStatus} <> 'pending_manual'`)).groupBy(s.subjects.name)
    const weakest = await topicMasteryRows(tx, institutionId, sc, 5)
    const depNames = await tx.select().from(s.departments).where(eq(s.departments.institutionId, institutionId))
    const department = depNames.map(d => {
      const ids = new Set(members.filter(m => m.departmentId === d.id && m.role === 'student').map(m => m.userId))
      const g = graded.filter(x => ids.has(x.userId))
      return { department: d.name, students: ids.size, attempts: g.length, avgPercent: g.length ? Math.round(g.reduce((m, x) => m + Number(x.score) / Number(x.maxScore), 0) / g.length * 1000) / 10 : null }
    })
    const trend = await weeklyTrend(tx, institutionId, sc)
    return {
      scope: sc.all ? 'institution' as const : 'my_classes' as const,
      students: students.length, activeStudents: active[0].n, pendingInvites: invites.n,
      teachers: members.filter(m => m.role !== 'student' && m.status === 'active').length,
      departments: deps.n, classes: classes.find(c => c.kind === 'class')?.n ?? 0, batches: classes.find(c => c.kind === 'batch')?.n ?? 0,
      upcoming: upcoming.length, live: live.length, completed: completed.length, pendingMarking, averagePercent: avg,
      participation: pct(submitted, expected), participationDetail: { submitted, expected },
      subject: subject.map(x => ({ subject: x.subject, answered: x.answered, accuracy: pct(x.correct, x.answered), scorePercent: pct(x.earned, x.possible) })).sort((x, y) => (x.scorePercent ?? 0) - (y.scorePercent ?? 0)),
      department, weakest, trend,
      upcomingList: upcoming.sort((x, y) => +x.asg.opensAt! - +y.asg.opensAt!).slice(0, 6).map(x => ({ title: x.title, className: x.className, opensAt: x.asg.opensAt, dueAt: x.asg.dueAt })),
    }
  })
}

async function topicMasteryRows(tx: Tx, institutionId: string, sc: { all: boolean; ids: string[] | null }, minAnswers = 3, extra: SQL[] = []) {
  const rows = await tx.select({
    topicId: s.topics.id, topic: s.topics.name, subject: s.subjects.name,
    answered: sql<number>`count(*)::int`, correct: sql<number>`count(*) filter (where ${s.studentResponses.isCorrect})::int`,
    students: sql<number>`count(distinct ${s.studentResponses.userId})::int`,
  }).from(s.studentResponses).innerJoin(s.questions, eq(s.questions.id, s.studentResponses.questionId))
    .innerJoin(s.topics, eq(s.topics.id, s.questions.topicId)).leftJoin(s.subjects, eq(s.subjects.id, s.questions.subjectId))
    .where(and(...responseScope(institutionId, sc), sql`${s.studentResponses.markingStatus} <> 'pending_manual'`, ...extra))
    .groupBy(s.topics.id, s.topics.name, s.subjects.name)
  return rows.filter(r => r.answered >= minAnswers).map(r => ({ ...r, accuracy: pct(r.correct, r.answered) ?? 0 })).sort((x, y) => x.accuracy - y.accuracy)
}

async function weeklyTrend(tx: Tx, institutionId: string, sc: { all: boolean; ids: string[] | null }, extra: SQL[] = []) {
  const rows = await tx.select({
    week: sql<string>`to_char(date_trunc('week', ${s.assessmentAttempts.submittedAt}), 'YYYY-MM-DD')`,
    avg: sql<number>`avg(${s.assessmentAttempts.score} / nullif(${s.assessmentAttempts.maxScore}, 0))::float`,
    n: sql<number>`count(*)::int`,
  }).from(s.assessmentAttempts)
    .where(and(...attemptScope(institutionId, sc), inArray(s.assessmentAttempts.status, ['graded', 'expired']), gte(s.assessmentAttempts.submittedAt, new Date(Date.now() - 16 * 7 * 86_400_000)), ...extra))
    .groupBy(sql`1`).orderBy(sql`1`)
  return rows.map(r => ({ week: r.week, avgPercent: r.avg === null ? null : Math.round(r.avg * 1000) / 10, attempts: r.n }))
}

/** Every assessment with participation and average — the basis for comparisons. */
export async function assessmentComparison(actor: Actor, institutionId: string) {
  const a = staffAccess(actor, institutionId)
  need(a, 'view_reports')
  return withContext(a.ctx, async tx => {
    const sc = await scope(tx, a)
    const list = await tx.select({ x: s.assessments, subject: s.subjects.name }).from(s.assessments).leftJoin(s.subjects, eq(s.subjects.id, s.assessments.subjectId))
      .where(and(eq(s.assessments.institutionId, institutionId), sql`${s.assessments.status} <> 'draft'`)).orderBy(desc(s.assessments.createdAt))
    const attempts = await tx.select().from(s.assessmentAttempts).where(and(...attemptScope(institutionId, sc)))
    const myClasses = sc.all ? null : new Set((await tx.select({ c: s.classMembers.classId }).from(s.classMembers).where(eq(s.classMembers.userId, actor.id))).map(r => r.c))
    const asg = await tx.select().from(s.assessmentAssignments).where(eq(s.assessmentAssignments.institutionId, institutionId))
    const rosters = await tx.select().from(s.classMembers).where(and(eq(s.classMembers.institutionId, institutionId), eq(s.classMembers.role, 'student')))
    return list.filter(({ x }) => sc.all || x.createdBy === actor.id || asg.some(g => g.assessmentId === x.id && g.classId && myClasses!.has(g.classId))).map(({ x, subject }) => {
      const at = attempts.filter(y => y.assessmentId === x.id && (closedStatuses as readonly string[]).includes(y.status))
      const latestByUser = new Map<string, typeof at[number]>()
      for (const y of at) if (!latestByUser.has(y.userId) || +y.startedAt > +latestByUser.get(y.userId)!.startedAt) latestByUser.set(y.userId, y)
      const scored = [...latestByUser.values()].filter(y => y.status !== 'submitted' && Number(y.maxScore) > 0).map(y => Number(y.score) / Number(y.maxScore) * 100)
      const assignedIds = new Set(rosters.filter(r => asg.some(g => g.assessmentId === x.id && g.classId === r.classId)).filter(r => sc.all || sc.ids!.includes(r.userId)).map(r => r.userId))
      const sorted = [...scored].sort((p, q) => p - q)
      return {
        id: x.id, title: x.title, subject, kind: x.kind, status: x.status, createdAt: x.createdAt,
        assigned: assignedIds.size, submitted: latestByUser.size, participation: pct(latestByUser.size, assignedIds.size),
        averagePercent: scored.length ? Math.round(scored.reduce((m, v) => m + v, 0) / scored.length * 10) / 10 : null,
        medianPercent: sorted.length ? Math.round(sorted[Math.floor((sorted.length - 1) / 2)] * 10) / 10 : null,
        highestPercent: sorted.length ? Math.round(sorted[sorted.length - 1] * 10) / 10 : null,
        lowestPercent: sorted.length ? Math.round(sorted[0] * 10) / 10 : null,
        awaitingMarking: [...latestByUser.values()].filter(y => y.status === 'submitted').length,
      }
    })
  })
}

/** Per-question analysis of one assessment (facility = share of marks earned). */
export async function assessmentItemAnalysis(actor: Actor, institutionId: string, assessmentId: string) {
  const a = staffAccess(actor, institutionId)
  need(a, 'view_reports')
  return withContext(a.ctx, async tx => {
    const sc = await scope(tx, a)
    const rows = await tx.select({
      questionId: s.questions.id, publicId: s.questions.publicId, title: s.questionVersions.title, topic: s.topics.name, sortOrder: s.assessmentQuestions.sortOrder,
      answered: sql<number>`count(${s.studentResponses.id})::int`,
      correct: sql<number>`count(*) filter (where ${s.studentResponses.isCorrect})::int`,
      earned: sql<number>`coalesce(sum(${s.studentResponses.score}),0)::float`, possible: sql<number>`coalesce(sum(${s.studentResponses.maxScore}),0)::float`,
      avgMs: sql<number>`coalesce(avg(${s.studentResponses.timeSpentMs}),0)::int`,
    }).from(s.assessmentQuestions)
      .innerJoin(s.questions, eq(s.questions.id, s.assessmentQuestions.questionId))
      .innerJoin(s.questionVersions, eq(s.questionVersions.id, s.assessmentQuestions.versionId))
      .leftJoin(s.topics, eq(s.topics.id, s.questions.topicId))
      .leftJoin(s.assessmentAttempts, and(eq(s.assessmentAttempts.assessmentId, assessmentId), inArray(s.assessmentAttempts.status, [...closedStatuses]), ...(sc.all ? [] : [sc.ids!.length ? inArray(s.assessmentAttempts.userId, sc.ids!) : sql`false`])))
      .leftJoin(s.studentResponses, and(eq(s.studentResponses.attemptId, s.assessmentAttempts.id), eq(s.studentResponses.questionId, s.questions.id)))
      .where(and(eq(s.assessmentQuestions.assessmentId, assessmentId), eq(s.assessmentQuestions.institutionId, institutionId)))
      .groupBy(s.questions.id, s.questions.publicId, s.questionVersions.title, s.topics.name, s.assessmentQuestions.sortOrder)
      .orderBy(asc(s.assessmentQuestions.sortOrder))
    return rows.map(r => ({ ...r, facility: pct(r.earned, r.possible), accuracy: pct(r.correct, r.answered) }))
  })
}

export async function classReport(actor: Actor, institutionId: string, classId: string) {
  const a = staffAccess(actor, institutionId)
  need(a, 'view_reports')
  return withContext(a.ctx, async tx => {
    const [c] = await tx.select().from(s.classGroups).where(and(eq(s.classGroups.id, classId), eq(s.classGroups.institutionId, institutionId)))
    if (!c) fail('NOT_FOUND', 'Class not found.')
    const teaches = (await tx.select().from(s.classMembers).where(and(eq(s.classMembers.classId, classId), eq(s.classMembers.userId, actor.id)))).some(m => m.role !== 'student')
    if (!teaches && !has(a, 'view_all_reports')) fail('FORBIDDEN', 'You can only see reports for classes you teach.')
    const roster = await tx.select({ userId: s.users.id, fullName: s.users.fullName, email: s.users.email }).from(s.classMembers)
      .innerJoin(s.users, eq(s.users.id, s.classMembers.userId)).where(and(eq(s.classMembers.classId, classId), eq(s.classMembers.role, 'student'))).orderBy(asc(s.users.fullName))
    const ids = roster.map(r => r.userId)
    const sc = { all: false, ids }
    const assignments = await tx.select({ asg: s.assessmentAssignments, title: s.assessments.title }).from(s.assessmentAssignments)
      .innerJoin(s.assessments, eq(s.assessments.id, s.assessmentAssignments.assessmentId)).where(eq(s.assessmentAssignments.classId, classId)).orderBy(asc(s.assessmentAssignments.dueAt))
    const attempts = ids.length ? await tx.select().from(s.assessmentAttempts).where(and(...attemptScope(institutionId, sc), inArray(s.assessmentAttempts.assignmentId, assignments.map(x => x.asg.id).concat('00000000-0000-0000-0000-000000000000')))) : []
    const latest = (userId: string, assignmentId: string) => attempts.filter(x => x.userId === userId && x.assignmentId === assignmentId && x.status !== 'in_progress').sort((p, q) => +q.startedAt - +p.startedAt)[0]
    const students = roster.map(r => {
      const scores = assignments.map(g => latest(r.userId, g.asg.id)).filter(x => x && x.status !== 'submitted' && Number(x.maxScore) > 0).map(x => Number(x!.score) / Number(x!.maxScore) * 100)
      const done = assignments.filter(g => latest(r.userId, g.asg.id)).length
      return { ...r, assigned: assignments.length, completed: done, averagePercent: scores.length ? Math.round(scores.reduce((m, v) => m + v, 0) / scores.length * 10) / 10 : null }
    })
    const grid = assignments.map(g => ({
      assignmentId: g.asg.id, title: g.title, dueAt: g.asg.dueAt,
      scores: Object.fromEntries(roster.map(r => {
        const x = latest(r.userId, g.asg.id)
        return [r.userId, !x ? null : x.status === 'submitted' ? 'marking' : Number(x.maxScore) > 0 ? Math.round(Number(x.score) / Number(x.maxScore) * 1000) / 10 : null]
      })),
    }))
    return {
      class: c!, students, grid, topics: ids.length ? await topicMasteryRows(tx, institutionId, sc, 2) : [], trend: ids.length ? await weeklyTrend(tx, institutionId, sc) : [],
    }
  })
}

export async function studentReport(actor: Actor, institutionId: string, userId: string) {
  const a = staffAccess(actor, institutionId)
  need(a, 'view_reports')
  return withContext(a.ctx, async tx => {
    const sc = await scope(tx, a)
    if (!sc.all && !sc.ids!.includes(userId)) fail('FORBIDDEN', 'This student is not in your classes.')
    const [m] = await tx.select({ m: s.institutionMemberships, u: s.users, dep: s.departments.name, year: s.academicYears.label }).from(s.institutionMemberships)
      .innerJoin(s.users, eq(s.users.id, s.institutionMemberships.userId)).leftJoin(s.departments, eq(s.departments.id, s.institutionMemberships.departmentId))
      .leftJoin(s.academicYears, eq(s.academicYears.id, s.institutionMemberships.academicYearId))
      .where(and(eq(s.institutionMemberships.institutionId, institutionId), eq(s.institutionMemberships.userId, userId), eq(s.institutionMemberships.role, 'student')))
    if (!m) fail('NOT_FOUND', 'Student not found.')
    const one = { all: false, ids: [userId] }
    const attempts = await tx.select({ x: s.assessmentAttempts, title: s.assessments.title, subject: s.subjects.name }).from(s.assessmentAttempts)
      .innerJoin(s.assessments, eq(s.assessments.id, s.assessmentAttempts.assessmentId)).leftJoin(s.subjects, eq(s.subjects.id, s.assessments.subjectId))
      .where(and(...attemptScope(institutionId, one))).orderBy(desc(s.assessmentAttempts.startedAt))
    const classes = await tx.select({ name: s.classGroups.name }).from(s.classMembers).innerJoin(s.classGroups, eq(s.classGroups.id, s.classMembers.classId))
      .where(and(eq(s.classMembers.userId, userId), eq(s.classMembers.institutionId, institutionId)))
    return {
      student: { userId, fullName: m!.u.fullName, email: m!.u.email, externalId: m!.m.externalId, department: m!.dep, academicYear: m!.year, verified: Boolean(m!.u.emailVerifiedAt), active: m!.m.status === 'active', classes: classes.map(c => c.name) },
      attempts: attempts.map(({ x, title, subject }) => ({ id: x.id, title, subject, status: x.status, attemptNo: x.attemptNo, submittedAt: x.submittedAt, score: x.score === null ? null : Number(x.score), maxScore: Number(x.maxScore ?? 0), percent: x.score !== null && Number(x.maxScore) > 0 && x.status !== 'submitted' ? Math.round(Number(x.score) / Number(x.maxScore) * 1000) / 10 : null })),
      topics: await topicMasteryRows(tx, institutionId, one, 1),
      trend: await weeklyTrend(tx, institutionId, one),
    }
  })
}

/** Subject and department roll-ups for the reports page. */
export async function groupReports(actor: Actor, institutionId: string) {
  const d = await schoolDashboard(actor, institutionId)
  const a = staffAccess(actor, institutionId)
  const topics = await withContext(a.ctx, async tx => topicMasteryRows(tx, institutionId, await scope(tx, a), 3))
  return { subject: d.subject, department: d.department, topics, trend: d.trend, scope: d.scope }
}

/* ───────── CSV exports ───────── */

const safe = (v: unknown) => {
  const t = v === null || v === undefined ? '' : String(v)
  return /^[=+\-@\t\r]/.test(t) ? `'${t}` : t
}
const csv = (fields: string[], rows: unknown[][]) => Papa.unparse({ fields, data: rows.map(r => r.map(safe)) })

export type ReportKind = 'assessments' | 'class' | 'student' | 'topics' | 'submissions'

export async function exportReport(actor: Actor, institutionId: string, kind: ReportKind, id?: string) {
  const a = staffAccess(actor, institutionId)
  need(a, 'export_reports')
  let out: string
  if (kind === 'assessments') {
    const rows = await assessmentComparison(actor, institutionId)
    out = csv(['Assessment', 'Subject', 'Status', 'Assigned', 'Submitted', 'Participation %', 'Average %', 'Median %', 'Highest %', 'Lowest %', 'Awaiting marking'],
      rows.map(r => [r.title, r.subject, r.status, r.assigned, r.submitted, r.participation, r.averagePercent, r.medianPercent, r.highestPercent, r.lowestPercent, r.awaitingMarking]))
  } else if (kind === 'class') {
    const r = await classReport(actor, institutionId, id!)
    out = csv(['Student', 'Email', 'Assigned', 'Completed', 'Average %', ...r.grid.map(g => g.title)],
      r.students.map(st => [st.fullName, st.email, st.assigned, st.completed, st.averagePercent, ...r.grid.map(g => g.scores[st.userId])]))
  } else if (kind === 'student') {
    const r = await studentReport(actor, institutionId, id!)
    out = csv(['Assessment', 'Subject', 'Attempt', 'Status', 'Submitted', 'Score', 'Max', 'Percent'],
      r.attempts.map(x => [x.title, x.subject, x.attemptNo, x.status, x.submittedAt?.toISOString(), x.score, x.maxScore, x.percent]))
  } else if (kind === 'topics') {
    const r = await groupReports(actor, institutionId)
    out = csv(['Topic', 'Subject', 'Answers', 'Correct', 'Accuracy %', 'Students'], r.topics.map(t => [t.topic, t.subject, t.answered, t.correct, t.accuracy, t.students]))
  } else {
    const { listSubmissions } = await import('./assessments')
    const r = await listSubmissions(actor, institutionId, id!)
    out = csv(['Student', 'Email', 'Class', 'Status', 'Attempts', 'Score', 'Max', 'Submitted', 'Unmarked answers'],
      r.rows.map(x => [x.fullName, x.email, x.className, x.status, x.attempts, x.score, x.maxScore, x.submittedAt?.toISOString(), x.pendingMarks]))
  }
  await withContext(a.ctx, tx => audit(tx, { actorId: actor.id, institutionId, action: 'report.exported', entityType: 'report', entityId: kind, after: { id: id ?? null } }))
  return out
}
