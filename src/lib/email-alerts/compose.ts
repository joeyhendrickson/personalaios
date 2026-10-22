import 'server-only'

import { generateText } from 'ai'
import { defaultOpenaiModel } from '@/lib/ai/default-openai-model'
import { resolveOpenAIModelId } from '@/lib/ai/openai-model-id'
import { logAfterVercelSdkCall } from '@/lib/ai/usage-logger'
import { getSiteUrl } from '@/lib/site-metadata'
import type { ComposedEmail, EmailAlertKind, LifeNamedItem, LifeSnapshot } from './types'

function list(items: LifeNamedItem[], empty: string): string {
  if (!items.length) return empty
  return items
    .slice(0, 6)
    .map((item) => `- ${item.title}${item.note ? ` (${item.note})` : ''}`)
    .join('\n')
}

function snapshotBrief(snapshot: LifeSnapshot): string {
  return [
    `Name: ${snapshot.firstName}`,
    `Date: ${snapshot.weekday} ${snapshot.localDate} (${snapshot.timezone})`,
    `Vision: ${snapshot.vision || 'none'}`,
    `Points today: ${snapshot.pointsToday}`,
    `Points this week: ${snapshot.pointsThisWeek}`,
    `Points last week: ${snapshot.pointsLastWeek}`,
    `Energy 1-10: ${snapshot.energy ?? 'unknown'}`,
    `Stress 1-10: ${snapshot.stress ?? 'unknown'}`,
    `Sleep hours: ${snapshot.sleepHours ?? 'unknown'}`,
    `Gratitude today: ${snapshot.gratitudeDoneToday ? 'done' : 'not yet'}`,
    `Great-day habits: ${snapshot.greatDayPatterns.join(', ') || 'unknown'}`,
    `Goals:\n${list(snapshot.goals, 'none')}`,
    `Projects:\n${list(snapshot.projects, 'none')}`,
    `Open tasks:\n${list(snapshot.openTasks, 'none')}`,
    `Completed today:\n${list(snapshot.completedToday, 'none yet')}`,
    `Habits still open:\n${list(snapshot.habitsOpen, 'all done or none')}`,
    `Habits done today:\n${list(snapshot.habitsDoneToday, 'none yet')}`,
    `Neglected:\n${list(snapshot.neglected, 'none')}`,
    `Calendar today:\n${list(snapshot.calendarToday, 'none or not connected')}`,
    `Installed modules: ${snapshot.installedModules.join(', ') || 'none listed'}`,
  ].join('\n')
}

function kindInstructions(kind: EmailAlertKind): string {
  switch (kind) {
    case 'morning':
      return `Write a morning start. Recommend 3-5 concrete things to complete TODAY using real titles. Weave calendar load + energy/stress. If they have a great-day habit pattern, name it and ask them to repeat it. CTA should get them into the dashboard to start one item now.`
    case 'evening':
      return `Write an evening wrap. Celebrate real completions and points. If the day was light, be honest and kind. Suggest 3 things for tomorrow. Mention weekly points vs last week. CTA should get them back in to finish one leftover or plan tomorrow.`
    case 'night':
      return `Write a night wind-down. Suggest before-bed habits that fit this user: gratitude if not done, no late caffeine/screens if stress is high, a short I Am Present grounding if rumination would help, and 2 nightmare-avoidance cues (no doomscroll, write one worry down, dim lights). Keep it calm, not clinical. CTA can go to gratitude journal or I Am Present if those modules are installed, else dashboard.`
    case 'spark':
      return `Write a week-spark. Compare this week vs last week points. Name one real goal/project/task that would make this week better than last. Make the reader want to click the image-adjacent CTA and open LifeStacks. Be vivid and specific.`
    case 'challenge':
      return `Write a mid-day unfinished-fire challenge. Name the neglected priorities/habits/tasks. One sharp challenge, not a lecture. CTA should open LifeStacks to complete one of those items before the day ends.`
  }
}

