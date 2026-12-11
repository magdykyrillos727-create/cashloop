# خريطة الحزمة — إيه اللي فين

اقرأ بالترتيب ده: `RUNBOOK.md` (التشغيل) ← `handover/ACCESS.md` (الحسابات والصلاحيات) ← `handover/SCHEMA.md` (الداتابيز) ← `handover/ASSISTANT.md` (المساعد) ← `handover/TESTS.md` (الاختبارات وتغطيتها).

## الكود

| المسار | إيه ده |
|---|---|
| `cloudflare/src/index.js` | الـWorker: الراوتينج، `/quote`، `/orders/direct`، `/health`، `/_probe`، `/tts` |
| `cloudflare/src/orders.js` | منطق الطلب والتسعير والكاش باك |
| `cloudflare/src/staff.js` | لوحة التاجر والأدمن: المنتجات، الأسعار، الأوردرات، التقارير، الاستيراد |
| `cloudflare/src/wallet.js` | المحفظة والقيود |
| `cloudflare/src/passes.js` | باقة التوصيل |
| `cloudflare/src/auth.js` | الحسابات والجلسات |
| `cloudflare/src/tools.js` | أدوات المساعد (`runToolLoop`) |
| `cloudflare/src/assistant.js` | عقل المساعد: البرومبت، اختيار الأداة، الرد |
| `cloudflare/src/tts.js` | تحويل الرد لكلام |
| `cloudflare/site/index.html` | واجهة العميل: الصفحات، درج السلة، الفاتورة، التأكيد |
| `cloudflare/site/static-api.js` | طبقة الـAPI في المتصفح: بتقرا الكتالوج الثابت وبتسعّر من الصفحة لما السيرفر ما يردش |
| `cloudflare/site/voice2.js` + `char.js` | المساعد الصوتي وشخصيته |
| `cloudflare/site/staff.js` | واجهة لوحة الموظفين |

## البيانات

| المسار | إيه ده |
|---|---|
| `cloudflare/migrations/0001..0020_*.sql` | الـschema — المصدر الوحيد |
| `cloudflare/seed.sql` | بيانات أساسية (متاجر، إعدادات، بداية منتجات) |
| `cloudflare/data/*.sql` | تغييرات مسمّاة على الداتا (زي أقسام مطعم) |
| `cloudflare/site/data/` | shards الكتالوج اللي الواجهة بتقراها (مجلد لكل متجر) |
| `data/` | exports المصدر: كتالوج الهايبر، seed الصيدلية، ملفات الاستيراد |
| `cloudflare/public/img/bindings.json` | ربط id المنتج بمسار الصورة (28,225 مدخل) |

## البناء والنشر

| المسار | إيه ده |
|---|---|
| `cloudflare/ops/deploy.sh` | بوابة النشر الوحيدة |
| `cloudflare/ops/parity.sh` | مقارنة الحي بالريبو |
| `cloudflare/ops/deploy-cloudflare.md` | تفاصيل النشر |
| `cloudflare/ops/backup-and-restore.md` | النسخ والاسترجاع |
| `cloudflare/ops/cutover-reconciliation.md` | مطابقة لحظة الانتقال |
| `cloudflare/site/build.py` | الكتالوج → `site/data` |
| `cloudflare/site/assemble.sh` | تجميع `site/out` |
| `cloudflare/scripts/*.py` | تصدير الكتالوج، فحص الصور، الربط، منع الفقد |

## الاختبارات

`cloudflare/run_tests.mjs` + `cloudflare/test_*.mjs` (16 ملف) — التفاصيل في `handover/TESTS.md`.
