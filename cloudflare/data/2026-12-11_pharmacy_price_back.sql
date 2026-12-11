-- Five of the 28 drugs that went to "price on request" had a price the pharmacy's own shelf listing states
-- to the piastre (48.00, 66.00, 56.00, 121.00, 96.00). A price two sources agree on is better than no price,
-- so those five show it again. PH-22624 (74.00 against a shelf listing of 72.00) stays on request: close is
-- not the same as agreed, and a number nobody stated is not worth inventing.
UPDATE products SET price_on_request = 0 WHERE merchant_id = 3 AND sku IN (
  'PH-16736',
  'PH-16975',
  'PH-21227',
  'PH-21794',
  'PH-21838');
