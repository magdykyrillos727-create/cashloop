ALTER TABLE orders ADD COLUMN idem_key TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_idem ON orders(user_id, idem_key) WHERE idem_key IS NOT NULL;
