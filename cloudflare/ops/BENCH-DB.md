# قاعدة القياس `/tmp/bench.db` — كيف تتبنى من الصفر

البنوك (٢٠٠ جملة متعددة · ١٠٠ جملة طلب · البنك الصوتي) كلها بتتقاس على قاعدة محلية فيها **الكتالوج الحقيقي**
(٤٨,٧٠٠ منتج) والفهرس المبني منه — مش على `seed.sql` اللي في الريبو (١٨,٠٧٧ منتج، snapshot قديم، أسماء زي
«دافولتان» مش موجودة فيه فالأرقام بتطلع واطية ومش حقيقية).

## الأمر الكامل

```bash
cd cloudflare
export CLOUDFLARE_API_TOKEN="$(cat ~/.cloudflare-token)"   # قراءة D1 فقط
export CLOUDFLARE_ACCOUNT_ID=219423902723dc3f9f042ebc8a9d6516

python3 scripts/export_catalogue.py /tmp/catalogue.json --prod    # ١١ ث · ٦ محلات · ٤٨,٧٠٠ منتج
python3 make_seed.py                                              # → /tmp/cashloop-backend/seed.sql
python3 scripts/build_bench_db.py /tmp/bench.db --seed /tmp/cashloop-backend/seed.sql
DB_FILE=/tmp/bench.db node scripts/build_postings.mjs
```

`build_bench_db.py` بيطبّق كل الميجريشنز على ملف SQLite فاضي وبعدين يحمّل الـseed. من غير `--seed` بيستخدم
`seed.sql` اللي في الريبو (لازم للسويت في CI، مش للبنوك).

## البصمة المرجعية (٢٤ ديسمبر ٢٠٢٦)

| | |
|---|---|
| md5 | `9cf32c6de046ce2def0902e4fcb5704f` |
| الحجم | ١٠٧,٤٠٥,٣١٢ بايت |
| products | ٤٨,٧٠٠ |
| in_stock | ٤٦,٦٤١ |
| merchants | ٦ |
| postings | ٨٨٣,١٨١ |

لو الأرقام دي اختلفت، القاعدة مش نفس المرجع — متقارنش أرقام عليها.

## تشغيل البنوك

```bash
cd cloudflare
CL_DB=/tmp/bench.db node bank/bench/multi_voice.mjs bank/bench/multi-200-24dec.json /tmp/mv200.json
CL_DB=/tmp/bench.db node test_voice_regression.mjs
```

كل الـrunners بتقرا `/data` من `site/out/data` (مولّد بالبناء) — يعني لازم `python3 site/build.py` و
`./site/assemble.sh` يكونوا اشتغلوا مرة على الأقل في الشجرة.
