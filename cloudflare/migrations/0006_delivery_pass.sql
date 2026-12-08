-- The delivery pass: 30 EGP for 15 deliveries, paid by transfer to the platform and switched on by the
-- admin when the money arrives. A pass is a count of deliveries, not money: it is not a wallet balance,
-- it cannot buy goods, and it is spent one delivery per order. When a pass pays, the order carries no
-- 20 EGP delivery line, and the customer sees how many deliveries are left.
CREATE TABLE IF NOT EXISTS delivery_passes (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id          TEXT NOT NULL,
  deliveries_total INTEGER NOT NULL,
  deliveries_left  INTEGER NOT NULL,
  price_cents      INTEGER NOT NULL,
  paid_via         TEXT NOT NULL DEFAULT 'transfer',
  activated_by     TEXT,
  activated_at     TEXT NOT NULL DEFAULT (datetime('now')),
  note             TEXT
);
CREATE INDEX IF NOT EXISTS idx_delivery_passes_user ON delivery_passes(user_id, deliveries_left);
-- Which pass paid for this delivery, so a pass delivery is visible on the order itself.
ALTER TABLE orders ADD COLUMN pass_id INTEGER;
