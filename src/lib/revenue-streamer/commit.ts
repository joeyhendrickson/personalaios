import type { SupabaseClient } from '@supabase/supabase-js'
import { mapSession, mapStream, throwRsWriteError } from './persist'
import type { RsSession } from './types'

export async function commitRevenuePlanToDashboard(
  supabase: SupabaseClient,
  session: RsSession,
  createRevenueGoal: boolean
) {
  const { data, error } = await supabase.rpc('commit_revenue_streamer_exercise', {
    p_session_id: session.id,
    p_revision: session.revision,
    p_create_goal: createRevenueGoal,
  })
  if (error) throwRsWriteError(error)
  return { ...data, session: mapSession(data.session), streams: data.streams.map(mapStream) }
}
