# RUNBOOK — Cashloop

دليل تشغيل المشروع من الصفر: الموارد، المتغيرات، البناء، الاختبار، النشر، الداتابيز، الكتالوج والصور، وقواعد الفلوس.
مكتوب عشان أي حد (أو شركة مراجعة) يقدر يشغّل ويصون المشروع من غير ما يسأل صاحبه.

آخر تحديث: 2026-12-11 — الدليل ده مطابق لوسم التسليم `handover-2026-12-11`، وهو نفس الكوميت اللي الأرشيف
في الـRelease متثبت عليه (الكوميت بالظبط: `git rev-parse handover-2026-12-11`).

---

## 1. الخدمات والموارد

| المورد | الاسم | ملاحظات |
|---|---|---|
| الواجهة (ثابتة) | Cloudflare Pages — مشروع `cashloop` | https://cashloop.pages.dev |
| الـAPI | Cloudflare Worker — `cashloop-api` | https://cashloop-api.cashloop.workers.dev |
| الداتابيز | Cloudflare D1 — `cashloop` | الـ`database_id` في `cloudflare/wrangler.toml` |
| المساعد | Google Gemini (عبر مفتاح في الـWorker) | أسماء الموديلات في `GEMINI_MODEL` |
| الكلام | Gemini TTS عبر مسار `/tts` | مقفول لو `TTS_ENABLED` مش `1` |
| الريبو | GitHub — `magdykyrillos727-create/cashloop` | الفرع `main` هو المصدر |

الواجهة بتتكلم مع الـWorker على `SITE_ORIGIN`، والـWorker بيسمح بالـCORS لأصل الواجهة بس.

الحسابات والصلاحيات ومين مالك كل مورد ومين مالك كل مفتاح، وإزاي تضيف مبرمج جديد: `handover/ACCESS.md`.

---

## 2. المتطلبات

- Node.js 20+ و`npm`
- Python 3.10+ (سكربتات الكتالوج والصور)
- `npx wrangler@3.114.0` — الإصدار مثبَّت في `cloudflare/ops/deploy.sh`، ومستخدم في كل السكربتات. متغيّروش من غير ما تجربوا.
- توكن Cloudflare بصلاحيات: Workers Scripts (Edit)، D1 (Edit)، Pages (Edit)، Account settings (Read). `deploy.sh` بيتحقق من الصلاحيات بنفسه قبل أي نشر (`check_scopes`).

---

## 3. متغيرات البيئة والأسرار

### 3.1 متغيرات عادية (في `cloudflare/wrangler.toml` تحت `[vars]`)

| الاسم | القيمة الافتراضية | بيعمل إيه |
|---|---|---|
| `SITE_ORIGIN` | `https://cashloop.pages.dev` | الأصل المسموح له في CORS |
| `TTS_ENABLED` | `1` | لو مش `1` مسار `/tts` بيرجع 404 |
| `GEMINI_MODEL` | `gemini-3.6-flash,gemini-3.5-flash,gemini-3.1-flash-lite` | ترتيب الموديلات، الأول هو الأساسي |
| `AI_SEARCH_INDEX` | `1` | البحث بالمؤشر الجاهز بدل الفحص الكامل |
| `TTS_DAILY_CAP` | `60` | أقصى عدد نداءات TTS في اليوم |
| `BUILD_COMMIT` | (اختياري) | بيتعرض في `/health` للتأكد من الكوميت اللي شغال |
| `VOICE_MOCK_JSON` | (اختياري) | رد صوتي ثابت للاختبارات، مش للإنتاج |

### 3.2 أسرار (مش في الريبو — تتحط بأمر واحد لكل واحد)

| الاسم | بيستخدمه | إيه اللي يحصل من غيره |
|---|---|---|
| `GEMINI_API_KEY` | `assistant.js` و`tts.js` | المساعد بيرد من البحث بتاعه بس (مش موديل، مش بيكلم)، و`/tts` مقفول |
| `PROBE_KEY` | مسار `/_probe` في `index.js` | مسار التشخيص بيرجع 404 |
| `GITHUB_DISPATCH_TOKEN` | `staff.js` (تشغيل workflow من اللوحة) | زر التشغيل في لوحة الموظفين مش هيشتغل |
| `CLOUDFLARE_API_TOKEN` | النشر فقط (بيتقرأ من ملف، مش من الريبو) | مش هتقدر تنشر |

