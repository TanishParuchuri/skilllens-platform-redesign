import { getCurrentUser } from '@/server/auth/current'
import { actorFrom } from '@/server/auth/actor'
import { AppError } from '@/server/errors'
import { exportReport, type ReportKind } from '@/server/school/reports'

const KINDS: ReportKind[] = ['assessments', 'class', 'student', 'topics', 'submissions']

/** CSV download of a report. Same permission checks as the report pages (export_reports, scope). */
export async function GET(req: Request) {
  const user = await getCurrentUser()
  if (!user?.emailVerified) return new Response('Unauthorized', { status: 401 })
  const url = new URL(req.url)
  const kind = url.searchParams.get('kind') as ReportKind
  const inst = url.searchParams.get('inst') ?? ''
  const id = url.searchParams.get('id') ?? undefined
  if (!KINDS.includes(kind) || !/^[0-9a-f-]{36}$/.test(inst) || (id && !/^[0-9a-f-]{36}$/.test(id))) return new Response('Bad request', { status: 400 })
  try {
    const csv = await exportReport(actorFrom(user), inst, kind, id)
    return new Response('﻿' + csv, {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="skilllens-${kind}-report-${new Date().toISOString().slice(0, 10)}.csv"`,
        'Cache-Control': 'no-store',
      },
    })
  } catch (e) {
    if (e instanceof AppError) return new Response(e.message, { status: e.status })
    throw e
  }
}
