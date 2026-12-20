// node cloudflare/test_noisy_400.mjs — benchmark الـ٤٠٠ جملة عامية: v1 مقابل v2.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { matchSymptom } from './src/symptom-index.mjs';
import { buildIndex, matchV2 } from './src/symptom-match-v2.mjs';

const root = path.dirname(fileURLToPath(import.meta.url));
const table = JSON.parse(readFileSync(path.join(root, 'site', 'data', 'symptoms.json'), 'utf8'));
const bench = JSON.parse(readFileSync(process.env.BENCH || '/downloads/queries-noisy-400-d8ce3dec.json', 'utf8')).rows;
const idx = buildIndex(table);
// العناقيد اللي اندمجت: الـsid القديم بقى بيشاور على الصف اللي فضل.
let alias = {};
try {
  const rep = JSON.parse(readFileSync(path.join(root, 'bank', 'dup_merge_report.json'), 'utf8'));
  for (const m of rep.merged || []) for (const from of m.from || []) alias[from] = m.keep;
} catch (e) {}
const expectOf = (sid) => alias[sid] || sid;

function run(fn) {
  let right = 0, wrong = 0, clarify = 0, none = 0; const wrongList = [];
  for (const r of bench) {
    const m = fn(r.q);
    if (!m || (!m.sid && !m.clarify && !m.negated)) { none++; continue; }
    if (m.clarify) { clarify++; continue; }
    if (m.sid === expectOf(r.expected_sid)) right++; else { wrong++; wrongList.push(`${r.q} → ${m.sid} (المتوقع ${r.expected_sid})`); }
  }
  return { right, wrong, clarify, none, wrongList };
}
const v1 = run((q) => matchSymptom(table, q));
const v2 = run((q) => matchV2(idx, q));
let moved = 0, broke = 0;
for (const r of bench) {
  const a = matchSymptom(table, r.q), b = matchV2(idx, r.q);
  const aNone = !a || (!a.sid && !a.clarify);
  if (aNone && b && b.sid === expectOf(r.expected_sid)) moved++;
  if (a && a.sid === expectOf(r.expected_sid) && (!b || b.sid !== expectOf(r.expected_sid))) broke++;
}
console.log(`انتقلوا من «صفر» لـ«صح»: ${moved} · كانوا صح وبقوا غلط: ${broke}`);
const t1 = matchV2(idx, 'اتخن'), t2 = matchV2(idx, 'اليراضي');
console.log('اتخن →', t1 && (t1.symptom || (t1.clarify ? 'سؤال: ' + t1.ask : 'صفر')));
console.log('اليراضي →', t2 && (t2.symptom || (t2.clarify ? 'سؤال: ' + t2.ask : 'صفر')));
const pct = (n) => (Math.round((n / bench.length) * 1000) / 10) + '%';
console.log(`v1: صح ${v1.right} · غلط واثق ${v1.wrong} (${pct(v1.wrong)}) · مفيش مطابقة ${v1.none} · سؤال ${v1.clarify} (${pct(v1.clarify)})`);
console.log(`v2: صح ${v2.right} · غلط واثق ${v2.wrong} (${pct(v2.wrong)}) · مفيش مطابقة ${v2.none} · سؤال ${v2.clarify} (${pct(v2.clarify)})`);
console.log('أمثلة v1 غلط:', v1.wrongList.slice(0, 4).join(' | '));
console.log('أمثلة v2 غلط:', v2.wrongList.slice(0, 4).join(' | '));
