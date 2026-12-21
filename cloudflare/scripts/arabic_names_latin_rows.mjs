import Database from 'better-sqlite3';
import fs from 'node:fs';
const db = new Database('/tmp/bench.db', { readonly: true });
const rows = db.prepare("SELECT id, name_ar, name_en, category, unit FROM products WHERE name_ar GLOB '*[A-Za-z]*' AND name_ar NOT GLOB '*[ء-ي]*' ORDER BY id").all();
const withBoth = db.prepare("SELECT name_ar, name_en FROM products WHERE name_en IS NOT NULL AND name_ar IS NOT NULL AND name_ar GLOB '*[ء-ي]*' AND name_en GLOB '*[A-Za-z]*'").all();
const brandMap = new Map();
for (const r of withBoth) {
  const en = String(r.name_en || '').trim().split(/\s+/).filter(Boolean);
  if (!en.length) continue;
  for (const take of [2, 1]) {
    const key = en.slice(0, take).join(' ').toLowerCase().replace(/[^a-z0-9 ]/g, '');
    if (!key) continue;
    if (!brandMap.has(key)) brandMap.set(key, new Set());
    const ar = String(r.name_ar || '').trim().split(/\s+/).filter(Boolean);
    if (ar.length) brandMap.get(key).add(ar.slice(0, take).join(' '));
  }
}
const FORMS = [[/\b(caps?|capsules?|f\.?c\.?tabs?|tabs?|tablets?)\b/i, 'قرص'], [/\bsyrup\b/i, 'شراب'],
  [/\bsuspension\b/i, 'معلق'], [/\bsachets?\b/i, 'أكياس'], [/\bwash\b/i, 'غسول'], [/\bsolution\b/i, 'محلول'],
  [/\bsuppositor/i, 'لبوس'], [/\bcream\b/i, 'كريم'], [/\bgel\b/i, 'جل'], [/\bdrops?\b/i, 'قطرة'],
  [/\binhaler\b/i, 'بخاخ'], [/\bspray\b/i, 'بخاخ'], [/\bpieces\b/i, 'قطعة'], [/\bpcs\b/i, 'قطعة']];
const UNITS = [[/\bmg\b/i, 'مجم'], [/\bgm\b|\bg\b/i, 'جم'], [/\bml\b/i, 'مل'], [/\bmcg\b|\bug\b/i, 'مكجم'], [/\biu\b/i, 'وحدة']];
const out = [];
for (const r of rows) {
  const en = String(r.name_en || r.name_ar || '');
  const enl = en.toLowerCase();
  const tokens = enl.split(/\s+/).filter(Boolean);
  let arBrand = null, brandKey = null, conf = 'translit';
  for (let take = Math.min(3, tokens.length); take >= 1; take--) {
    const key = tokens.slice(0, take).join(' ').replace(/[^a-z0-9 ]/g, '');
    const set = brandMap.get(key);
    if (set && set.size) { arBrand = [...set].sort((a, b) => b.length - a.length)[0]; brandKey = key; conf = 'from_catalogue'; break; }
  }
  const strength = [];
  const re = /(\d+(?:[.,]\d+)?)\s*(mg|gm|g|ml|mcg|ug|iu|%)\b/gi; let m;
  while ((m = re.exec(en))) { const u = m[2].toLowerCase(); const ar = UNITS.find(([rx]) => rx.test(u)); if (ar) strength.push(m[1].replace(',', '.') + ' ' + ar[1]); }
  const cnt = /(\d+)\s*(tabs?|tab|caps?|capsules?|sachets?|pieces|pcs|tablets)\b/i.exec(en);
  let form = null; for (const [rx, ar] of FORMS) if (rx.test(en)) { form = ar; break; }
  const count = cnt ? cnt[1] + ' ' + (form || 'قطعة') : '';
  const rest = [form, ...strength, count].filter(Boolean);
  out.push({ id: r.id, now: r.name_ar, en, brand_en: brandKey || tokens.slice(0, 2).join(' '), brand_ar: arBrand,
    conf, proposed: arBrand ? [arBrand, ...rest].join(' ') : null, rest: rest.join(' '), category: r.category });
}
fs.writeFileSync('/tmp/names54.json', JSON.stringify(out, null, 1));
console.log(JSON.stringify({ rows: out.length, from_catalogue: out.filter((x) => x.conf === 'from_catalogue').length,
  no_brand: out.filter((x) => !x.brand_ar).length }));
for (const x of out.slice(0, 12)) console.log(x.id, '|', x.now, '=>', x.proposed || '(ماركة مش موجودة)', '|', x.conf);
