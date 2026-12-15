import { useEffect, useState, createContext, useContext, useRef } from 'react'
import { Link, NavLink, useLocation, useOutlet } from 'react-router-dom'
import { AnimatePresence, motion, useReducedMotion, useScroll, useMotionValueEvent, useSpring } from 'framer-motion'
import Lenis from 'lenis'
import { Logo, Arrow } from './icons'
import { ease, Magnetic, ssGet, ssSet } from './motion'

const NAV = [
  { to: '/platform', label: 'Platform' },
  { to: '/students', label: 'For Students' },
  { to: '/institutions', label: 'For Institutions' },
  { to: '/recruiters', label: 'For Recruiters' },
  { to: '/about', label: 'About' },
]

/* ---------- smooth scroll ---------- */
const LenisCtx = createContext(null)
export const useLenis = () => useContext(LenisCtx)

function useSmoothScroll(reduce) {
  const [lenis, setLenis] = useState(null)
  useEffect(() => {
    if (reduce) return
    const l = new Lenis({ duration: 1.15, smoothWheel: true })
    let id
    const raf = t => { l.raf(t); id = requestAnimationFrame(raf) }
    id = requestAnimationFrame(raf)
    setLenis(l)
    return () => { cancelAnimationFrame(id); l.destroy() }
  }, [reduce])
  return lenis
}

/* ---------- cursor (only on precise pointers, only over [data-cursor]) ---------- */
function Cursor() {
  const reduce = useReducedMotion()
  const [label, setLabel] = useState(null)
  const x = useSpring(-100, { stiffness: 500, damping: 40 })
  const y = useSpring(-100, { stiffness: 500, damping: 40 })
  const [fine, setFine] = useState(false)
  useEffect(() => {
    const mq = window.matchMedia('(pointer: fine)')
    setFine(mq.matches)
    if (!mq.matches) return
    const move = e => {
      x.set(e.clientX); y.set(e.clientY)
      const t = e.target.closest?.('[data-cursor]')
      setLabel(t ? t.getAttribute('data-cursor') : null)
    }
    window.addEventListener('pointermove', move)
    return () => window.removeEventListener('pointermove', move)
  }, [x, y])
  if (!fine || reduce) return null
  return (
    <AnimatePresence>
      {label && (
        <motion.div className="cursor" style={{ x, y }} initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} transition={{ duration: 0.35, ease }}>
          {label}
        </motion.div>
      )}
    </AnimatePresence>
  )
}

/* ---------- intro loader (first visit per session) ---------- */
function Loader({ onDone }) {
  const [n, setN] = useState(0)
  useEffect(() => {
    let v = 0
    const id = setInterval(() => {
      v = Math.min(100, v + Math.ceil(Math.random() * 14))
      setN(v)
      if (v >= 100) { clearInterval(id); setTimeout(onDone, 350) }
    }, 70)
    return () => clearInterval(id)
  }, [onDone])
  return (
    <motion.div className="loader" exit={{ y: '-100%' }} transition={{ duration: 0.9, ease }} aria-hidden="true">
      <div style={{ textAlign: 'center' }}>
        <div className="logo" style={{ justifyContent: 'center', marginBottom: 18 }}><Logo /> SkillLens</div>
        <div className="loader-count">{String(n).padStart(3, '0')}</div>
      </div>
      <motion.div className="loader-bar" animate={{ width: `${n}%` }} transition={{ duration: 0.2 }} />
    </motion.div>
  )
}

