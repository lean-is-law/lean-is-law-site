-- PRODUCTION-ONLY D1 database. NEVER apply this to leanislaw-orders-test.
-- Each paid order may produce exactly one immutable final plan.
PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS live_orders (
  order_id TEXT PRIMARY KEY,
  receipt TEXT NOT NULL UNIQUE,
  amount_paise INTEGER NOT NULL CHECK (amount_paise=9900),
  currency TEXT NOT NULL CHECK (currency='INR'),
  profile_digest TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  payment_id TEXT UNIQUE,
  paid_at INTEGER,
  token_hash TEXT UNIQUE,
  revoked_at INTEGER
);
CREATE TABLE IF NOT EXISTS live_plans (
  order_id TEXT PRIMARY KEY REFERENCES live_orders(order_id),
  plan_json TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
-- Records confirmed refunds/disputes, including those that arrive before
-- checkout verification associates a payment ID with an order.
CREATE TABLE IF NOT EXISTS blocked_payments (
  payment_id TEXT PRIMARY KEY,
  reason TEXT NOT NULL CHECK(reason IN ('refund','dispute')),
  created_at INTEGER NOT NULL
);
-- Unique Razorpay event_id enforces webhook replay idempotency.
-- processed_at remains NULL if processing failed; Razorpay can retry.
-- One-hour per-IP hashed order-attempt limits, without storing IP addresses.
CREATE TABLE IF NOT EXISTS checkout_limits (
  bucket_key TEXT PRIMARY KEY,
  attempts INTEGER NOT NULL DEFAULT 0,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_checkout_limits_expires ON checkout_limits(expires_at);

CREATE TABLE IF NOT EXISTS razorpay_webhook_events (
  event_id TEXT PRIMARY KEY,
  event_kind TEXT NOT NULL,
  received_at INTEGER NOT NULL,
  processed_at INTEGER
);
CREATE INDEX IF NOT EXISTS idx_live_orders_token_hash ON live_orders(token_hash);
CREATE INDEX IF NOT EXISTS idx_live_orders_created ON live_orders(created_at);
