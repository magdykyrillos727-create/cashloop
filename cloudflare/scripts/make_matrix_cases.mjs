#!/usr/bin/env node
// مصفوفة جيمناي: ٥ مجموعات × ١٠ جمل. الطول ثابت ٥ في ٤٠ منهم، و٧ في ١٠.
// أ) كلها صيدلية · ب) ٣ أقسام · ج) بندان بلا اسم واضح · د) حدود كتير · هـ) ٧ بنود.
import Database from 'better-sqlite3';
import fs from 'node:fs';

const db = new Database(process.env.CL_DB || '/tmp/bench.db', { readonly: true });
let seed = Number(process.env.SEED || 771);
const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
const pick = (a) => a[Math.floor(rnd() * a.length)];

const rows = db.prepare("SELECT id, merchant_id, name_ar, category, price_cents FROM products WHERE in_stock=1 AND price_cents>0 AND name_ar IS NOT NULL AND length(name_ar)>=8").all();
const byCat = new Map();
for (const r of rows) { const c = r.category || 'عام'; if (!byCat.has(c)) byCat.set(c, []); byCat.get(c).push(r); }
const cats = [...byCat.keys()].filter((c) => byCat.get(c).length >= 10);
const pharmacy = cats.filter((c) => /دوا|صيدل|فيتامين|مستلزمات طبية|محاليل/.test(c));
const PH = pharmacy.length ? pharmacy : cats.slice(0, 1);

const VAGUE = ['حاجة للصداع', 'لبن', 'علبة بيض', 'شامبو', 'مناديل', 'حاجة للسخونية', 'مياه', 'جبنة', 'شاي', 'سكر'];
const PREFIX = ['عايز ', 'هات لي ', 'محتاج ', 'بص يا عم عايز ', 'معايا طلب: '];
const JOIN = [' و', ' وكمان ', ' ومعاهم ', ' وبعدين ', ' وبرضه '];
const HEAVY = [' وكمان ', ' ومعاهم ', ' وبعدين ', ' وبرضه ', ' وكمان كده '];

const item = (p, transform, line) => ({ id: p.id, name_ar: p.name_ar, category: p.category, price_cents: p.price_cents,
  merchant_id: p.merchant_id, transform, line: line || p.name_ar });
const vague = (t) => ({ id: null, name_ar: t, category: null, price_cents: null, merchant_id: null, transform: 'vague', line: t });

const cases = [];
const N200 = Number(process.env.N || 0);
function add(group, items, joiner) {
  let text = items[0].line;
  for (let k = 1; k < items.length; k++) {
    let j = joiner ? pick(joiner) : pick(JOIN);
    if (/^و/u.test(items[k].line)) j = ' وكمان ';
    text += j + items[k].line;
  }
  cases.push({ group, len: items.length, text: pick(PREFIX) + text + pick(['', ' من فضلك', ' لو سمحت']), items });
}
// أ) ١٠ جمل × ٥ بنود، كلها من أقسام صيدلية (تاجر واحد تقريبًا)
for (let n = 0; n < 10; n++) {
  const items = [];
  for (let k = 0; k < 5; k++) items.push(item(pick(byCat.get(pick(PH))), 'exact'));
  add('أ', items);
}
// ب) ١٠ × ٥ بنود من ٣ أقسام مختلفة على الأقل
for (let n = 0; n < 10; n++) {
  const use = [pick(cats), pick(cats), pick(cats)];
  const items = [];
  for (let k = 0; k < 5; k++) items.push(item(pick(byCat.get(use[k % 3])), 'exact'));
  add('ب', items);
}
// ج) ١٠ × ٥ بنود، اتنين منهم بلا اسم واضح
for (let n = 0; n < 10; n++) {
  const items = [];
  const slots = new Set([1, 3]);
  for (let k = 0; k < 5; k++) items.push(slots.has(k) ? vague(pick(VAGUE)) : item(pick(byCat.get(pick(cats))), 'exact'));
  add('ج', items);
}
// د) ١٠ × ٥ بنود بحدود كتير
for (let n = 0; n < 10; n++) {
  const items = [];
  for (let k = 0; k < 5; k++) items.push(item(pick(byCat.get(pick(cats))), 'exact'));
  add('د', items, HEAVY);
}
// هـ) ١٠ × ٧ بنود
for (let n = 0; n < 10; n++) {
  const items = [];
  for (let k = 0; k < 7; k++) items.push(item(pick(byCat.get(pick(cats))), 'exact'));
  add('هـ', items);
}
if (N200) {
  cases.length = 0;
  // ٥–٧ بنود بالظبط (طلب كيرلس ٢٠ ديسمبر: مصفوفة ١٠٠٠ جملة)، ومنتجات **مختلفة** في الجملة الواحدة.
  const sizes = N200 >= 500 ? [5, 6, 7] : [5, 5, 6, 7, 8];
  for (let n = 0; n < N200; n++) {
    const len = sizes[n % sizes.length];
    const used = new Set();
    const usedIds = new Set();
    const items = [];
    for (let k = 0; k < len; k++) {
      const fresh = cats.filter((c) => !used.has(c));
      const cat = (fresh.length && rnd() < 0.7) ? pick(fresh) : pick(cats);
      used.add(cat);
      let p = pick(byCat.get(cat));
      // نفس المنتج مرتين في جملة واحدة بيخلي البند التاني بلا معنى — نستبدله بمنتج تاني من نفس القسم.
      for (let tries = 0; tries < 40 && usedIds.has(Number(p.id)); tries++) p = pick(byCat.get(cat));
      usedIds.add(Number(p.id));
      if (n % 5 === 0) { const cand = rows.filter((r) => /\d/.test(r.name_ar) && r.category === cat); if (cand.length) p = pick(cand); }
      if (n % 7 === 0) { const cand = rows.filter((r) => /[A-Za-z]/.test(r.name_ar) && r.category === cat); if (cand.length) p = pick(cand); }
      const r2 = rnd();
      const transform = r2 < 0.6 ? 'exact' : r2 < 0.85 ? 'short' : 'typo';
      const line = transform === 'exact' ? p.name_ar : transform === 'short' ? String(p.name_ar).split(' ').slice(0, 2).join(' ') : (() => {
        const w = String(p.name_ar).split(' '); const i = w.findIndex((x) => x.length > 4);
        if (i >= 0) { const t = w[i]; w[i] = t.slice(0, Math.floor(t.length / 2)) + t.slice(Math.floor(t.length / 2) + 1); }
        return w.join(' ');
      })();
      items.push(item(p, transform, line));
    }
    add(String.fromCharCode(65 + (n % 5)), items, n % 3 === 0 ? HEAVY : null);
  }
}
const OUTC = process.env.OUT_CASES || 'bank/bench/long-matrix.json';
fs.writeFileSync(OUTC, JSON.stringify({ seed: Number(process.env.SEED || 771), n: cases.length, cases }, null, 1));
console.log(JSON.stringify({ cases: cases.length, byGroup: cases.reduce((a, c) => (a[c.group] = (a[c.group] || 0) + 1, a), {}), items: cases.reduce((n, c) => n + c.items.length, 0) }));
