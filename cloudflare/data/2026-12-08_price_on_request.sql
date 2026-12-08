-- His decision, Dec 8 15:52: a pharmacy row under 1.00 EGP reads السعر عند الطلب instead of 0.01.
-- The price column is NOT NULL, so a blank price is stored as 0 with price_on_request = 1, and every
-- reader (storefront, assistant, order path) treats price_on_request as "no price to quote".
-- Applied to D1 on 2026-12-08; the ids are in data/price_on_request_ids.json.
UPDATE products SET price_on_request = 1, price_cents = 0 WHERE price_cents < 100;
