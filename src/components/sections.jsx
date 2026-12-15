import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { motion, AnimatePresence, useReducedMotion, useScroll, useTransform, useInView } from 'framer-motion'
import { ease, Reveal, SplitLines, Counter, Magnetic, Tilt, GrowBar } from './motion'
import { Arrow, Check, I, Spark } from './icons'
import { Radar, AreaChart, Bars } from './visuals'
import { FAQ as FAQS, WHY } from '../content'

/* ---------------- Section header ---------------- */
export function SHead({ idx, eyebrow, title, lead }) {
  return (
    <div className="s-head">
      <div>
        <Reveal><span className="eyebrow"><span className="idx">{idx}</span> {eyebrow}</span></Reveal>
        <SplitLines className="h2" lines={title} />
      </div>
      {lead && <Reveal delay={0.15}><p className="lead muted">{lead}</p></Reveal>}
    </div>
  )
}

/* ---------------- Platform tabs ---------------- */
const TABS = [
  { k: 'Assess', d: 'Adaptive tests across aptitude, technical and behavioural skills.' },
  { k: 'Analyse', d: 'AI turns raw responses into explained skill insights.' },
  { k: 'Develop', d: 'Personalised plans and practice that adapt as you improve.' },
  { k: 'Showcase', d: 'Verified profiles that institutions and recruiters trust.' },
]
const DUR = 6

