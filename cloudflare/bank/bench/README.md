# ملفات القياس والمراجعة

كل اللي اتقاس أو اتراجع عليه، محفوظ هنا عشان ما يضيعش:

- `queries-noisy-400-d8ce3dec.json` — benchmark الـ٤٠٠ جملة عامية (jملة + نوع الخطأ + sid المتوقع).
- `norm-7ff2a753.py` / `norm2-9f032abc.py` — الـnormalizer المرجعي (v1 وv2). الـWorker بيستخدم نفس القواعد في `src/symptom-match-v2.mjs`.
- `fixes-v1-15102bd9.json` / `fixes-v2-0f2a00e3.json` — تركيبات Gemini وأرقامها.
- `clarify-27-c4c7d5fe.json` — الـ٢٧ اللي قاعدة الـsubset سألتهم، بحكم Gemini على كل واحد.
- `review-b2..b8` — مراجعة الـ٤٠٠ عَرَض (٢٥ خطر · ٦٩ تصليح · ٣٠٦ سليم).
- `dup-index-2c91317e.json` — ٣٠ عنقود تكرار.

`bank/v5/` — بنك الأسئلة النهائي (٢٥٩ شارد) + قاموس الأسماء الدارجة.
`bank/emb/emb-v1.tar.gz` — متجهات ٤٨,٧٠٠ اسم منتج (@cf/baai/bge-m3 · ١٠٢٤ بُعد · int8) — ٤٩٢ شارد.
