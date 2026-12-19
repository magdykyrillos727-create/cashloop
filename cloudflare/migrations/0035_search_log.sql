-- سجل البحث: كل سؤال وكل كليك وكل شراء في صف واحد، عشان نعرف بعدين إيه اللي العميل كتبه وإيه اللي فتحه.
--
-- الكتابة هنا هي كل التكلفة: صف واحد + صف لكل index، وصفر قراءات (المسار بيتنفذ قبل أي قراءة جلسة).
-- الحقول كلها نصية أو أرقام بسيطة، ومفيش مفتاح خارجي: السجل لازم يفضل يكتب حتى لو المنتج اتشال.
CREATE TABLE IF NOT EXISTS search_log (
  id TEXT PRIMARY KEY,          -- ULID أو UUID من المتصفح؛ نفس الحدث مرتين بيستبدل نفسه
  ts INTEGER NOT NULL,          -- مللي ثانية
  session TEXT,                 -- معرّف الجهاز/الجلسة (cl_dev) — مش رقم تليفون ومش اسم
  event TEXT,                   -- search | click | buy
  q TEXT,                       -- اللي اتكتب أو اتقال
  skel TEXT,                    -- هيكل الكلمة اللي البحث اشتغل عليه
  matched INTEGER,              -- 1 لو البحث لقى، 0 لو لأ
  score REAL,                   -- أعلى درجة تطابق
  filter_json TEXT,             -- الفلاتر اللي اتطبقت (قسم، ماركة، سعر) كـJSON
  category TEXT,                -- القسم اللي اتفتح
  shown INTEGER,                -- عدد الصفوف اللي اتعرّضت
  top1 TEXT,                    -- أول صف اتعرّض
  top1_in_category INTEGER,     -- 1 لو أول صف جوه القسم المطلوب
  product_id TEXT               -- للكليك والشراء
);
CREATE INDEX IF NOT EXISTS idx_search_log_ts ON search_log(ts);
CREATE INDEX IF NOT EXISTS idx_search_log_skel ON search_log(skel);
