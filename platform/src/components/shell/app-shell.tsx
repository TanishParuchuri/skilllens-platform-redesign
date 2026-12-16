import Link from 'next/link'
import type { ReactNode } from 'react'
import { Logo } from '@/components/ui'
import { logoutAction } from '@/app/(auth)/actions'
import { NavLinks, type NavItem } from './nav-links'

export function AppShell({ nav, user, badge, top, children }: { nav: NavItem[]; user: { fullName: string; email: string }; badge?: string; top?: ReactNode; children: ReactNode }) {
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[248px_1fr]">
      <aside className="sticky top-0 z-30 flex h-auto flex-col bg-ink text-white lg:h-dvh">
        <div className="flex h-16 items-center justify-between px-5">
          <Link href="/"><Logo dark size={26} /></Link>
          {badge && <span className="chip bg-white/10 text-white/80">{badge}</span>}
        </div>
        {top}
        <NavLinks items={nav} />
        <div className="mt-auto hidden border-t border-white/10 p-4 lg:block">
          <p className="truncate text-[14px] font-medium">{user.fullName}</p>
          <p className="truncate text-[12.5px] text-white/50">{user.email}</p>
          <form action={logoutAction}><button className="mt-3 text-[13px] text-white/60 hover:text-white">Log out</button></form>
        </div>
      </aside>
      <main className="min-w-0">{children}</main>
    </div>
  )
}

export function PageHeader({ eyebrow, title, description, actions }: { eyebrow?: string; title: string; description?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4 border-b border-line bg-white px-5 py-7 sm:px-8">
      <div className="min-w-0">
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        <h1 className="mt-1 text-[30px] font-semibold leading-tight tracking-[-0.03em]">{title}</h1>
        {description && <p className="mt-1 max-w-2xl text-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </header>
  )
}