/* ---------- nav ---------- */
function Nav() {
  const { scrollY } = useScroll()
  const [scrolled, setScrolled] = useState(false)
  const [hidden, setHidden] = useState(false)
  const [open, setOpen] = useState(false)
  const last = useRef(0)
  const loc = useLocation()
  const lenis = useLenis()
  useMotionValueEvent(scrollY, 'change', v => {
    setScrolled(v > 40)
    setHidden(v > 600 && v > last.current && !open)
    last.current = v
  })
  useEffect(() => { setOpen(false) }, [loc.pathname])
  useEffect(() => {
    document.body.style.overflow = open ? 'hidden' : ''
    if (open) lenis?.stop(); else lenis?.start()
  }, [open, lenis])

  return (
    <>
      <header className={`nav ${scrolled || open ? 'scrolled' : ''} ${hidden ? 'hidden' : ''}`}>
        <div className="wrap nav-inner">
          <Link to="/" className="logo" aria-label="SkillLens home"><Logo /> SkillLens</Link>
          <nav aria-label="Primary">
            <ul className="nav-links">
              {NAV.map(n => (
                <li key={n.to}>
                  <NavLink to={n.to} className={({ isActive }) => (isActive ? 'active' : '')}>
                    {({ isActive }) => (
                      <>
                        {isActive && <motion.span layoutId="navpill" className="pill" transition={{ duration: 0.5, ease }} />}
                        {n.label}
                      </>
                    )}
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>
          <div className="nav-cta">
            <Link to="/login" className="link-u hide-m">Login</Link>
            <Magnetic><Link to="/get-started" className="btn btn-primary btn-sm hide-m">Get started <Arrow /></Link></Magnetic>
            <button className={`burger ${open ? 'open' : ''}`} aria-label={open ? 'Close menu' : 'Open menu'} aria-expanded={open} onClick={() => setOpen(o => !o)}>
              <span /><span />
            </button>
          </div>
        </div>
      </header>
      <AnimatePresence>
        {open && (
          <motion.div className="mobile-menu" initial={{ clipPath: 'inset(0 0 100% 0)' }} animate={{ clipPath: 'inset(0 0 0% 0)' }} exit={{ clipPath: 'inset(0 0 100% 0)' }} transition={{ duration: 0.7, ease }}>
            <nav aria-label="Mobile">
              {[{ to: '/', label: 'Home' }, ...NAV, { to: '/login', label: 'Login' }].map((n, i) => (
                <motion.div key={n.to} initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 + i * 0.05, duration: 0.6, ease }}>
                  <Link className="big" to={n.to}>{n.label}</Link>
                </motion.div>
              ))}
            </nav>
            <Link to="/get-started" className="btn btn-primary" style={{ alignSelf: 'flex-start' }}>Get started <Arrow /></Link>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}

/* ---------- footer ---------- */
function Footer() {
  const [sent, setSent] = useState(false)
  return (
    <footer className="footer">
      <div className="wrap">
        <div className="foot-top">
          <div>
            <Link to="/" className="logo"><Logo /> SkillLens</Link>
            <p className="muted" style={{ maxWidth: '36ch', marginTop: 18, fontSize: 15 }}>
              Skill intelligence for the people who learn, the institutions that teach and the teams that hire.
            </p>
            <form className="news" onSubmit={e => { e.preventDefault(); setSent(true) }}>
              <label htmlFor="nl" className="skip">Email address</label>
              <input id="nl" type="email" required placeholder={sent ? 'Thanks — you’re on the list.' : 'Your email for product updates'} disabled={sent} />
              <button className="btn btn-primary btn-sm" disabled={sent} type="submit">{sent ? 'Done' : 'Subscribe'}</button>
            </form>
          </div>
          <div>
            <h4>Platform</h4>
            <ul><li><Link className="link-u" to="/platform">Overview</Link></li><li><Link className="link-u" to="/platform">Assessments</Link></li><li><Link className="link-u" to="/platform">AI skill analysis</Link></li><li><Link className="link-u" to="/platform">Analytics</Link></li></ul>
          </div>
          <div>
            <h4>Solutions</h4>
            <ul><li><Link className="link-u" to="/students">Students</Link></li><li><Link className="link-u" to="/institutions">Institutions</Link></li><li><Link className="link-u" to="/recruiters">Recruiters</Link></li></ul>
          </div>
          <div>
            <h4>Company</h4>
            <ul><li><Link className="link-u" to="/about">About</Link></li><li><Link className="link-u" to="/about#contact">Contact</Link></li><li><Link className="link-u" to="/about">Careers</Link></li></ul>
          </div>
          <div>
            <h4>Account</h4>
            <ul><li><Link className="link-u" to="/login">Login</Link></li><li><Link className="link-u" to="/get-started">Create account</Link></li><li><Link className="link-u" to="/about">Privacy</Link></li><li><Link className="link-u" to="/about">Terms</Link></li></ul>
          </div>
        </div>
        <div className="foot-word" aria-hidden="true">SkillLens</div>
        <div className="foot-bottom">
          <span>© {new Date().getFullYear()} SkillLens. All rights reserved.</span>
          <span>Assess · Identify · Develop · Prepare</span>
        </div>
      </div>
    </footer>
  )
}

/* ---------- page transition wrapper ---------- */
function Page({ children }) {
  const reduce = useReducedMotion()
  return (
    <>
      <motion.main id="main" initial={reduce ? false : { opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.7, ease, delay: reduce ? 0 : 0.35 }}>
        {children}
      </motion.main>
      {!reduce && (
        <>
          <motion.div className="curtain" initial={{ scaleY: 1, transformOrigin: 'top' }} animate={{ scaleY: 0 }} transition={{ duration: 0.75, ease }} />
          <motion.div className="curtain" style={{ background: 'var(--ink)' }} initial={{ scaleY: 0, transformOrigin: 'bottom' }} exit={{ scaleY: 1 }} transition={{ duration: 0.55, ease }} />
        </>
      )}
    </>
  )
}

export default function Layout() {
  const reduce = useReducedMotion()
  const lenis = useSmoothScroll(reduce)
  const loc = useLocation()
  const outlet = useOutlet()
  const [loading, setLoading] = useState(() => !reduce && !ssGet('sl-intro'))
  const done = () => { ssSet('sl-intro'); setLoading(false) }

  useEffect(() => {
    const hash = loc.hash
    const t = setTimeout(() => {
      const el = hash && document.querySelector(hash)
      if (el) (lenis ? lenis.scrollTo(el, { offset: -80 }) : el.scrollIntoView())
      else (lenis ? lenis.scrollTo(0, { immediate: true }) : window.scrollTo(0, 0))
    }, 560)
    return () => clearTimeout(t)
  }, [loc.pathname, loc.hash, lenis])

  return (
    <LenisCtx.Provider value={lenis}>
      <a href="#main" className="skip">Skip to content</a>
      <AnimatePresence>{loading && <Loader onDone={done} />}</AnimatePresence>
      <Nav />
      <Cursor />
      <AnimatePresence mode="wait">
        <Page key={loc.pathname}>{outlet}</Page>
      </AnimatePresence>
      <Footer />
    </LenisCtx.Provider>
  )
}
