# measure/deploy — أدوات قياس النشر (رجعت للريبو)

الأدوات دي كانت اتشالت من الريبو في الكوميت `dbc561e4` (15 ديسمبر) بحجة إنها «مؤقتة». صاحب المشروع طلب
إن كل حاجة تفضل في الريبو، فرجعت هنا في `measure/deploy/` بدل `cloudflare/` عشان `run_tests.mjs` ما يلخبطهاش
مع الاختبارات (هو بيلقط `test_*.mjs` بس).

| الملف | بيقيس إيه |
|---|---|
| `cpu_sample_js.mjs` | عيّنة CPU للـWorker |
| `cpu_split.mjs` | توزيع الـCPU بين المسارات |
| `rows_per_ask.mjs` | عدد صفوف D1 اللي بتتقرا في كل سؤال (الميزانية ≤ 5) |
| `bin_probe.mjs` | فحص الـbinary index |
| `backtest.mjs` | إعادة تشغيل أسئلة محفوظة على الفهرس |
| `build_shards.mjs` | بناء shards البحث |

**مش جزء من السويت، ومش بتلمس الحي:** اللي بيحتاج D1 بيقرا نسخة محلية أو ملف، واللي بيحتاج شبكة بيقولك
قبل ما يشتغل. شغّلها من `cloudflare/` (محتاجة `node_modules` بتاعته):

```bash
cd cloudflare && node ../measure/deploy/rows_per_ask.mjs --help
```

أرقام البحث الكبيرة (الدقة، التحميل، الذاكرة) مصدرها `measure/` الأساسي (Typesense) — شوف `measure/README.md`.
