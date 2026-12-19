# ACCESS — الحسابات والصلاحيات والمفاتيح

مين مالك كل حاجة، إيه اللي ينفع يتنقل، وإيه اللي لازم يتعمل جديد. مفيش أي قيمة سر في الملف ده ولا في
أي ملف في الحزمة: كل اللي هنا أسماء وصلاحيات ومعرّفات موارد، مش مفاتيح.

آخر تحديث: 2026-12-19 — نفس كوميت التسليم الموسوم `release-2026-12-19`.

---

## 1. الموارد ومين مالكها

| المورد | المعرّف | المالك دلوقتي | ينفع يتنقل زي ما هو؟ |
|---|---|---|---|
| GitHub repo | `magdykyrillos727-create/cashloop` (private، الفرع `main`) | حساب GitHub الشخصي لصاحب المشروع | **الريبو نفسه ينفع**: collaborator أو نقل ملكية. القرار لصاحبه، وبيتعمل من حسابه. |
| Cloudflare account | `219423902723dc3f9f042ebc8a9d6516` | حساب Cloudflare الشخصي لصاحب المشروع | الحساب ما بيتنقلش بمفتاح. الطريق: دعوة المبرمج عضو في الحساب، أو نقل الموارد لحساب تاني. |
| Cloudflare Worker | `cashloop-api` | جوه نفس الحساب | بيتنقل مع الحساب. |
| Cloudflare Pages project | `cashloop` (ينشر من `site/out` على الفرع `main`) | جوه نفس الحساب | بيتنقل مع الحساب. |
| Cloudflare D1 | `cashloop` — `database_id = afba0d2c-0e03-4a5e-ac9c-9e137ff162ca` (في `cloudflare/wrangler.toml`) | جوه نفس الحساب | بيتنقل مع الحساب/الصلاحية، مش لوحده. |
| Cloudflare API token (للنشر) | مش في أي ملف؛ بيتقرا من ملف على جهاز اللي بينشر | صاحبه، ومحفوظ في الـvault بتاعه | **لأ.** التوكن بيخص المستخدم اللي عمله وقيمته بتتعرض مرة واحدة. |
| Gemini API key | مش في أي ملف؛ سر في الـWorker | مشروع Google AI Studio بتاع صاحبه | **لأ.** المفتاح بيخص مشروعه. |
| `PROBE_KEY` | سر في الـWorker | نص عشوائي، مالوش مالك | أي حد يعمل واحد جديد؛ مفيش داعي يتنقل. |
| `GITHUB_DISPATCH_TOKEN` | سر في الـWorker | توكن GitHub بتاع صاحبه | **لأ.** توكن GitHub بيخص اليوزر. |
| GitHub Actions secrets | `CLOUDFLARE_API_TOKEN` و`CLOUDFLARE_ACCOUNT_ID` في إعدادات الريبو | متحطين في إعدادات الريبو | لأ؛ بتتحط من جديد في Settings → Secrets and variables → Actions. |

**بصراحة:** مفيش ولا مفتاح من دول ينفع يتسلّم «زي ما هو» بشكل آمن، لأن كلهم مربوطين بحساب شخصي وقيمتهم
بتتعرض مرة واحدة. اللي بيتنقل فعلًا هو **الوصول**: collaborator على الريبو + عضوية في حساب Cloudflare.
بعد كده المبرمج يعمل مفاتيحه بنفسه، والقيم بتتحط في ملف/secret manager، **مش في شات ولا في إيميل**.

---

## 2. اللي المبرمج الجديد محتاجه بالترتيب

1. **الريبو:** صاحب المشروع يدخل GitHub → Settings → Collaborators → Add people، ويضيف حساب المبرمج
   بصلاحية Write على `magdykyrillos727-create/cashloop`.
2. **Cloudflare:** صاحب المشروع يدخل Cloudflare dashboard → Manage Account → Members → Invite، ويضيف
   إيميل المبرمج. لو عايز يحدّ الصلاحية: دور `Workers Admin` + `D1` + `Pages` كفاية للنشر.
3. **توكن Cloudflare للنشر (يعمله المبرمج):** My Profile → API Tokens → Create Token، بالصلاحيات:
   Workers Scripts (Edit)، D1 (Edit)، Pages (Edit)، Account settings (Read). بعدها:
   `CLOUDFLARE_TOKEN_FILE=/path/to/token bash ops/deploy.sh pages`
   (`deploy.sh` بيفحص الصلاحيات بنفسه وبيقف لو واحدة ناقصة.)
4. **مفتاح Gemini (يعمله المبرمج):** Google AI Studio → API key، وبعدها
   `npx -y wrangler@3.114.0 secret put GEMINI_API_KEY` من داخل `cloudflare/`.
5. **`PROBE_KEY`:** أي نص عشوائي طويل، `wrangler secret put PROBE_KEY`.
6. **`GITHUB_DISPATCH_TOKEN` (يعمله المبرمج):** GitHub fine-grained token على نفس الريبو بصلاحية
   `Actions: write`، وبيتحط بـ`wrangler secret put GITHUB_DISPATCH_TOKEN`.
