-- Demon Slayer: Values Re-Anchor & Trigger Map for returning after absence / self-sabotage

CREATE TABLE IF NOT EXISTS demon_slayer_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'welcome'
    CHECK (status IN (
      'welcome',
      'gap_map',
      'trigger_chain',
      'sabotage_decode',
      'vision_recall',
      'loop_router',
      'recommit',
      'complete'
    )),
  days_inactive_at_start INT,
  context_snapshot JSONB NOT NULL DEFAULT '{}',
  phase_data JSONB NOT NULL DEFAULT '{}',
  recommendations JSONB NOT NULL DEFAULT '[]',
  conclusion TEXT,
  value_summary JSONB,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ,
  minutes_spent NUMERIC,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_demon_slayer_sessions_user
  ON demon_slayer_sessions(user_id, updated_at DESC);

ALTER TABLE demon_slayer_sessions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their demon slayer sessions"
  ON demon_slayer_sessions FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert their demon slayer sessions"
  ON demon_slayer_sessions FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update their demon slayer sessions"
  ON demon_slayer_sessions FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users can delete their demon slayer sessions"
  ON demon_slayer_sessions FOR DELETE USING (auth.uid() = user_id);

DROP TRIGGER IF EXISTS update_demon_slayer_sessions_updated_at ON demon_slayer_sessions;
CREATE TRIGGER update_demon_slayer_sessions_updated_at
  BEFORE UPDATE ON demon_slayer_sessions
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();