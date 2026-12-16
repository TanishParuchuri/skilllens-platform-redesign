import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { env } from '@/server/env'

type Driver = { put(key: string, body: Buffer, contentType: string): Promise<void>; get(key: string): Promise<Buffer> }

let driver: Driver | null | undefined

function local(): Driver {
  const root = path.resolve(env.LOCAL_STORAGE_DIR)
  const safe = (key: string) => {
    const p = path.resolve(root, key)
    if (!p.startsWith(root + path.sep)) throw new Error('Invalid storage key')
    return p
  }
  return {
    async put(key, body) { const p = safe(key); await mkdir(path.dirname(p), { recursive: true }); await writeFile(p, body) },
    async get(key) { return readFile(safe(key)) },
  }
}

function s3(): Driver {
  // Loaded lazily so the AWS SDK is only bundled into the server path that uses it.
  const mod = import('@aws-sdk/client-s3')
  const client = mod.then(m => new m.S3Client({
    region: env.S3_REGION, endpoint: env.S3_ENDPOINT, forcePathStyle: Boolean(env.S3_ENDPOINT),
    credentials: { accessKeyId: env.S3_ACCESS_KEY_ID!, secretAccessKey: env.S3_SECRET_ACCESS_KEY! },
  }))
  return {
    async put(key, body, contentType) {
      const m = await mod
      await (await client).send(new m.PutObjectCommand({ Bucket: env.S3_BUCKET, Key: key, Body: body, ContentType: contentType }))
    },
    async get(key) {
      const m = await mod
      const res = await (await client).send(new m.GetObjectCommand({ Bucket: env.S3_BUCKET, Key: key }))
      return Buffer.from(await res.Body!.transformToByteArray())
    },
  }
}

/** The configured storage driver, or null when uploads are not configured. */
export function storage(): Driver | null {
  if (driver !== undefined) return driver
  driver = env.STORAGE_PROVIDER === 'local' ? local() : env.STORAGE_PROVIDER === 's3' ? s3() : null
  return driver
}

export const storageEnabled = () => env.STORAGE_PROVIDER !== 'none'
