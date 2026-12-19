# Cashloop على Cloudflare

النصف السحابي من كاشلوب: واجهة ثابتة على Pages، وAPI على Workers + D1 للسلة والطلبات والمحفظة.

**اقرا من الجذر، مش من هنا:** `README.md` في جذر الريبو (من clone لحد نشر شغال)، وبعده `RUNBOOK.md`.
الملف ده بس خريطة سريعة لللي في المجلد.

## اللي فين

- `src/index.js` — راوتس الـWorker: `/api/cart*`، `/api/orders*`، `/api/wallet`، `/health`، `/_probe`، `/tts`، وCORS لأصل `SITE_ORIGIN` بس.
- `src/orders.js` — مسار الطلب. الأسعار بتتقرا من `products` وقت الطلب، مش من السلة. الطلب + سطوره + أحداثه + أي خصم محفظة في `batch` واحد.
- `src/wallet.js` — الكود الوحيد اللي بيكتب `wallet_entries`. مفيش عمود رصيد: الرصيد `SUM(amount_cents)` وظاهر في `wallet_balances`.
- `src/assistant.js` + `src/tools.js` — المساعد وأدواته.
- `migrations/` — الـschema (34 ملف). المصدر الوحيد. طريقة الإضافة في `RUNBOOK.md` §6.
- `seed.sql` — البيانات الأساسية (متاجر، إعدادات، بداية منتجات).
- `run_tests.mjs` — السويت كله: `node run_tests.mjs` (68 ملف، أوفلاين بالكامل، من غير مفاتيح ولا نت).
- `ops/deploy.sh` — بوابة النشر الوحيدة. `ops/verify-live.sh` — فحص الحي بالقراءة بس.
- `site/` — الواجهة: `build.py` (كتالوج → `site/data`) و`assemble.sh` (تجميع `site/out`).

## قواعد الفلوس (ممنوع تتكسر)

1. مفيش حد بيعدّل رقم مباشرة. أي تغيير في الرصيد هو سطر في `wallet_entries` بيكتبه `src/wallet.js`.
2. أي كتابة ليها idempotency key، فإعادة الطلب ما بتخصمش مرتين.
3. الخصم إدخال شرطي: بينزل بس لو الرصيد المشتق لسه مغطّي. خصمين متزامنين مستحيل ينزلوا بالرصيد تحت الصفر (متغطي بتست).
4. الكاش باك بيتسجل عند التسليم، مش عند الطلب. تسليم تاني لنفس الطلب ما بيكسبش حاجة.
5. الإرجاع = `REFUND` + `CLAWBACK` سالب للكاش باك اللي جيه معاه.

## النشر

مش من الملف ده: `cd cloudflare && bash ops/deploy.sh <target>`. التفاصيل والترتيب الإلزامي في `RUNBOOK.md` §5.

- D1 database `cashloop` — id: `afba0d2c-0e03-4a5e-ac9c-9e137ff162ca` (في `wrangler.toml`).
- Worker `cashloop-api` — https://cashloop-api.cashloop.workers.dev
- Pages `cashloop` — https://cashloop.pages.dev

## الاختبارات

`node run_tests.mjs` من المجلد ده. كل الاختبارات أوفلاين: بتبني SQLite مؤقتة من `migrations/` وبتشغّل `worker.fetch` الحقيقي.
`test_cart.sh` و`test_multi_store.sh` و`test_cancel.sh` و`test_double_tap.sh` سكربتات شل قديمة بتفترض `wrangler dev` على `:8787` — مش جزء من السويت.
