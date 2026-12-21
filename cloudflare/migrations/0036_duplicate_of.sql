-- 0036: duplicate_of — تعليم الصفوف المكررة، من غير حذف أي صف (قرار كيرلس ٢١ ديسمبر).
-- نفس الاسم بعد التطبيع = صف واحد اتكرر في الاستيراد. الصف الأصلي = أقل id في المجموعة.
-- العمود تعليم بس: مفيش كود بيقراه لسه، فمفيش أي تغيير في السلوك.
ALTER TABLE products ADD COLUMN duplicate_of INTEGER;
UPDATE products SET duplicate_of = 3108 WHERE id = 3111;
UPDATE products SET duplicate_of = 3108 WHERE id = 3712;
UPDATE products SET duplicate_of = 5727 WHERE id = 5728;
UPDATE products SET duplicate_of = 5727 WHERE id = 5730;
UPDATE products SET duplicate_of = 17773 WHERE id = 17774;
UPDATE products SET duplicate_of = 17773 WHERE id = 17780;
UPDATE products SET duplicate_of = 636 WHERE id = 638;
UPDATE products SET duplicate_of = 3709 WHERE id = 3710;
UPDATE products SET duplicate_of = 4017 WHERE id = 33904;
UPDATE products SET duplicate_of = 4550 WHERE id = 32166;
UPDATE products SET duplicate_of = 4904 WHERE id = 32190;
UPDATE products SET duplicate_of = 5684 WHERE id = 23147;
UPDATE products SET duplicate_of = 5931 WHERE id = 22031;
UPDATE products SET duplicate_of = 6376 WHERE id = 27394;
UPDATE products SET duplicate_of = 10939 WHERE id = 17752;
UPDATE products SET duplicate_of = 11722 WHERE id = 11825;
UPDATE products SET duplicate_of = 11728 WHERE id = 11821;
UPDATE products SET duplicate_of = 11751 WHERE id = 11944;
UPDATE products SET duplicate_of = 11754 WHERE id = 11938;
UPDATE products SET duplicate_of = 11782 WHERE id = 11942;
UPDATE products SET duplicate_of = 11796 WHERE id = 11891;
UPDATE products SET duplicate_of = 11799 WHERE id = 11872;
UPDATE products SET duplicate_of = 11802 WHERE id = 11886;
UPDATE products SET duplicate_of = 11803 WHERE id = 11887;
UPDATE products SET duplicate_of = 11804 WHERE id = 11888;
UPDATE products SET duplicate_of = 16751 WHERE id = 19559;
UPDATE products SET duplicate_of = 16980 WHERE id = 28462;
UPDATE products SET duplicate_of = 32954 WHERE id = 32957;
UPDATE products SET duplicate_of = 909778 WHERE id = 909779;
CREATE INDEX IF NOT EXISTS products_duplicate_of ON products(duplicate_of);
