-- Only for manual installations where all three email columns already exist.
-- Keep outside schema/ so fresh databases still use the standard migrations.
CREATE INDEX IF NOT EXISTS idx_live_orders_email_pending
  ON live_orders(email_sent_at,email_attempted_at);
CREATE INDEX IF NOT EXISTS idx_live_orders_customer_email
  ON live_orders(customer_email);