function fallbackItems(kind: EmailAlertKind, snapshot: LifeSnapshot): ComposedEmail['items'] {
  const dash = '/dashboard'
  if (kind === 'evening') {
    const done = snapshot.completedToday.length ? snapshot.completedToday : snapshot.habitsDoneToday
    return (done.length ? done : snapshot.openTasks.slice(0, 3)).map((item) => ({
      title: item.title,
      note: item.note || (done.length ? 'Finished' : 'Still open'),
      href: item.href || dash,
    }))
  }
  if (kind === 'night') {
    const items = [
      !snapshot.gratitudeDoneToday
        ? {
            title: 'Write 3 gratitudes',
            note: 'Closes the day and earns points',
            href: '/modules/gratitude-journal',
          }
        : null,
      snapshot.stress != null && snapshot.stress >= 7
        ? {
            title: 'Put the phone down 30 minutes before bed',
            note: `Stress is at ${snapshot.stress}/10`,
            href: '/modules/fitness-tracker',
          }
        : {
            title: 'Dim lights and jot one leftover worry',
            note: 'A 2-minute brain dump lowers nightmare fuel',
            href: '/modules/narrative-integration',
          },
      snapshot.greatDayPatterns[0]
        ? {
            title: `Protect tomorrow’s ${snapshot.greatDayPatterns[0]}`,
            note: 'This shows up on your strongest days',
            href: dash,
          }
        : {
            title: 'Set one first move for morning',
            note: snapshot.openTasks[0]?.title || 'Open LifeStacks and pick one task',
            href: dash,
          },
    ].filter(Boolean) as ComposedEmail['items']
    return items
  }
  const pool =
    kind === 'challenge'
      ? snapshot.neglected
      : [...snapshot.openTasks, ...snapshot.habitsOpen, ...snapshot.goals]
  return pool.slice(0, 5).map((item) => ({
    title: item.title,
    note: item.note || 'Ready when you are',
    href: item.href || dash,
  }))
}

export function fallbackComposedEmail(kind: EmailAlertKind, snapshot: LifeSnapshot): ComposedEmail {
  const name = snapshot.firstName
  const weekLine =
    snapshot.weekDelta >= 0
      ? `This week is ${snapshot.weekDelta} points ahead of last week (${snapshot.pointsThisWeek} vs ${snapshot.pointsLastWeek}).`
      : `This week is ${Math.abs(snapshot.weekDelta)} points behind last week (${snapshot.pointsThisWeek} vs ${snapshot.pointsLastWeek}).`

  const defaults: Record<EmailAlertKind, Omit<ComposedEmail, 'kind' | 'items'>> = {
    morning: {
      subject: `${name}, ${snapshot.openTasks[0]?.title || 'today'} is waiting`,
      preheader: `A short LifeStacks start for ${snapshot.weekday}.`,
      headline: `Good morning, ${name}.`,
      intro: `Here is a honest start for ${snapshot.weekday}. ${weekLine}`,
      motivation: snapshot.greatDayPatterns[0]
        ? `On your best days you usually do ${snapshot.greatDayPatterns.join(', ')}. Start there.`
        : 'Pick one real item and open LifeStacks before the day fills up.',
      ctaLabel: 'Start today’s stack',
      ctaPath: '/dashboard',
    },
    evening: {
      subject: `${name}, ${snapshot.pointsToday} points today — tomorrow is already forming`,
      preheader: `What landed today, and what deserves tomorrow.`,
      headline: `${snapshot.pointsToday} points today.`,
      intro: snapshot.completedToday.length
        ? `You closed real work. ${weekLine}`
        : `The day is almost over and the board is still open. ${weekLine}`,
      motivation: 'Open LifeStacks now if one leftover can still move before you sleep.',
      ctaLabel: 'Close one more item',
      ctaPath: '/dashboard',
    },
    night: {
      subject: `${name}, a quieter night starts with one small close`,
      preheader: 'Wind-down, gratitude, and a lighter sleep.',
      headline: 'Wind the day down.',
      intro: 'Give your brain a landing: gratitude, one written worry, and no late scroll.',
      motivation: 'Nightmares feed on unfinished loops. Close one loop, then lights down.',
      ctaLabel: snapshot.gratitudeDoneToday ? 'Open LifeStacks' : 'Write tonight’s gratitude',
      ctaPath: snapshot.gratitudeDoneToday ? '/dashboard' : '/modules/gratitude-journal',
    },
    spark: {
      subject: `${name}, this week can still beat last week`,
      preheader: `${snapshot.pointsThisWeek} vs ${snapshot.pointsLastWeek} points.`,
      headline: weekLine,
      intro: `Finish ${snapshot.openTasks[0]?.title || snapshot.goals[0]?.title || 'one named item'} and the week tilts.`,
      motivation: 'Click through and do the next real thing — not a new plan, a completion.',
      ctaLabel: 'Make this week count',
      ctaPath: '/dashboard',
    },
    challenge: {
      subject: `${name}, ${snapshot.neglected[0]?.title || 'one priority'} is still open`,
      preheader: 'A short challenge before the day gets away.',
      headline: 'The unfinished fire is still lit.',
      intro: `You prioritized it. It is still waiting: ${snapshot.neglected[0]?.title || 'an open task'}.`,
      motivation: 'Ten focused minutes in LifeStacks beats another reminder tomorrow.',
      ctaLabel: 'Finish it in LifeStacks',
      ctaPath: '/dashboard',
    },
  }

  return { kind, items: fallbackItems(kind, snapshot), ...defaults[kind] }
}