```bash
cd cloudflare
npx -y wrangler@3.114.0 secret put GEMINI_API_KEY
npx -y wrangler@3.114.0 secret put PROBE_KEY
npx -y wrangler@3.114.0 secret put GITHUB_DISPATCH_TOKEN
```

ممنوع تحط أي قيمة سر في ملف متتبَّع في git أو في رسالة شات. القيم بتتحط بالcommand فوق أو من إعدادات Pages.

---

## 4. التشغيل والاختبار محليًا

```bash
cd cloudflare
npm install                # better-sqlite3 وqrcode-reader للاختبارات
node run_tests.mjs         # كل الاختبارات المحلية
```

- `run_tests.mjs` بيلقط كل `test_*.mjs` — **16 ملف** — وبيمشّيهم كلهم في عملية واحدة، والأمر بيرجع فشل لو
  واحد فيهم فشل. مفيش ملف بيتخطى، ومفيش واحد فيهم محتاج مفتاح ولا نت ولا حساب Cloudflare: كلهم بيبنوا
  داتابيز SQLite مؤقتة من `migrations/` وبيشغّلوا `worker.fetch` الحقيقي على `better-sqlite3`.
- `test_photos.mjs` فيه فحص بيقرا الكتالوج المبني في `site/out`. لو مش عامل بناء (زي الحزمة اللي بتتسلّم،
  لأنها بتشحن المصدر مش ناتج البناء) الفحص ده بيقول إنه محتاج بناء وبيتخطى نفسه بدل ما يفشل. عشان يشتغل
  كامل: `python3 site/build.py && ./site/assemble.sh` قبله.
- أي تعديل في `site/index.html` بيتأثر على اختبارات الواجهة اللي بتقرا الملف نفسه (`test_cart_price.mjs`، `test_cart_shell.mjs`، `test_shelf_render.mjs`).

### 4.1 جدول الاختبارات

| الملف | بيغطي إيه |
|---|---|
| `test_assistant.mjs` | المساعد: الكتالوج بيرد والموديل بيتكلم بس |
| `test_auth.mjs` | الحسابات والجلسات |
| `test_cart_estimate.mjs` | تقدير السلة: «تقدير» على الإجمالي، التأكيد مقفول، «جرّب تاني»، ومفيش أوردر |
| `test_cart_price.mjs` | تأكيد الطلب: مطابق، سعر اتحرك، سيرفر واقع، estimate مقفول |
| `test_cart_shell.mjs` | درج السلة: مفيش مايك، بيفتح على الضغطة |
| `test_deliver_auth.mjs` | مين مسموح له يعلّم الطلب «اتسلّم» |
| `test_direct_confirm.mjs` | السيرفر: قراءة `IN` واحدة، حساب في الذاكرة، 409 من غير كتابة |
| `test_order_auth.mjs` | مسار الطلب تحت جلسة حقيقية |
| `test_pass.mjs` | باقة التوصيل 30ج / 15 توصيلة |
| `test_photos.mjs` | كل صورة بتتخدم من المشروع نفسه |
| `test_shelf_render.mjs` | كارت الرف: ملابس/لون واحد/شريط وعلبة/منتج عادي |
| `test_site_auth.mjs` | ربط تسجيل الدخول في الواجهة |
| `test_tools.mjs` | أدوات المساعد (41 فحص) |
| `test_tts.mjs` | مسار `/tts` من غير موديل ومفتاح (18 فحص، أوفلاين زي باقي السويت) |
| `test_unit_lines.mjs` | سطر «الوحدة»: وحدة عربية وعدد، ومفيش «;» ولا «/» ولا عشري إلا مع وحدة قياس |
| `test_units.mjs` | الوحدات: «20 قرص» مش كمية، والاسم زي ما هو |

---

## 5. البناء والنشر

كل النشر بيمر من `cloudflare/ops/deploy.sh`. ممنوع `wrangler deploy` يدوي، لأن السكربت هو اللي بيشغّل الاختبارات وبيتحقق من التطابق.

```bash
cd cloudflare
CLOUDFLARE_TOKEN_FILE=/path/to/token bash ops/deploy.sh <target>
```

