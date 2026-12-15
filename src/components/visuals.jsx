import { useEffect, useRef, useState } from 'react'
import { motion, useReducedMotion, useScroll, useTransform, useSpring, useMotionValue, AnimatePresence } from 'framer-motion'
import { ease, Counter, GrowBar } from './motion'
import { Spark } from './icons'

/* ============ HERO VISUAL ============ */
const SKILLS = [
  { k: 'Problem solving', v: 86 },
  { k: 'Data reasoning', v: 74 },
  { k: 'Communication', v: 81 },
  { k: 'Python', v: 63 },
]
const AI_LINES = [
  'Parsing 42 responses across 6 domains…',
  'Strength detected: structured reasoning',
  'Gap: applied statistics (−18 vs. target)',
  'Recommending 3 focused practice tracks',
]

function Ring({ value = 82, size = 148, stroke = 10, delay = 0.6 }) {
  const reduce = useReducedMotion()
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
      <defs>
        <linearGradient id="ringg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#6FA0FF" /><stop offset="1" stopColor="#8B6CFF" /></linearGradient>
      </defs>
      <circle cx={size / 2} cy={size / 2} r={r} stroke="rgba(255,255,255,.08)" strokeWidth={stroke} fill="none" />
      <motion.circle
        cx={size / 2} cy={size / 2} r={r} stroke="url(#ringg)" strokeWidth={stroke} fill="none" strokeLinecap="round"
        strokeDasharray={c} transform={`rotate(-90 ${size / 2} ${size / 2})`}
        initial={reduce ? { strokeDashoffset: c * (1 - value / 100) } : { strokeDashoffset: c }}
        animate={{ strokeDashoffset: c * (1 - value / 100) }}
        transition={{ duration: 2, ease, delay }}
      />
    </svg>
  )
}

function Typer() {
  const reduce = useReducedMotion()
  const [i, setI] = useState(0)
  useEffect(() => {
    if (reduce) return
    const id = setInterval(() => setI(v => (v + 1) % (AI_LINES.length + 2)), 1500)
    return () => clearInterval(id)
  }, [reduce])
  const shown = reduce ? AI_LINES.length : Math.min(i, AI_LINES.length)
  return (
    <div style={{ display: 'grid', gap: 9, padding: '14px 18px 18px', fontSize: 12.5, minHeight: 132 }}>
      <AnimatePresence initial={false}>
        {AI_LINES.slice(0, shown).map((l, k) => (
          <motion.div key={l} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.4 }} style={{ display: 'flex', gap: 8, color: k === 2 ? '#ffb547' : k === 1 ? '#3ee0b0' : 'rgba(255,255,255,.75)' }}>
            <span style={{ opacity: 0.5 }}>›</span>{l}
          </motion.div>
        ))}
      </AnimatePresence>
      {shown < AI_LINES.length && <motion.span animate={{ opacity: [1, 0, 1] }} transition={{ repeat: Infinity, duration: 1 }} style={{ width: 7, height: 13, background: '#6FA0FF', display: 'block' }} />}
    </div>
  )
}

