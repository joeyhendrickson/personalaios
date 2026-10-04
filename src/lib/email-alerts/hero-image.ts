import 'server-only'

import { generateOpenAIImageBase64, uploadGeneratedPng } from '@/lib/ai/generate-and-store-image'
import type { EmailAlertKind, LifeSnapshot } from './types'

export async function maybeGenerateAlertHero(
  kind: EmailAlertKind,
  snapshot: LifeSnapshot
): Promise<string | null> {
  if (kind !== 'spark' && kind !== 'challenge') return null

  const focus =
    snapshot.openTasks[0]?.title ||
    snapshot.goals[0]?.title ||
    snapshot.neglected[0]?.title ||
    'the next honest step'
  const weekLine =
    snapshot.weekDelta >= 0
      ? `${snapshot.pointsThisWeek} points this week, ahead of last week`
      : `${snapshot.pointsThisWeek} points this week, still chasing last week's ${snapshot.pointsLastWeek}`

  const prompt =
    kind === 'spark'
      ? `Cinematic editorial photograph, warm morning window light, a lived-in desk with a notebook and coffee. No logos. Tasteful small painted caption in the image: "${snapshot.firstName} — ${focus}". Mood: this week can still beat last week (${weekLine}). Photoreal, hopeful, not corporate stock. 16:9 feel cropped square. No UI mockups, no watermarks.`
      : `Cinematic dusk photograph of a person mid-action at a kitchen table or standing desk, focused, slightly unfinished papers. Small painted caption: "${focus}". Mood: finish this before the day ends. Photoreal, urgent but kind. No logos, no watermarks.`

  const b64 = await generateOpenAIImageBase64({
    prompt,
    size: '1024x1024',
    quality: 'medium',
    userId: snapshot.userId,
    module: 'email-alerts',
    action: `hero_${kind}`,
    route: '/api/cron/email-alerts',
    description: `Email Alert ${kind} hero image`,
    metadata: { focus, localDate: snapshot.localDate },
  })
  if (!b64) return null

  const path = `email-alerts/${snapshot.userId}/${snapshot.localDate}-${kind}.png`
  const uploaded = await uploadGeneratedPng(path, Buffer.from(b64, 'base64'), true)
  if ('error' in uploaded) return null
  return uploaded.publicUrl
}
