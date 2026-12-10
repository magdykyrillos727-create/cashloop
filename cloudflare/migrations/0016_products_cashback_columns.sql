-- A cashback rule can be set on one product, not only on a category (0013) or on the whole shop
-- (merchants.cashback_bp). The order of precedence is: the product's own setting, then its category's,
-- then the shop's rate - src/orders.js lineCashbackCents is the one place that decides it.
--
-- kind is 'percent' (value in basis points, 300 = 3%) or 'amount' (value in piasters per unit), the same
-- two kinds cashback_rules uses.
--
-- Both columns were added to the live products table by hand before this file existed, so a database
-- rebuilt from the repository was missing them and every local test died on
-- "no such column: p.cashback_kind". This file is what a fresh database needs; the live one already has
-- the columns, so it is recorded as applied rather than run against it.
ALTER TABLE products ADD COLUMN cashback_kind TEXT;
ALTER TABLE products ADD COLUMN cashback_value INTEGER;
