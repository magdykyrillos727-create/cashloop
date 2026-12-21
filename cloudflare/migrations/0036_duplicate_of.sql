-- 0036: duplicate_of — تعليم الصفوف المكررة، من غير حذف أي صف (قرار كيرلس ٢١ ديسمبر).
-- التكرار الحقيقي = نفس الاسم ونفس المتجر. نفس الاسم في متجرين = عرضين، مش تكرار.
ALTER TABLE products ADD COLUMN duplicate_of INTEGER;
UPDATE products SET duplicate_of = 636 WHERE id = 638;
UPDATE products SET duplicate_of = 3108 WHERE id = 3111;
UPDATE products SET duplicate_of = 3108 WHERE id = 3712;
UPDATE products SET duplicate_of = 3709 WHERE id = 3710;
UPDATE products SET duplicate_of = 4017 WHERE id = 33904;
UPDATE products SET duplicate_of = 4550 WHERE id = 32166;
UPDATE products SET duplicate_of = 4904 WHERE id = 32190;
UPDATE products SET duplicate_of = 5684 WHERE id = 23147;
UPDATE products SET duplicate_of = 5727 WHERE id = 5728;
UPDATE products SET duplicate_of = 5727 WHERE id = 5730;
UPDATE products SET duplicate_of = 5931 WHERE id = 22031;
UPDATE products SET duplicate_of = 6376 WHERE id = 27394;
UPDATE products SET duplicate_of = 10939 WHERE id = 17752;
UPDATE products SET duplicate_of = 16751 WHERE id = 19559;
UPDATE products SET duplicate_of = 16980 WHERE id = 28462;
UPDATE products SET duplicate_of = 17773 WHERE id = 17774;
UPDATE products SET duplicate_of = 17773 WHERE id = 17780;
UPDATE products SET duplicate_of = 32954 WHERE id = 32957;
UPDATE products SET duplicate_of = 909778 WHERE id = 909779;
CREATE INDEX IF NOT EXISTS products_duplicate_of ON products(duplicate_of);
