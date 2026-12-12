-- Budget Master: daily net worth snapshots (recorded on sync / manual edits)

CREATE TABLE IF NOT EXISTS budget_net_worth_snapshots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  snapshot_date DATE NOT NULL,
  net_worth NUMERIC NOT NULL,
  source TEXT NOT NULL DEFAULT 'auto',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, snapshot_date)
);

CREATE INDEX IF NOT EXISTS idx_budget_net_worth_snapshots_user_date
  ON budget_net_worth_snapshots(user_id, snapshot_date DESC);

ALTER TABLE budget_net_worth_snapshots ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own net worth snapshots" ON budget_net_worth_snapshots;
CREATE POLICY "Users can view own net worth snapshots"
  ON budget_net_worth_snapshots FOR SELECT
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert own net worth snapshots" ON budget_net_worth_snapshots;
CREATE POLICY "Users can insert own net worth snapshots"
  ON budget_net_worth_snapshots FOR INSERT
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update own net worth snapshots" ON budget_net_worth_snapshots;
CREATE POLICY "Users can update own net worth snapshots"
  ON budget_net_worth_snapshots FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete own net worth snapshots" ON budget_net_worth_snapshots;
CREATE POLICY "Users can delete own net worth snapshots"
  ON budget_net_worth_snapshots FOR DELETE
  USING (auth.uid() = user_id);