-- About Me attributes, Advisor confirmation ledger, and understanding meter

ALTER TABLE about_me_profiles
  ADD COLUMN IF NOT EXISTS attributes JSONB NOT NULL DEFAULT '[]',
  ADD COLUMN IF NOT EXISTS personality_confidence NUMERIC,
  ADD COLUMN IF NOT EXISTS confirmed_interaction_count INT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS myers_briggs TEXT,
  ADD COLUMN IF NOT EXISTS myers_briggs_rationale TEXT,
  ADD COLUMN IF NOT EXISTS recommendations JSONB,
  ADD COLUMN IF NOT EXISTS understanding_score NUMERIC NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS understanding_level TEXT NOT NULL DEFAULT 'building',
  ADD COLUMN IF NOT EXISTS understanding_breakdown JSONB NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS last_advisor_confirmed_at TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS about_me_confirmations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  aligned BOOLEAN NOT NULL DEFAULT false,
  alignment_confidence NUMERIC NOT NULL DEFAULT 0,
  matched_attributes TEXT[] NOT NULL DEFAULT '{}',
  user_excerpt TEXT,
  assistant_excerpt TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_about_me_confirmations_user_created
  ON about_me_confirmations(user_id, created_at DESC);

ALTER TABLE about_me_confirmations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own about me confirmations"
  ON about_me_confirmations FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own about me confirmations"
  ON about_me_confirmations FOR INSERT WITH CHECK (auth.uid() = user_id);

COMMENT ON TABLE about_me_confirmations IS 'Advisor turns that aligned with the user About Me personality and attributes';
