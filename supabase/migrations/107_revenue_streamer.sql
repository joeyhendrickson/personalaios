-- Revenue Streamer: stream-of-consciousness income mapping → roadmap → LifeStacks items

CREATE TABLE IF NOT EXISTS revenue_streamer_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'write'
    CHECK (status IN ('write', 'streams', 'goals', 'plan', 'complete')),
  stream_text TEXT NOT NULL DEFAULT '',
  goal_revenue_usd NUMERIC,
  goal_months INT CHECK (goal_months IS NULL OR (goal_months >= 1 AND goal_months <= 120)),
  recommended_stream_id UUID,
  roadmap JSONB,
  detailed_plan JSONB,
  plan_committed_at TIMESTAMPTZ,
  conclusion TEXT,
  value_summary JSONB,
  context_snapshot JSONB,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ,
  minutes_spent NUMERIC,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_revenue_streamer_sessions_user
  ON revenue_streamer_sessions(user_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS revenue_streamer_streams (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES revenue_streamer_sessions(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  kind TEXT NOT NULL DEFAULT 'service'
  CHECK (kind IN ('product', 'service', 'existing', 'branch')),
  source TEXT NOT NULL DEFAULT 'user'
  CHECK (source IN ('user', 'ai_branch')),
  parent_stream_id UUID REFERENCES revenue_streamer_streams(id) ON DELETE SET NULL,
  difficulty INT NOT NULL DEFAULT 5 CHECK (difficulty >= 1 AND difficulty <= 10),
  probability INT NOT NULL DEFAULT 5 CHECK (probability >= 1 AND probability <= 10),
  value_score INT NOT NULL DEFAULT 5 CHECK (value_score >= 1 AND value_score <= 10),
  estimated_months NUMERIC,
  estimated_monthly_revenue_usd NUMERIC,
  rationale TEXT NOT NULL DEFAULT '',
  action_plan JSONB,
  selected BOOLEAN NOT NULL DEFAULT true,
  included_in_plan BOOLEAN NOT NULL DEFAULT true,
  sort_order INT NOT NULL DEFAULT 0,
  gantt_start_week INT,
  gantt_duration_weeks INT,
  created_goal_id UUID,
  created_project_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_revenue_streamer_streams_session
  ON revenue_streamer_streams(session_id, sort_order);

ALTER TABLE revenue_streamer_sessions
  DROP CONSTRAINT IF EXISTS revenue_streamer_sessions_recommended_stream_fk;

ALTER TABLE revenue_streamer_sessions
  ADD CONSTRAINT revenue_streamer_sessions_recommended_stream_fk
  FOREIGN KEY (recommended_stream_id) REFERENCES revenue_streamer_streams(id) ON DELETE SET NULL;

ALTER TABLE revenue_streamer_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE revenue_streamer_streams ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their revenue streamer sessions"
  ON revenue_streamer_sessions FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert their revenue streamer sessions"
  ON revenue_streamer_sessions FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update their revenue streamer sessions"
  ON revenue_streamer_sessions FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users can delete their revenue streamer sessions"
  ON revenue_streamer_sessions FOR DELETE USING (auth.uid() = user_id);

CREATE POLICY "Users can view their revenue streamer streams"
  ON revenue_streamer_streams FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert their revenue streamer streams"
  ON revenue_streamer_streams FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update their revenue streamer streams"
  ON revenue_streamer_streams FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users can delete their revenue streamer streams"
  ON revenue_streamer_streams FOR DELETE USING (auth.uid() = user_id);

DROP TRIGGER IF EXISTS update_revenue_streamer_sessions_updated_at ON revenue_streamer_sessions;
CREATE TRIGGER update_revenue_streamer_sessions_updated_at
  BEFORE UPDATE ON revenue_streamer_sessions
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_revenue_streamer_streams_updated_at ON revenue_streamer_streams;
CREATE TRIGGER update_revenue_streamer_streams_updated_at
  BEFORE UPDATE ON revenue_streamer_streams
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();