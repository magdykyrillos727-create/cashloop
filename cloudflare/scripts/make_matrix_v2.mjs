// مصفوفة ٢.٠ (طلب كيرلس ٢١ ديسمبر): ٧ أنواع تحويل بأوزان واقعية + ميزات جملة + بنود «محتاج» بلا اسم منتج.
//   node scripts/make_matrix_v2.mjs            → bank/bench/matrix-v2.json
//   N=1000 SEED=2026 OUT_CASES=... node ...
import Database from 'better-sqlite3';
import fs from 'node:fs';
const db = new Database(process.env.CL_DB || '/tmp/bench.db', { readonly: true });
let seed = Number(process.env.SEED || 4242);
const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
const pick = (a) => a[Math.floor(rnd() * a.length)];

const rows = db.prepare("SELECT id, merchant_id, name_ar, name_en, category, price_cents FROM products WHERE in_stock=1 AND price_cents>0 AND name_ar IS NOT NULL AND length(name_ar)>=8").all();
const byCat = new Map();
for (const r of rows) { const c = r.category || 'عام'; if (!byCat.has(c)) byCat.set(c, []); byCat.get(c).push(r); }
const cats = [...byCat.keys()].filter((c) => byCat.get(c).length >= 10);
const withEn = rows.filter((r) => /[A-Za-z]{3}/.test(String(r.name_en || '')));

// الأوزان المستهدفة (جيمناي): مختصر ٣٢٪ · كامل ١٢٪ · كمية منطوقة ١٠٪ · حرف ١٠٪ · تقسيم ١٠٪ ·
// براند مش موجود ١٠٪ · لاتيني+عربي ١٠٪ · «محتاج» ٦٪ (بتتحسب لوحدها).
// قرار كيرلس ٢١ ديسمبر: **صفر اسم كامل نضيف** في المصفوفة دي. كل بند ناقص أو ملخبط.
const TYPES = [['short', 34], ['qty_words', 9], ['typo', 9], ['split', 8], ['reversed', 8], ['word_order', 8],
  ['phonetic', 8], ['brand_missing', 8], ['mixed_script', 8], ['need', 6]];
const BAG = [];
for (const [t, w] of TYPES) for (let i = 0; i < w; i++) BAG.push(t);
const typeOf = () => pick(BAG);

const QTY_WORDS = ['علبتين ', 'نص كيلو ', 'تلاتة ', 'كيلو ', 'خمسمية جرام ', 'ربع كيلو '];
const GENERIC_BRAND = { 'حفاضات': 'حفاضات', 'لبن اطفال': 'لبن اطفال', 'مسكن': 'مسكن', 'شامبو': 'شامبو', 'مناديل': 'مناديل' };
const VAGUE = ['حاجة للصداع', 'حاجة للسخونية', 'عايز حاجة للبرد', 'محتاج حاجة للكحة'];

function typoWord(w) {
  if (w.length < 5) return w;
  const i = 2 + Math.floor(rnd() * (w.length - 3));
  const mode = Math.floor(rnd() * 3);
  if (mode === 0) return w.slice(0, i) + w.slice(i + 1);                       // حرف ناقص
  if (mode === 1) return w.slice(0, i) + w[i] + w.slice(i);                    // حرف زيادة
  const alt = 'بتثجحخدذرزسشصضطظعغفقكلمنهوي'[Math.floor(rnd() * 28)];
  return w.slice(0, i) + alt + w.slice(i + 1);                                  // حرف مستبدل
}
function splitWord(w) {
  if (w.length < 6) return w;
  const i = 2 + Math.floor(rnd() * (w.length - 4));
  return w.slice(0, i) + ' ' + w.slice(i);
}
function arNum(s) { return String(s).replace(/[0-9]/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]); }

const item = (p, transform, line, extra = {}) => ({ id: p.id, name_ar: p.name_ar, category: p.category,
  price_cents: p.price_cents, merchant_id: p.merchant_id, transform, line: line || p.name_ar, ...extra });

