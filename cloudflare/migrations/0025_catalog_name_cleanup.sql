-- Group 2 of the catalogue audit: names repaired in place, row by row, by id.
--
-- Nothing is merged, renamed for style, or re-priced. Each line changes one name and only the defect it
-- names: an invisible character that breaks a match, an underscore that was typed instead of a space, or a
-- decimal point that lost its digits (the strength is the one the row own English name states).
--
-- Safe to re-run: every UPDATE is keyed by id and by the old name, so a second run matches nothing.

-- 8056: invisible characters
UPDATE products SET name_ar = 'إبريق إزباد الحليب من الفولاذ المقاوم للصدأ سعة 350 مل - تصميم احترافي بقياسات متدرجة لفن اللاتيه' WHERE id = 8056 AND name_ar = 'إبريق إزباد‏ الحليب من الفولاذ المقاوم للصدأ سعة 350 مل - تصميم احترافي بقياسات متدرجة لفن اللاتيه';
-- 8277: invisible characters
UPDATE products SET name_ar = 'قهوة لافاتزا - قهوة مطحونة كواليتا روسا - تحميص متوسط 250 جم.' WHERE id = 8277 AND name_ar = 'قهوة لافاتزا - قهوة مطحونة كواليتا روسا - تحميص متوسط ​​250 جم.';
-- 8278: invisible characters
UPDATE products SET name_ar = 'قهوة لافاتزا قهوة لافاتزا المطحونة - تحميص متوسط 250 جم من لافاتزا.' WHERE id = 8278 AND name_ar = 'قهوة لافاتزا قهوة لافاتزا المطحونة - تحميص متوسط ​​250 جم من لافاتزا.';
-- 11627: invisible characters
UPDATE products SET name_ar = 'حذاء رياضي كاجوال برباط ونعل سميك مريح للاستخدام اليومي حذاء رياضي كاجوال برباط ونعل سميك مريح للارتداء اليومي' WHERE id = 11627 AND name_ar = 'حذاء رياضي كاجوال برباط ونعل سميك مريح للاستخدام اليومي

حذاء رياضي كاجوال برباط ونعل سميك مريح للارتداء اليومي';
-- 13003: invisible characters
UPDATE products SET name_ar = 'جو-إيز 60 جم جل التدليك' WHERE id = 13003 AND name_ar = 'جو-إيز 60 جم ​​جل التدليك';
-- 13394: invisible characters
UPDATE products SET name_ar = 'ميراموركير كريم مساج 50 جم' WHERE id = 13394 AND name_ar = 'ميراموركير كريم مساج 50 ​​جم';
-- 13395: invisible characters
UPDATE products SET name_ar = 'ميراموركير كريم تبييض 50 جم' WHERE id = 13395 AND name_ar = 'ميراموركير كريم تبييض 50 ​​جم';
-- 16542: invisible characters
UPDATE products SET name_ar = 'سيتروبانتين كريم مرطب للجلد | 30جم' WHERE id = 16542 AND name_ar = 'سيتروبانتين كريم مرطب للجلد | 30جم‎';
-- 16917: invisible characters
UPDATE products SET name_ar = 'إميونيفار | 30 قرص مغلف' WHERE id = 16917 AND name_ar = 'إميونيفار | 30 قرص مغلف‎';
-- 17044: invisible characters
UPDATE products SET name_ar = 'بارامول مسكن و خافض للحراره 500مج | 20 قرص' WHERE id = 17044 AND name_ar = 'بارامول ﻿مسكن و خافض للحراره 500مج | 20 قرص';
-- 17211: invisible characters
UPDATE products SET name_ar = 'راكوتين كريم ملطف | 50جم' WHERE id = 17211 AND name_ar = 'راكوتين كريم ملطف | 50جم‎';
-- 17612: invisible characters
UPDATE products SET name_ar = 'هيدوناك 5جم/ 25مل | 1 فيال' WHERE id = 17612 AND name_ar = 'هيدوناك 5جم/ 25مل | 1 فيال ‎';
-- 17672: invisible characters
UPDATE products SET name_ar = 'نيزاكسيد 15مجم/مل شراب | 90مل' WHERE id = 17672 AND name_ar = 'نيزاكسيد 15مجم/مل شراب | 90مل‎';
-- 17688: invisible characters
UPDATE products SET name_ar = 'نوفاكتام 375مجم | 12 قرص' WHERE id = 17688 AND name_ar = 'نوفاكتام 375مجم | 12 قرص‎';
-- 7507: underscore in the name
UPDATE products SET name_ar = 'مزيل العرق أفون إيه فون ليتل بلاك دريس للسيدات مضاد للتعرق 50 مل (عبوة من 2 100 مل) الأصلي' WHERE id = 7507 AND name_ar = 'مزيل العرق أفون إيه فون ليتل بلاك دريس للسيدات مضاد للتعرق 50 مل (عبوة من 2 _100 مل) الأصلي';
-- 7611: underscore in the name
UPDATE products SET name_ar = 'كولاجرا - عرض مضاد العرق الدوار للتبييض 3 في 1 - 1+1 مجانًا (قطعتين كل قطعة 60 مل)' WHERE id = 7611 AND name_ar = 'كولاجرا - عرض مضاد العرق الدوار للتبييض 3 في 1 -__1+1 مجانًا (قطعتين كل قطعة 60 مل)';
-- 11691: underscore in the name
UPDATE products SET name_ar = 'صندل للاطفال من الجنسين للاولاد و للبنات مطاط إيفا مريح وسهل الارتداء 08 2b' WHERE id = 11691 AND name_ar = 'صندل للاطفال من الجنسين للاولاد و للبنات مطاط إيفا مريح وسهل الارتداء 08_2b';
-- 37: malformed decimal: the row own English name says ATROPINE SULPHATE 0.1% 6 AMP. (MEMPHIS)
UPDATE products SET name_ar = 'اتروبين سلفات 0.1% 6 امبولات' WHERE id = 37 AND name_ar = 'اتروبين سلفات 1.% 6 امبولات';
-- 5415: malformed decimal: the row own English name says MOXIDEGRIN 0.5% EYE DROPS 5 ML
UPDATE products SET name_ar = 'موكسي ديجرين 0.5% نقط 5مل' WHERE id = 5415 AND name_ar = 'موكسي ديجرين 5.% نقط 5مل';
-- 13769: malformed decimal: the row own English name says BRIMOCOMA 0.2% EYE DROPS 5 ML
UPDATE products SET name_ar = 'بريموكوما 0.2% قطرة عين 5 مل' WHERE id = 13769 AND name_ar = 'بريموكوما 2.% قطرة عين 5 مل';
-- 14313: malformed decimal: the row own English name says ELIXOZOLID 2MG/ML IV SOL. 300 ML
UPDATE products SET name_ar = 'اليكسوزوليد 2مجم/مل 300 مل' WHERE id = 14313 AND name_ar = 'اليكسوزوليد 2مجم/مل .30مل';
-- 14448: malformed decimal: the row own English name says NOTRIPROX 0.77% TOPICAL CREAM 15 GM
UPDATE products SET name_ar = 'نوتري بروكس 0.77% كريم 15 جم' WHERE id = 14448 AND name_ar = 'نوتري بروكس 77.% كريم 15 جم';
