import Link from 'next/link'
import { ArrowRight, BarChart3, BookOpenCheck, Building2, Flame, GraduationCap, ShieldCheck, Sparkles } from 'lucide-react'
import { Logo } from '@/components/ui'
import { getCurrentUser } from '@/server/auth/current'
import { homeFor } from '@/server/auth/redirects'

export default async function Landing() {
  const user = await getCurrentUser()
  return (
    <div className="bg-ink text-white">
      <header className="mx-auto flex h-20 max-w-6xl items-center justify-between px-5">
        <Logo dark />
        <nav className="flex items-center gap-3 text-[14px]">
          {user ? <Link href={homeFor(user)} className="btn btn-primary btn-sm">Open SkillLens <ArrowRight className="size-4" /></Link> : <>
            <Link href="/login" className="text-white/75 hover:text-white">Log in</Link>
            <Link href="/register" className="btn btn-primary btn-sm">Get started</Link>
          </>}
        </nav>
      </header>
      <section className="relative overflow-hidden">
        <div aria-hidden className="absolute -right-48 -top-56 size-[860px] rounded-full bg-[radial-gradient(closest-side,rgba(61,123,255,.3),rgba(139,108,255,.1)_55%,transparent_75%)]" />
        <div className="relative mx-auto max-w-6xl px-5 pb-24 pt-16 sm:pt-24">
          <p className="eyebrow text-white/50">IB · CBSE · CISCE · Cambridge · State boards · SAT · JEE · NEET · IELTS</p>
          <h1 className="mt-5 max-w-4xl text-[clamp(44px,7vw,92px)] font-semibold leading-[0.95] tracking-[-0.05em]">
            Your skills. Your potential. <span className="bg-gradient-to-r from-blue-2 to-violet bg-clip-text text-transparent">Your next breakthrough.</span>
          </h1>
          <p className="mt-7 max-w-2xl text-[19px] leading-relaxed text-white/70">Board-specific question banks with instant marking and worked solutions, progress you can see, and a clear path from today’s practice to tomorrow’s opportunities.</p>
          <div className="mt-10 flex flex-wrap gap-3">
            <Link href="/register?type=student" className="btn btn-primary">Start practising free <ArrowRight className="size-4" /></Link>
            <Link href="/register?type=institution" className="btn btn-ghost-dark">For schools</Link>
          </div>
        </div>
      </section>
      <section className="bg-paper py-20 text-ink">
        <div className="mx-auto grid max-w-6xl gap-4 px-5 sm:grid-cols-2 lg:grid-cols-3">
          {[
            [BookOpenCheck, 'Exam-accurate practice', 'Questions mapped to your board, subject, level and topic — marked the way your exam marks them.'],
            [BarChart3, 'See your weak spots', 'Topic mastery, accuracy by difficulty and time per question, from your real answers.'],
            [Flame, 'Build a habit', 'Daily streaks and XP that reward learning, not clicking.'],
            [Building2, 'Private school banks', 'Schools get their own isolated workspace for questions, classes and assessments.'],
            [GraduationCap, 'Career direction', 'Career and course guidance built on your academic profile (coming soon).'],
            [ShieldCheck, 'Secure by design', 'Verified accounts, encrypted sessions and strict tenant isolation.'],
          ].map(([Icon, t, d]) => {
            const I = Icon as typeof Sparkles
            return <div key={t as string} className="card p-6"><I className="size-6 text-blue" aria-hidden /><h2 className="mt-4 text-[20px] font-semibold">{t as string}</h2><p className="mt-2 text-muted">{d as string}</p></div>
          })}
        </div>
      </section>
      <footer className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-10 text-[13px] text-white/50"><Logo dark size={22} /><span>© {new Date().getFullYear()} SkillLens</span></footer>
    </div>
  )
}
