-- Budget Master Tax Advisor: profile, activities, category rules, planned expenses

CREATE TABLE IF NOT EXISTS budget_tax_profiles (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  tax_year INT NOT NULL DEFAULT 2026,
  filing_status TEXT NOT NULL DEFAULT 'single'
    CHECK (filing_status IN ('single', 'mfj', 'mfs', 'hoh', 'qss')),
  state TEXT NOT NULL DEFAULT '',
  dependents INT NOT NULL DEFAULT 0 CHECK (dependents >= 0),
  filing_types TEXT[] NOT NULL DEFAULT ARRAY['schedule_c', 'schedule_e', 'self_employment']::TEXT[],
  include_qbi BOOLEAN NOT NULL DEFAULT true,
  w2_income_ytd NUMERIC NOT NULL DEFAULT 0,
  federal_withheld_ytd NUMERIC NOT NULL DEFAULT 0,
  state_withheld_ytd NUMERIC NOT NULL DEFAULT 0,
  federal_estimated_paid NUMERIC NOT NULL DEFAULT 0,
  state_estimated_paid NUMERIC NOT NULL DEFAULT 0,
  notes TEXT,
  last_report JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS budget_tax_activities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('schedule_c', 'schedule_e', 'personal', 'w2', 'other')),
  keywords TEXT[] NOT NULL DEFAULT '{}',
  notes TEXT,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_budget_tax_activities_user
  ON budget_tax_activities(user_id, sort_order, created_at);

CREATE TABLE IF NOT EXISTS budget_tax_category_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  keyword TEXT NOT NULL,
  bucket TEXT NOT NULL CHECK (bucket IN (
    'schedule_c_income',
    'schedule_c_expense',
    'rental_income',
    'rental_expense',
    'personal_income',
    'personal_expense',
    'tax_payment_federal',
    'tax_payment_state',
    'tax_payment_other',
    'transfer_ignore'
  )),
  activity_id UUID REFERENCES budget_tax_activities(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_budget_tax_category_rules_user
  ON budget_tax_category_rules(user_id);

CREATE TABLE IF NOT EXISTS budget_tax_planned_expenses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  activity_id UUID REFERENCES budget_tax_activities(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  amount NUMERIC NOT NULL DEFAULT 0,
  expected_date DATE,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_budget_tax_planned_expenses_user
  ON budget_tax_planned_expenses(user_id, created_at DESC);

ALTER TABLE budget_tax_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE budget_tax_activities ENABLE ROW LEVEL SECURITY;
ALTER TABLE budget_tax_category_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE budget_tax_planned_expenses ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their tax profiles"
  ON budget_tax_profiles FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert their tax profiles"
  ON budget_tax_profiles FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update their tax profiles"
  ON budget_tax_profiles FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users can delete their tax profiles"
  ON budget_tax_profiles FOR DELETE USING (auth.uid() = user_id);

CREATE POLICY "Users can view their tax activities"
  ON budget_tax_activities FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert their tax activities"
  ON budget_tax_activities FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update their tax activities"
  ON budget_tax_activities FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users can delete their tax activities"
  ON budget_tax_activities FOR DELETE USING (auth.uid() = user_id);

CREATE POLICY "Users can view their tax category rules"
  ON budget_tax_category_rules FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert their tax category rules"
  ON budget_tax_category_rules FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update their tax category rules"
  ON budget_tax_category_rules FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users can delete their tax category rules"
  ON budget_tax_category_rules FOR DELETE USING (auth.uid() = user_id);

CREATE POLICY "Users can view their tax planned expenses"
  ON budget_tax_planned_expenses FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert their tax planned expenses"
  ON budget_tax_planned_expenses FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update their tax planned expenses"
  ON budget_tax_planned_expenses FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users can delete their tax planned expenses"
  ON budget_tax_planned_expenses FOR DELETE USING (auth.uid() = user_id);
