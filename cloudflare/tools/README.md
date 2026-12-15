# أدوات القياس / measurement tools

سكربتات قياس اتصممت واستخدمت أثناء التطوير، مش جزء من التطبيق ومش بتشتغل في الإنتاج. كل رقم بنبلغ بيه
(السرعة، الدقة، الذاكرة) اتقاس بواحد منها.

Scripts used during development to measure speed, accuracy and memory. They are not part of the app and never run
in production; every number we report was produced by one of them.

| الملف / file | بيقيس إيه / what it measures |
|---|---|
| `../cpu_split.mjs` | CPU لطلب واحد مقسوم بين كودنا وsqlite (اللي في الإنتاج بيتحسب على D1) |
| `../cpu_sample_js.mjs` | توزيع CPU لكل سؤال على عينة كاملة (p50/p95) |
| `../rows_per_ask.mjs` | صفوف D1 واستعلامات لكل سؤال |
| `../backtest.mjs` | حمل طويل (آلاف الأسئلة) مع قراءة الـheap بعد الـGC — لكشف التسريب |
| `../bin_probe.mjs` | وقت تحميل الفهرس الثنائي مقابل النصي |
| `../scripts/build_shards.mjs` | بناء الفهرس كشرائح JSON (تصميم اتجرب واترفض: خسر ٦ نقاط دقة) |

الأدوات دي بتقرا قواعد بيانات محلية (مثل `/tmp/cashloop-first-try.db`) وبتستخدم `src/index.js` مباشرة. اللي
عايز يعيد رقم: يبني القاعدة من الـmigrations والـseed، ويشغّل السكربت بعد ما يحدد مسار القاعدة في أول السطر.
`test_first_try.mjs` هو اللي بيطلع رقم الدقة على العينة الكاملة.
