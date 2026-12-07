-- 0001 - the schema as it stands in production, taken from the live database on 2026-12-07.
-- Rebuilding from zero with this file gives the same tables, indexes and view the Worker runs on.
-- It supersedes schema.sql, migrate_multi_store.sql, rebuild_orders.sql and migrate_idem.sql, which are
-- kept in legacy/ only as history.

-- table addresses
CREATE TABLE IF NOT EXISTS addresses (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id    TEXT NOT NULL REFERENCES users(id),
  line1      TEXT NOT NULL,
  area       TEXT,
  phone      TEXT,
  is_default INTEGER NOT NULL DEFAULT 0
);

-- table cart_items
CREATE TABLE IF NOT EXISTS cart_items (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  cart_id          TEXT NOT NULL REFERENCES carts(id) ON DELETE CASCADE,
  product_id       INTEGER NOT NULL REFERENCES products(id),
  variant_id       INTEGER REFERENCES product_variants(id),
  qty              INTEGER NOT NULL CHECK (qty > 0),
  unit_price_cents INTEGER NOT NULL,
  added_at         TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at       TEXT NOT NULL DEFAULT (datetime('now'))
);

-- table carts
CREATE TABLE IF NOT EXISTS carts (
  id          TEXT PRIMARY KEY,              -- uuid
  user_id     TEXT,                          -- null for a guest cart
  device_id   TEXT,
  merchant_id INTEGER NOT NULL REFERENCES merchants(id),
  status      TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','ordered','abandoned')),
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

-- table merchants
CREATE TABLE IF NOT EXISTS merchants (
  id            INTEGER PRIMARY KEY,
  name          TEXT NOT NULL,
  sector        TEXT NOT NULL,
  sector_ar     TEXT,
  cashback_bp   INTEGER NOT NULL DEFAULT 0,
  show_cashback INTEGER NOT NULL DEFAULT 0,
  open          INTEGER NOT NULL DEFAULT 1,
  emoji         TEXT,
  updated_at    TEXT NOT NULL DEFAULT (datetime('now'))
, pickup INTEGER NOT NULL DEFAULT 0);

-- table order_events
CREATE TABLE IF NOT EXISTS order_events (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id   INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  from_status TEXT,
  to_status  TEXT NOT NULL,
  actor      TEXT NOT NULL,                   -- customer | merchant | courier | admin | system
  note       TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- table order_items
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

-- table orders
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
, idem_key TEXT);

-- table product_variants
CREATE TABLE IF NOT EXISTS product_variants (
  id          INTEGER PRIMARY KEY,
  product_id  INTEGER NOT NULL REFERENCES products(id),
  size        TEXT,
  colour      TEXT,
  price_cents INTEGER NOT NULL,
  stock       INTEGER NOT NULL DEFAULT 0
);

-- table products
CREATE TABLE IF NOT EXISTS products (
  id           INTEGER PRIMARY KEY,
  merchant_id  INTEGER NOT NULL REFERENCES merchants(id),
  sku          TEXT,
  name_ar      TEXT NOT NULL,
  name_en      TEXT,
  category     TEXT,
  subcategory  TEXT,
  unit         TEXT,
  price_cents  INTEGER NOT NULL,
  image_url    TEXT,
  emoji        TEXT,
  in_stock     INTEGER NOT NULL DEFAULT 1,
  rx           INTEGER NOT NULL DEFAULT 0,
  price_on_request INTEGER NOT NULL DEFAULT 0,
  updated_at   TEXT NOT NULL DEFAULT (datetime('now'))
);

-- table users
CREATE TABLE IF NOT EXISTS users (
  id            TEXT PRIMARY KEY,
  phone         TEXT UNIQUE,
  name          TEXT,
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

-- table wallet_entries
CREATE TABLE IF NOT EXISTS wallet_entries (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id     TEXT NOT NULL,
  order_id    INTEGER REFERENCES orders(id),
  type        TEXT NOT NULL CHECK (type IN ('EARN','SPEND','REFUND','CLAWBACK','ADJUST')),
  amount_cents INTEGER NOT NULL,
  idem_key    TEXT NOT NULL UNIQUE,
  note        TEXT,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

-- index idx_addresses_user
CREATE INDEX IF NOT EXISTS idx_addresses_user ON addresses(user_id);

-- index idx_cart_items_cart
CREATE INDEX IF NOT EXISTS idx_cart_items_cart ON cart_items(cart_id);

-- index idx_cart_items_unique
CREATE UNIQUE INDEX IF NOT EXISTS idx_cart_items_unique
  ON cart_items(cart_id, product_id, IFNULL(variant_id, 0));

-- index idx_carts_device
CREATE INDEX IF NOT EXISTS idx_carts_device ON carts(device_id, status);

-- index idx_carts_one_open
CREATE UNIQUE INDEX IF NOT EXISTS idx_carts_one_open ON carts(user_id) WHERE status='open' AND user_id IS NOT NULL;

-- index idx_order_events_order
CREATE INDEX IF NOT EXISTS idx_order_events_order ON order_events(order_id, created_at);

-- index idx_order_items_order
CREATE INDEX IF NOT EXISTS idx_order_items_order ON order_items(order_id);

-- index idx_orders_idem
CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_idem ON orders(user_id, idem_key) WHERE idem_key IS NOT NULL;

-- index idx_orders_merchant
CREATE INDEX IF NOT EXISTS idx_orders_merchant ON orders(merchant_id, placed_at DESC);

-- index idx_orders_status
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status, placed_at);

-- index idx_orders_user
CREATE INDEX IF NOT EXISTS idx_orders_user ON orders(user_id, placed_at DESC);

-- index idx_products_merchant
CREATE INDEX IF NOT EXISTS idx_products_merchant ON products(merchant_id, category);

-- index idx_products_sku
CREATE INDEX IF NOT EXISTS idx_products_sku ON products(sku);

-- index idx_variants_product
CREATE INDEX IF NOT EXISTS idx_variants_product ON product_variants(product_id);

-- index idx_wallet_order
CREATE INDEX IF NOT EXISTS idx_wallet_order ON wallet_entries(order_id);

-- index idx_wallet_user
CREATE INDEX IF NOT EXISTS idx_wallet_user ON wallet_entries(user_id, created_at);

-- view wallet_balances
CREATE VIEW IF NOT EXISTS wallet_balances AS
  SELECT user_id, SUM(amount_cents) AS balance_cents, COUNT(*) AS entries
  FROM wallet_entries GROUP BY user_id;
