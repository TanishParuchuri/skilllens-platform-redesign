import type { Metadata } from 'next'
import Link from 'next/link'
import { eq } from 'drizzle-orm'
import { db } from '@/db'
import * as s from '@/db/schema'
import { PageHeader } from '@/components/shell/app-shell'
import { EmptyState } from '@/components/ui'
import { requirePageUser } from '@/server/auth/current'
import { practiceCatalogue } from '@/server/practice/service'
import { PracticeSetup } from './practice-setup'

export const metadata: Metadata = { title: 'Practice' }

export default async function PracticePage({ searchParams }: PageProps<'/app/practice'>) {
  const user = await requirePageUser({ onboarded: true })
  const sp = await searchParams
  const subjects = await db.select({ id: s.subjects.id, name: s.subjects.name, level: s.courseLevels.code })
    .from(s.studentSubjectProfiles).innerJoin(s.subjects, eq(s.subjects.id, s.studentSubjectProfiles.subjectId))
    .leftJoin(s.courseLevels, eq(s.courseLevels.id, s.studentSubjectProfiles.courseLevelId))
    .where(eq(s.studentSubjectProfiles.userId, user.id))
  let topicSubject: string | null = null
  if (typeof sp.topic === 'string' && /^[0-9a-f-]{36}$/.test(sp.topic)) {
    const [t] = await db.select({ subjectId: s.curriculumUnits.subjectId }).from(s.topics).innerJoin(s.curriculumUnits, eq(s.curriculumUnits.id, s.topics.unitId)).where(eq(s.topics.id, sp.topic)).limit(1)
    topicSubject = t?.subjectId ?? null
  }
  const wanted = typeof sp.subject === 'string' ? sp.subject : topicSubject
  const subjectId = wanted && subjects.some(x => x.id === wanted) ? wanted : subjects[0]?.id
  const catalogue = subjectId ? await practiceCatalogue({ id: user.id, memberships: user.memberships }, subjectId) : null
  const preselectTopic = typeof sp.topic === 'string' ? sp.topic : null

  return (
    <>
      <PageHeader eyebrow="Practice" title="Build a practice set" description="Choose topics, difficulty and mode. Answers are marked instantly with worked solutions; test mode hides them until you finish." />
      <div className="px-5 py-6 sm:px-8">
        {!subjects.length ? (
          <EmptyState title="Add your subjects first" action={<Link href="/onboarding" className="btn btn-primary">Update profile</Link>}>Your practice is organised around the subjects in your academic profile.</EmptyState>
        ) : (
          <>
            <nav className="mb-6 flex flex-wrap gap-2" aria-label="Subjects">
              {subjects.map(x => (
                <Link key={x.id} href={`/app/practice?subject=${x.id}`} aria-current={x.id === subjectId ? 'page' : undefined}
                  className={`chip h-9 border px-4 text-[14px] ${x.id === subjectId ? 'border-ink bg-ink text-white' : 'border-line bg-white text-ink hover:border-ink/40'}`}>
                  {x.name}{x.level ? ` · ${x.level}` : ''}
                </Link>
              ))}
            </nav>
            {catalogue && subjectId && <PracticeSetup key={subjectId} subjectId={subjectId} catalogue={catalogue} preselect={preselectTopic} />}
          </>
        )}
      </div>
    </>
  )
}
