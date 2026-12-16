import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { PageHeader } from '@/components/shell/app-shell'
import { CONTENT_ROLES, requirePageRole } from '@/server/auth/current'
import { AppError } from '@/server/errors'
import { allowedTransitions, getQuestionForEditor } from '@/server/questions/service'
import type { QuestionType } from '@/lib/question-types'
import { editorLookups } from '../editor-data'
import { QuestionEditor } from '../question-editor'
import { storageEnabled } from '@/server/storage'

export const metadata: Metadata = { title: 'Edit question' }

export default async function EditQuestionPage({ params, searchParams }: PageProps<'/admin/questions/[id]'>) {
  const u = await requirePageRole(CONTENT_ROLES)
  const actor = { id: u.id, roles: u.roles, memberships: u.memberships }
  const { id } = await params
  const sp = await searchParams
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound()
  const v = typeof sp.v === 'string' ? Number(sp.v) : undefined
  let ed
  try { ed = await getQuestionForEditor(actor, id, v) } catch (e) { if (e instanceof AppError && e.code === 'NOT_FOUND') notFound(); throw e }
  const { banks, subjects } = await editorLookups(actor)
  const { question: q, version, options } = ed
  const publishedNo = ed.versions.find(x => x.id === q.publishedVersionId)?.versionNo ?? null
  const notice = sp.dupes ? 'Saved. Similar questions already exist in this subject — check you are not duplicating one before submitting for review.' : sp.created ? 'Draft created. Submit it for review when it’s ready.' : null
  return (
    <>
      <PageHeader eyebrow={ed.bank.name} title={version.title} />
      <QuestionEditor
        key={`${version.id}`}
        storageEnabled={storageEnabled()} mode="edit" questionId={q.id} publicId={q.publicId} status={q.status} banks={banks} subjects={subjects} notice={notice}
        viewingVersion={version.versionNo} latestVersion={q.latestVersionNo} publishedVersionNo={publishedNo}
        transitions={allowedTransitions(actor, q)}
        versions={ed.versions.map(x => ({ versionNo: x.versionNo, changeNote: x.changeNote, createdAt: x.createdAt.toISOString(), createdBy: x.createdBy }))}
        history={ed.history.map(h => ({ ...h, createdAt: h.createdAt.toISOString() }))}
        initial={{
          type: q.type as QuestionType, bankId: q.bankId,
          classification: {
            subjectId: q.subjectId ?? '', courseLevelId: q.courseLevelId ?? '', unitId: q.unitId ?? '', topicId: q.topicId ?? '', subtopicId: q.subtopicId ?? '',
            difficulty: q.difficulty, marks: Number(q.marks), estimatedSeconds: q.estimatedSeconds, source: q.source ?? '', licenseStatus: q.licenseStatus, tags: ed.tags,
          },
          content: {
            title: version.title, body: version.body, stimulus: version.stimulus ?? '',
            options: options.map(o => ({ label: o.label, content: o.content, isCorrect: o.isCorrect, matchKey: o.matchKey, feedback: o.feedback })),
            correctAnswer: version.correctAnswer, answerConfig: version.answerConfig, markScheme: version.markScheme ?? '', workedSolution: version.workedSolution ?? '',
            explanation: version.explanation ?? '', hints: version.hints, changeNote: '', assets: version.assets,
          },
        }}
      />
    </>
  )
}
