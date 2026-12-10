-- Run ONLY against Cloudflare D1 leanislaw-orders-live (never staging).
-- One-time change required before any future paid order can be created.
-- Existing plans/orders remain intact. No marketing consent is assumed.
ALTER TABLE live_orders ADD COLUMN customer_email TEXT
  CHECK (customer_email IS NULL OR (length(customer_email) BETWEEN 5 AND 254));
CREATE INDEX IF NOT EXISTS idx_live_orders_customer_email
  ON live_orders(customer_email);
