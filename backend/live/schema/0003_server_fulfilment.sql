-- Run separately on the dedicated payments-test and production databases.
ALTER TABLE live_orders ADD COLUMN pending_plan_json TEXT;
ALTER TABLE live_orders ADD COLUMN payment_checked_at INTEGER;
ALTER TABLE live_orders ADD COLUMN email_generation INTEGER NOT NULL DEFAULT 0;
CREATE INDEX idx_live_orders_reconcile ON live_orders(payment_checked_at,created_at)
  WHERE paid_at IS NULL AND pending_plan_json IS NOT NULL;
