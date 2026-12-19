# refs/ — مراجع داخلية

الملفات هنا **مراجع داخلية للفريق**، بتستخدم في بناء جدول الأعراض (`bank/bank_ar_v4.json`).
**مش محتوى منشور**: `cloudflare/site/assemble.sh` مايقراش `refs/` خالص، ومفيش أي ملف من هنا بيطلع في
`cloudflare/site/out/` ولا بيتشحن في التطبيق ولا في الـWorker.

## الملفات

| الملف | المصدر | الترخيص — **زي ما مكتوب في الملف نفسه** | الغرض |
|---|---|---|---|
| `msf-clinical-guidelines-2024.pdf` | MSF — Clinical Guidelines, Diagnosis and Treatment Manual · ISBN 978-2-37585-276-7 | © Médecins Sans Frontières · «permission of the Copyright owner» مطلوبة للنقل | صعوبات التشخيص وحدود التحويل للدكتور |
| `msf-clinical-guidelines-2024-ar.pdf` | نفس المرجع، النسخة العربية · ISBN 978-2-37585-255-2 · 444 صفحة | © MSF · «جميع الحقوق محفوظة في جميع الدول، يمنع أي إعادة إنتاج أو ترجمة أو تعديل دون إذن مسبق» | مصطلحات الأعراض الرسمية بالفصحى (مش العامية) |
| `msf-essential-drugs.pdf` | MSF — Essential Drugs, practical guidelines | © MSF · **All rights reserved** — «No reproduction, translation and adaptation may be done without the prior permission of the Copyright owner» | الاستخدام الآمن للأدوية الأساسية |
| `who-imci-chart-booklet-2014.pdf` | WHO — IMCI Chart Booklet · ISBN 978 92 4 150682 3 | © WHO 2014 · بيوجّه لصفحة تصاريح WHO | علامات الخطر عند الأطفال والتحويل |
| `who-pocket-book-hospital-care-children-2013.pdf` | WHO — Pocket Book of Hospital Care for Children · ISBN 978 92 4 154837 3 | © WHO 2013 · **All rights reserved** | علامات الخطر والتحويل عند الأطفال |
| `who-model-formulary-2008.pdf` | WHO — Model Formulary · ISBN 978 92 4 154765 9 | © WHO 2009 · **All rights reserved** | معلومات الدوا والجرعات المرجعية |
| `who-model-formulary-children-2010.pdf` | WHO — Model Formulary for Children · ISBN 978 92 4 159932 0 | © WHO 2010 · **All rights reserved** | نفس الحاجة للأطفال |

## ملاحظة على الترخيص — مهمة

الاتنين WHO Model Formulary **مكتوب فيهم «All rights reserved» مش CC BY-NC-SA**، خلاف اللي كان متوقع.
اتأكدت من صفحة حقوق النشر في كل ملف، وملقيتش أي ذكر لـ Creative Commons في أول ٤٠ صفحة.
عشان كده كل السبعة بيتعاملوا بنفس القاعدة: **مرجع داخلي، مفيش إعادة توزيع، ومفيش نص بيتشحن في التطبيق**.
لو حد عايز يستخدم نص منهم بره الفريق، لازم تصريح من صاحب الحق.

**مش موجود هنا:** Uganda Clinical Guidelines — الوثيقة مفيهاش نص ترخيص واضح، فمش داخلة الريبو بقاعدة
«اللي ترخيصه مش واضح مايدخلش».

## قواعد استخدام

1. **مفيش نص من المراجع دي يتشحن في التطبيق** — لا في `out/`، ولا في ردود المساعد، ولا في قاعدة البيانات.
   اللي بيتشحن هو جدول الأعراض اللي اتبنى بالاستعانة بالمراجع، بعد مراجعته.
2. **مفيش إعادة توزيع**: الملفات دي في الريبو للفريق بس، ومش بتتنشر على لينك عام.
3. أي إضافة مرجع جديد: سطر في الجدول فوق بمصدره وترخيصه **زي ما مكتوب في الملف**، وبنفس القواعد.
4. لو المرجع ترخيصه مش واضح، مايتضافش لحد ما يتأكد.
