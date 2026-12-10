-- Zinger (merchant 7, «زينجر بني مزار»): three sections carried a «كنتاكي» prefix that described a chicken
-- menu, while each one holds a single kind of food. The owner asked for the three labels to be the food
-- itself. Nothing else changes: no product, no price, no product name, no count.
--
--   «كنتاكي بيتزا»      -> «بيتزا»       17 rows (11788-11804, every one a بيتزا)
--   «كنتاكي سندوتشات»   -> «سندوتشات»    15 rows (11718-11732, every one a sandwich)
--   «كنتاكي كريب»       -> «كريب»        15 rows (11766-11780, every one a كريب)
--
-- The counts and the ids are from the built catalogue snapshot (site/out/data/m/7). No other merchant
-- carries these labels, so nothing outside this menu moves.
UPDATE products SET category = 'بيتزا'    WHERE merchant_id = 7 AND category = 'كنتاكي بيتزا';
UPDATE products SET category = 'سندوتشات' WHERE merchant_id = 7 AND category = 'كنتاكي سندوتشات';
UPDATE products SET category = 'كريب'     WHERE merchant_id = 7 AND category = 'كنتاكي كريب';

-- The check to run right after, in the same pass: three rows, 17 / 15 / 15, and no «كنتاكي» label left.
--   SELECT category, COUNT(*) AS n FROM products
--    WHERE merchant_id = 7 AND category IN ('بيتزا','سندوتشات','كريب','كنتاكي بيتزا','كنتاكي سندوتشات','كنتاكي كريب')
--    GROUP BY category ORDER BY n DESC;