| الـtarget | بيعمل إيه |
|---|---|
| `migrate` | بيشغّل `migrate.py --remote` (كل الـmigrations الجديدة على D1) |
| `seed` | بينفّذ `seed.sql` على D1 (بيانات أساسية) |
| `worker` | اختبارات → نشر الـWorker → `parity.sh` |
| `pages` | اختبارات → نشر الـWorker → `build.py` (كتالوج جديد) → `assemble.sh` → نشر Pages → `parity.sh` |
| `pages-shell` | نفس `pages` بس من غير إعادة بناء الكتالوج (بيستخدم `site/out/data` الموجود) — للتعديلات في الواجهة بس |
| `verify` | فحوصات بدون نشر |

شروط مسبقة: الشغل مدفوع على `main` (السكربت بيرفض غير كده)، والاختبارات خضراء، والتوكن موجود.

### القاعدة الثابتة: GitHub الأول، والنشر بعده

**أي تحديث يروح على GitHub قبل أي نشر، من غير استثناء.** السكربت بيفرض ده بنفسه (`require_pushed`): لو الشغل
مش متكوم، أو `HEAD` مش مساوي `origin/main`، بيرفض قبل ما يلمس كلاودفلير. السبب إن اللي شغال لازم يبقى كوميت
مقروء، و`ops/parity.sh` يقدر يثبت إن اللينك بيحمل نفس الكوميت.

الترتيب الصح:

```bash
git push origin <branch>              # الكود يظهر على GitHub الأول
git checkout main && git merge --ff-only <branch>
git push origin main
bash ops/deploy.sh worker             # بيرفض لو HEAD ≠ origin/main
```

### إزاي نقيس (والأدوات المؤقتة)

الأرقام اللي اتبنى عليها القرار (الدقة 91.1% / 5.6%، تحميل الفهرس 144 مللي، الـheap 36.6 → 53.5 ميجا، ٢١ ألف سؤال)
مسجّلة في الملخصات وفي كوميتات القياس على الفرع. أدوات القياس نفسها (سكربتات CPU والذاكرة ودفعات الأسئلة) كانت
**مؤقتة واتشالت قبل الـpush** عشان الريبو يفضل كود منتج. أي حد عايز يعيد رقم منها يبنيه من التستات: `test_first_try.mjs`
هو اللي بيطلع الدقة على العينة الكاملة، و`test_skeleton_pack.mjs` / `test_skeleton_real.mjs` بيغطوا الفهرس.

### الفهرس المولّد قبل التشغيل

`cloudflare/src/skel_data.generated.js` هو الفهرس (١٢ ميجا بايتات) ومتتبَّع في git عشان أي clone يشتغل من غير بناء.
`src/skel_data.js` بيستورده، ولو الملف مش موجود (clone ناقص أو build ناقص) الـWorker بيبني نفس الفهرس من D1 عند
أول استخدام — فالتستات بتشتغل في الحالتين.

قبل أي نشر، `bash ops/deploy.sh index` بيبنيه من صفوف D1 الحية:

```bash
npx wrangler d1 execute cashloop --remote --json \
  --command "SELECT id, name_ar, name_en, merchant_id, in_stock, COALESCE(hidden,0) AS hidden FROM products" > /tmp/live-rows.json
node scripts/build_index_module.mjs --from-json /tmp/live-rows.json --bin --out src/skel_data.generated.js
```

و`ops/deploy.sh worker` و`pages` بينادوا الخطوة دي تلقائيًا قبل الرفع.

### الرجوع لنسخة قديمة (rollback)

كل نسخة منشورة ليها وسم (tag) في الريبو، والرجوع منها بياخد ثواني:

```bash
# الوسوم الموجودة
git tag -l 'known-good-*' 'release-*'

# ١. شوف النسخ المنشورة على كلاودفلير (الأحدث فوق)
npx wrangler@latest deployments list --name cashloop-api

# ٢. ارجع للنسخة اللي قبل الأخيرة (أو لنسخة محددة بالـid)
npx wrangler@latest rollback --name cashloop-api
npx wrangler@latest rollback <version-id> --name cashloop-api

# ٣. تأكد إن اللي شغال بقى الكوميت القديم
curl -s https://cashloop-api.cashloop.workers.dev/health
```

