# (قديم — مش للاستخدام) Deploying Cashloop to Cloudflare

> **الملف ده مهجور.** كان دليل النشر قبل ما `ops/deploy.sh` يبقى البوابة الوحيدة.
> أوامره القديمة (تطبيق الـmigrations من wrangler مباشرة، و`wrangler deploy` بإيدك) بتكسر المشروع دلوقتي:
> `migrations apply` بيعيد تشغيل كل الملفات ويموت على أول `duplicate column`، و`wrangler deploy` اليدوي
> بيتخطى الاختبارات وفحص الكوميت وترتيب الباندل/الـWorker.
>
> **المرجع الوحيد دلوقتي:**
> - النشر: `RUNBOOK.md` §5 (`cd cloudflare && bash ops/deploy.sh <target>`)
> - الـmigrations: `RUNBOOK.md` §6 (`python3 migrate.py --remote`)
> - الصلاحيات والوصول: `handover/ACCESS.md`
>
> سايبين الملف موجود عشان أي لينك قديم ما يبقاش 404، ومحتواه اتشال عن قصد.
