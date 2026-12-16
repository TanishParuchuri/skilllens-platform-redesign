import { and, eq, sql } from 'drizzle-orm'
import type { Tx } from '@/db'
import * as s from '@/db/schema'

/** XP needed to reach `level`: grows gently so early levels come quickly. */
export const xpForLevel = (level: number) => Math.round(50 * (level - 1) ** 1.6)
export function levelForXp(xp: number) {
  let level = 1
  while (xpForLevel(level + 1) <= xp) level++
  return level
}

/** Local calendar date (YYYY-MM-DD) in the user's time zone. */
export function localDate(timeZone: string, at = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(at)
}
const dayDiff = (a: string, b: string) => Math.round((Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / 86_400_000)

/**
 * Award XP once per (user, reason, refKey). Returns the XP actually granted (0 if already awarded).
 * This is what stops repeated clicking on the same question from earning anything.
 */
export async function awardXp(tx: Tx, userId: string, reason: (typeof s.xpReason.enumValues)[number], refKey: string, amount: number) {
  if (amount <= 0) return 0
  const inserted = await tx.insert(s.xpEvents).values({ userId, reason, refKey, amount }).onConflictDoNothing().returning({ id: s.xpEvents.id })
  if (!inserted.length) return 0
  const [row] = await tx.insert(s.studentXp).values({ userId, totalXp: amount, level: levelForXp(amount) })
    .onConflictDoUpdate({ target: s.studentXp.userId, set: { totalXp: sql`${s.studentXp.totalXp} + ${amount}` } })
    .returning()
  const level = levelForXp(row.totalXp)
  if (level !== row.level) await tx.update(s.studentXp).set({ level }).where(eq(s.studentXp.userId, userId))
  return amount
}

/** Record a qualifying study action for today and update the streak. */
export async function recordActivity(tx: Tx, userId: string, timeZone: string, delta: { answered: number; correct: number; seconds: number }) {
  const today = localDate(timeZone)
  await tx.insert(s.activityDays).values({ userId, day: today, questionsAnswered: delta.answered, correctAnswers: delta.correct, activeSeconds: delta.seconds })
    .onConflictDoUpdate({
      target: [s.activityDays.userId, s.activityDays.day],
      set: {
        questionsAnswered: sql`${s.activityDays.questionsAnswered} + ${delta.answered}`,
        correctAnswers: sql`${s.activityDays.correctAnswers} + ${delta.correct}`,
        activeSeconds: sql`${s.activityDays.activeSeconds} + ${delta.seconds}`,
      },
    })
  const [streak] = await tx.insert(s.studentStreaks).values({ userId }).onConflictDoNothing().returning()
  const cur = streak ?? (await tx.select().from(s.studentStreaks).where(eq(s.studentStreaks.userId, userId)).for('update'))[0]
  if (cur.lastActiveDate === today) return { streak: cur.currentStreak, extended: false }

  let current = 1
  let freezes = cur.freezesAvailable
  if (cur.lastActiveDate) {
    const gap = dayDiff(today, cur.lastActiveDate)
    if (gap === 1) current = cur.currentStreak + 1
    else if (gap === 2 && freezes > 0) {
      // One missed day is covered by a streak freeze (a paid-plan perk).
      freezes -= 1
      current = cur.currentStreak + 1
      const missed = new Date(Date.parse(`${today}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10)
      await tx.insert(s.activityDays).values({ userId, day: missed, usedFreeze: true }).onConflictDoNothing()
    }
  }
  const longest = Math.max(cur.longestStreak, current)
  await tx.update(s.studentStreaks).set({ currentStreak: current, longestStreak: longest, lastActiveDate: today, freezesAvailable: freezes })
    .where(eq(s.studentStreaks.userId, userId))
  for (const milestone of [7, 30, 100]) {
    if (current === milestone) await awardXp(tx, userId, 'streak_milestone', `streak:${milestone}:${today}`, milestone * 5)
  }
  return { streak: current, extended: true }
}

export async function updateTopicMastery(tx: Tx, userId: string, topicId: string | null, subjectId: string | null, r: { correct: boolean; score: number; max: number }) {
  if (!topicId) return
  await tx.insert(s.topicMastery).values({
    userId, topicId, subjectId, attempted: 1, correct: r.correct ? 1 : 0, scoreEarned: String(r.score), scorePossible: String(r.max), lastAttemptAt: new Date(),
  }).onConflictDoUpdate({
    target: [s.topicMastery.userId, s.topicMastery.topicId],
    set: {
      attempted: sql`${s.topicMastery.attempted} + 1`,
      correct: sql`${s.topicMastery.correct} + ${r.correct ? 1 : 0}`,
      scoreEarned: sql`${s.topicMastery.scoreEarned} + ${r.score}`,
      scorePossible: sql`${s.topicMastery.scorePossible} + ${r.max}`,
      lastAttemptAt: new Date(),
    },
  })
}

/** Grant achievements whose criteria are now met. */
export async function checkAchievements(tx: Tx, userId: string) {
  const [totals] = await tx.select({ correct: sql<number>`coalesce(sum(${s.activityDays.correctAnswers}), 0)::int` }).from(s.activityDays).where(eq(s.activityDays.userId, userId))
  const [streak] = await tx.select().from(s.studentStreaks).where(eq(s.studentStreaks.userId, userId))
  const mastered = await tx.select({ n: sql<number>`count(*)::int` }).from(s.topicMastery)
    .where(and(eq(s.topicMastery.userId, userId), sql`${s.topicMastery.attempted} >= 20 and ${s.topicMastery.correct}::numeric / ${s.topicMastery.attempted} >= 0.8`))
  const defs = await tx.select().from(s.achievements)
  const earned: string[] = []
  for (const a of defs) {
    const c = a.criteria as { correctAnswers?: number; streak?: number; topicAccuracy?: number }
    const met = (c.correctAnswers !== undefined && totals.correct >= c.correctAnswers)
      || (c.streak !== undefined && (streak?.longestStreak ?? 0) >= c.streak)
      || (c.topicAccuracy !== undefined && mastered[0].n > 0)
    if (!met) continue
    const ins = await tx.insert(s.studentAchievements).values({ userId, achievementId: a.id }).onConflictDoNothing().returning()
    if (ins.length) {
      earned.push(a.name)
      await awardXp(tx, userId, 'achievement', `achievement:${a.code}`, a.xpReward)
    }
  }
  return earned
}
