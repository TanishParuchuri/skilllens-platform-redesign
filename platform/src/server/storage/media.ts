import { randomUUID } from 'node:crypto'
import { and, eq } from 'drizzle-orm'
import { asSystem, withContext } from '@/db'
import * as s from '@/db/schema'
import { audit } from '@/server/audit'
import { fail } from '@/server/errors'
import { contentContext, type Actor } from '@/server/permissions'
import { createHash } from 'node:crypto'
import { storage } from './index'

const MAX_BYTES = 10 * 1024 * 1024

/** Accepted types, identified by their real file signature (never by the name or the browser's claim). */
const SIGNATURES: { mime: string; ext: string; kind: 'image' | 'audio' | 'pdf'; test: (b: Buffer) => boolean }[] = [
  { mime: 'image/png', ext: 'png', kind: 'image', test: b => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  { mime: 'image/jpeg', ext: 'jpg', kind: 'image', test: b => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { mime: 'image/gif', ext: 'gif', kind: 'image', test: b => b.subarray(0, 6).toString('ascii').startsWith('GIF8') },
  { mime: 'image/webp', ext: 'webp', kind: 'image', test: b => b.subarray(0, 4).toString('ascii') === 'RIFF' && b.subarray(8, 12).toString('ascii') === 'WEBP' },
  { mime: 'audio/mpeg', ext: 'mp3', kind: 'audio', test: b => b.subarray(0, 3).toString('ascii') === 'ID3' || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0) },
  { mime: 'audio/wav', ext: 'wav', kind: 'audio', test: b => b.subarray(0, 4).toString('ascii') === 'RIFF' && b.subarray(8, 12).toString('ascii') === 'WAVE' },
  { mime: 'application/pdf', ext: 'pdf', kind: 'pdf', test: b => b.subarray(0, 5).toString('ascii') === '%PDF-' },
]

export function sniff(buf: Buffer) {
  return SIGNATURES.find(x => x.test(buf)) ?? null
}

/** Store an uploaded file for global content (SkillLens staff) or for one institution (its staff). */
export async function uploadMedia(actor: Actor, institutionId: string | null, file: File) {
  const st = storage()
  if (!st) fail('INVALID_STATE', 'File storage is not configured on this server yet.')
  if (!file.size) fail('VALIDATION', 'The file is empty.')
  if (file.size > MAX_BYTES) fail('VALIDATION', 'Files must be 10 MB or smaller.')
  const buf = Buffer.from(await file.arrayBuffer())
  const type = sniff(buf)
  if (!type) fail('VALIDATION', 'Upload a PNG, JPEG, GIF or WebP image, an MP3 or WAV recording, or a PDF.')
  const ctx = contentContext(actor, institutionId, 'write')
  const key = `${institutionId ?? 'global'}/${randomUUID()}.${type!.ext}`
  await st!.put(key, buf, type!.mime)
  return withContext(ctx, async tx => {
    const [row] = await tx.insert(s.mediaAssets).values({
      institutionId, ownerId: actor.id, kind: type!.kind, storageKey: key, mimeType: type!.mime, sizeBytes: buf.length,
      sha256: createHash('sha256').update(buf).digest('hex'), originalName: file.name.slice(0, 200),
    }).returning()
    await audit(tx, { actorId: actor.id, institutionId, action: 'media.uploaded', entityType: 'media_asset', entityId: row.id, after: { kind: row.kind, size: row.sizeBytes } })
    return { id: row.id, kind: row.kind, mimeType: row.mimeType }
  })
}

/**
 * Fetch a file for a signed-in user. Global assets are readable by any signed-in user (they are only
 * referenced from published or editable content); institution assets only by that institution's members.
 */
export async function readMedia(userId: string, assetId: string) {
  const [asset] = await asSystem(tx => tx.select().from(s.mediaAssets).where(eq(s.mediaAssets.id, assetId)).limit(1))
  if (!asset) return null
  if (asset.institutionId) {
    const [m] = await asSystem(tx => tx.select().from(s.institutionMemberships).where(and(
      eq(s.institutionMemberships.institutionId, asset.institutionId!), eq(s.institutionMemberships.userId, userId), eq(s.institutionMemberships.status, 'active'))).limit(1))
    if (!m) return null
  }
  const st = storage()
  if (!st) return null
  return { asset, body: await st.get(asset.storageKey) }
}

