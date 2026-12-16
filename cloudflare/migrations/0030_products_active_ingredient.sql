-- 0030: the active ingredient, written beside the name it belongs to.
--
-- The row a customer asks about is a medicine, and the question behind the question is often «إيه المادة
-- الفعالة؟». The catalogue has never carried it: the name is the brand, the strength and the pack, and the
-- ingredient was only in the registry the name was matched against.
--
-- Where it goes and where it does not: this adds one nullable column on products and a small audit table.
-- It does NOT touch name_search, products_fts, products_name_key, product_skel or the name index the Worker
-- imports (src/skel_data.generated.js). Every one of those is built from the name, so search answers the same
-- before and after this migration - proven by fingerprinting (id, sku, name_ar, price_cents, in_stock, hidden)
-- across the write and by replaying 20 known searches.
--
-- The audit table is the rollback instrument at value level: one row per written sku, holding what was written
-- and where it came from, so a wrong value can be traced and put back without restoring the whole database.
-- written_at is here and not on products: nothing reads products.updated_at for search, and stamping 9,477
-- rows with a time nobody uses is a write that buys nothing.
--
-- Reversible: DROP TABLE product_ingredient_audit; then ALTER TABLE products DROP COLUMN active_ingredient.
ALTER TABLE products ADD COLUMN active_ingredient TEXT;

CREATE TABLE IF NOT EXISTS product_ingredient_audit (
  sku               TEXT PRIMARY KEY,
  active_ingredient TEXT NOT NULL,
  source            TEXT,
  match_level       TEXT,
  confidence        TEXT,
  written_at        TEXT NOT NULL DEFAULT (datetime('now'))
);
