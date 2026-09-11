-- Persisted About Me personality / zodiac summary so it survives leaving the site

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

COMMENT ON TABLE about_me_profiles IS 'Cached personality and zodiac summary generated from the user''s About Me documents';
