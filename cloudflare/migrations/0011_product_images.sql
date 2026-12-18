-- A product photo the shop uploaded from its phone.
--
-- Why its own table and not a column on products: every price edit, every sheet import and every search reads
-- products, and a row that carries a photo makes all of those heavier for a picture nobody asked for. One
-- row per photo, read only when the photo is actually shown.
--
-- Why D1 and not R2: R2 needs a payment method to switch on, and this project runs on the free plan with no
-- card. D1 is free and keeps the picture in our own database instead of a link to somebody else's host.
-- The cost of that choice is size: the free plan allows 500 MB per database, so a photo has to be small and
-- the number of photos has to have a ceiling. The shop's own picture replaces the placeholder; nothing else
-- on the row is touched, so an edit to the price can never take the photo with it.
CREATE TABLE IF NOT EXISTS product_images (
  product_id  INTEGER PRIMARY KEY REFERENCES products(id),
  merchant_id INTEGER NOT NULL REFERENCES merchants(id),
  mime        TEXT NOT NULL DEFAULT 'image/webp',
  bytes       BLOB NOT NULL,
  size_bytes  INTEGER NOT NULL,
  width       INTEGER,
  height      INTEGER,
  updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_product_images_merchant ON product_images(merchant_id);
