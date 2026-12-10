-- The variants table on the live database still had the first shape: size, colour, price_cents, stock.
-- The catalogue export asks for kind, unit_label, per_count and price, so on this database it fell back to a
-- narrow query for merchant 7 only - which is why meal sizes have chips and a pharmacy strip did not.
-- kind is what makes a variant a purchasable unit ('unit') rather than a clothing size ('size').

ALTER TABLE product_variants ADD COLUMN kind TEXT;
ALTER TABLE product_variants ADD COLUMN colour_ar TEXT;
ALTER TABLE product_variants ADD COLUMN per_count INTEGER;
ALTER TABLE product_variants ADD COLUMN unit_label TEXT;
ALTER TABLE product_variants ADD COLUMN price INTEGER;

-- Every row that already existed is a sellable unit with the label the chip prints.
UPDATE product_variants SET kind = 'unit' WHERE kind IS NULL;
UPDATE product_variants SET price = price_cents WHERE price IS NULL;
UPDATE product_variants SET unit_label = size WHERE unit_label IS NULL OR unit_label = '';
