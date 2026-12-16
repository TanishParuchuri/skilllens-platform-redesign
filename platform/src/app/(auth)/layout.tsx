import Link from 'next/link'
import { Logo } from '@/components/ui'

export default function AuthLayout({ children }: LayoutProps<'/'>) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1fr_1.1fr]">
      <aside className="relative hidden overflow-hidden bg-ink p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div aria-hidden className="absolute -right-40 -top-40 size-[640px] rounded-full bg-[radial-gradient(closest-side,rgba(61,123,255,.35),rgba(139,108,255,.12)_55%,transparent_75%)]" />
        <div aria-hidden className="absolute inset-0 opacity-40 [background-image:linear-gradient(rgba(255,255,255,.06)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,.06)_1px,transparent_1px)] [background-size:64px_64px] [mask-image:radial-gradient(ellipse_70%_60%_at_60%_30%,#000_20%,transparent_75%)]" />
        <Link href="/" className="relative"><Logo dark /></Link>
        <div className="relative max-w-md">
          <h2 className="text-[44px] font-semibold leading-[1.02] tracking-[-0.04em]">Practice that knows your board, your exam and you.</h2>
          <ul className="mt-8 space-y-3 text-white/75">
            <li>Question banks for IB, CBSE, ICSE, Cambridge, state boards, SAT, JEE, NEET and more</li>
            <li>Instant marking with worked solutions and mark schemes</li>
            <li>Streaks, progress analytics and personalised revision</li>
          </ul>
        </div>
        <p className="relative text-[13px] text-white/45">© {new Date().getFullYear()} SkillLens</p>
      </aside>
      <main className="flex items-center justify-center px-5 py-12 sm:px-10">
        <div className="w-full max-w-[460px]">
          <div className="mb-8 lg:hidden"><Link href="/"><Logo /></Link></div>
          {children}
        </div>
      </main>
    </div>
  )
}
