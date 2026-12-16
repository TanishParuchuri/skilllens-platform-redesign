import type { Metadata, Viewport } from 'next'
import './globals.css'
import { TestBanner } from '@/components/test-banner'

export const metadata: Metadata = {
  title: { default: 'SkillLens — Practice, progress and career intelligence', template: '%s · SkillLens' },
  description: 'Board-specific question banks, exam practice, progress tracking and career guidance for students, schools and recruiters.',
}

export const viewport: Viewport = { themeColor: '#070b18', width: 'device-width', initialScale: 1 }

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en-IN">
      <body className="min-h-dvh"><TestBanner />{children}</body>
    </html>
  )
}
