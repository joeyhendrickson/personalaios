import type { SupabaseClient } from '@supabase/supabase-js'

export type UserVisionRow = {
  vision_statement: string | null
  goals_signature: string | null
  updated_at: string | null
  vision_image_url: string | null
  vision_image_source: string | null
  vision_image_prompt: string | null
}

const IMAGE_SELECT =
  'vision_statement, goals_signature, updated_at, vision_image_url, vision_image_source, vision_image_prompt'
const BASE_SELECT = 'vision_statement, goals_signature, updated_at'

export async function loadUserVisionRow(
  supabase: SupabaseClient,
  userId: string
): Promise<UserVisionRow | null> {
  const withImage = await supabase
    .from('user_vision')
    .select(IMAGE_SELECT)
    .eq('user_id', userId)
    .maybeSingle()

  if (!withImage.error) {
    const row = withImage.data as UserVisionRow | null
    return row
  }

  const fallback = await supabase
    .from('user_vision')
    .select(BASE_SELECT)
    .eq('user_id', userId)
    .maybeSingle()

  if (fallback.error || !fallback.data) return null
  const row = fallback.data as Pick<
    UserVisionRow,
    'vision_statement' | 'goals_signature' | 'updated_at'
  >
  return {
    vision_statement: row.vision_statement,
    goals_signature: row.goals_signature,
    updated_at: row.updated_at,
    vision_image_url: null,
    vision_image_source: null,
    vision_image_prompt: null,
  }
}
