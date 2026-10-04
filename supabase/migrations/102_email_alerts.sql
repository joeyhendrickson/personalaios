-- Email Alerts: daily LifeStacks digests and accountability partner copies

CREATE TABLE IF NOT EXISTS email_alert_settings (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  enabled BOOLEAN NOT NULL DEFAULT false,
  destination_email TEXT,
  morning_enabled BOOLEAN NOT NULL DEFAULT true,
  morning_hour INT NOT NULL DEFAULT 7 CHECK (morning_hour >= 0 AND morning_hour <= 23),
  evening_enabled BOOLEAN NOT NULL DEFAULT true,
  evening_hour INT NOT NULL DEFAULT 20 CHECK (evening_hour >= 0 AND evening_hour <= 23),
  night_enabled BOOLEAN NOT NULL DEFAULT true,
  night_hour INT NOT NULL DEFAULT 21 CHECK (night_hour >= 0 AND night_hour <= 23),
  spark_enabled BOOLEAN NOT NULL DEFAULT true,
  spark_hour INT NOT NULL DEFAULT 11 CHECK (spark_hour >= 0 AND spark_hour <= 23),
  challenge_enabled BOOLEAN NOT NULL DEFAULT true,
  challenge_hour INT NOT NULL DEFAULT 15 CHECK (challenge_hour >= 0 AND challenge_hour <= 23),
  partners_consented BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS email_alert_partners (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  label TEXT,
  unsubscribe_token UUID NOT NULL DEFAULT gen_random_uuid(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, email)
);

CREATE INDEX IF NOT EXISTS idx_email_alert_partners_user
  ON email_alert_partners(user_id);

CREATE UNIQUE INDEX IF NOT EXISTS idx_email_alert_partners_unsub
  ON email_alert_partners(unsubscribe_token);

CREATE TABLE IF NOT EXISTS email_alert_sends (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  local_date DATE NOT NULL,
  subject TEXT,
  recipients TEXT[] NOT NULL DEFAULT '{}',
  hero_image_url TEXT,
  resend_id TEXT,
  preview BOOLEAN NOT NULL DEFAULT false,
  payload JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_email_alert_sends_user_date
  ON email_alert_sends(user_id, local_date DESC, created_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS idx_email_alert_sends_once_per_kind_day
  ON email_alert_sends(user_id, kind, local_date)
  WHERE preview = false;

ALTER TABLE email_alert_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE email_alert_partners ENABLE ROW LEVEL SECURITY;
ALTER TABLE email_alert_sends ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their email alert settings"
  ON email_alert_settings FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert their email alert settings"
  ON email_alert_settings FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update their email alert settings"
  ON email_alert_settings FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users can delete their email alert settings"
  ON email_alert_settings FOR DELETE USING (auth.uid() = user_id);

CREATE POLICY "Users can view their email alert partners"
  ON email_alert_partners FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert their email alert partners"
  ON email_alert_partners FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update their email alert partners"
  ON email_alert_partners FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users can delete their email alert partners"
  ON email_alert_partners FOR DELETE USING (auth.uid() = user_id);

CREATE POLICY "Users can view their email alert sends"
  ON email_alert_sends FOR SELECT USING (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION update_email_alert_settings_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_email_alert_settings_updated_at ON email_alert_settings;
CREATE TRIGGER trg_email_alert_settings_updated_at
  BEFORE UPDATE ON email_alert_settings
  FOR EACH ROW
  EXECUTE FUNCTION update_email_alert_settings_updated_at();
