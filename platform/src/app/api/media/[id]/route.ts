import { getCurrentUser } from '@/server/auth/current'
import { readMedia } from '@/server/storage/media'

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!/^[0-9a-f-]{36}$/.test(id)) return new Response('Not found', { status: 404 })
  const user = await getCurrentUser()
  if (!user) return new Response('Unauthorized', { status: 401 })
  const file = await readMedia(user.id, id)
  if (!file) return new Response('Not found', { status: 404 })
  return new Response(new Uint8Array(file.body), {
    headers: {
      'Content-Type': file.asset.mimeType,
      'Content-Length': String(file.body.length),
      'Content-Disposition': 'inline',
      'Cache-Control': 'private, max-age=3600',
      'X-Content-Type-Options': 'nosniff',
      // Files are never rendered as documents in our origin.
      'Content-Security-Policy': "default-src 'none'; img-src 'self'; media-src 'self'; style-src 'unsafe-inline'; sandbox",
    },
  })
}