7. **secrets الـActions:** في الريبو → Settings → Secrets and variables → Actions، يتضاف
   `CLOUDFLARE_API_TOKEN` و`CLOUDFLARE_ACCOUNT_ID` (قيمة الحساب: `219423902723dc3f9f042ebc8a9d6516`).

---

## 3. الـworkflows اللي في الريبو

| الملف | بيشتغل إمتى | بيعمل إيه | محتاج إيه |
|---|---|---|---|
| `.github/workflows/tests.yml` | أي push على `main`، وأي pull request، وباليد | `npm ci --omit=optional` في جذر الريبو، وبعدها `node run_tests.mjs` في `cloudflare/` | مفيش أسرار. السويت أوفلاين بالكامل. |
| `.github/workflows/publish.yml` | طلب من لوحة الموظفين (`repository_dispatch: catalogue-changed`) أو باليد | `python3 site/build.py` → `bash site/assemble.sh` → `wrangler pages deploy site/out` | `CLOUDFLARE_API_TOKEN` و`CLOUDFLARE_ACCOUNT_ID` في secrets الريبو. |

الـ`GITHUB_DISPATCH_TOKEN` اللي في الـWorker هو اللي بيبعت الطلب لـ`publish.yml` من زرار لوحة الموظفين؛
من غيره الزرار مش هيشتغل، والنشر اليدوي بـ`ops/deploy.sh pages` بيفضل شغال.

---

## 3.1 عمليات محتاجة مالك الحساب (مش أي حد)

| العملية | مين | ليه |
|---|---|---|
| **تسجيل migration في `d1_migrations`** على الداتابيز الحية | مالك الحساب (أو حد مفوّض بكلمة صريحة) | كتابة على اللايف. الخطوة نفسها في `RUNBOOK.md` قسم 6 |
| **تشغيل migration جديد** على الداتابيز الحية | نفس اللي فوق | كتابة على اللايف |
| **النشر** (Pages وWorker) | مالك توكن Cloudflare | التوكن مش في الريبو |
| **تغيير أي إعداد في `settings`** (سعر التوصيل، سعر الباقة) | مالك المشروع | بيغيّر فلوس العملاء فورًا |
| **تعديل الكتالوج** | مالك المشروع | الأسماء والأسعار مصدرها D1 |
| **إصدار Release / وسم (tag)** | حد عنده توكن دفع على الريبو | الوسم هو اللي بيتثبت عليه الأرشيف |

**قاعدة:** أي خطوة من دول لازم تكون **مكتوبة كخطوة صريحة في `RUNBOOK.md`** — مش حاجة حد بيعملها من دماغه.
لو لقيت خطوة بتتعمل ومش مكتوبة، ده عيب في الدوك مش في الشخص.

## 3.2 إزاي بيتعمل Release

```bash
# ١. اتأكد إن main هو اللي على الحي
curl -s https://cashloop-api.cashloop.workers.dev/api/version   # commit لازم يساوي git rev-parse HEAD

# ٢. وسم على الكوميت
git tag -a release-YYYY-MM-DD -m "التسليم <commit>"
git push origin release-YYYY-MM-DD

# ٣. Release على GitHub بأرشيف الريبو عند الوسم (بياخد الـtag كـtarget)
curl -s -X POST -H "Authorization: token $TOKEN" \
  https://api.github.com/repos/magdykyrillos727-create/cashloop/releases \
  -d '{"tag_name":"release-YYYY-MM-DD","name":"...","body":"...","draft":false}'
```

الريبو خاص، فلينك الـRelease بيفتح لصاحب الريبو والمتعاونين بس.

---

## 4. اللي ما ينفعش يحصل

- مفيش قيمة سر في الريبو ولا في الحزمة ولا في أي دوك: الأسماء بس.
- مفيش دفع ولا بطاقة ولا خطة مدفوعة: كل الخدمات على الطبقة المجانية (Workers، Pages، D1، Gemini free).
- مفيش مفتاح بيتولد من طرف تالت ويتبعت في شات. القيمة بتتحط بـ`wrangler secret put` أو من إعدادات المشروع.

---

## 5. حدود الطبقة المجانية اللي لازم تُعرف

- **D1:** حد قراءات يومي. لو الرد جه `D1_ERROR ... 7500` فالقراءات بتترفض لحد منتصف الليل UTC.
  التفاصيل والأرقام في `RUNBOOK.md` قسم 6 و11.
- **Workers / Pages:** حدود الطلبات والبناء اليومية على الطبقة المجانية.
- **Gemini:** حصة يومية لكل موديل، والتطبيق بيسجلها في جدول `model_usage` وبيقف لما تخلص.

---

## 6. حساب الدفع على الريبو (19 ديسمبر 2026)

الشغل بيترفع بـ`git push` على `main` بتوكن GitHub محفوظ في الـvault بتاع صاحب المشروع (fine-grained، صلاحية
`Contents: write` على الريبو ده بس). مفيش توكن في الريبو ولا في أي ملف دوك.
**لو التوكن ده انتهى أو اتشال:** الرفع بيقف عند `git push`، ومفيش حاجة تانية بتتأثر — البناء والنشر شغالين
بمفاتيح Cloudflare لوحدها.
