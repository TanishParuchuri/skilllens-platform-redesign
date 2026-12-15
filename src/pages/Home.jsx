import { useRef } from 'react'
import { Link } from 'react-router-dom'
import { motion, useScroll, useTransform, useReducedMotion } from 'framer-motion'
import { ssGet, ssSet, ease, Reveal, SplitLines, ScrollWords, Marquee, Magnetic, Tilt } from '../components/motion'
import { Arrow, I, Spark } from '../components/icons'
import { HeroVisual } from '../components/visuals'
import { SHead, PlatformTabs, AIAnalysis, Journey, AudienceSplit, StudentVisual, InstitutionVisual, RecruiterVisual, Analytics, WhyGrid, FAQ, FinalCTA } from '../components/sections'
import { MARQUEE, PILLARS, CATEGORIES, JOURNEY, AUDIENCES } from '../content'

const sep = <Spark className="sep" />

function Hero() {
  const ref = useRef(null)
  const reduce = useReducedMotion()
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start start', 'end start'] })
  const y = useTransform(scrollYProgress, [0, 1], [0, 160])
  const o = useTransform(scrollYProgress, [0, 0.7], [1, 0])
  const intro = reduce ? 0 : (ssGet('sl-intro') ? 0.5 : 1.9)
  return (
    <section className="hero" ref={ref}>
      <div className="hero-grid-bg" aria-hidden="true" />
      <div className="hero-glow" aria-hidden="true" />
      <div className="wrap hero-layout">
        <motion.div className="hero-copy" style={reduce ? undefined : { y, opacity: o }}>
          <motion.span className="eyebrow" initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: intro, duration: 0.8 }}>
            <span className="idx">●</span> Skill intelligence platform
          </motion.span>
          <SplitLines as="h1" immediate className="h1" delay={intro + 0.1} lines={['Your skills.', 'Your potential.', <span key="g">Your next <span className="grad">breakthrough.</span></span>]} />
          <motion.p className="lead" initial={reduce ? false : { opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: intro + 0.5, duration: 0.9, ease }}>
            An intelligent platform to assess your abilities, identify skill gaps, develop real-world capabilities and prepare for the opportunities ahead.
          </motion.p>
          <motion.div className="hero-ctas" initial={reduce ? false : { opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: intro + 0.65, duration: 0.9, ease }}>
            <Magnetic><Link to="/get-started" className="btn btn-primary">Get started <Arrow /></Link></Magnetic>
            <Magnetic><Link to="/platform" className="btn btn-ghost">Explore the platform</Link></Magnetic>
          </motion.div>
          <motion.div className="hero-meta" initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: intro + 0.9, duration: 1 }}>
            <div><strong>Students</strong>Discover & grow</div>
            <div><strong>Institutions</strong>Measure & improve</div>
            <div><strong>Recruiters</strong>Assess & hire</div>
          </motion.div>
        </motion.div>
        <HeroVisual />
      </div>
    </section>
  )
}