function StageAssess() {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1.3fr 1fr', gap: 16, height: '100%' }} className="stage-grid">
      <div className="ui-dark" style={{ padding: 24 }}>
        <div className="ui-row" style={{ marginBottom: 20 }}><span className="tag">Technical · Data</span><span className="muted" style={{ fontSize: 13 }}>Adaptive · Q7</span></div>
        <div className="h3" style={{ fontSize: 22, marginBottom: 22 }}>A dataset has 12% missing values in “income”. What is the most defensible first step?</div>
        {['Drop every row with a missing value', 'Inspect the missingness pattern first', 'Impute with the column mean', 'Replace with zero'].map((o, i) => (
          <motion.div key={o} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.15 + i * 0.07, ease }} style={{ padding: '13px 16px', borderRadius: 12, marginBottom: 8, fontSize: 14, border: `1px solid ${i === 1 ? 'var(--blue)' : 'var(--line)'}`, background: i === 1 ? 'rgba(61,123,255,.12)' : 'transparent', display: 'flex', gap: 12 }}>
            <b style={{ fontFamily: 'var(--display)', color: i === 1 ? 'var(--blue-2)' : 'var(--muted)' }}>{'ABCD'[i]}</b>{o}
          </motion.div>
        ))}
      </div>
      <div style={{ display: 'grid', gap: 16 }}>
        <div className="ui-dark" style={{ padding: 22 }}>
          <span className="muted" style={{ fontSize: 13 }}>Difficulty adapting</span>
          <Bars data={[{ k: 'Q3', v: 40 }, { k: 'Q4', v: 52 }, { k: 'Q5', v: 48 }, { k: 'Q6', v: 66 }, { k: 'Q7', v: 74 }]} height={130} />
        </div>
        <div className="ui-dark" style={{ padding: 22 }}>
          <span className="muted" style={{ fontSize: 13 }}>Session integrity</span>
          <div className="ui-row" style={{ marginTop: 12, fontSize: 14 }}><span><span className="dot" />Proctoring active</span><span className="tag m">Secure</span></div>
        </div>
      </div>
    </div>
  )
}
function StageAnalyse() {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, height: '100%' }} className="stage-grid">
      <div className="ui-dark" style={{ padding: 16 }}>
        <Radar axes={['Reasoning', 'Data', 'Coding', 'Comms', 'Teamwork', 'Domain']} series={[
          { name: 'You', values: [84, 72, 61, 80, 76, 58], fill: 'rgba(61,123,255,.25)', stroke: '#6FA0FF' },
          { name: 'Target', values: [80, 85, 75, 75, 70, 75], fill: 'none', stroke: 'rgba(139,108,255,.9)', dash: '4 4' },
        ]} size={360} />
      </div>
      <div className="ui-dark" style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 14 }}>
        <span style={{ display: 'flex', gap: 8, alignItems: 'center', fontFamily: 'var(--display)', fontWeight: 600 }}><Spark className="" /> AI summary</span>
        <p style={{ margin: 0, color: 'rgba(255,255,255,.78)', fontSize: 15 }}>Strong reasoning and communication put you ahead of the benchmark for analyst roles. <span style={{ color: 'var(--amber)' }}>Domain knowledge</span> and <span style={{ color: 'var(--amber)' }}>applied coding</span> are your highest-leverage gaps.</p>
        {[['Domain knowledge', -17], ['Coding', -14], ['Data handling', -13]].map(([k, v], i) => (
          <div key={k}><div className="ui-row" style={{ fontSize: 13, marginBottom: 6 }}><span>{k}</span><span style={{ color: 'var(--amber)' }}>{v}</span></div><GrowBar value={70 + v} delay={0.2 + i * 0.1} color="linear-gradient(90deg,#ffb547,#ff8b5c)" /></div>
        ))}
      </div>
    </div>
  )
}
function StageDevelop() {
  const weeks = ['Wk 1', 'Wk 2', 'Wk 3', 'Wk 4', 'Wk 5', 'Wk 6']
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.2fr', gap: 16, height: '100%' }} className="stage-grid">
      <div className="ui-dark" style={{ padding: 24 }}>
        <span className="muted" style={{ fontSize: 13 }}>Your roadmap</span>
        <div style={{ display: 'grid', gap: 10, marginTop: 16 }}>
          {[['SQL foundations', 'Done', 'm'], ['Statistics for analysts', 'In progress', ''], ['Python for data', 'Next', 'v'], ['Case study: churn', 'Locked', 'v']].map(([t, s, c], i) => (
            <motion.div key={t} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.08, ease }} className="ui-row" style={{ padding: '14px 16px', border: '1px solid var(--line)', borderRadius: 12, fontSize: 14 }}>
              <span>{t}</span><span className={`tag ${c}`}>{s}</span>
            </motion.div>
          ))}
        </div>
      </div>
      <div className="ui-dark" style={{ padding: 24 }}>
        <div className="ui-row"><span className="muted" style={{ fontSize: 13 }}>Readiness over time</span><span className="kpi" style={{ fontSize: 28 }}>+21<span className="delta">pts</span></span></div>
        <AreaChart data={[54, 57, 61, 64, 70, 75]} labels={weeks} height={240} />
      </div>
    </div>
  )
}
function StageShowcase() {
  return (
    <div style={{ display: 'grid', placeItems: 'center', height: '100%' }}>
      <Tilt className="ui" style={{ width: 'min(460px, 100%)', padding: 28, background: 'linear-gradient(160deg,#fff,#eef2ff)' }}>
        <div className="ui-row"><div style={{ display: 'flex', gap: 12, alignItems: 'center' }}><div className="avatar" style={{ background: 'linear-gradient(135deg,#3D7BFF,#8B6CFF)', width: 48, height: 48, fontSize: 15 }}>AR</div><div><b style={{ fontFamily: 'var(--display)', fontSize: 18 }}>Aanya R.</b><div style={{ fontSize: 13, color: 'var(--muted-dark)' }}>Aspiring Data Analyst</div></div></div><span className="tag" style={{ background: 'rgba(62,224,176,.16)', color: '#0b9b72' }}>✓ Verified</span></div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 10, margin: '24px 0' }}>
          {[['82', 'Readiness'], ['Top 12%', 'Reasoning'], ['6', 'Skills verified']].map(([v, l]) => (
            <div key={l} style={{ padding: 14, borderRadius: 12, background: '#fff', border: '1px solid var(--line-dark)' }}><div className="kpi" style={{ fontSize: 22 }}>{v}</div><div style={{ fontSize: 11, color: 'var(--muted-dark)', marginTop: 4 }}>{l}</div></div>
          ))}
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>{['SQL', 'Statistics', 'Excel', 'Storytelling', 'Python'].map(c => <span key={c} className="chip">{c}</span>)}</div>
        <div style={{ marginTop: 20, fontSize: 12, color: 'var(--muted-dark)' }}>Illustrative profile</div>
      </Tilt>
    </div>
  )
}
const STAGES = [StageAssess, StageAnalyse, StageDevelop, StageShowcase]