الزمن: **١٠-٢٠ ثانية**. كلاودفلير بتحتفظ بالنسخ، فالعودة للنسخة الجديدة بنفس الأمر — مفيش إعادة بناء.
الرفع بتاعنا Worker بس (مفيش تغيير في Pages ولا migrations)، فالرجوع مش محتاج خطوة زيادة.

الوسوم المرجعية: `known-good-3e8890d2` (النسخة اللي كانت شغالة قبل نشرة الفهرس).

فيه كمان نشر من GitHub نفسه: `.github/workflows/tests.yml` بيشغّل السويت على كل push وpull request،
و`.github/workflows/publish.yml` بيبني الكتالوج وينشر على Pages لما لوحة الموظفين تطلبها. الـsecrets
اللي محتاجينها والتفاصيل في `handover/ACCESS.md` قسم 3.

`ops/parity.sh` بيقارن كل ملف متخدم على الحي بالنسخة اللي في الريبو، وكمان كوميت الـWorker. لو طلع `PARITY FAILED` بعد نشر ناجح، ده غالبًا سباق كاش في CDN: استنى 20 ثانية وأعد نفس الأمر — بيرجع `PARITY OK` من غير أي تغيير.

---

## 6. الداتابيز

- الـschema بالكامل في `cloudflare/migrations/0001..0020` (20 ملف) — دي المصدر، مش أي ملف تاني.
- `cloudflare/seed.sql` فيه البيانات الأساسية (متاجر، إعدادات، منتجات بداية).
- الجداول الأساسية: `merchants`، `products`، `product_variants`، `product_aliases`، `store_sections`، `carts`، `cart_items`، `orders`، `order_items`، `order_events`، `users`، `addresses`، `wallet_entries`، `delivery_passes`، `cashback_rules`، `settings`، `model_usage`، `staff_tokens`، `staff_edits`، `login_attempts`، `import_runs`، `import_rows`، `import_skus`، وكمان جداول البحث `products_fts`.

```bash
# نسخة احتياطية (SQL كامل)
cd cloudflare
npx -y wrangler@3.114.0 d1 export cashloop --remote --output backup/cashloop-$(date +%F).sql
# استرجاع
npx -y wrangler@3.114.0 d1 execute cashloop --remote --file=backup/cashloop-YYYY-MM-DD.sql
```

تفاصيل النسخ والاسترجاع والتحقق: `cloudflare/ops/backup-and-restore.md`، ولحظة الانتقال: `cloudflare/ops/cutover-reconciliation.md`.

**الحد المجاني:** D1 عندها حد قراءة يومي. لو الرد جه `D1_ERROR: ... exceeded D1's free tier daily row read limit` (كود 7500) فالقراءات بتترفض لحد منتصف الليل UTC. الاختبارات المحلية مش بتتأثر.

---

## 7. الكتالوج (البيانات اللي الواجهة بتقراها)

```bash
cd cloudflare
python3 scripts/export_catalogue.py /tmp/catalogue.json     # من D1
python3 site/build.py                                        # يبني site/data من الكتالوج
./site/assemble.sh                                           # يجمع site/out (html + js + css + img + data)
```

- `export_catalogue.py` هو الطريق الرسمي: الكتالوج بيتصدّر من D1 لملف JSON. للشغل أوفلاين: `CATALOGUE_JSON=/path/file.json python3 site/build.py`.
- `site/build.py` بيكتب shards في `site/data` (مجلد لكل متجر) — الواجهة بتقراها من غير أي API.
- `assemble.sh` بيجمع `site/out` وينسخ الصور والخطوط من `public/`، وبيستقبل فلاج `--allow-external-refs` للـshell بس.
- `scripts/check_no_loss.py` بيتأكد إن عدد المنتجات والصور في البناء مطابق للكتالوج قبل النشر.

---

## 8. الصور والربط

