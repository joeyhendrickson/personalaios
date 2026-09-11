-- About Me: personal life corpus the Advisor can RAG for holistic personality context

CREATE TABLE IF NOT EXISTS about_me_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,

  source_type TEXT NOT NULL CHECK (
    source_type IN ('facebook', 'blog', 'writing', 'resume', 'website', 'document', 'other')
  ),
  title TEXT,
  file_name TEXT NOT NULL,
  content_text TEXT NOT NULL,
  word_count INT NOT NULL DEFAULT 0,
  metadata JSONB NOT NULL DEFAULT '{}',

  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS about_me_vector_ledger (
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  chunk_id TEXT NOT NULL,
  content_hash TEXT NOT NULL,
  pinecone_id TEXT NOT NULL,
  document_id UUID REFERENCES about_me_documents(id) ON DELETE CASCADE,

  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  PRIMARY KEY (user_id, chunk_id)
);

CREATE INDEX IF NOT EXISTS idx_about_me_documents_user_created
  ON about_me_documents(user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_about_me_documents_user_source
  ON about_me_documents(user_id, source_type);

CREATE INDEX IF NOT EXISTS idx_about_me_vector_ledger_user
  ON about_me_vector_ledger(user_id);

ALTER TABLE about_me_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE about_me_vector_ledger ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own about me documents" ON about_me_documents;
CREATE POLICY "Users can view own about me documents"
  ON about_me_documents FOR SELECT USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "Users can insert own about me documents" ON about_me_documents;
CREATE POLICY "Users can insert own about me documents"
  ON about_me_documents FOR INSERT WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "Users can update own about me documents" ON about_me_documents;
CREATE POLICY "Users can update own about me documents"
  ON about_me_documents FOR UPDATE USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "Users can delete own about me documents" ON about_me_documents;
CREATE POLICY "Users can delete own about me documents"
  ON about_me_documents FOR DELETE USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can view own about me vector ledger" ON about_me_vector_ledger;
CREATE POLICY "Users can view own about me vector ledger"
  ON about_me_vector_ledger FOR SELECT USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "Users can insert own about me vector ledger" ON about_me_vector_ledger;
CREATE POLICY "Users can insert own about me vector ledger"
  ON about_me_vector_ledger FOR INSERT WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "Users can update own about me vector ledger" ON about_me_vector_ledger;
CREATE POLICY "Users can update own about me vector ledger"
  ON about_me_vector_ledger FOR UPDATE USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "Users can delete own about me vector ledger" ON about_me_vector_ledger;
CREATE POLICY "Users can delete own about me vector ledger"
  ON about_me_vector_ledger FOR DELETE USING (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION update_about_me_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_about_me_documents_updated_at ON about_me_documents;
CREATE TRIGGER trg_about_me_documents_updated_at
  BEFORE UPDATE ON about_me_documents
  FOR EACH ROW EXECUTE FUNCTION update_about_me_updated_at();

DROP TRIGGER IF EXISTS trg_about_me_vector_ledger_updated_at ON about_me_vector_ledger;
CREATE TRIGGER trg_about_me_vector_ledger_updated_at
  BEFORE UPDATE ON about_me_vector_ledger
  FOR EACH ROW EXECUTE FUNCTION update_about_me_updated_at();

COMMENT ON TABLE about_me_documents IS 'User-uploaded life documents (writings, blogs, resumes, Facebook exports) for Advisor personality RAG';
COMMENT ON TABLE about_me_vector_ledger IS 'Pinecone chunk ledger for about-me corpus (module_id isolated)';
