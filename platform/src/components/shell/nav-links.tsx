'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  BarChart3, BookOpenCheck, Building2, ClipboardList, FileQuestion, Flag, GraduationCap, Home, Inbox, Layers, PenLine, UserRound, UsersRound,
  LayoutDashboard, Library, ListTree, Settings, Sparkles, Target, Upload, Users, type LucideIcon,
} from 'lucide-react'

const ICONS = {
  home: Home, dashboard: LayoutDashboard, practice: Target, progress: BarChart3, review: BookOpenCheck, careers: Sparkles,
  curriculum: ListTree, questions: FileQuestion, banks: Library, import: Upload, requests: Inbox, users: Users,
  institutions: Building2, plans: Layers, settings: Settings, reports: Flag, assessments: ClipboardList, school: GraduationCap,
  marking: PenLine, teachers: UserRound, classes: UsersRound, analytics: BarChart3,
} satisfies Record<string, LucideIcon>

export type NavItem = { href: string; label: string; icon: keyof typeof ICONS; exact?: boolean }

export function NavLinks({ items }: { items: NavItem[] }) {
  const path = usePathname()
  return (
    <nav aria-label="Main" className="flex gap-1 overflow-x-auto px-3 pb-3 lg:flex-col lg:overflow-visible lg:pb-0">
      {items.map(i => {
        const active = i.exact ? path === i.href : path === i.href || path.startsWith(`${i.href}/`)
        const Icon = ICONS[i.icon]
        return (
          <Link key={i.href} href={i.href} aria-current={active ? 'page' : undefined}
            className={`flex shrink-0 items-center gap-3 rounded-xl px-3 py-2.5 text-[14.5px] transition ${active ? 'bg-white/10 text-white' : 'text-white/65 hover:bg-white/5 hover:text-white'}`}>
            <Icon className="size-[18px]" aria-hidden />{i.label}
          </Link>
        )
      })}
    </nav>
  )
}