- صور الموقع الحالي: `cloudflare/public/img` — منها `products/` (13,181 ملف)، `char/` (شخصية المساعد)، و`placeholder.svg` و`fb-hyper.svg` و`fb-pharmacy.svg`.
- **ملف الربط:** `cloudflare/public/img/bindings.json` — 28,225 مدخل، المفتاح id المنتج والقيمة مسار الصورة (مثال: `"10000": "/img/products/hyper/10000.webp"`). ده اللي بيمنع الصور إنها تضيع لما الكتالوج يتغير.
- الصورة بتتربط بكود ثابت (باركود ← sku ← id)، مش بترتيب الصف في الشيت: `scripts/imageresolve.py`.
- `scripts/check_images.py` فيه **فحصين منفصلين**: (1) الملف المذكور مش موجود، (2) المرجع خارجي (`http(s)://`). المرجع الخارجي فشل، إلا لو اتبعت `--allow-external-refs` (بيستخدمها `pages-shell` بس وبيطبع تحذير).
- سكربتات مساعدة: `sync_images.py` (تنزيل صور من مصدر)، `copy_referenced_images.py`، `image_bind.py` (توليد `bindings.json`).
- صور النسخة القديمة موجودة في `public/` بجذر الريبو (17,914 ملف) — مش مستخدمة في بناء الموقع الحالي.

---

## 9. الفلوس: الأسعار، الكاش باك، المحفظة

كل الأرقام دي في الكود أو في جدول `settings`، ومفيش رقم بيتحسب في المتصفح كمرجع نهائي.

| القاعدة | القيمة | المكان |
|---|---|---|
| رسوم التوصيل | 2,000 قرش (20 ج) | `DELIVERY_FEE` في `src/index.js` و`settings.delivery_fee_cents` |
| الكاش باك | 300 نقطة أساس = 3% | `settings.cashback_bp` و`merchants.cashback_bp` |
| باقة التوصيل | 3,000 قرش (30 ج) مقابل 15 توصيلة | `PASS_PRICE_CENTS` و`PASS_DELIVERIES` في `src/passes.js` |
| حد الموديل اليومي | 20 نداء لكل موديل | `settings.model_daily_limit_order` |

- **الكاش باك على المدفوع كاش بس.** الرصيد المحفوظ والباقة مش بيكسّبوا كاش باك.
- **المحفظة** قيود في `wallet_entries`، مفيش رصيد سالب، ومفيش خصم أكبر من الرصيد.
- **الباقة** عدد توصيلات مش فلوس: مش بتشتري سلع، وبتتخصم توصيلة لكل طلب، وبتتفعّل من الأدمن بعد ما التحويل يوصل.
- **تأكيد الطلب:** الصفحة بتبعت السطور اللي على الشاشة (منتج + وحدة + كمية + السعر المعروض)، والسيرفر بيعمل **قراءة واحدة `WHERE id IN (...)`** للأسعار، بيحسب الإجمالي والتوصيل والكاش باك **في الذاكرة**، وبيكتب الطلب في batch واحد بس لو الأرقام مطابقة. لو سعر اتحرك: `409 {rule:'price_changed', lines:[...]}` ومفيش أي كتابة.
- **ممنوع اختراع سعر:** سعر الوحدة من الـvariant، والصنف اللي سعره عند الطلب بيفضل من غير سعر، والصورة/الاسم ما بيغيروش سعر.
- **اسم منتج مش موجود في الرف** → «مش متاح». مفيش بديل ولا دواء بديل.

---

## 10. المساعد الصوتي وTTS

- العقل: `src/assistant.js` — بيفهم الطلب، بيختار أداة، ويرد. الأدوات نفسها في `src/tools.js` (`runToolLoop`) ومغطاة بـ`test_tools.mjs`.
- الموديلات: `GEMINI_MODEL` (لستة بترتيب الأولوية). المفتاح `GEMINI_API_KEY`.
- الحد اليومي لكل موديل في `settings.model_daily_limit_order`، والاستخدام بيتسجل في `model_usage` — التطبيق بيعرف امتى صرف حصة اليوم وبيقف.
- الصوت: `/tts` بيحوّل الرد لكلام، مقفول بـ`TTS_ENABLED` ومحدود بـ`TTS_DAILY_CAP`.
- التشخيص: `GET /_probe` بهيدر `x-probe-key: $PROBE_KEY`.
- في الواجهة: `site/voice2.js` (المايك والتحويل) و`site/char.js` (الشخصية). السلة نفسها **ما بتطلبش المايك** أبدًا.

---

## 11. مشاكل شائعة

