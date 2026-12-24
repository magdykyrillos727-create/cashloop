# أدوات القياس (runners)

كل واحدة بتشتغل من `cloudflare/` وبتقرا `/data` من `site/out/data`، والقاعدة من `CL_DB` (الافتراضي
`/tmp/bench.db` — طريقة بنائها في `ops/BENCH-DB.md`). كلها بتشغّل **نفس محرك اللايف** (`src/index.js`)
مش نسخة تانية.

| الأداة | بتقيس إيه | التشغيل |
|---|---|---|
| `vrun_worker.mjs` | بنك الـ٢٠٠٠ سؤال على `/api/assistant` (top1/top5) | `node bank/bench/runners/vrun_worker.mjs 0 400 /tmp/w0.json` |
| `run_order_bank.mjs` | بنك الـ١٠٠ جملة طلب (سلة اتكوّنت؟ سؤال؟ غلط؟) | `node bank/bench/runners/run_order_bank.mjs --bank <bank.json> --out /tmp/r.json` |
| `dump_voice.mjs` | جسم الرد الكامل من `/api/assistant/voice` لجملة أو أكتر | `node bank/bench/runners/dump_voice.mjs 'عايز سكر'` |
| `dump_live.mjs` | نفس الحاجة على `/api/live/search` (محتاج توكن جلسة) | `node bank/bench/runners/dump_live.mjs 'بخاخ استال'` |
| `page_items.mjs` | محرك الصفحة نفسه (اللي بيشتغل في المتصفح) | `CL_ROOT=/tmp/cl/cloudflare node bank/bench/runners/page_items.mjs` |
| `one_probe.mjs` · `voice_probe.mjs` · `worker_probe.mjs` · `multi.mjs` | تحقيقات صغيرة على جملة واحدة | `node bank/bench/runners/one_probe.mjs 'الجملة'` |

**بنك الجمل المتعددة:** `bank/bench/multi-200-24dec.json` والـrunner بتاعه `bank/bench/multi_voice.mjs`
(بياخد `CL_ROOT` و`CL_DB`).

**السويت المجزّأة:** `ops/suite_chunk.mjs` — بتشغّل ملفات `test_*.mjs` بدفعات وتكتب النتيجة في
`/tmp/suite.log` عشان السويت الكاملة تعدّي أطول من مهلة أي أمر واحد:

```bash
rm -f /tmp/suite.log; node ops/suite_chunk.mjs 0 70000   # ثم  node ops/suite_chunk.mjs <NEXT> 70000
```

**مهم:** `test_1000x5.mjs` بياخد ~١١٧ ث على `N_Q=1000` و~٤٦ ث على `N_Q=400` — أطول من أي مهلة أمر،
فشغّله لوحده.