function Categories() {
  return (
    <section className="section light" id="categories">
      <div className="wrap">
        <SHead idx="04" eyebrow="Assessment categories" title={['Measure what', 'actually matters.']} lead="Six assessment families cover the full spectrum of employability — from how you reason to how you’d perform in the role." />
        <div className="bento">
          {CATEGORIES.map((c, k) => (
            <Reveal key={c.t} className={c.cls.split(' ')[0]} delay={(k % 3) * 0.06} style={{ display: 'flex' }}>
              <Tilt className={`cat ${c.cls.split(' ').slice(1).join(' ')}`} style={{ width: '100%' }} max={3}>
                {k === 0 && <CatArt />}
                {k === 5 && <SimArt />}
                <span className="num">{c.n}</span>
                <div>
                  <h3>{c.t}</h3>
                  <p>{c.d}</p>
                  <div className="chips">{c.chips.map(ch => <span className="chip" key={ch}>{ch}</span>)}</div>
                </div>
              </Tilt>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  )
}
function CatArt() {
  return (
    <svg className="cat-art" viewBox="0 0 200 200" aria-hidden="true">
      {[0, 1, 2, 3, 4].map(i => <motion.rect key={i} x={40 + i * 8} y={40 + i * 8} width={120 - i * 16} height={120 - i * 16} fill="none" stroke={i === 4 ? '#3D7BFF' : 'rgba(255,255,255,.15)'} initial={{ rotate: 0 }} whileInView={{ rotate: i * 9 }} viewport={{ once: true }} transition={{ duration: 1.6, ease, delay: i * 0.08 }} style={{ originX: '100px', originY: '100px' }} />)}
    </svg>
  )
}

function SimArt() {
  const steps = ['Brief', 'Analyse', 'Decide', 'Present']
  return (
    <div className="sim-art" aria-hidden="true">
      {steps.map((t, i) => (
        <motion.div key={t} className="sim-step" initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: 0.8, ease, delay: 0.2 + i * 0.12 }}>
          <span>0{i + 1}</span><b>{t}</b>
          <div className="bar"><motion.i initial={{ scaleX: 0 }} whileInView={{ scaleX: [1, 1, 0.7, 0.3][i] }} viewport={{ once: true }} transition={{ duration: 1.2, ease, delay: 0.5 + i * 0.12 }} /></div>
        </motion.div>
      ))}
    </div>
  )
}

export default function Home() {
  return (
    <>
      <Hero />
      <Marquee items={MARQUEE} sep={sep} />

      {/* 03 Positioning statement */}
      <section className="section" style={{ paddingBottom: 'clamp(72px,10vw,140px)' }}>
        <div className="wrap">
          <Reveal><span className="eyebrow" style={{ marginBottom: 36 }}><span className="idx">01</span> Why we exist</span></Reveal>
          <ScrollWords className="statement" text="Talent is everywhere. Clarity isn’t. SkillLens turns every assessment into *skill *intelligence — so learners know where to grow, institutions know what works and recruiters know who’s ready." />
        </div>
      </section>

      {/* 04 What SkillLens does */}
      <section className="section light">
        <div className="wrap">
          <SHead idx="02" eyebrow="What SkillLens does" title={['Four moves.', 'One clear path forward.']} lead="SkillLens connects assessment, analysis and development in a single loop — so insight always turns into progress." />
          <div className="rail">
            {PILLARS.map((p, k) => {
              const Ic = I[p.icon]
              return (
                <Reveal className="rail-item" key={p.t} delay={k * 0.08}>
                  <span className="rail-num">{p.n} —</span>
                  <Ic className="rail-icon" size={44} />
                  <h3>{p.t}</h3>
                  <p>{p.d}</p>
                </Reveal>
              )
            })}
          </div>
        </div>
      </section>

      {/* 05 Platform overview */}
      <section className="section" id="platform">
        <div className="wrap">
          <SHead idx="03" eyebrow="The platform" title={['One platform.', <span key="o" className="muted">Every signal.</span>]} lead="Explore how SkillLens moves from a single question to a verified, shareable skill profile." />
          <PlatformTabs />
        </div>
      </section>

      <Categories />

      {/* 07 AI analysis */}
      <section className="section"><div className="wrap"><AIAnalysis /></div></section>

      {/* 08 Journey */}
      <Journey steps={JOURNEY} />

      {/* Built-for intro band */}
      <section className="section" style={{ paddingBottom: 'clamp(56px,8vw,112px)' }}>
        <div className="wrap">
          <Reveal><span className="eyebrow"><span className="idx">07</span> Built for every side of talent</span></Reveal>
          <div className="lth">
            <SplitLines className="mega" lines={['Learn.', <span key="t" className="outline">Teach.</span>, <span key="h" className="grad">Hire.</span>]} />
            <div className="lth-links">
              {[['/students', 'Students', 'Discover strengths, close gaps, get opportunity-ready.'], ['/institutions', 'Institutions', 'Measure and raise employability across every cohort.'], ['/recruiters', 'Recruiters', 'Shortlist on demonstrated skill, not keywords.']].map(([to, t, d], k) => (
                <Reveal key={to} delay={0.1 + k * 0.08}>
                  <Link to={to} data-cursor="Explore"><span className="n">0{k + 1}</span><span><b>{t}</b><small>{d}</small></span><Arrow size={20} /></Link>
                </Reveal>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 09-11 Audiences */}
      <AudienceSplit data={AUDIENCES.students} visual={<StudentVisual />} to="/students" tone="white" />
      <AudienceSplit data={AUDIENCES.institutions} visual={<InstitutionVisual />} to="/institutions" tone="dark" rev />
      <AudienceSplit data={AUDIENCES.recruiters} visual={<RecruiterVisual />} to="/recruiters" tone="light" />

      <Marquee items={['Skills over résumés', 'Insight over guesswork', 'Progress over promises', 'Evidence over opinion']} className="blue" baseVelocity={3} sep={<Spark className="sep" />} />

      {/* 12 Analytics */}
      <section className="section">
        <div className="wrap">
          <SHead idx="08" eyebrow="Analytics & insights" title={['Decisions, backed', 'by evidence.']} lead="Real-time dashboards turn thousands of assessment results into clear trends, gaps and outcomes — for a learner, a cohort or an entire hiring campaign." />
          <Reveal y={60}><Analytics /></Reveal>
        </div>
      </section>

      {/* 13 Why */}
      <section className="section light">
        <div className="wrap">
          <SHead idx="09" eyebrow="Why SkillLens" title={['Built to be', 'trusted.']} lead="Rigorous where it matters, effortless where it should be." />
          <WhyGrid />
        </div>
      </section>

      {/* 15 FAQ */}
      <section className="section white">
        <div className="wrap faq">
          <div>
            <Reveal><span className="eyebrow"><span className="idx">10</span> FAQ</span></Reveal>
            <SplitLines className="h2" lines={['Questions,', 'answered.']} />
            <Reveal delay={0.1}><p className="muted" style={{ marginTop: 24, maxWidth: '34ch' }}>Can’t find what you need? <Link to="/about#contact" className="link-u" style={{ color: 'var(--blue)' }}>Talk to our team</Link>.</p></Reveal>
          </div>
          <FAQ />
        </div>
      </section>

      <FinalCTA />
    </>
  )
}
