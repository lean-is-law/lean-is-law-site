-- UTC epoch milliseconds. Only a live hold or confirmed booking occupies an hour.
CREATE TABLE IF NOT EXISTS coaching_bookings (
  receipt TEXT PRIMARY KEY, order_id TEXT UNIQUE, payment_id TEXT UNIQUE,
  slot INTEGER NOT NULL, created INTEGER NOT NULL, expires INTEGER NOT NULL,
  state TEXT NOT NULL CHECK(state IN ('hold','expired','confirmed','review','cancelled')),
  email TEXT, answers TEXT, checked INTEGER, notified TEXT, attempt INTEGER
);
CREATE UNIQUE INDEX IF NOT EXISTS coaching_unique_slot ON coaching_bookings(slot)
 WHERE state IN ('hold','confirmed');
CREATE INDEX IF NOT EXISTS coaching_due ON coaching_bookings(state,created);
CREATE TABLE IF NOT EXISTS coaching_blackouts(slot INTEGER PRIMARY KEY);