export function PlatformTabs() {
  const [i, setI] = useState(0)
  const [paused, setPaused] = useState(false)
  const reduce = useReducedMotion()
  const ref = useRef(null)
  const inView = useInView(ref, { amount: 0.4 })
  const auto = !reduce && !paused && inView
  useEffect(() => {
    if (!auto) return
    const id = setTimeout(() => setI(v => (v + 1) % TABS.length), DUR * 1000)
    return () => clearTimeout(id)
  }, [i, auto])
  const Stage = STAGES[i]
  const onKey = e => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') { e.preventDefault(); setI(v => (v + 1) % TABS.length) }
    if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') { e.preventDefault(); setI(v => (v + TABS.length - 1) % TABS.length) }
  }
  return (
    <div className="tabs" ref={ref} onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
      <div className="tab-list" role="tablist" aria-label="Platform capabilities" onKeyDown={onKey}>
        {TABS.map((t, k) => (
          <button key={t.k} role="tab" id={`tab-${k}`} aria-controls="tab-panel" aria-selected={i === k} tabIndex={i === k ? 0 : -1} className="tab-btn" onClick={() => setI(k)}>
            {i === k && <motion.span layoutId="tabbg" className="bg" transition={{ duration: 0.5, ease }} />}
            <span className="t">{t.k} <span style={{ fontSize: 13, color: 'var(--muted)' }}>0{k + 1}</span></span>
            <span className="d">{t.d}</span>
            {i === k && <span className="prog"><motion.i key={`${k}-${auto}`} initial={{ scaleX: 0 }} animate={{ scaleX: auto ? 1 : 0 }} transition={{ duration: auto ? DUR : 0, ease: 'linear' }} /></span>}
          </button>
        ))}
      </div>
      <div className="tab-stage" role="tabpanel" id="tab-panel" aria-labelledby={`tab-${i}`}>
        <AnimatePresence mode="wait">
          <motion.div key={i} style={{ height: '100%' }} initial={{ opacity: 0, y: 24, filter: 'blur(6px)' }} animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }} exit={{ opacity: 0, y: -16, filter: 'blur(6px)' }} transition={{ duration: 0.5, ease }}>
            <Stage />
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  )
}

