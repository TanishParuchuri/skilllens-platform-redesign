import { useEffect, useRef, useState } from 'react'
import {
  motion, useInView, useMotionValue, useSpring, useReducedMotion,
  useScroll, useVelocity, useTransform, useAnimationFrame, animate,
} from 'framer-motion'

export const ease = [0.22, 1, 0.36, 1]

/* Fade/slide in when scrolled into view */
export function Reveal({ children, delay = 0, y = 32, as = 'div', className, style, amount = 0.25 }) {
  const reduce = useReducedMotion()
  const M = motion[as]
  return (
    <M
      className={className}
      style={style}
      initial={reduce ? false : { opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount }}
      transition={{ duration: 0.9, ease, delay }}
    >
      {children}
    </M>
  )
}

/* Line-by-line masked headline reveal. Pass lines as array of nodes. */
export function SplitLines({ lines, as = 'h2', className, delay = 0, stagger = 0.09, immediate = false }) {
  const reduce = useReducedMotion()
  const ref = useRef(null)
  const inView = useInView(ref, { once: true, amount: 0.4 })
  const show = immediate || inView
  const Tag = as
  return (
    <Tag ref={ref} className={className}>
      {lines.map((l, i) => (
        <span className="line-mask" key={i}>
          <motion.span
            initial={reduce ? false : { y: '110%', rotate: 2 }}
            animate={show ? { y: '0%', rotate: 0 } : undefined}
            transition={{ duration: 1.05, ease, delay: delay + i * stagger }}
          >
            {l}
          </motion.span>
        </span>
      ))}
    </Tag>
  )
}

/* Words light up as the paragraph scrolls through the viewport */
export function ScrollWords({ text, className }) {
  const ref = useRef(null)
  const reduce = useReducedMotion()
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start 85%', 'end 45%'] })
  const words = text.split(' ')
  return (
    <p ref={ref} className={className}>
      {words.map((w, i) => (
        <Word key={i} progress={scrollYProgress} range={[i / words.length, (i + 1) / words.length]} reduce={reduce}>
          {w}
        </Word>
      ))}
    </p>
  )
}
function Word({ children, progress, range, reduce }) {
  const opacity = useTransform(progress, range, [0.16, 1])
  const accent = children.startsWith('*')
  const txt = accent ? children.slice(1) : children
  return (
    <motion.span className={`w ${accent ? 'grad' : ''}`} style={{ opacity: reduce ? 1 : opacity }}>
      {txt}
    </motion.span>
  )
}

/* Animated number counter */
export function Counter({ to, from = 0, decimals = 0, suffix = '', prefix = '', duration = 1.8 }) {
  const ref = useRef(null)
  const inView = useInView(ref, { once: true, amount: 0.6 })
  const reduce = useReducedMotion()
  const [val, setVal] = useState(reduce ? to : from)
  useEffect(() => {
    if (!inView || reduce) return
    const c = animate(from, to, { duration, ease, onUpdate: v => setVal(v) })
    return () => c.stop()
  }, [inView, reduce, from, to, duration])
  return <span ref={ref}>{prefix}{val.toFixed(decimals)}{suffix}</span>
}

/* Velocity-aware marquee */
export function Marquee({ items, baseVelocity = -3, className = '', sep }) {
  const reduce = useReducedMotion()
  const x = useMotionValue(0)
  const { scrollY } = useScroll()
  const vel = useVelocity(scrollY)
  const smooth = useSpring(vel, { damping: 50, stiffness: 300 })
  const factor = useTransform(smooth, [-1000, 0, 1000], [-4, 0, 4], { clamp: false })
  const dir = useRef(1)
  const trackRef = useRef(null)
  useAnimationFrame((_, delta) => {
    if (reduce || !trackRef.current) return
    const half = trackRef.current.scrollWidth / 2
    const f = factor.get()
    if (f < -0.05) dir.current = -1; else if (f > 0.05) dir.current = 1
    const move = dir.current * baseVelocity * (delta / 1000) * 20 * (1 + Math.abs(f))
    let next = x.get() + move
    if (next <= -half) next += half
    if (next > 0) next -= half
    x.set(next)
  })
  const row = [...items, ...items]
  return (
    <div className={`marquee ${className}`} aria-label={items.join(' / ')} role="marquee">
      <motion.div className="marquee-track" style={{ x }} ref={trackRef} aria-hidden="true">
        {[...row, ...row].map((t, i) => (
          <div className="marquee-item" key={i}>
            <span className="txt">{t}</span>
            {sep}
          </div>
        ))}
      </motion.div>
    </div>
  )
}

/* Magnetic hover wrapper for buttons */
export function Magnetic({ children, strength = 0.3 }) {
  const ref = useRef(null)
  const reduce = useReducedMotion()
  const x = useSpring(0, { stiffness: 200, damping: 15 })
  const y = useSpring(0, { stiffness: 200, damping: 15 })
  const onMove = e => {
    if (reduce || !ref.current) return
    const r = ref.current.getBoundingClientRect()
    x.set((e.clientX - (r.left + r.width / 2)) * strength)
    y.set((e.clientY - (r.top + r.height / 2)) * strength)
  }
  const reset = () => { x.set(0); y.set(0) }
  return (
    <motion.span ref={ref} style={{ x, y, display: 'inline-flex' }} onMouseMove={onMove} onMouseLeave={reset}>
      {children}
    </motion.span>
  )
}

/* Card that tilts toward the pointer */
export function Tilt({ children, className, style, max = 6 }) {
  const reduce = useReducedMotion()
  const rx = useSpring(0, { stiffness: 150, damping: 18 })
  const ry = useSpring(0, { stiffness: 150, damping: 18 })
  const onMove = e => {
    if (reduce) return
    const r = e.currentTarget.getBoundingClientRect()
    const px = (e.clientX - r.left) / r.width - 0.5
    const py = (e.clientY - r.top) / r.height - 0.5
    ry.set(px * max); rx.set(-py * max)
  }
  return (
    <motion.div
      className={className}
      style={{ ...style, rotateX: rx, rotateY: ry, transformPerspective: 1000 }}
      onMouseMove={onMove}
      onMouseLeave={() => { rx.set(0); ry.set(0) }}
    >
      {children}
    </motion.div>
  )
}

/* Bar that grows when in view */
export function GrowBar({ value, delay = 0, color }) {
  const reduce = useReducedMotion()
  return (
    <div className="bar">
      <motion.i
        style={color ? { background: color } : undefined}
        initial={reduce ? false : { scaleX: 0 }}
        whileInView={{ scaleX: value / 100 }}
        viewport={{ once: true }}
        transition={{ duration: 1.4, ease, delay }}
      />
    </div>
  )
}

export const ssGet = k => { try { return sessionStorage.getItem(k) } catch { return null } }
export const ssSet = k => { try { sessionStorage.setItem(k, '1') } catch { /* storage unavailable */ } }
