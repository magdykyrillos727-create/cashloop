#!/usr/bin/env node
// مفتاح التقييم: لكل سؤال في eval/questions_ar_300_v1.json، أنهي صنف في الكتالوج هو المقصود.
//
//   node scripts/build_eval_lock.mjs
//
// ممنوع تعديل أي سؤال عشان يطابق الكتالوج: اللي مش موجود بيفضل null، وده نفسه اللي بيقيس التغطية.
// how: exact (الاسم زي ما هو بعد التطبيع) · variant (اسم الكتالوج جواه اسم السؤال) · manual (مش بنحلّه
// آليًا، بيتسجّل null ومحدش بيعدّله بالطريقة دي في التقييم).
//
// بيقرا من site/out/data/p (الكتالوج المنشور) — مفيش شبكة ومفيش D1.
import { readdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const OUT = join(root, 'site', 'out');
const Q = join(root, 'eval', 'questions_ar_300_v1.json');
const LOCK = join(root, 'eval', 'questions_ar_300_v1.lock.json');

const fold = (s) => String(s || '')
  .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, '')
  .replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/[ىئ]/g, 'ي').replace(/ؤ/g, 'و')
  .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
  .replace(/\s+/g, ' ').trim();

if (!existsSync(Q)) { console.log('missing eval/questions_ar_300_v1.json'); process.exit(1); }
if (!existsSync(OUT)) { console.log('needs a build — site/out is not here'); process.exit(1); }

const rows = [];
for (const b of readdirSync(join(OUT, 'data', 'p')).filter((f) => f.endsWith('.json')).sort()) {
  const d = JSON.parse(readFileSync(join(OUT, 'data', 'p', b), 'utf8'));
  for (const id of Object.keys(d)) rows.push({ id: Number(d[id].id || id), name: String(d[id].name_ar || '') });
}
const byFold = new Map();
for (const r of rows) { const k = fold(r.name); if (k && !byFold.has(k)) byFold.set(k, r.id); }

const data = JSON.parse(readFileSync(Q, 'utf8'));
const lock = { version: data.version, note: 'resolved_id = الصنف في الكتالوج، أو null لو السؤال مش موجود. how: exact|variant|manual. by: build_eval_lock@1', entries: {} };
let exact = 0; let variant = 0; let none = 0;
for (const q of data.questions) {
  const want = String(q.product || '').trim();
  let resolved = null; let how = 'manual';
  if (want) {
    const w = fold(want);
    if (byFold.has(w)) { resolved = byFold.get(w); how = 'exact'; exact++; }
    else {
      const hit = rows.find((r) => fold(r.name).includes(w));
      if (hit) { resolved = hit.id; how = 'variant'; variant++; }
    }
  }
  if (!resolved) none++;
  lock.entries[q.id] = { resolved_id: resolved, how, by: 'build_eval_lock@1' };
}
writeFileSync(LOCK, JSON.stringify(lock, null, 1));
console.log(`lock: ${data.questions.length} سؤال · exact ${exact} · variant ${variant} · من غير حل ${none}`);
