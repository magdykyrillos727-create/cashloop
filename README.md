# Cashloop

تطبيق كاشلوب: واجهة عميل (Pages) + API (Cloudflare Workers + D1) + مساعد صوتي.

**الريبو ده خاص بصاحبه. مفيش أي سر (مفتاح، باسورد، توكن) جوه الريبو — ولا لازم يتحط فيه.**
اللي محتاج صلاحيات أو مفاتيح: `handover/ACCESS.md` بيقول مين يديهالك وإزاي، بالحرف.

---

## عربي — من الصفر لحد نشر شغال

### ١. هات الكود

```bash
git clone https://github.com/magdykyrillos727-create/cashloop.git
cd cashloop
```

محتاج: **Node.js 22** و`npm`، **Python 3.10+**، و`git`. (مفيش `engines` في `package.json`، وCI بيشغّل 22 — فخليك على 22.)

### ٢. نزّل الحزم

```bash
npm ci --omit=optional                      # الجذر (أدوات مساعدة)
npm ci --prefix cloudflare --omit=optional  # الـWorker والاختبارات
```

### ٣. شغّل الاختبارات (أول حاجة تعملها، ومحتاجة نت في أول مرة بس)

```bash
cd cloudflare && node run_tests.mjs && cd ..
```

68 ملف اختبار، كلهم أوفلاين: بيبنوا SQLite مؤقتة من `migrations/` وبيشغّلوا الـWorker الحقيقي.
لو أي ملف فشل، الأمر بيرجع فشل — وهو نفسه اللي `ops/deploy.sh` بيشغّله قبل أي نشر واللي
`.github/workflows/tests.yml` بيشغّله على كل push. **الأخضر هنا هو التصريح الوحيد بالنشر.**

**ميزانيتين لزمن البحث، ومين بيحدد كل واحدة.** `test_skeleton_real` بيقيس p50/p95/max لأسئلة صوتية بعد
20 سؤال تسخين، وبيقارنهم بميزانية:

- **على جهازك: 120 مللي** (الافتراضي في الكود). ده رقم مقيس على ماكينة المطوّر، وأي تباطؤ حقيقي في الكود
  لازم يتلقط هنا الأول.
- **على GitHub Actions: 200 مللي** — GitHub بيحدد `CI=true` في كل تشغيل، والفحص بيقراها وياخد 200 لأن
  الـrunner مشترك وأبطأ من اللابتوب لأسباب مش من كودنا. (مش محتاج تعديل في الـworkflow: تعديل ملفات
  workflow محتاج توكن بـ`workflow` scope. ولو حبيت تثبت الرقم في الـworkflow، حط
  `SEARCH_LATENCY_BUDGET_MS: '200'` في خطوة السويت — بياخد الأولوية على الاتنين.) سقف الفشل الصارم فضل زي ما هو: **p95 أكتر من
  ضعف الميزانية بيفشل على أي ماكينة** (400 مللي على CI، 240 محليًا)، فالبطء الحقيقي مش بيتخبى ورا runner بطيء.
- السطر اللي بيتطبع في اللوج بيقول الميزانية المستخدمة جنب الأرقام: `latency: p50 …, p95 …, max … (budget
  …, hard …, set by SEARCH_LATENCY_BUDGET_MS | local default)` — عشان أي حد يشوف رقم مختلف يعرف ليه من غير
  ما يفتح الكود.

### ٤. شغّل التطبيق على جهازك

الـWorker:

```bash
cd cloudflare
python3 migrate.py --local                 # بينشئ D1 محلية من migrations/
npx -y wrangler@3.114.0 dev -c wrangler.dev.toml   # http://127.0.0.1:8787
curl -s http://127.0.0.1:8787/health       # {"ok":true}
```

- `wrangler.dev.toml` هو نفس `wrangler.toml` بس بيدخل من `src/dev-entry.js` (الـWorker بيصدّر ثوابت
  مسماة جانب الـhandler، و`wrangler dev` بيرفضها لو دخل من `src/index.js` مباشرة).
