-- A courier has to be able to call the customer. Until this, an order carried an address and nothing else,
-- and a guest has no users row to look a number up in - so the order was undeliverable by phone.
ALTER TABLE orders ADD COLUMN phone TEXT;

-- The daily order cap refuses on the customer (account or device) and on the number. The network address is
-- stored with the order and reported as a signal, never enforced: a home, a cafe or a shop shares one address.
ALTER TABLE orders ADD COLUMN client_ip TEXT;

-- The per-customer daily order cap reads this: a day of one customer's orders is one index range.
CREATE INDEX IF NOT EXISTS idx_orders_user_placed ON orders(user_id, placed_at);
CREATE INDEX IF NOT EXISTS idx_orders_phone_placed ON orders(phone, placed_at);
CREATE INDEX IF NOT EXISTS idx_orders_ip_placed ON orders(client_ip, placed_at);
