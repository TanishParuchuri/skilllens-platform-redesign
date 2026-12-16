import Link from 'next/link'
import type { ReactNode } from 'react'

export function Stat({ label, value, sub, href }: { label: string; value: ReactNode; sub?: ReactNode; href?: string }) {
  const body = <><p className="text-[13px] text-muted">{label}</p><p className="kpi mt-2">{value}</p>{sub && <p className="mt-1 text-[12.5px] text-muted-2">{sub}</p>}</>
  return href ? <Link href={href} className="card block p-5 transition hover:border-blue">{body}</Link> : <div className="card p-5">{body}</div>
}

export function Panel({ title, action, children, className = '' }: { title: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`card p-6 ${className}`}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2"><h2 className="text-[18px] font-semibold">{title}</h2>{action}</div>
      {children}
    </section>
  )
}

export const fmtDate = (d: Date | string | null | undefined, withTime = true) =>
  d ? new Date(d).toLocaleString('en-IN', withTime ? { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' } : { dateStyle: 'medium', timeZone: 'Asia/Kolkata' }) : '—'

export const pctText = (v: number | null | undefined) => (v === null || v === undefined ? '—' : `${v}%`)

export function Table({ head, children, minWidth = 640 }: { head: ReactNode[]; children: ReactNode; minWidth?: number }) {
  return (
    <div className="card overflow-x-auto">
      <table className="w-full text-left text-[14px]" style={{ minWidth }}>
        <thead className="border-b border-line bg-paper text-[12.5px] text-muted"><tr>{head.map((h, i) => <th key={i} className="px-4 py-2.5 font-medium first:pl-5 last:pr-5">{h}</th>)}</tr></thead>
        <tbody className="divide-y divide-line">{children}</tbody>
      </table>
    </div>
  )
}

export const PHASE_STYLE: Record<string, string> = {
  draft: 'bg-[#eef0f5] text-muted', upcoming: 'bg-blue-50 text-[#1f4fc2]', live: 'bg-mint-50 text-[#0a7a59]', completed: 'bg-[#eef0f5] text-ink', closed: 'bg-[#f1f1f1] text-muted-2',
}

export const plural = (n: number, word: string, many = `${word}s`) => `${n} ${n === 1 ? word : many}`