- محتاج بيانات تجرّب عليها؟ `npx -y wrangler@3.114.0 d1 execute cashloop --local --file=seed.sql`.

الواجهة:

```bash
cd cloudflare
python3 scripts/export_catalogue.py /tmp/catalogue.json   # أو CATALOGUE_JSON=/path/file.json
CATALOGUE_JSON=/tmp/catalogue.json python3 site/build.py
./site/assemble.sh
python3 -m http.server 8000 -d site/out                   # http://127.0.0.1:8000
```

**انتبه:** الواجهة بتكلّم الـAPI الحي على `cashloop-api.cashloop.workers.dev` افتراضيًا (`site/static-api.js`).
عشان تجرّبها على الـWorker المحلي، حط قبل السكربت في الصفحة: `window.__API_BASE = 'http://127.0.0.1:8787'`.

### ٥. عدّل حاجة

- تعديل واجهة → `cloudflare/site/`
- تعديل سلوك الـAPI → `cloudflare/src/`
- تعديل schema → **ملف migration جديد** في `cloudflare/migrations/` (ممنوع تعديل ملف قديم). الخطوات في `RUNBOOK.md` §6.

بعد أي تعديل: `cd cloudflare && node run_tests.mjs` لحد ما يبقى أخضر.

### ٦. ادفع على GitHub الأول

```bash
git add -A && git commit -m "…"
git pull --rebase origin main
git push origin main
```

**القاعدة:** أي تحديث يروح على GitHub قبل أي نشر، من غير استثناء — والسكربت بيرفض غير كده.

### ٧. انشر

محتاج توكن Cloudflare في `~/.cloudflare-token` (سطر واحد في `RUNBOOK.md` §5، والصلاحيات المطلوبة في
`handover/ACCESS.md` §2).

```bash
cd cloudflare
bash ops/deploy.sh pages     # كتالوج جديد + الواجهة + الـWorker (الترتيب الإلزامي: الباندل قبل الـWorker)
bash ops/deploy.sh worker    # الـWorker بس (بيرفض لو الباندل اللي على الحي من كوميت تاني)
bash ops/deploy.sh verify    # فحص الحي — قراءة بس، مبيكتبش حاجة
```

بعد النشر: `ops/parity.sh` بيتأكد إن اللي على الحي هو نفس اللي في الريبو. لو طلع `PARITY FAILED` بعد نشر
ناجح، استنى 20 ثانية وأعد الأمر (سباق كاش).

### ٨. لو حصلت مشكلة

- `RUNBOOK.md` §11 — مشاكل شائعة وحلولها.
- الرجوع لنسخة قديمة: `RUNBOOK.md` §5 (rollback للـWorker بالـtag).
- اللي لسه مش متأكدين منه: `handover/KNOWN-GAPS.md`. اللي لسه بيعتمد على ذاكرة حد: `handover/MEMORY-ONLY.md`.

### ٩. تحقق إن الحزمة كاملة

```bash
bash handover/handoff_check.sh
```

بيفشل لو أي حاجة من الحزمة ناقصة أو رجعت لحالة قديمة (مسار ميجريشن تاني، مسار توكن تاني، أرقام غلط في الدوك، README ناقص…).

---

## English — clone to a working deploy

**What this is:** Cashloop's storefront (Cloudflare Pages) and API (Cloudflare Workers + D1), plus the voice assistant.
No secret belongs in this repository.

**Requirements:** Node.js 22, npm, Python 3.10+, git.

```bash
git clone https://github.com/magdykyrillos727-create/cashloop.git
cd cashloop
npm ci --omit=optional && npm ci --prefix cloudflare --omit=optional
cd cloudflare && node run_tests.mjs && cd ..          # 68 files, fully offline; green here is the only licence to deploy
```

**Run it locally:**

```bash
cd cloudflare
python3 migrate.py --local                                  # local D1 from migrations/
npx -y wrangler@3.114.0 dev -c wrangler.dev.toml            # http://127.0.0.1:8787
curl -s http://127.0.0.1:8787/health                        # {"ok":true}
```

