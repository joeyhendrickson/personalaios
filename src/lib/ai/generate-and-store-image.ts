import 'server-only'

import OpenAI from 'openai'
import { logAIUsage } from '@/lib/ai/usage-logger'
import { resolveOpenAIImageModelId } from '@/lib/ai/openai-model-id'
import { createAdminClient } from '@/lib/supabaseAdmin'

export const GENERATED_IMAGES_BUCKET = 'generated-images'

export type GeneratedImageSize = '1024x1024' | '1024x1536' | '1536x1024'

export async function generateOpenAIImageBase64(opts: {
  prompt: string
  size?: GeneratedImageSize
  quality?: 'low' | 'medium' | 'high'
  userId: string
  module: string
  action: string
  route: string
  description: string
  metadata?: Record<string, unknown>
}): Promise<string | null> {
  const apiKey = process.env.OPENAI_API_KEY?.trim()
  if (!apiKey) return null

  const model = resolveOpenAIImageModelId()
  const started = Date.now()
  const client = new OpenAI({ apiKey })

  try {
    const response = await client.images.generate({
      model,
      prompt: opts.prompt,
      n: 1,
      size: opts.size ?? '1024x1024',
      quality: opts.quality ?? 'medium',
    })
    const usage = (response as { usage?: { input_tokens?: number; output_tokens?: number } }).usage
    await logAIUsage({
      userId: opts.userId,
      module: opts.module,
      action: opts.action,
      route: opts.route,
      model,
      provider: 'openai',
      inputTokens: usage?.input_tokens ?? null,
      outputTokens: usage?.output_tokens ?? null,
      latencyMs: Date.now() - started,
      description: opts.description,
      metadata: opts.metadata,
    })
    return response.data?.[0]?.b64_json || null
  } catch (error) {
    console.error(`[${opts.module}] image generation failed:`, error)
    await logAIUsage({
      userId: opts.userId,
      module: opts.module,
      action: opts.action,
      route: opts.route,
      model,
      provider: 'openai',
      status: 'error',
      latencyMs: Date.now() - started,
      error: error instanceof Error ? error.message : 'Unknown error',
      metadata: opts.metadata,
    })
    return null
  }
}

export async function uploadGeneratedPng(
  path: string,
  pngBuffer: Buffer,
  upsert = false
): Promise<{ publicUrl: string } | { error: string }> {
  const admin = createAdminClient()

  const upload = () =>
    admin.storage.from(GENERATED_IMAGES_BUCKET).upload(path, pngBuffer, {
      contentType: 'image/png',
      upsert,
    })

  let { error } = await upload()
  if (error) {
    const msg = (error.message || '').toLowerCase()
    if (msg.includes('not found') || msg.includes('bucket')) {
      await admin.storage
        .createBucket(GENERATED_IMAGES_BUCKET, { public: true, fileSizeLimit: 15 * 1024 * 1024 })
        .catch(() => {})
      const retry = await upload()
      error = retry.error
    }
  }

  if (error) return { error: error.message }

  const {
    data: { publicUrl },
  } = admin.storage.from(GENERATED_IMAGES_BUCKET).getPublicUrl(path)
  return { publicUrl }
}

export async function downloadGeneratedPng(path: string): Promise<Buffer | null> {
  try {
    const admin = createAdminClient()
    const { data, error } = await admin.storage.from(GENERATED_IMAGES_BUCKET).download(path)
    if (error || !data) return null
    return Buffer.from(await data.arrayBuffer())
  } catch {
    return null
  }
}

export function publicUrlForGeneratedPath(path: string): string {
  const admin = createAdminClient()
  const {
    data: { publicUrl },
  } = admin.storage.from(GENERATED_IMAGES_BUCKET).getPublicUrl(path)
  return publicUrl
}