| العرض | السبب | الحل |
|---|---|---|
| `D1_ERROR ... 7500` | الحد اليومي للقراءة | استنى منتصف الليل UTC، أو قلّل القراءات |
| `PARITY FAILED` بعد نشر ناجح | سباق كاش في CDN | استنى 20 ثانية وأعد `deploy.sh` |
| صفحة قديمة في المتصفح | كاش المتصفح | افتح `?x=<commit>` أو hard reload |
| المساعد مش بيرد | `GEMINI_API_KEY` مش متظبط أو الحصة خلصت | `secret put` أو استنى تصفير الحصة |
| `/tts` بيرجع 404 | `TTS_ENABLED` مش `1` | ظبط المتغير وأعد النشر |
| الرف فاضي وخطر في الكونسول | خطأ JS في رسم الكارت | `node test_shelf_render.mjs` بيمسكه |
| صور مش ظاهرة بعد بناء | `check_images.py` فشل أو `bindings.json` قديم | راجع تقرير البناء وأعد `image_bind.py` |

---

## 11.1 قاعدة: ممنوع رفع الكتالوج في وقت العمل

D1 على الخطة المجانية عنده **100 ألف صف كتابة في اليوم**. رفع الكتالوج كامل (48,701 صف + 5,817 صف بيتخبّوا) بياخد
الحصة كلها في دقايق، وبعدها **أي طلب من أي عميل بيرجع 503** لحد منتصف الليل UTC (2:00 ص بتوقيت القاهرة). حصل ده
الليلة 18 ديسمبر، وكل محاولة طلب كانت بترجع خطأ.

القاعدة:
- رفع الكتالوج **بعد 2:00 ص القاهرة** فقط، أو على قاعدة D1 منفصلة للاختبار.
- أي عملية كتابة جماعية (upsert · تصحيح أسعار · إعادة بناء الرف) تتقدّر قبلها بعدد الصفوف: لو هتعدّي نص الحصة، تتأجل.
- قبل أي رفع، اسأل: هل فيه عميل بيفتح التطبيق دلوقتي؟ لو أيوه، أجّل.

علامة إن الحصة خلصت: أي كتابة بترجع `D1_ERROR … exceeded … daily row write limit`، والتطبيق بيقول للعميل
«الخدمة مشغولة دلوقتي، جرّب تاني بعد شوية» (503 · code=busy) — الرسالة دي مقصودة، مش عطل.

---

## 11.2 قواعد مسار الطلب (19 ديسمبر) — تغييرات سلوك لازم تُعرف

كل دي اتحادت في `src/orders.js` و`src/wallet.js` و`src/index.js`، ومتحقَّق منها محليًا بأمر واحد:
`node cloudflare/test-orders-local.mjs` (13 اختبار، من غير شبكة ومن غير لمس اللايف).

1. **الدفع من المحفظة بقى جوه نفس معاملة الطلب.** شرط الرصيد و`SPEND` بقوا في نفس `batch` مع صف الطلب، فمستحيل
   يبقى فيه طلب `placed` مدفوعش، أو فلوس اتخصمت من غير طلب.
2. **`POST /api/orders` بقى بيدور بنفس حماية `/orders/direct`**: `idem_key` و`shown_total` إجباريين، ومن غيرهم
   بيرجع 400 برسالة صريحة. أي عميل قديم مش بيبعتهم هيوقف — عن قصد.
3. **مسار الإرجاع موجود:** `POST /api/orders/:public_id/return`. الطلب اللي عدّى `packed` مينفعش يتلغي، بس يترجع:
   الحالة بتبقى `returned`، وبيتكتب `REFUND` واحد (و`CLAWBACK` لو الكاش باك كان اتصرف بعد التسليم) بنفس
   `idem_key`، فالإرجاع التاني مابيحرّكش فلوس. **الإرجاع كامل بس** (طلب بسطور = 400 `full_return_only`).
   الـCLAWBACK ممكن يخلّي الرصيد سالب، وصفحة المحفظة بتقول «عليك X» بدل ما تعرض سالب وخلاص.
4. **رقم الموبايل على الطلب** (`orders.phone`, هجرة `0031`) والعنوان إجباري (5 حروف على الأقل).
   الرقم **اختياري ما لم يكن `PHONE_REQUIRED=1`**: رقم مبعوت لازم يكون صح (400 `phone_invalid` لو غلط)،
   ومفيش رقم = الطلب بيمشي عادي لغاية ما الباندل الجديد ينتشر وبعدها نقلب الفلاج لـ1.
   الفورمات المقبولة: `01xxxxxxxxx` · `+201…` · `00201…` · `1xxxxxxxxx`، والمخزّن دايمًا 11 رقم.
   صفحة الطلب بتسأل عن الرقم جنب العنوان وبتخزنه في `localStorage.tel`.
