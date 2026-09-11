'use client'

import type { ReactNode } from 'react'
import Link from 'next/link'
import { openLifestacksAdvisor } from '@/lib/voice/advisor-events'
import type { UnderstandingSnapshot } from '@/lib/about-me/understanding'
import { LIFESTACKS_NORTH_STAR_USER } from '@/lib/product/north-star'

const LEVEL_MARKS = [
  { at: 50, label: 'Basic' },
  { at: 75, label: 'Advanced' },
  { at: 90, label: 'Deep' },
]

function barColor(level: string, theme: 'light' | 'gold' = 'light'): string {
  if (theme === 'gold') {
    if (level === 'deep') return 'bg-gradient-to-r from-[#8a6a12] via-[#e0bc55] to-[#f6e7a3]'
    if (level === 'advanced') return 'bg-gradient-to-r from-[#6e5610] to-[#e0bc55]'
    if (level === 'basic') return 'bg-[#c9a227]'
    return 'bg-[#8a6a12]'
  }
  if (level === 'deep') return 'bg-emerald-600'
  if (level === 'advanced') return 'bg-indigo-600'
  if (level === 'basic') return 'bg-blue-500'
  return 'bg-slate-400'
}

function QuestLink({
  href,
  surface,
  children,
  className,
}: {
  href: string
  surface: string
  children: ReactNode
  className?: string
}) {
  if (surface === 'advisor') {
    return (
      <button type="button" className={className} onClick={() => openLifestacksAdvisor()}>
        {children}
      </button>
    )
  }
  return (
    <Link href={href} className={className}>
      {children}
    </Link>
  )
}

export function UnderstandingMeter({
  understanding,
  variant = 'full',
}: {
  understanding: UnderstandingSnapshot
  variant?: 'full' | 'compact' | 'chat'
}) {
  const width = `${Math.min(100, Math.max(3, understanding.score))}%`
  const next = understanding.quests[0]

  if (variant === 'chat') {
    return (
      <div className="px-3 py-1.5 border-b border-gray-200 bg-slate-50">
        <div className="flex items-center justify-between gap-2 text-[11px] text-gray-600">
          <span>
            Understanding {Math.round(understanding.score)}% · {understanding.label}
          </span>
          <Link href="/modules/about-me" className="text-indigo-700 hover:underline">
            About Me
          </Link>
        </div>
        <div className="mt-1 h-1.5 rounded-full bg-gray-200 overflow-hidden">
          <div className={`h-full ${barColor(understanding.level)}`} style={{ width }} />
        </div>
      </div>
    )
  }

  if (variant === 'compact') {
    return (
      <div className="rounded-lg border border-indigo-100 bg-white/80 p-4 shadow-sm">
        <div className="flex items-center justify-between gap-3 mb-2">
          <p className="text-sm font-semibold text-gray-900">
            Advisor understanding · {understanding.label} · {Math.round(understanding.score)}%
          </p>
          {understanding.weeklyStreak > 0 && (
            <p className="text-xs text-indigo-700">{understanding.weeklyStreak}-week streak</p>
          )}
        </div>
        <div className="relative h-2.5 rounded-full bg-gray-200 overflow-hidden">
          <div className={`h-full ${barColor(understanding.level)}`} style={{ width }} />
        </div>
        {next && (
          <QuestLink
            href={next.href}
            surface={next.surface}
            className="mt-2 block text-sm text-indigo-800 hover:underline text-left"
          >
            Next loop: {next.title}
          </QuestLink>
        )}
      </div>
    )
  }

  return (
    <div className="about-me-meter fixed bottom-0 inset-x-0 z-40">
      <div className="container mx-auto max-w-5xl px-5 py-3 sm:px-6">
        <div className="mb-1 flex items-center justify-between gap-3">
          <p className="text-sm font-semibold text-[#f6e7a3]">
            Advisor understanding · {understanding.label} · {Math.round(understanding.score)}%
          </p>
          {understanding.weeklyStreak > 0 && (
            <p className="text-xs text-[#e0bc55]">{understanding.weeklyStreak}-week rhythm</p>
          )}
        </div>
        <div className="relative">
          <div className="h-2.5 overflow-hidden rounded-full bg-black/70 ring-1 ring-[rgba(212,175,55,0.28)]">
            <div
              className={`h-full rounded-full transition-all ${barColor(understanding.level, 'gold')}`}
              style={{ width }}
            />
          </div>
          {LEVEL_MARKS.map((mark) => (
            <div
              key={mark.at}
              className="absolute top-0 h-2.5 w-px bg-[#f6e7a3]/50"
              style={{ left: `${mark.at}%` }}
              title={`${mark.label} ${mark.at}%`}
            />
          ))}
        </div>
        <div className="mt-1 flex justify-between text-[10px] text-[#b7a56a]">
          <span>0</span>
          <span>50 basic</span>
          <span>75 advanced</span>
          <span>90 deep</span>
          <span>100</span>
        </div>
        <div className="mt-2 flex flex-wrap gap-2 text-[11px] text-[#d8c896]">
          {Object.entries(understanding.breakdown).map(([key, value]) => (
            <span
              key={key}
              className="rounded-full border border-[rgba(212,175,55,0.28)] bg-black/40 px-2 py-0.5"
            >
              {key} {value}
            </span>
          ))}
        </div>
        <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
          {understanding.quests.map((quest) => (
            <li key={quest.id}>
              <QuestLink
                href={quest.href}
                surface={quest.surface}
                className="text-left text-xs text-[#f0d78c] hover:underline"
              >
                {quest.title}
              </QuestLink>
            </li>
          ))}
        </ul>
        <p className="mt-1 text-[11px] text-[#b7a56a]">
          Harder near the top, 100% possible. Miss a couple of weeks and the tier drops.{' '}
          {LIFESTACKS_NORTH_STAR_USER}
        </p>
      </div>
    </div>
  )
}
