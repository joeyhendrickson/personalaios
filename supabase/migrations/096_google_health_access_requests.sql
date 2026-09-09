-- Track Google Health OAuth allowlist requests while the Google Cloud app is in Testing mode.

CREATE TABLE IF NOT EXISTS google_health_access_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  google_email TEXT NOT NULL,
  account_email TEXT,
  note TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'dismissed')),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_google_health_access_requests_status
  ON google_health_access_requests(status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_google_health_access_requests_user
  ON google_health_access_requests(user_id);

ALTER TABLE google_health_access_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view their own google health access requests"
  ON google_health_access_requests;
CREATE POLICY "Users can view their own google health access requests"
  ON google_health_access_requests FOR SELECT
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert their own google health access requests"
  ON google_health_access_requests;
CREATE POLICY "Users can insert their own google health access requests"
  ON google_health_access_requests FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION update_google_health_access_requests_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_google_health_access_requests_updated_at ON google_health_access_requests;
CREATE TRIGGER trg_google_health_access_requests_updated_at
  BEFORE UPDATE ON google_health_access_requests
  FOR EACH ROW
  EXECUTE FUNCTION update_google_health_access_requests_updated_at();
