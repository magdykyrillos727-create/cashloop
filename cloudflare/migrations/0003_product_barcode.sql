-- 0003 - the merchant's sheet carries a barcode column, and his file must survive a round trip
-- through us unchanged. Products did not have the column, so a barcode would have been dropped
-- on the first upload.
ALTER TABLE products ADD COLUMN barcode TEXT;
CREATE INDEX IF NOT EXISTS idx_products_barcode ON products(merchant_id, barcode);
