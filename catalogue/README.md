# كتالوج كاشلوب — المنتجات بس

`products-only-26dec.jsonl.gz` — كل منتج على الرف، سطر JSON واحد لكل منتج.

- **٤٨,٧٠٠ منتج** · ٦ محلات · ١٠٢ فئة · مصدَّر من قاعدة D1 الحيّة في ٢٦ ديسمبر ٢٠٢٦.
- **٦ حقول بس:** `id` · `name_ar` · `name_en` · `category` · `price` (بالجنيه) · `in_stock` (true/false).
- **مفيش أي حاجة تانية:** لا مستخدمين، لا أوردرات، لا جلسات، لا توكنات.

```bash
gunzip -k products-only-26dec.jsonl.gz      # أو من غير فك: zcat products-only-26dec.jsonl.gz | head
```

لو محتاج SQLite بدل JSONL: نفس الملف موجود مؤقتًا كـ`products-only-26dec.db.gz` عند فريق الشغل (جدول واحد `products`).
