import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { ease, Reveal, SplitLines, Magnetic, Marquee } from '../components/motion'
import { Arrow, I, Spark, Logo, Check } from '../components/icons'
import { SHead, PlatformTabs, AIAnalysis, Journey, StudentVisual, InstitutionVisual, RecruiterVisual, Analytics, WhyGrid, FAQ, FinalCTA } from '../components/sections'
import { AUDIENCES, CATEGORIES, JOURNEY, FAQ as FAQS, PILLARS } from '../content'

function PageHero({ crumb, title, lead, children }) {
  return (
    <section className="p-hero">
      <div className="hero-grid-bg" aria-hidden="true" />
      <div className="hero-glow" aria-hidden="true" />
      <div className="wrap" style={{ position: 'relative' }}>
        <div className="crumbs"><Link to="/" className="link-u">Home</Link><span>/</span><span style={{ color: '#fff' }}>{crumb}</span></div>
        <SplitLines as="h1" immediate className="h1" delay={0.4} lines={title} />
        <Reveal delay={0.6}><p className="lead">{lead}</p></Reveal>
        {children}
      </div>
    </section>
  )
}

/* ================= PLATFORM ================= */
export function Platform() {
  return (
    <>
      <PageHero crumb="Platform" title={['The operating system', <span key="g">for <span className="grad">skills.</span></span>]} lead="Assessment, AI analysis, personalised development and analytics — engineered as one platform so every insight leads somewhere.">
        <Reveal delay={0.75} className="hero-ctas"><Magnetic><Link to="/get-started" className="btn btn-primary">Get started <Arrow /></Link></Magnetic><Magnetic><Link to="/institutions" className="btn btn-ghost">Book a demo</Link></Magnetic></Reveal>
      </PageHero>
      <Marquee items={['Assess', 'Analyse', 'Develop', 'Showcase']} sep={<Spark className="sep" />} />
      <section className="section"><div className="wrap"><SHead idx="01" eyebrow="Capabilities" title={['See it', 'in motion.']} lead="Select a capability to explore it, or let the tour play." /><PlatformTabs /></div></section>
      <section className="section light">
        <div className="wrap">
          <SHead idx="02" eyebrow="Assessment library" title={['Six families.', 'Hundreds of skills.']} />
          <div className="cards-3">
            {CATEGORIES.map((c, k) => (
              <Reveal key={c.t} className="card" delay={(k % 3) * 0.06}>
                <span style={{ fontFamily: 'var(--display)', color: 'var(--blue)', fontSize: 13 }}>{c.n}</span>
                <h3>{c.t}</h3><p>{c.d}</p>
                <div className="chips" style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 16 }}>{c.chips.map(ch => <span className="chip" key={ch}>{ch}</span>)}</div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>
      <section className="section"><div className="wrap"><AIAnalysis /></div></section>
      <Journey steps={JOURNEY} />
      <section className="section"><div className="wrap"><SHead idx="08" eyebrow="Analytics" title={['Every number,', 'in context.']} /><Analytics /></div></section>
      <section className="section light">
        <div className="wrap">
          <SHead idx="09" eyebrow="Security & integration" title={['Enterprise-grade', 'from day one.']} lead="Built to fit how institutions and hiring teams already work." />
          <div className="cards-3">
            {[['lock', 'Privacy-first', 'Encryption in transit and at rest, role-based access and learner-controlled sharing.'], ['shield', 'Assessment integrity', 'Optional proctoring, randomised item pools and anomaly detection.'], ['layers', 'Fits your stack', 'Single sign-on, data export and integration options for LMS and ATS workflows.']].map(([ic, t, d], k) => {
              const Ic = I[ic]
              return <Reveal key={t} className="card" delay={k * 0.08}><Ic size={36} style={{ color: 'var(--blue)' }} /><h3>{t}</h3><p>{d}</p></Reveal>
            })}
          </div>
        </div>
      </section>
      <FinalCTA />
    </>
  )
}

/* ================= AUDIENCE PAGES ================= */
const VIS = { students: StudentVisual, institutions: InstitutionVisual, recruiters: RecruiterVisual }
const AUD_FAQ = { students: [0, 2, 3, 4], institutions: [1, 2, 4, 5], recruiters: [1, 3, 4, 5] }

export function Audience({ k }) {
  const d = AUDIENCES[k]
  const V = VIS[k]
  return (
    <>
      <PageHero crumb={d.eyebrow} title={d.title} lead={d.lead}>
        <Reveal delay={0.75} className="hero-ctas"><Magnetic><Link to="/get-started" className="btn btn-primary">{d.cta} <Arrow /></Link></Magnetic></Reveal>
      </PageHero>
      <section className="section white">
        <div className="wrap aud">
          <div className="aud-copy">
            <Reveal><span className="eyebrow"><span className="idx">01</span> What you get</span></Reveal>
            <SplitLines className="h2" lines={['Everything you need,', 'nothing you don’t.']} />
            <ul className="feat-list">{d.features.map((f, i) => <Reveal as="li" key={f} delay={i * 0.05}><Check />{f}</Reveal>)}</ul>
          </div>
          <Reveal y={60}><V /></Reveal>
        </div>
      </section>
      <section className="section">
        <div className="wrap">
          <SHead idx="02" eyebrow="Outcomes" title={['Built around', 'your goals.']} />
          <div className="cards-3">
            {d.cards.map((c, i) => { const Ic = I[c.icon]; return <Reveal key={c.t} className="card d" delay={i * 0.08}><Ic size={36} style={{ color: 'var(--blue-2)' }} /><h3>{c.t}</h3><p>{c.d}</p></Reveal> })}
          </div>
        </div>
      </section>
      <section className="section light">
        <div className="wrap">
          <SHead idx="03" eyebrow="How it works" title={['Four steps', 'to clarity.']} />
          <div className="rail">
            {PILLARS.map((p, i) => { const Ic = I[p.icon]; return <Reveal className="rail-item" key={p.t} delay={i * 0.08}><span className="rail-num">{p.n} —</span><Ic className="rail-icon" size={44} /><h3>{p.t}</h3><p>{p.d}</p></Reveal> })}
          </div>
        </div>
      </section>
      <section className="section white">
        <div className="wrap faq">
          <div><Reveal><span className="eyebrow"><span className="idx">04</span> FAQ</span></Reveal><SplitLines className="h2" lines={['Good', 'questions.']} /></div>
          <FAQ items={AUD_FAQ[k].map(i => FAQS[i])} />
        </div>
      </section>
      <FinalCTA />
    </>
  )
}

/* ================= ABOUT ================= */
export function About() {
  const [sent, setSent] = useState(false)
  return (
    <>
      <PageHero crumb="About" title={['We build lenses', <span key="g">for <span className="grad">potential.</span></span>]} lead="SkillLens exists to make skills visible — so that ability, not background or guesswork, decides what people get to do next." />
      <section className="section light">
        <div className="wrap">
          <SHead idx="01" eyebrow="Our mission" title={['Clarity for every', 'learner and every hire.']} lead="Grades and résumés describe the past. We believe skills — measured fairly and explained clearly — are the best predictor of what someone can do next." />
          <div className="cards-3">
            {[['target', 'Fairness', 'Every learner deserves an accurate, unbiased view of their abilities.'], ['brain', 'Clarity', 'Insight should be explained, actionable and easy to understand.'], ['users', 'Shared language', 'When learners, educators and employers speak in skills, everyone moves faster.']].map(([ic, t, d], k) => { const Ic = I[ic]; return <Reveal key={t} className="card" delay={k * 0.08}><Ic size={36} style={{ color: 'var(--blue)' }} /><h3>{t}</h3><p>{d}</p></Reveal> })}
          </div>
        </div>
      </section>
      <section className="section"><div className="wrap"><SHead idx="02" eyebrow="Principles" title={['How we', 'work.']} /><WhyGrid /></div></section>
      <section className="section white" id="contact">
        <div className="wrap aud">
          <div>
            <Reveal><span className="eyebrow"><span className="idx">03</span> Contact</span></Reveal>
            <SplitLines className="h2" lines={['Let’s talk', 'skills.']} />
            <Reveal delay={0.1}><p className="lead muted" style={{ marginTop: 24 }}>Partnerships, institution programmes, hiring campaigns or press — tell us what you’re working on and we’ll get back to you.</p></Reveal>
          </div>
          <Reveal>
            <AnimatePresence mode="wait">
              {sent ? (
                <motion.div key="ok" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="card" style={{ padding: 40 }}>
                  <Check size={40} /><h3>Message received.</h3><p>Thanks — our team will be in touch shortly.</p>
                </motion.div>
              ) : (
                <motion.form key="f" className="card" style={{ padding: 32, display: 'grid', gap: 14 }} onSubmit={e => { e.preventDefault(); setSent(true) }}>
                  {[['Name', 'text', 'name'], ['Work email', 'email', 'email'], ['Organisation', 'text', 'organization']].map(([l, t, ac]) => (
                    <label key={l} style={{ display: 'grid', gap: 6, fontSize: 13, color: 'var(--muted-dark)' }}>{l}
                      <input required type={t} autoComplete={ac} style={{ height: 50, borderRadius: 12, border: '1px solid var(--line-dark)', padding: '0 14px', font: 'inherit', color: 'var(--ink)' }} />
                    </label>
                  ))}
                  <label style={{ display: 'grid', gap: 6, fontSize: 13, color: 'var(--muted-dark)' }}>Message
                    <textarea required rows={4} style={{ borderRadius: 12, border: '1px solid var(--line-dark)', padding: 14, font: 'inherit', color: 'var(--ink)', resize: 'vertical' }} />
                  </label>
                  <button className="btn btn-dark" type="submit" style={{ justifySelf: 'start' }}>Send message <Arrow /></button>
                </motion.form>
              )}
            </AnimatePresence>
          </Reveal>
        </div>
      </section>
      <FinalCTA />
    </>
  )
}

/* ================= AUTH ================= */
// Set at build time (GitHub repo variable PLATFORM_URL → VITE_PLATFORM_URL) once the app is deployed.
const PLATFORM_URL = (import.meta.env.VITE_PLATFORM_URL || '').replace(/\/+$/, '')

/** With a deployed platform, Log in / Get started go to the real app; otherwise show the preview form. */
export function Auth(props) {
  return PLATFORM_URL ? <ToPlatform signup={props.mode === 'signup'} /> : <AuthPreview {...props} />
}

function ToPlatform({ signup }) {
  const href = `${PLATFORM_URL}/${signup ? 'register' : 'login'}`
  useEffect(() => { window.location.replace(href) }, [href])
  return (
    <section className="p-hero">
      <div className="wrap" style={{ position: 'relative', paddingTop: 40 }}>
        <p className="muted">Taking you to SkillLens… <a className="link-u" style={{ color: 'var(--blue-2)' }} href={href}>Continue</a></p>
      </div>
    </section>
  )
}

function AuthPreview({ mode }) {
  const signup = mode === 'signup'
  const nav = useNavigate()
  const [role, setRole] = useState('Student')
  const [form, setForm] = useState({ name: '', email: '', password: '' })
  const [errs, setErrs] = useState({})
  const [done, setDone] = useState(false)
  const set = k => e => setForm(f => ({ ...f, [k]: e.target.value }))
  const submit = e => {
    e.preventDefault()
    const er = {}
    if (signup && form.name.trim().length < 2) er.name = 'Please enter your name.'
    if (!/^\S+@\S+\.\S+$/.test(form.email)) er.email = 'Enter a valid email address.'
    if (form.password.length < 8) er.password = 'Use at least 8 characters.'
    setErrs(er)
    if (!Object.keys(er).length) setDone(true)
  }
  return (
    <section className="auth">
      <div className="auth-side">
        <div className="hero-grid-bg" aria-hidden="true" />
        <div style={{ position: 'relative' }}>
          <span className="eyebrow">{signup ? 'Create your account' : 'Welcome back'}</span>
          <SplitLines as="h2" immediate delay={0.4} className="h1" lines={signup ? ['Discover what', <span key="g">you’re <span className="grad">capable of.</span></span>] : ['Pick up where', <span key="g">you <span className="grad">left off.</span></span>]} />
        </div>
        <ul className="feat-list" style={{ position: 'relative', margin: 0 }}>
          {['Free skill diagnostic & AI report', 'Personalised improvement roadmap', 'Verified, shareable skill profile'].map((f, i) => (
            <motion.li key={f} initial={{ opacity: 0, x: -16 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.8 + i * 0.1, ease }}><Check />{f}</motion.li>
          ))}
        </ul>
      </div>
      <div className="auth-main">
        <AnimatePresence mode="wait">
          {done ? (
            <motion.div key="done" className="form" initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} transition={{ ease }}>
              <Logo size={48} />
              <h1 className="h2" style={{ margin: '24px 0 16px' }}>{signup ? `You’re in, ${form.name.split(' ')[0]}.` : 'Signed in.'}</h1>
              <p className="muted">{signup ? `Your ${role.toLowerCase()} workspace is being prepared. This demo front end isn’t connected to the SkillLens back end yet, so no account was created.` : 'This demo front end isn’t connected to the SkillLens back end yet.'}</p>
              <button className="btn btn-primary" style={{ marginTop: 24 }} onClick={() => nav('/')}>Back to home <Arrow /></button>
            </motion.div>
          ) : (
            <motion.form key="form" className="form" onSubmit={submit} noValidate initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3, ease }}>
              <h1 className="h2" style={{ fontSize: 'clamp(34px,4vw,48px)' }}>{signup ? 'Get started' : 'Log in'}</h1>
              <p className="muted" style={{ marginTop: 10 }}>{signup ? 'Already have an account? ' : 'New to SkillLens? '}<Link className="link-u" style={{ color: 'var(--blue-2)' }} to={signup ? '/login' : '/get-started'}>{signup ? 'Log in' : 'Create an account'}</Link></p>
              {signup && (
                <div className="role-pick" role="group" aria-label="I am a">
                  {['Student', 'Institution', 'Recruiter'].map(r => <button type="button" key={r} aria-pressed={role === r} onClick={() => setRole(r)}>{r}</button>)}
                </div>
              )}
              {!signup && <div style={{ height: 28 }} />}
              {signup && <label className="field"><span>Full name</span><input autoComplete="name" value={form.name} onChange={set('name')} aria-invalid={!!errs.name} />{errs.name && <em className="err">{errs.name}</em>}</label>}
              <label className="field"><span>{role === 'Student' || !signup ? 'Email' : 'Work email'}</span><input type="email" autoComplete="email" value={form.email} onChange={set('email')} aria-invalid={!!errs.email} />{errs.email && <em className="err">{errs.email}</em>}</label>
              <label className="field"><span>Password</span><input type="password" autoComplete={signup ? 'new-password' : 'current-password'} value={form.password} onChange={set('password')} aria-invalid={!!errs.password} />{errs.password && <em className="err">{errs.password}</em>}</label>
              <button className="btn btn-primary" type="submit" style={{ width: '100%', justifyContent: 'center', marginTop: 8 }}>{signup ? 'Create account' : 'Log in'} <Arrow /></button>
              <p className="muted" style={{ fontSize: 12, marginTop: 18 }}>By continuing you agree to the SkillLens Terms and Privacy Policy.</p>
            </motion.form>
          )}
        </AnimatePresence>
      </div>
    </section>
  )
}