function makeItem(type) {
  const cat = pick(cats);
  const p = pick(byCat.get(cat));
  const words = String(p.name_ar).split(/\s+/).filter(Boolean);
  switch (type) {
    case 'exact': return item(p, 'short_2w', words.slice(0, 2).join(' '));
    case 'short': {
      // خمس درجات: أول كلمة · أول كلمتين · بدون التركيز · بدون العدد · بدون الماركة
      const mode = Math.floor(rnd() * 5);
      if (mode === 0) return item(p, 'short_1w', words[0]);
      if (mode === 1) return item(p, 'short_2w', words.slice(0, 2).join(' '));
      if (mode === 2) { const w2 = words.filter((w) => !/\d/.test(w)); return item(p, 'short_nostrength', (w2.length ? w2 : words).join(' ')); }
      if (mode === 3) { const w2 = words.filter((w) => !/^(\d+|قرص|اقراص|كبسوله|كبسولات|شريط|كيس|اكياس|فيال|امبول)$/u.test(w)); return item(p, 'short_nocount', (w2.length ? w2 : words).join(' ')); }
      const w2 = words.slice(1); return item(p, 'short_nobrand', (w2.length ? w2 : words).join(' '));
    }
    case 'reversed': {
      const idx = words.findIndex((w) => w.length > 3);
      if (idx < 0) return item(p, 'short_2w', words.slice(0, 2).join(' '));
      const w = words[idx]; const i = 1 + Math.floor(rnd() * (w.length - 2));
      const w2 = words.slice(); w2[idx] = w.slice(0, i) + w[i + 1] + w[i] + w.slice(i + 2);
      return item(p, 'reversed', w2.join(' '));
    }
    case 'word_order': {
      if (words.length < 3) return item(p, 'short_2w', words.slice(0, 2).join(' '));
      const head = words.slice(0, 2), rest = words.slice(2);
      for (let i = rest.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [rest[i], rest[j]] = [rest[j], rest[i]]; }
      return item(p, 'word_order', [...rest, ...head].join(' '));
    }
    case 'phonetic': {
      // كتابة صوتية زي التفريغ: ق→ك، ث→س، ذ→ز، وحذف ال التعريف
      const w2 = words.map((w) => w.replace(/ق/g, 'ك').replace(/ث/g, 'س').replace(/ذ/g, 'ز').replace(/^ال/u, ''));
      return item(p, 'phonetic', w2.join(' '));
    }
    case 'qty_words': return item(p, 'qty_words', pick(QTY_WORDS) + p.name_ar);
    case 'typo': {
      const idx = words.findIndex((w) => w.length > 4);
      if (idx < 0) return item(p, 'short_2w', words.slice(0, 2).join(' '));
      const w2 = words.slice(); w2[idx] = typoWord(w2[idx]);
      return item(p, 'typo', w2.join(' '));
    }
    case 'split': {
      const idx = words.findIndex((w) => w.length >= 6);
      if (idx < 0) return item(p, 'short_2w', words.slice(0, 2).join(' '));
      const w2 = words.slice(); w2[idx] = splitWord(w2[idx]);
      return item(p, 'split', w2.join(' '));
    }
    case 'brand_missing': {
      const g = pick(Object.keys(GENERIC_BRAND));
      return item(p, 'brand_missing', [g, ...words.slice(1, 3)].join(' '), { expect: 'ask' });
    }
    case 'mixed_script': {
      const pe = pick(withEn.length ? withEn : rows);
      const en = String(pe.name_en || '').split(/\s+/).filter((w) => /[A-Za-z]{3}/.test(w))[0] || '';
      const strength = (String(pe.name_ar).match(/\d+(?:[.,]\d+)?\s*(مجم|جم|مل)/u) || [''])[0];
      if (!en) return item(pe, 'short_2w', String(pe.name_ar).split(/\s+/).slice(0, 2).join(' '));
      return item(pe, 'mixed_script', (en + ' ' + arNum(strength)).trim());
    }
    default: return item(p, 'short_2w', words.slice(0, 2).join(' '));
  }
}

const N = Number(process.env.N || 1000);
const sizes = [5, 6, 7];
const PREFIX = ['عايز ', 'هات لي ', 'محتاج ', 'معايا طلب: ', ''];
// **عطل اتصلح ٢١ ديسمبر:** أول أداة كانت `' و'` بدون مسافة قبلها، فالجملة كانت بتطلع
// «قطعةو سويت كوتن» — كلمة ملزوقة مش جملة حد بيقولها، والتقطيع بيسقط عندها.
const JOIN = [' و ', ' وكمان ', ' ومعاهم ', ' وبعدين ', ' وبرضه '];
const cases = [];
for (let n = 0; n < N; n++) {
  const len = sizes[n % sizes.length];
  const items = [];
  const usedIds = new Set();
  for (let k = 0; k < len; k++) {
    const ty = typeOf();
    if (ty === 'need') { items.push({ id: null, name_ar: pick(VAGUE), category: null, price_cents: null, merchant_id: null, transform: 'need', line: pick(VAGUE), expect: 'ask' }); continue; }
    let it = makeItem(ty);
    for (let tries = 0; tries < 20 && it.id && usedIds.has(Number(it.id)); tries++) it = makeItem(typeOf());
    if (it.id) usedIds.add(Number(it.id));
    items.push(it);
  }
  // ميزة جملة: بنود من غير واو (٢٠٪) — «بنادول لبن بيض» متلزقة ورا بعض.
  const noWaw = rnd() < 0.2;
  let text = items[0].line;
  for (let k = 1; k < items.length; k++) text += (noWaw ? ' ' : pick(JOIN)) + items[k].line;
  text = pick(PREFIX) + text + pick(['', ' من فضلك', ' لو سمحت']);
  // ميزة جملة: تصحيح ذاتي (١٠٪) — «بنادول… لا لا بنادول اكسترا»: النظام ياخد الأخير.
  const selfFix = rnd() < 0.1;
  if (selfFix && items.length) {
    const last = items[items.length - 1];
    const wrongLine = String(last.line).split(' ').slice(0, 1).join(' ');
    text = text.replace(new RegExp(last.line.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$'), wrongLine + '… لا لا ' + last.line);
  }
  cases.push({ group: String.fromCharCode(65 + (n % 5)), len: items.length, text, items, no_waw: noWaw, self_fix: selfFix });
}
const OUT = process.env.OUT_CASES || 'bank/bench/matrix-v2.json';
fs.writeFileSync(OUT, JSON.stringify({ seed: Number(process.env.SEED || 4242), n: cases.length, cases }, null, 1));
const byType = {};
for (const c of cases) for (const it of c.items) byType[it.transform] = (byType[it.transform] || 0) + 1;
const total = Object.values(byType).reduce((a, b) => a + b, 0);
console.log(JSON.stringify({ cases: cases.length, items: total, byType, pct: Object.fromEntries(Object.entries(byType).map(([k, v]) => [k, +(100 * v / total).toFixed(1)])), no_waw: cases.filter((c) => c.no_waw).length, self_fix: cases.filter((c) => c.self_fix).length }));
