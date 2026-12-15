const S = ({ children, size = 24, ...p }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...p}>{children}</svg>
)

export const Logo = ({ size = 30 }) => (
  <svg className="logo-mark" width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
    <defs>
      <linearGradient id="lg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#6FA0FF" /><stop offset="1" stopColor="#8B6CFF" />
      </linearGradient>
    </defs>
    <circle cx="16" cy="16" r="13" fill="none" stroke="url(#lg)" strokeWidth="2.5" />
    <circle cx="16" cy="16" r="7" fill="none" stroke="currentColor" strokeWidth="1.5" opacity=".45" />
    <circle cx="16" cy="16" r="3" fill="url(#lg)" />
    <path d="M25 25l4.5 4.5" stroke="url(#lg)" strokeWidth="2.5" strokeLinecap="round" />
  </svg>
)

export const Arrow = ({ size = 16 }) => (
  <svg className="arrow" width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M2 8h11M9 3.5 13.5 8 9 12.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
)
export const Check = ({ size = 18 }) => (
  <S size={size} strokeWidth="2"><circle cx="12" cy="12" r="9" opacity=".25" /><path d="m8 12.5 2.6 2.5L16 9.5" /></S>
)
export const Spark = ({ className }) => (
  <svg className={className} viewBox="0 0 24 24" aria-hidden="true"><path d="M12 0c.6 6.4 5.6 11.4 12 12-6.4.6-11.4 5.6-12 12-.6-6.4-5.6-11.4-12-12C6.4 11.4 11.4 6.4 12 0Z" fill="currentColor" /></svg>
)

export const I = {
  assess: p => <S {...p}><rect x="4" y="3" width="16" height="18" rx="2" /><path d="M8 8h8M8 12h5M8 16h3" /><path d="m14.5 16 1.5 1.5 3-3" /></S>,
  gap: p => <S {...p}><path d="M3 20h18" /><rect x="5" y="11" width="3" height="9" /><rect x="10.5" y="6" width="3" height="14" /><rect x="16" y="14" width="3" height="6" strokeDasharray="2 2" /></S>,
  build: p => <S {...p}><path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Z" /><path d="m4 7.5 8 4.5 8-4.5M12 12v9" /></S>,
  launch: p => <S {...p}><path d="M5 19 19 5M19 5h-8M19 5v8" /><circle cx="6" cy="18" r="2" /></S>,
  brain: p => <S {...p}><path d="M9 4a3 3 0 0 0-3 3 3 3 0 0 0-2 5 3 3 0 0 0 2 5 3 3 0 0 0 3 3h0V4Z" /><path d="M15 4a3 3 0 0 1 3 3 3 3 0 0 1 2 5 3 3 0 0 1-2 5 3 3 0 0 1-3 3V4Z" /></S>,
  shield: p => <S {...p}><path d="M12 3 4 6v6c0 4.5 3.4 8.2 8 9 4.6-.8 8-4.5 8-9V6l-8-3Z" /><path d="m9 12 2 2 4-4" /></S>,
  bolt: p => <S {...p}><path d="M13 2 4 14h7l-1 8 9-12h-7l1-8Z" /></S>,
  target: p => <S {...p}><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="5" /><circle cx="12" cy="12" r="1" /></S>,
  users: p => <S {...p}><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c.8-3.5 3.4-5.5 6.5-5.5s5.7 2 6.5 5.5" /><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14.8c1.8.7 3 2.5 3.5 5.2" /></S>,
  chart: p => <S {...p}><path d="M3 3v18h18" /><path d="m7 15 4-4 3 3 6-7" /></S>,
  globe: p => <S {...p}><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9S14.5 18.4 12 21c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3Z" /></S>,
  layers: p => <S {...p}><path d="m12 3 9 5-9 5-9-5 9-5Z" /><path d="m3 13 9 5 9-5" /></S>,
  lock: p => <S {...p}><rect x="4" y="10" width="16" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3" /></S>,
  search: p => <S {...p}><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></S>,
}
