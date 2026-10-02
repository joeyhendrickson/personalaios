import 'server-only'

import type { SupabaseClient } from '@supabase/supabase-js'
import {
  downloadGeneratedPng,
  generateOpenAIImageBase64,
  publicUrlForGeneratedPath,
  uploadGeneratedPng,
} from '@/lib/ai/generate-and-store-image'

export function visionCanonicalStoragePath(userId: string): string {
  return `${userId}/vision/current.png`
}

export async function resolveStoredVisionImageUrl(userId: string): Promise<string | null> {
  const path = visionCanonicalStoragePath(userId)
  const existing = await downloadGeneratedPng(path)
  return existing ? publicUrlForGeneratedPath(path) : null
}

export function buildVisionImagePrompt(statement: string, dreams: string[] = []): string {
  const motifs = dreams
    .map((d) => d.trim())
    .filter(Boolean)
    .slice(0, 6)
    .join(', ')
  const vision = statement.trim().slice(0, 900)
  return [
    'Cinematic personal vision-board photograph, hopeful and grounded, natural light, rich texture.',
    'No text, letters, logos, watermarks, captions, or UI.',
    'Do not depict a recognizable real person or a specific face; use environments, objects, and atmosphere.',
    `Evoke this life vision: ${vision}`,
    motifs ? `Weave in these motifs: ${motifs}.` : '',
  ]
    .filter(Boolean)
    .join(' ')
}

export async function paintAndStoreVisionImage(opts: {
  userId: string
  statement: string
  dreams?: string[]
  route: string
  persistCanonical?: boolean
}): Promise<{ imageUrl: string; prompt: string } | null> {
  const prompt = buildVisionImagePrompt(opts.statement, opts.dreams)
  const b64 = await generateOpenAIImageBase64({
    prompt,
    size: '1536x1024',
    quality: 'medium',
    userId: opts.userId,
    module: 'vision',
    action: 'paint_vision_image',
    route: opts.route,
    description: 'Painted vision-board image from the user vision statement.',
    metadata: { dreamCount: opts.dreams?.length ?? 0 },
  })
  if (!b64) return null

  const png = Buffer.from(b64, 'base64')
  const uploaded = await uploadGeneratedPng(`${opts.userId}/vision/${Date.now()}.png`, png)
  if ('error' in uploaded) {
    console.error('[vision] failed to store painted image:', uploaded.error)
    return null
  }
  if (opts.persistCanonical !== false) {
    await uploadGeneratedPng(visionCanonicalStoragePath(opts.userId), png, true)
  }
  return { imageUrl: uploaded.publicUrl, prompt }
}

export async function persistVisionImageFields(
  supabase: SupabaseClient,
  userId: string,
  fields: {
    vision_image_url: string
    vision_image_source?: string
    vision_image_prompt?: string
  }
): Promise<boolean> {
  const { error } = await supabase
    .from('user_vision')
    .update({
      ...fields,
      updated_at: new Date().toISOString(),
    })
    .eq('user_id', userId)

  if (!error) return true
  console.warn('[vision] could not persist image fields:', error.message)
  return false
}
