-- Fears to Action Method: inventory → worst/best → controllable actions → prioritize → LifeStacks items

CREATE TABLE IF NOT EXISTS fears_to_action_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'inventory'
    CHECK (status IN ('inventory', 'worst', 'best', 'actions', 'prioritize', 'convert', 'complete')),
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ,
  minutes_spent NUMERIC,
  conclusion TEXT,
  value_summary JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_fears_to_action_sessions_user
  ON fears_to_action_sessions(user_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS fears_to_action_fears (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES fears_to_action_sessions(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  severity INT NOT NULL DEFAULT 5 CHECK (severity >= 1 AND severity <= 10),
  worst_case TEXT NOT NULL DEFAULT '',
  best_case TEXT NOT NULL DEFAULT '',
  existing_coping TEXT NOT NULL DEFAULT '',
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_fears_to_action_fears_session
  ON fears_to_action_fears(session_id, sort_order);

CREATE TABLE IF NOT EXISTS fears_to_action_actions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  fear_id UUID NOT NULL REFERENCES fears_to_action_fears(id) ON DELETE CASCADE,
  session_id UUID NOT NULL REFERENCES fears_to_action_sessions(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  kind TEXT NOT NULL DEFAULT 'task'
    CHECK (kind IN ('task', 'project', 'fire', 'skip')),
  negative_impact INT NOT NULL DEFAULT 5 CHECK (negative_impact >= 1 AND negative_impact <= 10),
  positive_impact INT NOT NULL DEFAULT 5 CHECK (positive_impact >= 1 AND positive_impact <= 10),
  priority_score NUMERIC NOT NULL DEFAULT 0,
  sort_order INT NOT NULL DEFAULT 0,
  aligned_goal_id UUID,
  aligned_goal_title TEXT,
  alignment_type TEXT NOT NULL DEFAULT 'unrelated'
    CHECK (alignment_type IN ('aligns', 'gap', 'unrelated')),
  alignment_note TEXT NOT NULL DEFAULT '',
  existing_project_id UUID,
  existing_project_title TEXT,
  suggested_project_title TEXT,
  accepted BOOLEAN NOT NULL DEFAULT false,
  created_task_id UUID,
  created_project_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_fears_to_action_actions_session
  ON fears_to_action_actions(session_id, sort_order);

ALTER TABLE fears_to_action_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE fears_to_action_fears ENABLE ROW LEVEL SECURITY;
ALTER TABLE fears_to_action_actions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their fears-to-action sessions"
  ON fears_to_action_sessions FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert their fears-to-action sessions"
  ON fears_to_action_sessions FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update their fears-to-action sessions"
  ON fears_to_action_sessions FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users can delete their fears-to-action sessions"
  ON fears_to_action_sessions FOR DELETE USING (auth.uid() = user_id);

CREATE POLICY "Users can view their fears-to-action fears"
  ON fears_to_action_fears FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert their fears-to-action fears"
  ON fears_to_action_fears FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update their fears-to-action fears"
  ON fears_to_action_fears FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users can delete their fears-to-action fears"
  ON fears_to_action_fears FOR DELETE USING (auth.uid() = user_id);

CREATE POLICY "Users can view their fears-to-action actions"
  ON fears_to_action_actions FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert their fears-to-action actions"
  ON fears_to_action_actions FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update their fears-to-action actions"
  ON fears_to_action_actions FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users can delete their fears-to-action actions"
  ON fears_to_action_actions FOR DELETE USING (auth.uid() = user_id);

DROP TRIGGER IF EXISTS update_fears_to_action_sessions_updated_at ON fears_to_action_sessions;
CREATE TRIGGER update_fears_to_action_sessions_updated_at
  BEFORE UPDATE ON fears_to_action_sessions
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_fears_to_action_fears_updated_at ON fears_to_action_fears;
CREATE TRIGGER update_fears_to_action_fears_updated_at
  BEFORE UPDATE ON fears_to_action_fears
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_fears_to_action_actions_updated_at ON fears_to_action_actions;
CREATE TRIGGER update_fears_to_action_actions_updated_at
  BEFORE UPDATE ON fears_to_action_actions
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
