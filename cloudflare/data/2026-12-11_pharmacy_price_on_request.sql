-- Pharmacy: a price nobody can stand behind is not shown, and the unit line follows the unit sold.
-- 28 drugs lost every chip when the corrected unit file went in (2026-12-11): the file prices none of
-- them, and the price left on the row is the whole-pack price from the 9 Dec import, more than 35% off the
-- pharmacy's own shelf listing for 20 of them. A blank beats a wrong number, so the pharmacist quotes.
UPDATE products SET price_on_request = 1 WHERE merchant_id = 3 AND sku IN (
  'PH-01147',
  'PH-01537',
  'PH-02116',
  'PH-03130',
  'PH-04278',
  'PH-04671',
  'PH-05434',
  'PH-05953',
  'PH-06277',
  'PH-06802',
  'PH-08394',
  'PH-08685',
  'PH-09234',
  'PH-16286',
  'PH-16521',
  'PH-16686',
  'PH-16736',
  'PH-16975',
  'PH-18264',
  'PH-18266',
  'PH-18822',
  'PH-21227',
  'PH-21513',
  'PH-21777',
  'PH-21794',
  'PH-21838',
  'PH-22624',
  'PH-22781');

-- PH-21778 sells a strip at 760.00 and a box at 152.00, a box cheaper than its own strip: a slip in the
-- file until it is checked, so no price is shown.
UPDATE products SET price_on_request = 1 WHERE merchant_id = 3 AND sku = 'PH-21778';

-- Sold as a box, but the row still carried the shelf listing's unit text (شريط · 7). The unit line follows
-- the unit that is actually sold.
UPDATE products SET unit = 'علبة · 30' WHERE merchant_id = 3 AND sku = 'PH-03189';
UPDATE products SET unit = 'علبة · 28' WHERE merchant_id = 3 AND sku = 'PH-04276';
UPDATE products SET unit = 'علبة · 28' WHERE merchant_id = 3 AND sku = 'PH-04277';
UPDATE products SET unit = 'علبة · 28' WHERE merchant_id = 3 AND sku = 'PH-04279';
UPDATE products SET unit = 'علبة · 28' WHERE merchant_id = 3 AND sku = 'PH-04473';
UPDATE products SET unit = 'علبة · 60' WHERE merchant_id = 3 AND sku = 'PH-05113';
UPDATE products SET unit = 'علبة · 30' WHERE merchant_id = 3 AND sku = 'PH-05203';
UPDATE products SET unit = 'علبة · 30' WHERE merchant_id = 3 AND sku = 'PH-05204';
UPDATE products SET unit = 'علبة · 30' WHERE merchant_id = 3 AND sku = 'PH-05205';
UPDATE products SET unit = 'علبة · 30' WHERE merchant_id = 3 AND sku = 'PH-08480';
UPDATE products SET unit = 'علبة · 30' WHERE merchant_id = 3 AND sku = 'PH-15658';
UPDATE products SET unit = 'علبة · 30' WHERE merchant_id = 3 AND sku = 'PH-16115';
UPDATE products SET unit = 'علبة · 30' WHERE merchant_id = 3 AND sku = 'PH-17542';
UPDATE products SET unit = 'علبة · 30' WHERE merchant_id = 3 AND sku = 'PH-17712';
UPDATE products SET unit = 'علبة · 30' WHERE merchant_id = 3 AND sku = 'PH-17860';
UPDATE products SET unit = 'علبة · 60' WHERE merchant_id = 3 AND sku = 'PH-18379';
UPDATE products SET unit = 'علبة · 30' WHERE merchant_id = 3 AND sku = 'PH-20146';
UPDATE products SET unit = 'علبة · 10' WHERE merchant_id = 3 AND sku = 'PH-20568';