/* ---------------- AI analysis section ---------------- */
const COMPARE = {
  target: { name: 'Target role', values: [80, 85, 75, 75, 70, 75], stroke: '#8B6CFF', fill: 'rgba(139,108,255,.12)', dash: '5 5' },
  peers: { name: 'Peer cohort', values: [68, 62, 58, 70, 72, 60], stroke: '#3ee0b0', fill: 'rgba(62,224,176,.10)', dash: '5 5' },
  last: { name: '3 months ago', values: [70, 55, 44, 72, 70, 41], stroke: '#ffb547', fill: 'rgba(255,181,71,.10)', dash: '5 5' },
}
export function AIAnalysis() {
  const [cmp, setCmp] = useState('target')
  const axes = ['Reasoning', 'Data', 'Coding', 'Communication', 'Teamwork', 'Domain']
  const you = [84, 72, 61, 80, 76, 58]
  return (
    <div className="ai-grid">
      <div>
        <Reveal><span className="eyebrow"><span className="idx">05</span> AI-powered skill analysis</span></Reveal>
        <SplitLines className="h2" lines={['Every answer,', <span className="grad" key="g">understood.</span>]} />
        <Reveal delay={0.1}><p className="lead muted" style={{ marginTop: 24 }}>SkillLens goes beyond right and wrong. Our models read patterns across every response to explain how you think, where you excel and what to do next.</p></Reveal>
        <ul className="ai-list">
          {[['Multidimensional scoring', 'Each response contributes to several skill dimensions, building a precise profile.'], ['Benchmark comparison', 'Results are mapped against role requirements and relevant peer cohorts.'], ['Explainable insights', 'Plain-language explanations — never a black-box number.'], ['Prioritised actions', 'Recommendations ranked by impact on your readiness.']].map(([t, d], k) => (
            <Reveal as="li" key={t} delay={k * 0.06}><span className="n">0{k + 1}</span><div><b>{t}</b><p>{d}</p></div></Reveal>
          ))}
        </ul>
      </div>
      <Reveal>
        <div className="radar-card" data-cursor="Compare">
          <div className="ui-row" style={{ marginBottom: 8, flexWrap: 'wrap' }}>
            <span style={{ fontFamily: 'var(--display)', fontWeight: 600 }}>You vs.</span>
            <div className="seg" role="group" aria-label="Comparison">
              {Object.entries(COMPARE).map(([k, v]) => (
                <button key={k} aria-pressed={cmp === k} onClick={() => setCmp(k)}>
                  {cmp === k && <motion.span layoutId="segai" className="pill" transition={{ duration: 0.4, ease }} />}
                  <span>{v.name}</span>
                </button>
              ))}
            </div>
          </div>
          <Radar axes={axes} series={[{ name: 'You', values: you, fill: 'rgba(61,123,255,.28)', stroke: '#6FA0FF' }, COMPARE[cmp]]} />
          <div style={{ display: 'flex', gap: 20, fontSize: 13, color: 'var(--muted)', flexWrap: 'wrap' }}>
            <span style={{ display: 'flex', gap: 8, alignItems: 'center' }}><i style={{ width: 14, height: 3, background: '#6FA0FF', display: 'block' }} />You</span>
            <span style={{ display: 'flex', gap: 8, alignItems: 'center' }}><i style={{ width: 14, height: 3, background: COMPARE[cmp].stroke, display: 'block' }} />{COMPARE[cmp].name}</span>
            <span style={{ marginLeft: 'auto' }}>Illustrative data</span>
          </div>
        </div>
      </Reveal>
    </div>
  )
}

/* ---------------- Horizontal journey ---------------- */
export function Journey({ steps }) {
  const ref = useRef(null)
  const trackRef = useRef(null)
  const reduce = useReducedMotion()
  const [dist, setDist] = useState(0)
  const [enabled, setEnabled] = useState(false)
  useEffect(() => {
    const calc = () => {
      const on = !reduce && window.innerWidth > 760
      setEnabled(on)
      if (trackRef.current) setDist(Math.max(0, trackRef.current.scrollWidth - window.innerWidth + 80))
    }
    calc(); window.addEventListener('resize', calc)
    return () => window.removeEventListener('resize', calc)
  }, [reduce])
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start start', 'end end'] })
  const x = useTransform(scrollYProgress, [0, 1], [0, -dist])
  return (
    <section className="journey" ref={ref} style={{ height: enabled ? `calc(100vh + ${dist}px)` : 'auto' }} aria-labelledby="journey-h">
      <div className="journey-sticky">
        <motion.div className="journey-track" ref={trackRef} style={{ x: enabled ? x : 0 }}>
          <div className="j-intro">
            <span className="eyebrow"><span className="idx">06</span> Personalised improvement journey</span>
            <h2 id="journey-h" className="h2" style={{ margin: '20px 0 22px' }}>From first test to <span className="grad">job-ready.</span></h2>
            <p className="muted lead" style={{ fontSize: 17 }}>A continuous loop that adapts to you — so every hour you invest moves your readiness forward.</p>
          </div>
          {steps.map((s, k) => (
            <div key={s.t} className={`j-card ${k % 2 ? 'dark' : ''}`}>
              <span className="step">0{k + 1}</span>
              <div><h3>{s.t}</h3><p>{s.d}</p></div>
            </div>
          ))}
          <div style={{ flex: 'none', width: 'var(--pad)' }} />
        </motion.div>
        {enabled && <div className="journey-progress"><motion.i style={{ scaleX: scrollYProgress }} /></div>}
      </div>
    </section>
  )
}

