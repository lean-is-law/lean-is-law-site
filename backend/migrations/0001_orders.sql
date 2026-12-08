-- Lean is Law staging schema. No customer accounts or real money are connected.
-- Each Razorpay order has at most one finalized plan.
CREATE TABLE IF NOT EXISTS paid_orders (
  order_id TEXT PRIMARY KEY,
  receipt TEXT NOT NULL UNIQUE,
  amount_paise INTEGER NOT NULL CHECK(amount_paise = 9900),
  currency TEXT NOT NULL CHECK(currency = 'INR'),
  profile_digest TEXT NOT NULL,
  payment_id TEXT UNIQUE,
  paid_at INTEGER,
  token_hash TEXT UNIQUE,
  revoked_at INTEGER,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS final_plans (
  order_id TEXT PRIMARY KEY REFERENCES paid_orders(order_id),
  model_json TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_orders_created_at ON paid_orders(created_at);
CREATE INDEX IF NOT EXISTS idx_plans_created_at ON final_plans(created_at);