export function HeroVisual() {
  const ref = useRef(null)
  const reduce = useReducedMotion()
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start start', 'end start'] })
  const mx = useMotionValue(0), my = useMotionValue(0)
  const sx = useSpring(mx, { stiffness: 60, damping: 20 }), sy = useSpring(my, { stiffness: 60, damping: 20 })
  const y1 = useTransform(scrollYProgress, [0, 1], [0, -120])
  const y2 = useTransform(scrollYProgress, [0, 1], [0, -220])
  const y3 = useTransform(scrollYProgress, [0, 1], [0, -60])
  const a = { x: useTransform(sx, v => v * 10), y: useTransform([y1, sy], ([s, m]) => s + m * 10) }
  const b = { x: useTransform(sx, v => v * -18), y: useTransform([y2, sy], ([s, m]) => s + m * -18) }
  const c = { x: useTransform(sx, v => v * 24), y: useTransform([y3, sy], ([s, m]) => s + m * 24) }
  const d = { x: useTransform(sx, v => v * -8), y: useTransform([y2, sy], ([s, m]) => s * 0.7 + m * -8) }

  useEffect(() => {
    if (reduce) return
    const on = e => { mx.set(e.clientX / window.innerWidth - 0.5); my.set(e.clientY / window.innerHeight - 0.5) }
    window.addEventListener('pointermove', on)
    return () => window.removeEventListener('pointermove', on)
  }, [reduce, mx, my])

  const pop = (d) => ({ initial: reduce ? false : { opacity: 0, scale: 0.9, rotateX: 18 }, animate: { opacity: 1, scale: 1, rotateX: 0 }, transition: { duration: 1.1, ease, delay: d } })

  return (
    <div className="hv" ref={ref} aria-label="Illustration of the SkillLens skill profile dashboard" role="img">
      {/* orbit lines */}
      <svg viewBox="0 0 600 600" style={{ position: 'absolute', inset: '-6%', width: '112%', height: '112%', opacity: 0.6 }} aria-hidden="true">
        <motion.circle cx="300" cy="300" r="250" fill="none" stroke="rgba(255,255,255,.07)" strokeDasharray="2 8" animate={reduce ? undefined : { rotate: 360 }} transition={{ duration: 120, repeat: Infinity, ease: 'linear' }} style={{ originX: '50%', originY: '50%' }} />
        <circle cx="300" cy="300" r="190" fill="none" stroke="rgba(61,123,255,.12)" />
      </svg>

      {/* Main profile panel */}
      <motion.div style={{ ...a, left: 0, top: '15%', width: '60%', zIndex: 2 }} className="panel" {...pop(0.5)}>
        <div className="panel-h"><b>Skill profile</b><span><span className="dot" />Live</span></div>
        <div style={{ display: 'flex', gap: 20, padding: 20, alignItems: 'center' }}>
          <div style={{ position: 'relative', flex: 'none' }}>
            <Ring />
            <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', textAlign: 'center' }}>
              <div>
                <div className="kpi" style={{ fontSize: 40 }}><Counter to={82} duration={2.2} /></div>
                <div style={{ fontSize: 11, color: 'var(--muted)', letterSpacing: '.1em' }}>READINESS</div>
              </div>
            </div>
          </div>
          <div style={{ flex: 1, display: 'grid', gap: 13, minWidth: 0 }}>
            {SKILLS.map((s, i) => (
              <div key={s.k}>
                <div className="ui-row" style={{ fontSize: 12, marginBottom: 6 }}><span style={{ color: 'rgba(255,255,255,.8)' }}>{s.k}</span><span style={{ color: 'var(--muted)' }}>{s.v}</span></div>
                <div className="bar"><motion.i initial={reduce ? false : { scaleX: 0 }} animate={{ scaleX: s.v / 100 }} transition={{ duration: 1.6, ease, delay: 0.9 + i * 0.12 }} /></div>
              </div>
            ))}
          </div>
        </div>
        <svg viewBox="0 0 300 60" style={{ width: '100%', height: 60, display: 'block' }} preserveAspectRatio="none" aria-hidden="true">
          <defs><linearGradient id="spk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#3D7BFF" stopOpacity=".35" /><stop offset="1" stopColor="#3D7BFF" stopOpacity="0" /></linearGradient></defs>
          <motion.path d="M0 48 C30 46 40 40 60 41 S100 30 120 32 S160 22 180 26 S220 12 240 14 S280 6 300 4" fill="none" stroke="#6FA0FF" strokeWidth="2" initial={reduce ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 2, ease, delay: 1.2 }} />
          <path d="M0 48 C30 46 40 40 60 41 S100 30 120 32 S160 22 180 26 S220 12 240 14 S280 6 300 4 V60 H0Z" fill="url(#spk)" />
        </svg>
      </motion.div>

      {/* AI evaluation */}
      <motion.div style={{ ...b, right: 0, top: 0, width: '42%', zIndex: 1 }} className="panel" {...pop(0.8)}>
        <div className="panel-h"><b style={{ display: 'flex', alignItems: 'center', gap: 8 }}><Spark className="" />AI evaluation</b><span className="tag v">Analysing</span></div>
        <Typer />
      </motion.div>

      {/* Assessment card */}
      <motion.div style={{ ...c, left: '10%', bottom: 0, width: '42%', zIndex: 3 }} className="panel" {...pop(1.0)}>
        <div style={{ padding: 18 }}>
          <div className="ui-row" style={{ marginBottom: 14 }}><span className="tag">Aptitude · Logical</span><span style={{ fontSize: 12, color: 'var(--muted)' }}>12:40</span></div>
          <div style={{ fontFamily: 'var(--display)', fontSize: 15, lineHeight: 1.35, marginBottom: 14 }}>Which pattern completes the sequence?</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 6 }}>
            {[0, 1, 2, 3].map(i => (
              <motion.div key={i} animate={i === 2 && !reduce ? { borderColor: ['rgba(255,255,255,.1)', '#3D7BFF', '#3D7BFF'], background: ['rgba(255,255,255,0)', 'rgba(61,123,255,.18)', 'rgba(61,123,255,.18)'] } : undefined} transition={{ delay: 2.4, duration: 0.6 }} style={{ aspectRatio: '1', borderRadius: 8, border: '1px solid rgba(255,255,255,.1)', display: 'grid', placeItems: 'center' }}>
                <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true"><rect x={3 + i * 2} y={3 + i * 2} width={16 - i * 4} height={16 - i * 4} fill="none" stroke="rgba(255,255,255,.6)" transform={`rotate(${i * 15} 11 11)`} /></svg>
              </motion.div>
            ))}
          </div>
          <div style={{ marginTop: 14 }}><div className="ui-row" style={{ fontSize: 11, color: 'var(--muted)', marginBottom: 6 }}><span>Question 14 of 20</span><span>70%</span></div><div className="bar"><motion.i initial={reduce ? false : { scaleX: 0 }} animate={{ scaleX: 0.7 }} transition={{ duration: 1.4, ease, delay: 1.4 }} /></div></div>
        </div>
      </motion.div>

      {/* Career match */}
      <motion.div style={{ ...d, right: 0, bottom: '12%', width: '42%', zIndex: 3 }} className="panel" {...pop(1.2)}>
        <div style={{ padding: 18 }}>
          <div style={{ fontSize: 11, letterSpacing: '.12em', color: 'var(--muted)', marginBottom: 12 }}>CAREER MATCH</div>
          {[['Data Analyst', 91, '#3ee0b0'], ['Product Associate', 78, '#6FA0FF'], ['UX Researcher', 64, '#8B6CFF']].map(([r, v, col], i) => (
            <div key={r} className="ui-row" style={{ padding: '8px 0', borderTop: i ? '1px solid var(--line)' : 0, fontSize: 13 }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}><i style={{ width: 6, height: 6, borderRadius: 3, background: col, display: 'block' }} />{r}</span>
              <b style={{ fontFamily: 'var(--display)' }}><Counter to={v} suffix="%" duration={2} /></b>
            </div>
          ))}
        </div>
      </motion.div>
    </div>
  )
}