/* ---------------- Audience mock visuals ---------------- */
export function StudentVisual() {
  return (
    <div className="aud-visual" style={{ background: 'linear-gradient(160deg,#e9eeff 0%,#f6f3ff 100%)' }}>
      <Tilt className="ui" style={{ position: 'absolute', left: '7%', top: '9%', width: '62%', padding: 22 }}>
        <div style={{ fontSize: 12, color: 'var(--muted-dark)', letterSpacing: '.1em' }}>TODAY’S FOCUS</div>
        <div className="h3" style={{ fontSize: 22, margin: '10px 0 16px' }}>Statistics for analysts</div>
        {[['Probability basics', 100], ['Distributions', 68], ['Hypothesis testing', 20]].map(([t, v], i) => (
          <div key={t} style={{ marginBottom: 12 }}><div className="ui-row" style={{ fontSize: 13, marginBottom: 6 }}><span>{t}</span><span style={{ color: 'var(--muted-dark)' }}>{v}%</span></div><div className="bar" style={{ background: 'rgba(7,11,24,.07)' }}><motion.i initial={{ scaleX: 0 }} whileInView={{ scaleX: v / 100 }} viewport={{ once: true }} transition={{ duration: 1.2, ease, delay: i * 0.1 }} /></div></div>
        ))}
      </Tilt>
      <Reveal delay={0.2} className="ui" style={{ position: 'absolute', right: '6%', top: '40%', width: '44%', padding: 20 }}>
        <div style={{ fontSize: 12, color: 'var(--muted-dark)' }}>Readiness score</div>
        <div className="kpi" style={{ margin: '6px 0' }}><Counter to={82} /><span className="delta" style={{ color: '#0b9b72' }}>▲ 9 this month</span></div>
        <div style={{ display: 'flex', gap: 4, alignItems: 'flex-end', height: 48 }}>{[30, 38, 35, 46, 52, 58, 64, 70].map((h, i) => <motion.div key={i} initial={{ scaleY: 0 }} whileInView={{ scaleY: 1 }} viewport={{ once: true }} transition={{ delay: 0.3 + i * 0.05, duration: 0.8, ease }} style={{ flex: 1, height: `${h}%`, background: i === 7 ? 'var(--blue)' : 'rgba(61,123,255,.25)', borderRadius: 3, transformOrigin: 'bottom' }} />)}</div>
      </Reveal>
      <Reveal delay={0.35} className="ui" style={{ position: 'absolute', left: '12%', bottom: '8%', width: '50%', padding: 16, display: 'flex', gap: 12, alignItems: 'center' }}>
        <div className="avatar" style={{ background: 'var(--ink)' }}><Spark className="" /></div>
        <div style={{ fontSize: 13 }}><b>Next best step</b><div style={{ color: 'var(--muted-dark)' }}>20-min practice set on distributions</div></div>
      </Reveal>
    </div>
  )
}
export function InstitutionVisual() {
  const depts = ['CSE', 'ECE', 'MBA', 'Mech', 'B.Com']
  const skills = ['Apt', 'Tech', 'Comm', 'Behav', 'Ready']
  const vals = [[78, 82, 64, 70, 74], [72, 76, 60, 68, 69], [70, 48, 81, 77, 72], [66, 71, 55, 63, 61], [74, 52, 70, 69, 66]]
  return (
    <div className="aud-visual" style={{ background: 'radial-gradient(90% 70% at 80% 10%, rgba(61,123,255,.25), transparent 70%), var(--ink-2)', border: '1px solid var(--line)' }}>
      <div className="ui-row" style={{ marginBottom: 20 }}><b style={{ fontFamily: 'var(--display)', fontSize: 18 }}>Cohort skill heatmap</b><span className="tag">Batch 2027</span></div>
      <div style={{ display: 'grid', gridTemplateColumns: `60px repeat(${skills.length},1fr)`, gap: 6, fontSize: 12 }} role="img" aria-label="Illustrative heatmap of average skill scores by department">
        <span />
        {skills.map(s => <span key={s} style={{ color: 'var(--muted)', textAlign: 'center' }}>{s}</span>)}
        {depts.map((d, r) => [
          <span key={d} style={{ color: 'var(--muted)', alignSelf: 'center' }}>{d}</span>,
          ...vals[r].map((v, c) => (
            <motion.div key={d + c} initial={{ opacity: 0, scale: 0.6 }} whileInView={{ opacity: 1, scale: 1 }} viewport={{ once: true }} transition={{ delay: (r + c) * 0.04, duration: 0.5, ease }}
              style={{ aspectRatio: '1.6', borderRadius: 8, display: 'grid', placeItems: 'center', fontFamily: 'var(--display)', fontWeight: 600, background: `rgba(${v < 60 ? '255,181,71' : '61,123,255'},${v < 60 ? 0.35 : (v - 40) / 60})`, color: '#fff' }}>{v}</motion.div>
          )),
        ])}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginTop: 20 }}>
        <div className="ui-dark" style={{ padding: 18, background: 'rgba(255,255,255,.03)' }}><span className="muted" style={{ fontSize: 12 }}>Placement-ready</span><div className="kpi" style={{ fontSize: 32, marginTop: 6 }}><Counter to={68} suffix="%" /></div></div>
        <div className="ui-dark" style={{ padding: 18, background: 'rgba(255,255,255,.03)' }}><span className="muted" style={{ fontSize: 12 }}>Avg. improvement</span><div className="kpi" style={{ fontSize: 32, marginTop: 6 }}>+<Counter to={14} /><span className="delta">pts</span></div></div>
      </div>
      <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 14 }}>Illustrative data</div>
    </div>
  )
}
export function RecruiterVisual() {
  const rows = [['PS', 'Priya S.', 94, 'Strong hire'], ['JM', 'Jordan M.', 89, 'Strong hire'], ['AK', 'Arjun K.', 84, 'Interview'], ['LT', 'Lea T.', 77, 'Interview'], ['RN', 'Ravi N.', 69, 'Hold']]
  const cols = ['#3D7BFF', '#8B6CFF', '#0b9b72', '#ff8b5c', '#5a6178']
  return (
    <div className="aud-visual" style={{ background: 'linear-gradient(160deg,#fff 0%,#eef1f8 100%)', border: '1px solid var(--line-dark)' }}>
      <div className="ui" style={{ padding: 22 }}>
        <div className="ui-row" style={{ marginBottom: 16, flexWrap: 'wrap' }}>
          <div><b style={{ fontFamily: 'var(--display)', fontSize: 18 }}>Junior Data Analyst</b><div style={{ fontSize: 12, color: 'var(--muted-dark)' }}>Campaign · 312 assessed</div></div>
          <span className="tag" style={{ background: 'rgba(61,123,255,.1)', color: 'var(--blue)' }}>Ranked by skill fit</span>
        </div>
        {rows.map(([ini, n, s, st], i) => (
          <motion.div key={n} initial={{ opacity: 0, x: 20 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.08, duration: 0.6, ease }} className="ui-row" style={{ padding: '12px 0', borderTop: '1px solid var(--line-dark)', fontSize: 14 }}>
            <span style={{ display: 'flex', gap: 10, alignItems: 'center', minWidth: 130 }}><span className="avatar" style={{ background: cols[i] }}>{ini}</span>{n}</span>
            <span style={{ flex: 1, maxWidth: 160 }}><div className="bar" style={{ background: 'rgba(7,11,24,.07)' }}><motion.i initial={{ scaleX: 0 }} whileInView={{ scaleX: s / 100 }} viewport={{ once: true }} transition={{ duration: 1.1, ease, delay: 0.2 + i * 0.08 }} /></div></span>
            <b style={{ fontFamily: 'var(--display)', width: 28, textAlign: 'right' }}>{s}</b>
            <span className="chip" style={{ minWidth: 92, textAlign: 'center', ...(i < 2 ? { background: 'var(--ink)', color: '#fff', borderColor: 'var(--ink)' } : {}) }}>{st}</span>
          </motion.div>
        ))}
        <div style={{ fontSize: 11, color: 'var(--muted-dark)', marginTop: 10 }}>Illustrative candidates</div>
      </div>
    </div>
  )
}

