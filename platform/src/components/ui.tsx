import { useId, type ReactNode } from 'react'

export function Logo({ dark = false, size = 28 }: { dark?: boolean; size?: number }) {
  // Each logo gets its own gradient id: a shared id breaks when the first copy is hidden (display:none).
  const gid = `sl-g-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`
  return (
    <span className={`inline-flex items-center gap-2.5 font-display font-bold tracking-tight text-[19px] ${dark ? 'text-white' : 'text-ink'}`}>
      <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
        <defs><linearGradient id={gid} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#6FA0FF" /><stop offset="1" stopColor="#8B6CFF" /></linearGradient></defs>
        <circle cx="16" cy="16" r="13" fill="none" stroke={`url(#${gid})`} strokeWidth="2.5" />
        <circle cx="16" cy="16" r="7" fill="none" stroke="currentColor" strokeWidth="1.5" opacity=".4" />
        <circle cx="16" cy="16" r="3" fill={`url(#${gid})`} />
        <path d="M25 25l4.5 4.5" stroke={`url(#${gid})`} strokeWidth="2.5" strokeLinecap="round" />
      </svg>
      SkillLens
    </span>
  )
}

export function FieldError({ errors }: { errors?: string[] }) {
  if (!errors?.length) return null
  return <p className="mt-1.5 text-[13px] text-rose" role="alert">{errors[0]}</p>
}

export function Field({ label, name, errors, hint, children }: { label: string; name: string; errors?: Record<string, string[]>; hint?: ReactNode; children: ReactNode }) {
  return (
    <div className="mb-4">
      <label className="label" htmlFor={name}>{label}</label>
      {children}
      {hint && !errors?.[name] && <p className="mt-1.5 text-[12.5px] text-muted-2">{hint}</p>}
      <FieldError errors={errors?.[name]} />
    </div>
  )
}

export function Alert({ tone = 'info', children }: { tone?: 'info' | 'error' | 'success' | 'warn'; children: ReactNode }) {
  const cls = {
    info: 'bg-blue-50 text-[#1f4fc2] border-blue/20',
    error: 'bg-rose-50 text-[#a61e1e] border-rose/20',
    success: 'bg-mint-50 text-[#0a7a59] border-mint/25',
    warn: 'bg-amber-50 text-[#8a5a00] border-amber/30',
  }[tone]
  return <div role={tone === 'error' ? 'alert' : 'status'} className={`rounded-xl border px-4 py-3 text-[14px] ${cls}`}>{children}</div>
}

export function Spinner({ className = '' }: { className?: string }) {
  return <span aria-hidden="true" className={`inline-block size-4 animate-spin rounded-full border-2 border-current border-r-transparent ${className}`} />
}

export function EmptyState({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="card px-6 py-12 text-center">
      <h3 className="text-[19px] font-semibold">{title}</h3>
      {children && <p className="mx-auto mt-2 max-w-md text-muted">{children}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}

export const STATUS_STYLE: Record<string, string> = {
  draft: 'bg-[#eef0f5] text-muted',
  in_review: 'bg-amber-50 text-[#8a5a00]',
  approved: 'bg-blue-50 text-[#1f4fc2]',
  published: 'bg-mint-50 text-[#0a7a59]',
  archived: 'bg-[#f1f1f1] text-muted-2',
  active: 'bg-mint-50 text-[#0a7a59]',
  pending: 'bg-amber-50 text-[#8a5a00]',
  rejected: 'bg-rose-50 text-[#a61e1e]',
  merged: 'bg-blue-50 text-[#1f4fc2]',
}

export function StatusChip({ status }: { status: string }) {
  return <span className={`chip ${STATUS_STYLE[status] ?? 'bg-[#eef0f5] text-muted'}`}>{status.replace(/_/g, ' ')}</span>
}
