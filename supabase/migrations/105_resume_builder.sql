-- Resume Builder: source resume library + tailored generations per job description

CREATE TABLE IF NOT EXISTS resume_builder_sources (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL DEFAULT '',
  file_name TEXT NOT NULL DEFAULT '',
  content_text TEXT NOT NULL DEFAULT '',
  word_count INT NOT NULL DEFAULT 0,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_resume_builder_sources_user
  ON resume_builder_sources(user_id, sort_order, created_at DESC);

CREATE TABLE IF NOT EXISTS resume_builder_generations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  target_role TEXT NOT NULL DEFAULT '',
  company_name TEXT NOT NULL DEFAULT '',
  job_description TEXT NOT NULL DEFAULT '',
  resume_document JSONB NOT NULL DEFAULT '{}'::jsonb,
  strategy JSONB NOT NULL DEFAULT '{}'::jsonb,
  source_ids UUID[] NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_resume_builder_generations_user
  ON resume_builder_generations(user_id, created_at DESC);

ALTER TABLE resume_builder_sources ENABLE ROW LEVEL SECURITY;
ALTER TABLE resume_builder_generations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their resume builder sources"
  ON resume_builder_sources FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert their resume builder sources"
  ON resume_builder_sources FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update their resume builder sources"
  ON resume_builder_sources FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users can delete their resume builder sources"
  ON resume_builder_sources FOR DELETE USING (auth.uid() = user_id);

CREATE POLICY "Users can view their resume builder generations"
  ON resume_builder_generations FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert their resume builder generations"
  ON resume_builder_generations FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update their resume builder generations"
  ON resume_builder_generations FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users can delete their resume builder generations"
  ON resume_builder_generations FOR DELETE USING (auth.uid() = user_id);

DROP TRIGGER IF EXISTS update_resume_builder_sources_updated_at ON resume_builder_sources;
CREATE TRIGGER update_resume_builder_sources_updated_at
  BEFORE UPDATE ON resume_builder_sources
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_resume_builder_generations_updated_at ON resume_builder_generations;
CREATE TRIGGER update_resume_builder_generations_updated_at
  BEFORE UPDATE ON resume_builder_generations
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

COMMENT ON TABLE resume_builder_sources IS 'User resume copies (up to 10) for Resume Builder tailoring';
COMMENT ON TABLE resume_builder_generations IS 'AI-tailored resumes aligned to a pasted job description';
