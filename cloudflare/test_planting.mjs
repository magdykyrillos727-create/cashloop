// اختبار الغرس (طلب جيمناي ٢١ ديسمبر): المحاذاة لازم تكشف الغلط اللي بنغرسه بإيدينا.
// الأربعة لازم يعدّوا مع بعض — لو واحد فشل، كل رقم في التقرير ملوش معنى.
// بيقيس **نفس** دالة المحاذاة اللي الهارنس بيستخدمها (align.mjs)، مش نسخة تانية.
import fs from 'node:fs';
import { assignLines } from './align.mjs';

const nm = (x) => String(x || '').toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
  .replace(/[^\p{L}\p{N} ]+/gu, ' ').replace(/\s+/g, ' ').trim();
const toks = (x) => nm(x).split(' ').filter((t) => t.length > 1);
const overlap = (a, b) => {
  const want = toks(a), got = new Set(toks(b));
  const hit = want.filter((t) => got.has(t)).length;
  return hit / Math.max(1, Math.min(want.length, Math.max(1, got.size)));
};

const data = JSON.parse(fs.readFileSync('bank/bench/matrix-v2.json', 'utf8'));
const cases = data.cases.filter((c) => c.items.length >= 3 && c.items.every((it) => it.id)).slice(0, 50);

function perfect(c) {
  let cur = 0;
  return c.items.map((it, k) => {
    const i = c.text.indexOf(it.line, cur);
    const s = i >= 0 ? i : null;
    if (i >= 0) cur = i + it.line.length;
    return { item_index: k, q: it.line, start: s, end: s === null ? null : s + it.line.length,
      cart_product: { product_id: it.id, name_ar: it.name_ar } };
  });
}
const wrongCount = (c, multi) => {
  const assign = assignLines(c, multi, overlap);
  let wrong = 0;
  for (let k = 0; k < c.items.length; k++) {
    const m = assign.get(k);
    if (!m) continue;
    const cp = m.cart_product;
    if (cp && String(nm(cp.name_ar)) !== String(nm(c.items[k].name_ar))) wrong++;
  }
  return wrong;
};

const res = [];
let baseWrong = 0, baseMissing = 0;
for (const c of cases) {
  const p = perfect(c);
  baseWrong += wrongCount(c, p);
  const a = assignLines(c, p, overlap);
  baseMissing += c.items.filter((_, k) => !a.has(k)).length;
}
res.push(['سليمة', baseWrong === 0 && baseMissing === 0, `غلط ${baseWrong} · بدون سطر ${baseMissing}`]);

let swapWrong = 0;
for (const c of cases) {
  const p = perfect(c);
  const i = 0, j = p.length - 1;
  const t = p[i].cart_product; p[i].cart_product = p[j].cart_product; p[j].cart_product = t;
  swapWrong += wrongCount(c, p);
}
res.push(['بدّل سطرين', swapWrong >= 1, `غلط ${swapWrong}`]);

let dropMissing = 0;
for (const c of cases) {
  const p = perfect(c).filter((_, k) => k !== 1);
  const a = assignLines(c, p, overlap);
  dropMissing += c.items.filter((_, k) => !a.has(k)).length;
}
res.push(['اشيل سطر', dropMissing === cases.length, `بدون سطر ${dropMissing} (المتوقع ${cases.length})`]);

let dupWrong = 0;
for (const c of cases) {
  const p = perfect(c);
  p.splice(2, 0, { ...p[1], item_index: 99 });
  dupWrong += wrongCount(c, p);
}
res.push(['كرر سطر', dupWrong === 0, `غلط ${dupWrong}`]);

let randWrong = 0;
const pool = data.cases.flatMap((c) => c.items.filter((x) => x.id)).map((x) => x.name_ar);
for (const c of cases) {
  const p = perfect(c);
  const other = pool[Math.floor(Math.random() * pool.length)];
  p[0].cart_product = { product_id: -1, name_ar: other };
  randWrong += wrongCount(c, p);
}
res.push(['بدّل بمنتج عشوائي', randWrong >= cases.length * 0.8, `غلط ${randWrong} (المتوقع ≥${Math.ceil(cases.length * 0.8)})`]);

let pass = 0;
for (const [name, ok, detail] of res) { if (ok) pass++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name} — ${detail}`); }
console.log(`\n${pass}/${res.length} — ${pass === res.length ? 'المحاذاة بتكشف الغلط' : 'المحاذاة مش موثوقة: الأرقام مرفوضة'}`);
process.exit(pass === res.length ? 0 : 1);
