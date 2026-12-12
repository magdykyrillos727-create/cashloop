-- An order the assistant has read back and the customer has not confirmed yet.
--
-- The row is the promise the screen makes: these lines, these prices, this total. A spoken "yes" only ever gets
-- this far - it writes a prepared intent and a token, and nothing is ordered. The confirm route re-prices the
-- lines from products and compares them to this snapshot, so a shelf that moved between the read-back and the tap
-- stops the order instead of charging a price nobody agreed to. The intent id is the idempotency key of the
-- placement, so a double tap is one order, and the row keeps what was placed for the log.
CREATE TABLE IF NOT EXISTS order_intents (
  id             TEXT PRIMARY KEY,             -- the token the screen's confirm control sends
  user_id        TEXT NOT NULL,
  items_json     TEXT NOT NULL,                -- [{product_id, qty, unit_price_cents, name}]
  subtotal_cents INTEGER NOT NULL,
  delivery_cents INTEGER NOT NULL,
  total_cents    INTEGER NOT NULL,
  status         TEXT NOT NULL DEFAULT 'prepared'
                 CHECK (status IN ('prepared','placed','cancelled','expired')),
  order_id       INTEGER,
  created_at     TEXT NOT NULL DEFAULT (datetime('now')),
  expires_at     TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_order_intents_user ON order_intents(user_id, status);