/* ---------------- Audience split block ---------------- */
export function AudienceSplit({ data, visual, rev, to, tone = 'white' }) {
  return (
    <section className={`section ${tone}`}>
      <div className={`wrap aud ${rev ? 'rev' : ''}`}>
        <div className="aud-copy">
          <Reveal><span className="eyebrow">{data.eyebrow}</span></Reveal>
          <SplitLines className="h2" lines={data.title} />
          <Reveal delay={0.1}><p className="lead muted">{data.lead}</p></Reveal>
          <ul className="feat-list">
            {data.features.map((f, k) => <Reveal as="li" key={f} delay={0.05 * k}><Check />{f}</Reveal>)}
          </ul>
          <Reveal delay={0.2}>
            <Magnetic><Link to={to} className={`btn ${tone === 'dark' ? 'btn-ghost' : 'btn-line-dark'}`}>Explore {data.eyebrow.replace('For ', 'for ')} <Arrow /></Link></Magnetic>
          </Reveal>
        </div>
        <Reveal y={60}>{visual}</Reveal>
      </div>
    </section>
  )
}

/* ---------------- Analytics dashboard ---------------- */
const RANGES = {
  '30D': { trend: [61, 62, 61, 63, 64, 66, 65, 67, 68, 70], labels: ['Wk 1', 'Wk 2', 'Wk 3', 'Wk 4'], a: 1240, c: 87, r: 68 },
  '90D': { trend: [52, 55, 54, 58, 60, 61, 63, 64, 67, 70], labels: ['Sep', 'Oct', 'Nov', 'Dec'], a: 3860, c: 84, r: 68 },
  '1Y': { trend: [40, 44, 43, 48, 52, 55, 57, 61, 65, 70], labels: ['Q1', 'Q2', 'Q3', 'Q4'], a: 14200, c: 81, r: 68 },
}
export function Analytics() {
  const [r, setR] = useState('90D')
  const d = RANGES[r]
  return (
    <div className="dash">
      <div className="dash-top">
        <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}><span className="dot" /><b style={{ fontFamily: 'var(--display)' }}>Insights overview</b><span className="muted" style={{ fontSize: 13 }}>· Illustrative data</span></div>
        <div className="seg" role="group" aria-label="Time range">
          {Object.keys(RANGES).map(k => (
            <button key={k} aria-pressed={r === k} onClick={() => setR(k)}>
              {r === k && <motion.span layoutId="segdash" className="pill" transition={{ duration: 0.4, ease }} />}
              <span>{k}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="dash-body">
        {[['Assessments completed', d.a, '', '+12%'], ['Completion rate', d.c, '%', '+4%'], ['Placement-ready', d.r, '%', '+9%'], ['Avg. score gain', 14, ' pts', '+3']].map(([l, v, s, dl]) => (
          <div className="dash-cell" key={l}>
            <span className="lbl">{l}</span>
            <div className="kpi"><Counter key={r + l} to={v} suffix={s} duration={1.2} /><span className="delta">{dl}</span></div>
          </div>
        ))}
        <div className="dash-cell dash-wide">
          <span className="lbl">Average skill score</span>
          <AreaChart data={d.trend} labels={d.labels} height={240} />
        </div>
        <div className="dash-cell dash-tall">
          <span className="lbl">Top skill gaps</span>
          <div style={{ display: 'grid', gap: 16 }}>
            {[['Applied statistics', 38], ['Cloud fundamentals', 31], ['Business writing', 27], ['System design', 22]].map(([k, v], i) => (
              <div key={k}><div className="ui-row" style={{ fontSize: 13, marginBottom: 6 }}><span>{k}</span><span className="muted">{v}%</span></div><GrowBar value={v * 2} delay={i * 0.08} /></div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

/* ---------------- Why grid ---------------- */
export function WhyGrid() {
  return (
    <div className="why-grid">
      {WHY.map((w, k) => {
        const Ic = I[w.icon]
        return (
          <Reveal className="why" key={w.t} delay={(k % 3) * 0.08}>
            <Ic className="ic" size={40} />
            <div><h3>{w.t}</h3><p>{w.d}</p></div>
          </Reveal>
        )
      })}
    </div>
  )
}

/* ---------------- FAQ ---------------- */
export function FAQ({ items = FAQS }) {
  const [open, setOpen] = useState(0)
  return (
    <div>
      {items.map((f, k) => (
        <div className="faq-item" key={f.q}>
          <h3 style={{ margin: 0, font: 'inherit', letterSpacing: 'inherit' }}>
            <button className="faq-q" aria-expanded={open === k} aria-controls={`faq-${k}`} id={`faqq-${k}`} onClick={() => setOpen(open === k ? -1 : k)}>
              {f.q}<span className="pm" aria-hidden="true" />
            </button>
          </h3>
          <AnimatePresence initial={false}>
            {open === k && (
              <motion.div className="faq-a" id={`faq-${k}`} role="region" aria-labelledby={`faqq-${k}`} initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.5, ease }}>
                <p>{f.a}</p>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      ))}
    </div>
  )
}

/* ---------------- Final CTA ---------------- */
export function FinalCTA({ title = ['Your next breakthrough', 'starts with a lens.'], lead = 'Create a free account in under a minute. Take your first assessment today and see what you’re truly capable of.' }) {
  const ref = useRef(null)
  const reduce = useReducedMotion()
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start end', 'end start'] })
  const scale = useTransform(scrollYProgress, [0, 0.5, 1], [0.7, 1, 1.15])
  const rot = useTransform(scrollYProgress, [0, 1], [0, 60])
  return (
    <section className="cta" ref={ref}>
      <motion.svg className="cta-rings" viewBox="0 0 1400 1400" style={reduce ? undefined : { scale, rotate: rot, x: '-50%', y: '-50%' }} aria-hidden="true">
        <defs><radialGradient id="cg"><stop offset="0" stopColor="#3D7BFF" stopOpacity=".35" /><stop offset=".6" stopColor="#8B6CFF" stopOpacity=".08" /><stop offset="1" stopColor="#070B18" stopOpacity="0" /></radialGradient></defs>
        <circle cx="700" cy="700" r="520" fill="url(#cg)" />
        {[180, 280, 380, 480, 580, 680].map((r, k) => <circle key={r} cx="700" cy="700" r={r} fill="none" stroke="rgba(255,255,255,.07)" strokeDasharray={k % 2 ? '2 10' : undefined} />)}
      </motion.svg>
      <div className="wrap" style={{ position: 'relative' }}>
        <Reveal><span className="eyebrow" style={{ justifyContent: 'center' }}>Get started</span></Reveal>
        <SplitLines className="mega" lines={title} />
        <Reveal delay={0.15}><p className="lead">{lead}</p></Reveal>
        <Reveal delay={0.25} className="cta-actions">
          <Magnetic><Link to="/get-started" className="btn btn-primary" data-cursor="Begin">Get started — it’s free <Arrow /></Link></Magnetic>
          <Magnetic><Link to="/institutions" className="btn btn-ghost">Book a demo <Arrow /></Link></Magnetic>
        </Reveal>
      </div>
    </section>
  )
}
