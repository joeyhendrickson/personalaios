import type { SupabaseClient } from '@supabase/supabase-js'

async function nextTaskSort(supabase: SupabaseClient, userId: string): Promise<number> {
  const { data } = await supabase
    .from('tasks')
    .select('sort_order')
    .eq('user_id', userId)
    .order('sort_order', { ascending: false })
    .limit(1)
    .maybeSingle()
  return (data?.sort_order || 0) + 1
}

export async function createRecommitTask(
  supabase: SupabaseClient,
  userId: string,
  title: string
): Promise<string | null> {
  const trimmed = title.trim()
  if (!trimmed) return null

  const sort = await nextTaskSort(supabase, userId)
  const { data, error } = await supabase
    .from('tasks')
    .insert({
      user_id: userId,
      title: trimmed.slice(0, 255),
      description: 'Created from Demon Slayer — one controllable step back on track.',
      category: 'personal',
      points_value: 5,
      money_value: 0,
      sort_order: sort,
      status: 'pending',
    })
    .select('id')
    .single()

  if (error) throw error
  return data?.id as string
}
