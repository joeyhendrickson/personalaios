-- AI usage cost payments via PayPal (plan_type = 'ai_cost' on payments table)

CREATE INDEX IF NOT EXISTS idx_payments_user_ai_cost
  ON payments (user_id, created_at DESC)
  WHERE plan_type = 'ai_cost';

COMMENT ON COLUMN payments.plan_type IS
  'Subscription or payment type: basic, premium, workshop, coach_setup, ai_cost, etc.';