export async function composeEmailAlert(
  kind: EmailAlertKind,
  snapshot: LifeSnapshot
): Promise<ComposedEmail> {
  const fallback = fallbackComposedEmail(kind, snapshot)
  const startMs = Date.now()
  const modelId = resolveOpenAIModelId()

  try {
    const result = await generateText({
      model: defaultOpenaiModel(),
      messages: [
        {
          role: 'system',
          content:
            'You write short LifeStacks emails. Use ONLY facts in the snapshot. Never invent tasks, points, or biometric numbers. Return ONLY JSON.',
        },
        {
          role: 'user',
          content: `${kindInstructions(kind)}

SNAPSHOT:
${snapshotBrief(snapshot)}

Return JSON:
{
  "subject": "under 70 chars, specific, uses a real item title when possible",
  "preheader": "under 90 chars",
  "headline": "short",
  "intro": "2-4 sentences, personal, concrete",
  "items": [{"title":"real item","note":"why now","href":"/dashboard"}],
  "motivation": "1-2 sentences that make them click",
  "ctaLabel": "3-5 words",
  "ctaPath": "/dashboard or a real module path"
}

Allowed hrefs: /dashboard /modules/calendar-ai /modules/fitness-tracker /modules/gratitude-journal /modules/narrative-integration /modules/dream-catcher /modules/fears-to-action /modules/email-alerts
Use 3-5 items. Site root is ${getSiteUrl()}.`,
        },
      ],
    })

    await logAfterVercelSdkCall({
      startMs,
      userId: snapshot.userId,
      module: 'email-alerts',
      action: `compose_${kind}`,
      route: '/api/cron/email-alerts',
      model: modelId,
      description: `Compose ${kind} Email Alert`,
      result,
    })

    const parsed = JSON.parse(
      result.text.replace(/^```json\s*|\s*```$/g, '').trim()
    ) as Partial<ComposedEmail>
    const items = Array.isArray(parsed.items)
      ? parsed.items
          .filter((item) => item && typeof item.title === 'string')
          .slice(0, 6)
          .map((item) => ({
            title: String(item.title),
            note: String(item.note || ''),
            href: String(item.href || '/dashboard').startsWith('/')
              ? String(item.href || '/dashboard')
              : '/dashboard',
          }))
      : fallback.items

    return {
      kind,
      subject: String(parsed.subject || fallback.subject).slice(0, 90),
      preheader: String(parsed.preheader || fallback.preheader),
      headline: String(parsed.headline || fallback.headline),
      intro: String(parsed.intro || fallback.intro),
      items: items.length ? items : fallback.items,
      motivation: String(parsed.motivation || fallback.motivation),
      ctaLabel: String(parsed.ctaLabel || fallback.ctaLabel),
      ctaPath: String(parsed.ctaPath || fallback.ctaPath).startsWith('/')
        ? String(parsed.ctaPath || fallback.ctaPath)
        : fallback.ctaPath,
    }
  } catch (error) {
    console.error('[email-alerts] compose failed, using fallback', error)
    return fallback
  }
}
