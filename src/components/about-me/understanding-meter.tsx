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

function barColor(level: string): string {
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
    <div className="fixed bottom-0 inset-x-0 z-40 border-t border-indigo-200 bg-white/95 backdrop-blur-sm">
      <div className="container mx-auto max-w-4xl px-6 py-3">
        <div className="flex items-center justify-between gap-3 mb-1">
          <p className="text-sm font-semibold text-gray-900">
            Advisor understanding · {understanding.label} · {Math.round(understanding.score)}%
          </p>
          {understanding.weeklyStreak > 0 && (
            <p className="text-xs text-indigo-700">{understanding.weeklyStreak}-week rhythm</p>
          )}
        </div>
        <div className="relative">
          <div className="h-2.5 rounded-full bg-gray-200 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all ${barColor(understanding.level)}`}
              style={{ width }}
            />
          </div>
          {LEVEL_MARKS.map((mark) => (
            <div
              key={mark.at}
              className="absolute top-0 h-2.5 w-px bg-white/80"
              style={{ left: `${mark.at}%` }}
              title={`${mark.label} ${mark.at}%`}
            />
          ))}
        </div>
        <div className="mt-1 flex justify-between text-[10px] text-gray-400">
          <span>0</span>
          <span>50 basic</span>
          <span>75 advanced</span>
          <span>90 deep</span>
          <span>100</span>
        </div>
        <div className="mt-2 flex flex-wrap gap-2 text-[11px] text-gray-500">
          {Object.entries(understanding.breakdown).map(([key, value]) => (
            <span key={key} className="rounded-full border border-gray-200 bg-gray-50 px-2 py-0.5">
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
                className="text-xs text-indigo-800 hover:underline text-left"
              >
                {quest.title}
              </QuestLink>
            </li>
          ))}
        </ul>
        <p className="mt-1 text-[11px] text-gray-400">
          Harder near the top, 100% possible. Miss a couple of weeks and the tier drops.{' '}
          {LIFESTACKS_NORTH_STAR_USER}
        </p>
      </div>
    </div>
  )
}
