import type { Metadata } from 'next'
import Link from 'next/link'
import { PageHeader } from '@/components/shell/app-shell'
import { EmptyState } from '@/components/ui'
import { CONTENT_ROLES, requirePageRole } from '@/server/auth/current'
import { editorLookups } from '../editor-data'
import { QuestionEditor } from '../question-editor'
import { storageEnabled } from '@/server/storage'

export const metadata: Metadata = { title: 'New question' }

export default async function NewQuestionPage({ searchParams }: PageProps<'/admin/questions/new'>) {
  const u = await requirePageRole(CONTENT_ROLES)
  const sp = await searchParams
  const { banks, subjects } = await editorLookups({ id: u.id, roles: u.roles, memberships: u.memberships })
  if (!banks.length) return <><PageHeader title="New question" /><div className="p-8"><EmptyState title="Create a module first" action={<Link href="/admin/banks" className="btn btn-primary">Question banks</Link>}>Questions live inside a module such as “SAT Math”.</EmptyState></div></>
  const bankId = typeof sp.bankId === 'string' && banks.some(b => b.id === sp.bankId) ? sp.bankId : banks[0].id
  return (
    <>
      <PageHeader eyebrow="Question bank" title="New question" description="New questions start as drafts and go through review before students see them." />
      <QuestionEditor storageEnabled={storageEnabled()} mode="create" banks={banks} subjects={subjects} initial={{
        type: 'mcq_single', bankId,
        classification: { subjectId: banks.find(b => b.id === bankId)?.subjectId ?? '', courseLevelId: '', unitId: '', topicId: '', subtopicId: '', difficulty: 3, marks: 1, estimatedSeconds: 90, source: 'SkillLens original', licenseStatus: 'original', tags: [] },
        content: { title: '', body: '', stimulus: '', options: ['A', 'B', 'C', 'D'].map(l => ({ label: l, content: '', isCorrect: false })), correctAnswer: {}, answerConfig: {}, markScheme: '', workedSolution: '', explanation: '', hints: [], changeNote: '', assets: [] },
      }} />
    </>
  )
}
