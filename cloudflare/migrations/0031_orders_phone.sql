-- A courier has to be able to call the customer. Until this, an order carried an address and nothing else,
-- and a guest has no users row to look a number up in - so the order was undeliverable by phone.
ALTER TABLE orders ADD COLUMN phone TEXT;

-- The per-customer daily order cap reads this: a day of one customer's orders is one index range.
CREATE INDEX IF NOT EXISTS idx_orders_user_placed ON orders(user_id, placed_at);
