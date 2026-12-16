/** Small, dependency-free charts built from HTML so they stay accessible and themeable. */

const RAMP = ['#eef0f5', '#cfdcff', '#9dbaff', '#6b96ff', '#3d7bff', '#2350c4'] // one hue, light → dark

export function ActivityCalendar({ days, weeks = 17 }: { days: { day: string; questionsAnswered: number; usedFreeze: boolean }[]; weeks?: number }) {
  const map = new Map(days.map(d => [d.day, d]))
  const today = new Date()
  const end = new Date(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()))
  const start = new Date(end.getTime() - ((weeks - 1) * 7 + end.getUTCDay()) * 86_400_000)
  const cols: { date: string; n: number; freeze: boolean; future: boolean }[][] = []
  for (let w = 0; w < weeks; w++) {
    const col = []
    for (let d = 0; d < 7; d++) {
      const dt = new Date(start.getTime() + (w * 7 + d) * 86_400_000)
      const key = dt.toISOString().slice(0, 10)
      const rec = map.get(key)
      col.push({ date: key, n: rec?.questionsAnswered ?? 0, freeze: rec?.usedFreeze ?? false, future: dt > end })
    }
    cols.push(col)
  }
  const step = (n: number) => (n === 0 ? 0 : n < 5 ? 1 : n < 10 ? 2 : n < 20 ? 3 : n < 40 ? 4 : 5)
  const active = days.filter(d => d.questionsAnswered > 0).length
  return (
    <figure>
      <div className="flex gap-[3px] overflow-x-auto pb-1" role="img" aria-label={`Study activity over the last ${weeks} weeks: ${active} active days`}>
        {cols.map((col, i) => (
          <div key={i} className="flex flex-col gap-[3px]">
            {col.map(c => (
              <span key={c.date} title={c.future ? '' : `${c.date}: ${c.freeze ? 'streak freeze used' : `${c.n} question${c.n === 1 ? '' : 's'}`}`}
                className={`size-[13px] rounded-[3px] ${c.future ? 'opacity-0' : ''} ${c.freeze ? 'ring-1 ring-inset ring-blue' : ''}`}
                style={{ background: c.future ? 'transparent' : RAMP[step(c.n)] }} />
            ))}
          </div>
        ))}
      </div>
      <figcaption className="mt-2 flex items-center gap-1.5 text-[12px] text-muted-2">
        Less {RAMP.map(c => <span key={c} className="size-[11px] rounded-[3px]" style={{ background: c }} />)} More
        <span className="ml-auto">Questions answered per day</span>
      </figcaption>
    </figure>
  )
}

/** Single-series horizontal bars: label, bar, value in text colour. */
export function BarList({ rows, format = v => `${Math.round(v * 100)}%`, max = 1, empty = 'No data yet.' }: {
  rows: { label: string; value: number; detail?: string }[]; format?: (v: number) => string; max?: number; empty?: string
}) {
  if (!rows.length) return <p className="text-[14px] text-muted-2">{empty}</p>
  return (
    <ul className="space-y-3">
      {rows.map(r => (
        <li key={r.label} title={r.detail ? `${r.label}: ${format(r.value)} (${r.detail})` : `${r.label}: ${format(r.value)}`}>
          <div className="mb-1 flex items-baseline justify-between gap-3 text-[14px]">
            <span className="truncate">{r.label}</span>
            <span className="shrink-0 font-display font-semibold tabular-nums">{format(r.value)}{r.detail && <span className="ml-1.5 font-sans text-[12px] font-normal text-muted-2">{r.detail}</span>}</span>
          </div>
          <div className="h-2 rounded-full bg-[#eef0f5]">
            <div className="h-2 rounded-full bg-blue" style={{ width: `${Math.max(2, Math.min(100, (r.value / max) * 100))}%` }} />
          </div>
        </li>
      ))}
    </ul>
  )
}

export function ProgressRing({ value, size = 64, label }: { value: number; size?: number; label: string }) {
  const r = (size - 8) / 2
  const c = 2 * Math.PI * r
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label}>
      <circle cx={size / 2} cy={size / 2} r={r} stroke="#eef0f5" strokeWidth="6" fill="none" />
      <circle cx={size / 2} cy={size / 2} r={r} stroke="#3d7bff" strokeWidth="6" fill="none" strokeLinecap="round"
        strokeDasharray={c} strokeDashoffset={c * (1 - Math.max(0, Math.min(1, value)))} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
    </svg>
  )
}
