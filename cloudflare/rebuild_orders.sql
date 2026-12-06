-- orders rebuilt: merchant_id becomes NULL for a basket that spans stores.
-- No real orders exist yet; only test rows, which are cleared here.
DELETE FROM order_events;
DELETE FROM order_items;
DELETE FROM wallet_entries;
DELETE FROM orders;
DROP TABLE IF EXISTS order_events;
DROP TABLE IF EXISTS order_items;
DROP TABLE IF EXISTS orders;
CREATE TABLE IF NOT EXISTS orders (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  public_id        TEXT NOT NULL UNIQUE,      -- what the customer sees
  user_id          TEXT NOT NULL,
  merchant_id      INTEGER REFERENCES merchants(id),            -- NULL when the basket spans stores
  merchant_count   INTEGER NOT NULL DEFAULT 1,                  -- one order, one delivery fee, many stores
  address_text     TEXT,
  subtotal_cents   INTEGER NOT NULL,
  delivery_fee_cents INTEGER NOT NULL DEFAULT 0,
  cashback_cents   INTEGER NOT NULL DEFAULT 0,
  total_cents      INTEGER NOT NULL,
  status           TEXT NOT NULL DEFAULT 'placed'
                   CHECK (status IN ('placed','confirmed','packed','out_for_delivery','delivered','cancelled','returned')),
  placed_at        TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at       TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS order_items (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id        INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  merchant_id     INTEGER NOT NULL DEFAULT 0,  -- which store this line comes from
  product_id      INTEGER NOT NULL,
  variant_id      INTEGER,
  name_snapshot   TEXT NOT NULL,              -- name and price at the moment of order
  unit_price_cents INTEGER NOT NULL,
  qty             INTEGER NOT NULL CHECK (qty > 0),
  line_total_cents INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS order_events (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id   INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  from_status TEXT,
  to_status  TEXT NOT NULL,
  actor      TEXT NOT NULL,                   -- customer | merchant | courier | admin | system
  note       TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_orders_user ON orders(user_id, placed_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_merchant ON orders(merchant_id, placed_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status, placed_at);
CREATE INDEX IF NOT EXISTS idx_order_items_order ON order_items(order_id);
CREATE INDEX IF NOT EXISTS idx_order_events_order ON order_events(order_id, created_at);
