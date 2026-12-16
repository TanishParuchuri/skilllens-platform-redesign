'use server'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { getCurrentUser, requireUser } from '@/server/auth/current'
import { homeFor } from '@/server/auth/redirects'
import { toResult, type ActionResult } from '@/server/errors'
import { acceptInvitation } from '@/server/school/people'

export async function acceptInviteAction(token: string): Promise<ActionResult> {
  const r = await toResult(async () => { await acceptInvitation(token, (await requireUser()).id) })
  if (r.ok) {
    ;(await cookies()).delete('sl_invite')
    const user = await getCurrentUser()
    redirect(user ? homeFor(user) : '/login')
  }
  return r
}
