-- 0038: جدول فهرس الحذف (SymSpell) للغلطة الحرفية — نفس اللي بيبنيه scripts/build_postings.mjs.
-- الجدول نفسه فاضي هنا: التعبئة من build_postings.mjs على نسخة الكاتالوج (مفتاح = سكل التوكن ناقص حرف،
-- والقيمة = التوكن الأصلي)، والـWorker بيسأله بس لما البحث الحرفي يرجّع صفر.
-- تكلفة التعبئة على الفري: ١٢٣٢١٠ صف = أكبر من حد الكتابة اليومي (١٠٠٠٠٠ صف/يوم) → يومين، أو تقليل
-- المفاتيح (توكنز ≥٤ حروف بس) عشان تدخل في يوم واحد. مفيش كتابة اتعملت على اللايف.
CREATE TABLE IF NOT EXISTS del_keys (
  del_key TEXT NOT NULL,
  token   TEXT NOT NULL,
  PRIMARY KEY (del_key, token)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS del_keys_key ON del_keys(del_key);
