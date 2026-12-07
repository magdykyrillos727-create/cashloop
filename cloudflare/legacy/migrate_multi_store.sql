ALTER TABLE merchants ADD COLUMN pickup INTEGER NOT NULL DEFAULT 0;
ALTER TABLE orders ADD COLUMN merchant_count INTEGER NOT NULL DEFAULT 1;
ALTER TABLE order_items ADD COLUMN merchant_id INTEGER NOT NULL DEFAULT 0;
CREATE INDEX IF NOT EXISTS idx_order_items_merchant ON order_items(merchant_id);
DROP INDEX IF EXISTS idx_carts_one_open;
CREATE UNIQUE INDEX IF NOT EXISTS idx_carts_one_open ON carts(user_id) WHERE status='open' AND user_id IS NOT NULL;
