-- About Me attributes, Advisor confirmation ledger, and understanding meter.
-- Creates about_me_profiles if 099 was not applied yet (avoids 42P01).

CREATE OR REPLACE FUNCTION update_about_me_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TABLE IF NOT EXISTS about_me_profiles (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  personality_summary TEXT NOT NULL,
  traits JSONB NOT NULL DEFAULT '[]',
  zodiac_sign TEXT,
  zodiac_display TEXT,
  zodiac_source TEXT NOT NULL DEFAULT 'none',
  zodiac_notes TEXT,
  birthdate_iso DATE,
  evidence JSONB NOT NULL DEFAULT '{}',
  document_count INT NOT NULL DEFAULT 0,
  total_words INT NOT NULL DEFAULT 0,
  last_generated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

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

ALTER TABLE about_me_profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own about me profile" ON about_me_profiles;
CREATE POLICY "Users can view own about me profile"
  ON about_me_profiles FOR SELECT USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "Users can insert own about me profile" ON about_me_profiles;
CREATE POLICY "Users can insert own about me profile"
  ON about_me_profiles FOR INSERT WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "Users can update own about me profile" ON about_me_profiles;
CREATE POLICY "Users can update own about me profile"
  ON about_me_profiles FOR UPDATE USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "Users can delete own about me profile" ON about_me_profiles;
CREATE POLICY "Users can delete own about me profile"
  ON about_me_profiles FOR DELETE USING (auth.uid() = user_id);

DROP TRIGGER IF EXISTS trg_about_me_profiles_updated_at ON about_me_profiles;
CREATE TRIGGER trg_about_me_profiles_updated_at
  BEFORE UPDATE ON about_me_profiles
  FOR EACH ROW EXECUTE FUNCTION update_about_me_updated_at();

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

DROP POLICY IF EXISTS "Users can view own about me confirmations" ON about_me_confirmations;
CREATE POLICY "Users can view own about me confirmations"
  ON about_me_confirmations FOR SELECT USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "Users can insert own about me confirmations" ON about_me_confirmations;
CREATE POLICY "Users can insert own about me confirmations"
  ON about_me_confirmations FOR INSERT WITH CHECK (auth.uid() = user_id);

COMMENT ON TABLE about_me_profiles IS 'Cached personality and zodiac summary generated from the user''s About Me documents';
COMMENT ON TABLE about_me_confirmations IS 'Advisor turns that aligned with the user About Me personality and attributes';
