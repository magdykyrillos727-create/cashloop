-- Cashloop on Cloudflare D1 — schema
-- Sizing target: 50,000 products, 1,000 orders/day.
-- Rule that shapes this file: there is no wallet balance column anywhere.
-- A balance is SUM(amount_cents) over wallet_entries, and only the settlement
-- functions in src/wallet.js write that table.

PRAGMA foreign_keys = ON;

-- ---------------------------------------------------------------- catalogue
CREATE TABLE IF NOT EXISTS merchants (
  id            INTEGER PRIMARY KEY,
  name          TEXT NOT NULL,
  sector        TEXT NOT NULL,
  sector_ar     TEXT,
  cashback_bp   INTEGER NOT NULL DEFAULT 0,
  show_cashback INTEGER NOT NULL DEFAULT 0,
  open          INTEGER NOT NULL DEFAULT 1,
  pickup        INTEGER NOT NULL DEFAULT 0,   -- collection-only shop: no delivery line
  emoji         TEXT,
  updated_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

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
CREATE INDEX IF NOT EXISTS idx_products_merchant ON products(merchant_id, category);
CREATE INDEX IF NOT EXISTS idx_products_sku ON products(sku);

CREATE TABLE IF NOT EXISTS product_variants (
  id          INTEGER PRIMARY KEY,
  product_id  INTEGER NOT NULL REFERENCES products(id),
  size        TEXT,
  colour      TEXT,
  price_cents INTEGER NOT NULL,
  stock       INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_variants_product ON product_variants(product_id);

-- --------------------------------------------------------------------- cart
-- One open cart per (user, merchant). A guest gets a cart keyed by device id,
-- and it is adopted by the user row when they sign in.
CREATE TABLE IF NOT EXISTS carts (
  id          TEXT PRIMARY KEY,              -- uuid
  user_id     TEXT,                          -- null for a guest cart
  device_id   TEXT,
  merchant_id INTEGER NOT NULL REFERENCES merchants(id),
  status      TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','ordered','abandoned')),
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_carts_one_open
  ON carts(user_id, merchant_id) WHERE status = 'open' AND user_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_carts_device ON carts(device_id, status);

-- qty is the only mutable column a cart route may touch. unit_price_cents is a
-- snapshot taken when the item was added, so a price change never silently
-- rewrites a basket the customer is looking at; the order path re-prices and
-- reports the difference before it commits.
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
CREATE UNIQUE INDEX IF NOT EXISTS idx_cart_items_unique
  ON cart_items(cart_id, product_id, IFNULL(variant_id, 0));
CREATE INDEX IF NOT EXISTS idx_cart_items_cart ON cart_items(cart_id);

-- -------------------------------------------------------------------- orders
CREATE TABLE IF NOT EXISTS orders (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  public_id        TEXT NOT NULL UNIQUE,      -- what the customer sees
  idem_key         TEXT,                      -- one order per tap, even if the tap arrives twice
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
CREATE INDEX IF NOT EXISTS idx_orders_user ON orders(user_id, placed_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_idem ON orders(user_id, idem_key) WHERE idem_key IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_orders_merchant ON orders(merchant_id, placed_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status, placed_at);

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
CREATE INDEX IF NOT EXISTS idx_order_items_order ON order_items(order_id);

CREATE TABLE IF NOT EXISTS order_events (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id   INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  from_status TEXT,
  to_status  TEXT NOT NULL,
  actor      TEXT NOT NULL,                   -- customer | merchant | courier | admin | system
  note       TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_order_events_order ON order_events(order_id, created_at);

-- -------------------------------------------------------------------- wallet
-- The ledger. amount_cents is signed: EARN and REFUND are positive, SPEND and
-- CLAWBACK are negative. idem_key is what makes a retried request harmless.
-- Nothing may UPDATE a row here; a mistake is corrected by a new opposite row.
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
CREATE INDEX IF NOT EXISTS idx_wallet_user ON wallet_entries(user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_wallet_order ON wallet_entries(order_id);

-- A balance is always derived, never stored.
CREATE VIEW IF NOT EXISTS wallet_balances AS
  SELECT user_id, SUM(amount_cents) AS balance_cents, COUNT(*) AS entries
  FROM wallet_entries GROUP BY user_id;

-- -------------------------------------------------------------------- users
CREATE TABLE IF NOT EXISTS users (
  id            TEXT PRIMARY KEY,
  phone         TEXT UNIQUE,
  name          TEXT,
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS addresses (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id    TEXT NOT NULL REFERENCES users(id),
  line1      TEXT NOT NULL,
  area       TEXT,
  phone      TEXT,
  is_default INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_addresses_user ON addresses(user_id);
