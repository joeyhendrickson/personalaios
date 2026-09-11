import type { ReactNode } from 'react'

function CornerMark({ className }: { className?: string }) {
  return (
    <svg
      className={`pointer-events-none absolute h-7 w-7 text-[#e0bc55] ${className ?? ''}`}
      viewBox="0 0 28 28"
      fill="none"
      aria-hidden
    >
      <path d="M2 16 V3 H15" stroke="currentColor" strokeWidth="1.3" />
      <path d="M2 9 H9 M9 3 V9" stroke="currentColor" strokeWidth="0.7" opacity="0.7" />
      <circle cx="3.2" cy="3.2" r="1.1" fill="currentColor" />
    </svg>
  )
}

export function GoldCorners() {
  return (
    <>
      <CornerMark className="left-2 top-2" />
      <CornerMark className="right-2 top-2 rotate-90" />
      <CornerMark className="right-2 bottom-2 rotate-180" />
      <CornerMark className="left-2 bottom-2 -rotate-90" />
    </>
  )
}

export function AboutMeCrest({ className = '' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 72 72" fill="none" aria-hidden>
      <circle cx="36" cy="36" r="33" stroke="url(#am-gold)" strokeWidth="1.4" />
      <circle cx="36" cy="36" r="27" stroke="url(#am-gold)" strokeWidth="0.6" opacity="0.7" />
      <path
        d="M36 10 L40 22 L52 18 L44 28 L56 36 L44 44 L52 54 L40 50 L36 62 L32 50 L20 54 L28 44 L16 36 L28 28 L20 18 L32 22 Z"
        stroke="url(#am-gold)"
        strokeWidth="0.8"
        fill="rgba(224,188,85,0.08)"
      />
      <circle cx="36" cy="36" r="7" fill="url(#am-gold)" />
      <defs>
        <linearGradient id="am-gold" x1="12" y1="8" x2="62" y2="64">
          <stop stopColor="#fff6d1" />
          <stop offset="0.45" stopColor="#e0bc55" />
          <stop offset="1" stopColor="#8a6a12" />
        </linearGradient>
      </defs>
    </svg>
  )
}

export function AboutMePanel({
  children,
  featured = false,
  className = '',
}: {
  children: ReactNode
  featured?: boolean
  className?: string
}) {
  return (
    <section
      className={`about-me-panel ${featured ? 'about-me-panel--featured' : ''} rounded-xl p-5 sm:p-6 ${className}`}
    >
      <GoldCorners />
      <div className="relative">{children}</div>
    </section>
  )
}