/* ============ RADAR CHART ============ */
export function Radar({ axes, series, size = 420 }) {
  const reduce = useReducedMotion()
  const cx = size / 2, cy = size / 2, R = size * 0.36
  const pt = (i, v) => {
    const a = (Math.PI * 2 * i) / axes.length - Math.PI / 2
    return [cx + Math.cos(a) * R * (v / 100), cy + Math.sin(a) * R * (v / 100)]
  }
  const poly = vals => vals.map((v, i) => pt(i, v).join(',')).join(' ')
  return (
    <svg viewBox={`0 0 ${size} ${size}`} style={{ width: '100%', height: 'auto' }} role="img" aria-label={`Radar chart: ${axes.map((a, i) => `${a} ${series[0].values[i]}`).join(', ')}`}>
      {[25, 50, 75, 100].map(l => <polygon key={l} points={poly(axes.map(() => l))} fill="none" stroke="rgba(255,255,255,.08)" />)}
      {axes.map((a, i) => {
        const [x, y] = pt(i, 100), [lx, ly] = pt(i, 122)
        return (
          <g key={a}>
            <line x1={cx} y1={cy} x2={x} y2={y} stroke="rgba(255,255,255,.08)" />
            <text x={lx} y={ly} fill="rgba(255,255,255,.65)" fontSize="12" textAnchor="middle" dominantBaseline="middle" fontFamily="var(--body)">{a}</text>
          </g>
        )
      })}
      {series.map((s, si) => (
        <motion.polygon
          key={s.name + si}
          initial={reduce ? false : { points: poly(axes.map(() => 2)), opacity: 0 }}
          animate={{ points: poly(s.values), opacity: 1 }}
          transition={{ duration: 1.3, ease, delay: 0.15 * si }}
          fill={s.fill} stroke={s.stroke} strokeWidth="2" strokeDasharray={s.dash}
        />
      ))}
      {series[0].values.map((v, i) => {
        const [x, y] = pt(i, v)
        return <motion.circle key={i} r="4" fill="#fff" initial={false} animate={{ cx: x, cy: y }} transition={{ duration: 1.3, ease }} />
      })}
    </svg>
  )
}