5. **سلة من أكتر من محل:** طلب محل واحد مابيشيلش سطور المحل التاني — بتفضل في السلة، والرد بيرجع
   `not_ordered` + `not_ordered_note` بأسماء اللي فضل. السلة بتتقفل بس لما تفضى.
6. **كاش باك الضيف بيتحوّل عند التسجيل — بالرقم مش بالجهاز:** `adopt` بينقل `wallet_entries` و`orders` من
   `guest:<device>` للحساب في `batch` واحد، **بس للأوردرات اللي رقمها = رقم الحساب اللي بيسجّل**. جهاز مشترك
   مابقاش خطر: اللي بيسجّل بياخد فلوسه هو بس. مفيش رقم على الحساب = مفيش نقل (بيرجع `skipped: 'no_phone'`).
7. **حد أقصى 20 طلب في اليوم** (`env.ORDER_DAILY_CAP`) بمفتاحين بيهم العميل: **المستخدم/الجهاز** و**رقم الموبايل**
   — أي واحد فيهم يعدّي الحد بيرفض الطلب (429 · `rule: order_cap` · `blocked_by: customer|phone`).
   **عنوان الشبكة إشارة مش حد**: بيتخزن في `orders.client_ip` وبيترجع في الرد (`ip_orders_24h`) للمراجعة،
   بس مابيرفضش حد — بيت/كافيه/محل بيتشاركوا نفس العنوان، وحد عليه كان هيقفل الطلبات على كل اللي فيه.
   السبب: حصة الكتابة اليومية على D1 مشتركة بين كل العملاء.
8. `x-user-id` اتشال من `access-control-allow-headers` (مكانش بيتقرا في أي حتة).

**ترتيب النشر (اتفق عليه مع المراجعة):**
1. هجرة `0031_orders_phone.sql` لوحدها — العمودين `phone` و`client_ip` nullable، فالـWorker القديم مش بيتأثر.
2. الباندل (`site/`) والـWorker **مع بعض في نفس الدورة** — باندل قديم مع Worker جديد = 400 لكل طلب من `/orders`
   (اللي مابيبعتش `idem_key`)، والرقم بيبقى اختياري في النشر ده.
3. بعد ما يتأكد إن الباندل الجديد منتشر (الرقم بيتبعت)، `PHONE_REQUIRED="1"` في `wrangler.toml` ونشر تاني.
التحقق المحلي قبل أي نشر: `node cloudflare/test-orders-local.mjs` (23 اختبار، من غير شبكة).

---

## 11.3 طبقة الحقول (fields v7) — من السكربت للنشر

المصدر الوحيد للحقول الأربعة (`form` · `strength` · `strength_alt` · `pack_count`) هو
`cloudflare/scripts/fields_v7.py`. البناء بيقرا ناتجه من `cloudflare/data/fields_by_sku.csv`.

```bash
python3 cloudflare/scripts/fields_v7.py --out cloudflare/data/fields_by_sku.csv
cd cloudflare/site && python3 build.py && ./assemble.sh    # كتالوج جديد + بصمة جديدة
```
ثم نشر Pages وبعده الـWorker (نفس دورة النشر العادية).

قواعد ثابتة في السكربت: حدود الكلمة على التوكنزر · ممنوع استنتاج الشكل من مل/جم · الشكل للصيدلية بس ·
المقاس الملاصق لكلمة الشكل · الاسم العربي هو المرجع والإنجليزي يكمّل بس · التعارض = نفس الوحدة بقيمتين مختلفتين ·
القوس بيتحفظ في `strength_alt` · العلبة «1» مش بيانات (بتتمسح ومابتتعرضش) · اللي مش متأكد بيتعلّم `unverified`
ومابيمنعش نتيجة البحث.

---

## 12. اللي محتاج قيم أسرار حقيقية عند التسليم

`GEMINI_API_KEY`، `PROBE_KEY`، `GITHUB_DISPATCH_TOKEN`، و`CLOUDFLARE_API_TOKEN` (للنشر).
كلهم بيتحطوا بأوامر `wrangler secret put` أو من إعدادات المشروع — مش في الريبو، ومش في أي ملف في الحزمة.
