-- table order_deliveries
-- One row per store that has handed over its own part of an order. A basket can span stores, and each store
-- delivers its own goods: without this, the first store to tap «تم التسليم» marked the whole order delivered
-- and credited cashback for another store's goods that were still on the way.
CREATE TABLE IF NOT EXISTS order_deliveries (
  order_id     INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  merchant_id  INTEGER NOT NULL,
  actor        TEXT,
  delivered_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (order_id, merchant_id)
);