/* ============ AREA / BAR CHART ============ */
export function AreaChart({ data, height = 220, labels }) {
  const reduce = useReducedMotion()
  const w = 700, h = height, pad = 24
  const max = Math.max(...data) * 1.1
  const xs = i => pad + (i * (w - pad * 2)) / (data.length - 1)
  const ys = v => h - pad - (v / max) * (h - pad * 2)
  const d = data.map((v, i) => `${i ? 'L' : 'M'}${xs(i)} ${ys(v)}`).join(' ')
  return (
    <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 'auto' }} role="img" aria-label="Trend of average skill score over time">
      <defs><linearGradient id="ag" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#3D7BFF" stopOpacity=".4" /><stop offset="1" stopColor="#3D7BFF" stopOpacity="0" /></linearGradient></defs>
      {[0.25, 0.5, 0.75].map(f => <line key={f} x1={pad} x2={w - pad} y1={pad + f * (h - pad * 2)} y2={pad + f * (h - pad * 2)} stroke="rgba(255,255,255,.06)" />)}
      <motion.path key={d + 'a'} d={`${d} L${xs(data.length - 1)} ${h - pad} L${xs(0)} ${h - pad} Z`} fill="url(#ag)" initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 1, delay: 0.4 }} />
      <motion.path key={d} d={d} fill="none" stroke="#6FA0FF" strokeWidth="2.5" initial={reduce ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.4, ease }} />
      {labels && labels.map((l, i) => <text key={l} x={xs(i * ((data.length - 1) / (labels.length - 1)))} y={h - 4} fontSize="11" fill="rgba(255,255,255,.4)" textAnchor="middle">{l}</text>)}
    </svg>
  )
}

export function Bars({ data, color = 'var(--blue)', height = 160 }) {
  const reduce = useReducedMotion()
  const max = Math.max(...data.map(d => d.v))
  return (
    <div style={{ display: 'flex', alignItems: 'flex-end', gap: 10, height }} role="img" aria-label={data.map(d => `${d.k}: ${d.v}`).join(', ')}>
      {data.map((d, i) => (
        <div key={d.k} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, height: '100%', justifyContent: 'flex-end' }}>
          <motion.div
            style={{ width: '100%', borderRadius: 8, background: i === data.length - 1 ? color : 'rgba(255,255,255,.12)', transformOrigin: 'bottom', height: `${(d.v / max) * 82}%` }}
            initial={reduce ? false : { scaleY: 0 }} whileInView={{ scaleY: 1 }} viewport={{ once: true }}
            transition={{ duration: 1, ease, delay: i * 0.07 }}
          />
          <span style={{ fontSize: 11, color: 'var(--muted)' }}>{d.k}</span>
        </div>
      ))}
    </div>
  )
}

export { GrowBar }
