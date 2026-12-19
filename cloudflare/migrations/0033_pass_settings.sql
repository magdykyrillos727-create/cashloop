-- The pass price and its delivery count belong to the shop, like the delivery fee does: one number in
-- settings, read by the quote, the invoice and the admin activation, so a price change is one row.
INSERT OR IGNORE INTO settings (key, value, note) VALUES
  ('pass_price_cents', '3000', 'سعر باقة التوصيل بالقرش - 30 جنيه'),
  ('pass_deliveries',  '15',   'عدد توصيلات الباقة');
