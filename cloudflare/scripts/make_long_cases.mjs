#!/usr/bin/env node
// كوربس جمل طويلة (٥–٧ بنود) من الكتالوج الحقيقي، بأساليب عميل مصري:
// ناقصة (من غير كمية/وصف) · اسم مختصر زي ما الناس بتقوله · غلطة حرف · أقسام مختلفة في نفس الجملة.
import Database from 'better-sqlite3';
import fs from 'node:fs';

const db = new Database(process.env.CL_DB || '/tmp/bench.db', { readonly: true });
const N = Number(process.env.N || 50);
const SEED = Number(process.env.SEED || 20261220);
let s = SEED;
const rnd = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; };
const pick = (a) => a[Math.floor(rnd() * a.length)];

const rows = db.prepare("SELECT id, merchant_id, name_ar, category, price_cents FROM products WHERE in_stock=1 AND price_cents>0 AND name_ar IS NOT NULL AND length(name_ar)>=8").all();
const byCat = new Map();
for (const r of rows) { const c = r.category || 'عام'; if (!byCat.has(c)) byCat.set(c, []); byCat.get(c).push(r); }
const cats = [...byCat.keys()].filter((c) => byCat.get(c).length >= 8);

const PREFIX = ['عايز ', 'هات لي ', 'محتاج ', 'بص يا عم عايز ', 'معايا طلب: '];
const JOIN = [' و', ' وكمان ', ' ومعاهم ', ' وبعدين ', ' وبرضه '];
const TAIL = ['', ' من فضلك', ' لو سمحت', ' كده', ''];

function shorten(name) {
  const w = String(name).split(' ');
  return w.slice(0, Math.min(w.length, 2)).join(' ');
}
function typo(name) {
  const w = String(name).split(' ');
  const i = w.findIndex((x) => x.length > 4);
  if (i < 0) return name;
  const t = w[i];
  w[i] = t.slice(0, Math.floor(t.length / 2)) + t.slice(Math.floor(t.length / 2) + 1);
  return w.join(' ');
}

const cases = [];
for (let n = 0; n < N; n++) {
  const len = n % 3 === 0 ? 5 : n % 3 === 1 ? 6 : 7;
  const usedCat = new Set();
  const items = [];
  for (let k = 0; k < len; k++) {
    const fresh = cats.filter((c) => !usedCat.has(c));
    const cat = (fresh.length && rnd() < 0.75) ? pick(fresh) : pick(cats);
    usedCat.add(cat);
    const p = pick(byCat.get(cat));
    const r = rnd();
    const transform = r < 0.45 ? 'exact' : r < 0.7 ? 'short' : 'typo';
    const text = transform === 'exact' ? p.name_ar : transform === 'short' ? shorten(p.name_ar) : typo(p.name_ar);
    items.push({ id: p.id, name_ar: p.name_ar, category: p.category, price_cents: p.price_cents,
      merchant_id: p.merchant_id, transform, line: text });
  }
  let text = items[0].line;
  for (let k = 1; k < items.length; k++) {
    let j = pick(JOIN);
    if (/^و/u.test(items[k].line)) j = ' وكمان ';
    text += j + items[k].line;
  }
  text = pick(PREFIX) + text + pick(TAIL);
  cases.push({ text, len, items });
}
fs.writeFileSync('bank/bench/long-50.json', JSON.stringify({ seed: SEED, n: cases.length, cases }, null, 1));
console.log(JSON.stringify({ cases: cases.length, lens: cases.reduce((a, c) => (a[c.len] = (a[c.len] || 0) + 1, a), {}), items: cases.reduce((n, c) => n + c.items.length, 0) }));
for (const c of cases.slice(0, 2)) console.log('\n' + c.text);
