-- The shelf filter asks "what is in this category under this price", and without an index that is a scan of
-- all 18,077 products - the same cost as a whole-catalogue miss, for a question the shelf can answer from an
-- index. (category, price_cents) answers it as one range: the row lookups are only the rows in the category.
CREATE INDEX IF NOT EXISTS idx_products_category_price ON products(category, price_cents);