`wrangler.dev.toml` enters through `src/dev-entry.js` because `src/index.js` exports named constants beside the
default handler, and `wrangler dev` refuses to start on those. The storefront talks to the live API by default
(`site/static-api.js`); set `window.__API_BASE = 'http://127.0.0.1:8787'` to point it at your local Worker.

**Change something:** `cloudflare/site/` (storefront), `cloudflare/src/` (API), `cloudflare/migrations/` (schema —
always a new file, never an edit; see `RUNBOOK.md` §6). Re-run the suite.

**Ship it:** commit, `git pull --rebase origin main`, `git push origin main` (GitHub first, always), then:

```bash
cd cloudflare
bash ops/deploy.sh pages    # catalogue + storefront, then the Worker (bundle before Worker, always)
bash ops/deploy.sh worker   # Worker only; refuses when the live bundle is from another commit
bash ops/deploy.sh verify   # read-only live check, writes nothing
```

Put the Cloudflare token in `~/.cloudflare-token` (one line in `RUNBOOK.md` §5). The exact scopes you need, and how
to get each one from the owner's accounts, are in `handover/ACCESS.md` §2.

**Package integrity:** `bash handover/handoff_check.sh` fails when any part of the handover is missing or has drifted back.

---

## خريطة الريبو — إيه الحي وإيه القديم

| المسار | إيه ده |
|---|---|
| `cloudflare/` | **المنتج**. الـWorker + الواجهة + الـmigrations + الاختبارات + سكربتات النشر |
| `handover/` | حزمة التسليم: `ACCESS.md` · `RUNBOOK` §0 · `MEMORY-ONLY.md` · `KNOWN-GAPS.md` · `SCHEMA.md` · `TESTS.md` · `ASSISTANT.md` · `MANIFEST.md` · `handoff_check.sh` |
| `RUNBOOK.md` | دليل التشغيل الكامل (عربي) — اقرأه بعد الملف ده |
| `measure/` | أدوات وبيانات قياس البحث (كل رقم اتقال عن دقة البحث بيتولد من هنا) |
| `data/` | exports المصدر (كتالوج الهايبر، seed الصيدلية، ملفات الاستيراد) |
| `backups/` · `real.db` | نسخ قاعدة البيانات — تاريخ محفوظ، مش بتُستخدم في البناء |
| `public/` | صور النسخة القديمة (17,914 ملف) — مش مستخدمة في الموقع الحالي |
| `src/` · `boot.sh` · `.env.example` · `package.json` (الجذر) · `core-fix.diff` · `fts_bench.py` · `voicebench.js` · `test-order-cycle.js` | **قديم/مهجور**: التطبيق Node اللي كان على ApexWeave. مفيش حاجة في `cloudflare/` بتقراه. متبنيش عليه |
| `.apexweave/` · `legacy/` | بقايا الاستضافة القديمة — تاريخ بس |

**القاعدة:** لو هتعدّل حاجة، عدّل في `cloudflare/`. أي حاجة برّه قديمة إلا لو مكتوب غير كده صراحة.

## القواعد اللي ممنوع تتكسر

1. **GitHub الأول، والنشر بعده.** مفيش `wrangler deploy` بإيدك، ومفيش دفع مباشر من غير كوميت مدفوع.
2. **مفيش كتابة على الحي من سكربت فحص.** `ops/verify-live.sh` و`ops/deploy.sh verify` قراءة بس.
3. **مفيش سر في الريبو ولا في شات.** الأسماء بس؛ القيم بتتحط بـ`wrangler secret put` أو من إعدادات المشروع.
4. **أرقام الفلوس من `settings` في D1، مش من الكود ولا من المتصفح** (`RUNBOOK.md` §9.1).
5. **مفيش migration قديم بيتعدّل، ومفيش تاريخ بيتعاد كتابته، ومفيش نسخة قاعدة بيانات بتتشال من الريبو.**
