export type ErrorCode =
  | 'VALIDATION' | 'UNAUTHENTICATED' | 'EMAIL_NOT_VERIFIED' | 'FORBIDDEN' | 'NOT_FOUND' | 'CONFLICT'
  | 'RATE_LIMITED' | 'CAPTCHA_FAILED' | 'LOCKED' | 'PAYMENT_REQUIRED' | 'QUOTA_EXCEEDED' | 'INVALID_STATE'

const STATUS: Record<ErrorCode, number> = {
  VALIDATION: 400, UNAUTHENTICATED: 401, EMAIL_NOT_VERIFIED: 403, FORBIDDEN: 403, NOT_FOUND: 404,
  CONFLICT: 409, RATE_LIMITED: 429, CAPTCHA_FAILED: 400, LOCKED: 423, PAYMENT_REQUIRED: 402,
  QUOTA_EXCEEDED: 429, INVALID_STATE: 409,
}

/** An error whose message is safe to show to the user. Anything else is reported generically. */
export class AppError extends Error {
  constructor(public code: ErrorCode, message: string, public fieldErrors?: Record<string, string[]>) {
    super(message)
    this.name = 'AppError'
  }
  get status() { return STATUS[this.code] }
}

export const fail = (code: ErrorCode, message: string, fieldErrors?: Record<string, string[]>): never => {
  throw new AppError(code, message, fieldErrors)
}

export type ActionResult<T = undefined> =
  | { ok: true; data?: T; message?: string }
  | { ok: false; code: ErrorCode | 'INTERNAL'; message: string; fieldErrors?: Record<string, string[]> }

/** Convert thrown errors into a serialisable result for Server Actions without leaking internals. */
export async function toResult<T>(fn: () => Promise<T>, okMessage?: string): Promise<ActionResult<T>> {
  try {
    const data = await fn()
    return { ok: true, data, message: okMessage }
  } catch (e) {
    if (e instanceof AppError) return { ok: false, code: e.code, message: e.message, fieldErrors: e.fieldErrors }
    // Next.js redirects/notFound are thrown and must propagate.
    if (e && typeof e === 'object' && 'digest' in e) throw e
    console.error(e)
    return { ok: false, code: 'INTERNAL', message: 'Something went wrong. Please try again.' }
  }
}
