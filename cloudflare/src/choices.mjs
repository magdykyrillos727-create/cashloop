// اختيار من ٣ بالتباين، مش أعلى ٣ سكور (مواصفة ٢٠ ديسمبر).
// كل اختيار بيوري الحقل اللي بيختلف + سعر الوحدة، والأول هو الأرجح و«أيوه» بتنفّذه.
import { doseSig } from './segment.mjs';

const UNIT_WORDS = [
  ['قرص', 'قرص'], ['اقراص', 'قرص'], ['أقراص', 'قرص'], ['كبسولة', 'كبسولة'], ['كبسولات', 'كبسولة'],
  ['فيال', 'فيال'], ['امبول', 'امبول'], ['امبولات', 'امبول'], ['كيس', 'كيس'], ['اكياس', 'كيس'],
  ['قطعة', 'قطعة'], ['قطع', 'قطعة'], ['شريط', 'شريط'], ['سرنجة', 'سرنجة'], ['فلتر', 'فلتر'],
];
const MASS = { 'جم': 1000, 'جرام': 1000, 'كجم': 1000000, 'كيلو': 1000000, 'مجم': 1, 'مل': 1, 'لتر': 1000 };

export function unitPrice(price_cents, nameAr) {
  const n = String(nameAr || '').toLowerCase();
  let m = /(\d+(?:\.\d+)?)\s*(قرص|اقراص|أقراص|كبسولة|كبسولات|فيال|امبول|امبولات|كيس|اكياس|قطعة|قطع|شريط|سرنجة|فلتر)/u.exec(n);
  if (m) {
    const count = Number(m[1]);
    const unit = (UNIT_WORDS.find(([w]) => w === m[2]) || [null, m[2]])[1];
    if (count > 0) return { per: unit, cents: Math.round(price_cents / count) };
  }
  m = /(\d+(?:\.\d+)?)\s*(كجم|كيلو|جرام|جم|مل|لتر)/u.exec(n);
  if (m) {
    const mult = MASS[m[2]] || 1;
    const amount = Number(m[1]) * mult;
    if (amount > 0) {
      const per = mult >= 1000000 ? 'كجم' : (m[2] === 'مل' || m[2] === 'لتر') ? 'مل' : 'جرام';
      const base = per === 'كجم' ? amount / 1000 : amount;
      return { per, cents: Math.round(price_cents / base) };
    }
  }
  return { per: null, cents: null };
}

const packOf = (name) => {
  const m = /(\d+)\s*(قرص|اقراص|أقراص|كبسولة|كبسولات|فيال|امبول|امبولات|كيس|اكياس|قطعة|قطع|شريط)/u.exec(String(name || '').toLowerCase());
  return m ? Number(m[1]) : null;
};
const formOf = (name) => {
  const n = String(name || '').toLowerCase();
  for (const f of ['قرص', 'كبسولة', 'فيال', 'امبول', 'شراب', 'معلق', 'مرهم', 'كريم', 'قطرة', 'لبوس', 'بخاخ', 'شريط'])
    if (n.includes(f.slice(0, 4))) return f;
  return null;
};
const doseOf = (name) => [...doseSig(name)].sort().join('|');

export function pickThree(q, candidates) {
  const seen = new Set();
  const list = [];
  for (const c of candidates || []) {
    const id = Number(c.id || c.product_id);
    if (!id || seen.has(id)) continue;
    if (Number(c.price_cents) <= 0) continue;
    seen.add(id);
    const up = unitPrice(Number(c.price_cents), c.name_ar);
    list.push({ product_id: id, merchant_id: Number(c.merchant_id), name_ar: c.name_ar, merchant_name: c.merchant_name || null, available: c.available !== false,
      price_cents: Number(c.price_cents), score: Number(c.score || 0), unit_per: up.per, unit_cents: up.cents,
      pack: packOf(c.name_ar), form: formOf(c.name_ar), dose: doseOf(c.name_ar) });
  }
  if (list.length < 2) return { kind: 'none', nearest: list.map((x) => x.name_ar) };
  const spread = (f) => new Set(list.map((x) => x[f])).size;
  const axes = [['pack', spread('pack')], ['dose', spread('dose')], ['form', spread('form')], ['price', spread('price_cents')]];
  axes.sort((a, b) => b[1] - a[1]);
  const axis = axes[0][1] > 1 ? axes[0][0] : 'price';

  // سعر الوحدة البعيد عن وسيط العيلة أكتر من ٤٠٪ ميتعرضش في الـ٣ (بيفضل في البحث العادي)،
  // والزوج المتكرر (نفس البراند + نفس الجرعة + نفس السعر) بيتضغط لاختيار واحد.
  const units = list.map((x) => x.unit_cents).filter((x) => x != null).sort((a, b) => a - b);
  const median = units.length ? units[Math.floor(units.length / 2)] : null;
  const brandOf = (n) => String(n || '').split(' ')[0];
  const sane = list.filter((x) => median == null || x.unit_cents == null || Math.abs(x.unit_cents - median) / median <= 0.4);
  const pool = [];
  for (const x of (sane.length >= 2 ? sane : list)) {
    const dup = pool.some((y) => brandOf(y.name_ar) === brandOf(x.name_ar) && y.dose === x.dose && y.price_cents === x.price_cents);
    if (!dup) pool.push(x);
  }
  const list2 = pool.length >= 2 ? pool : [...list];
  list.length = 0; list.push(...list2);
  const first = [...list].sort((a, b) => b.score - a.score)[0];
  const withUnit = list.filter((x) => x.unit_cents != null);
  const cheapest = (withUnit.length ? withUnit : list).filter((x) => x.product_id !== first.product_id)
    .sort((a, b) => (a.unit_cents ?? a.price_cents) - (b.unit_cents ?? b.price_cents))[0] || null;
  const used = new Set([first.product_id, cheapest && cheapest.product_id].filter(Boolean));
  const val = (x) => (axis === 'price' ? x.price_cents : axis === 'pack' ? x.pack : axis === 'dose' ? (x.dose || '').length : (x.form || '').length);
  const refs = [first, cheapest].filter(Boolean);
  const third = [...list].filter((x) => !used.has(x.product_id))
    .sort((a, b) => {
      const d = (x) => Math.min(...refs.map((r) => Math.abs((Number(val(x)) || 0) - (Number(val(r)) || 0))));
      return d(b) - d(a);
    })[0] || null;

  const opts = [first, cheapest, third].filter(Boolean);
  const differ = (a, b) => a.pack !== b.pack || a.dose !== b.dose || a.form !== b.form || a.price_cents !== b.price_cents;
  const out = [];
  for (const o of opts) {
    if (out.every((x) => differ(x, o))) out.push(o);
    if (out.length === 3) break;
  }
  if (out.length < 2) return { kind: 'none', nearest: list.slice(0, 3).map((x) => x.name_ar) };
  return {
    kind: 'choose', axis,
    options: out.map((o, i) => ({
      index: i + 1, product_id: o.product_id, merchant_id: o.merchant_id, name_ar: o.name_ar,
      price_cents: o.price_cents, unit_price: o.unit_cents != null ? { cents: o.unit_cents, per: o.unit_per } : null,
      available: o.available !== false, merchant_name: o.merchant_name || null,
      diff: axis === 'pack' ? (o.pack != null ? o.pack + ' ' + (o.form || 'قرص') : o.form) :
            axis === 'dose' ? (o.dose || o.form) : axis === 'form' ? o.form :
            (o.pack != null ? o.pack + ' ' + (o.form || 'قرص') : (o.dose || o.form || null)),
      preselected: i === 0,
    })),
    more: Math.max(0, list.length - out.length), price_anomaly: median != null && list.some((x) => x.unit_cents != null && Math.abs(x.unit_cents - median) / median > 0.4),
  };
}

// ── ترجمة رد العميل على الاختيار: بالكود مش بالموديل ─────────────────────────
export function resolveChoice(text, options, axis) {
  const t = String(text || '').trim().toLowerCase()
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه');
  const opts = Array.isArray(options) ? options.filter(Boolean) : [];
  if (!opts.length) return { action: 'none' };
  const pick = (o) => ({ action: 'pick', product_id: o.product_id, option: o });

  const ORD = [[/^(الاول|اول|١|1)$/u, 0], [/^(التاني|تاني|٢|2)$/u, 1], [/^(التالت|تالت|٣|3)$/u, 2],
    [/^(الاخير|اخر)$/u, opts.length - 1], [/^(اللي في النص|النص|وسط)$/u, 1]];
  for (const [re, i] of ORD) if (re.test(t) && opts[i]) return pick(opts[i]);

  if (/^(ايوه|ايوة|تمام|هاته|هات|اخده|موافق|ماشي|ok|yes)$/u.test(t)) return pick(opts[0]);
  if (/^(لا|مش ده|مش دا|غلط|no)$/u.test(t)) return { action: 'again' };

  const pm = /(?:بـ|ب)?\s*(\d+(?:[.,]\d+)?)\s*(?:جنيه|ج)?/u.exec(t);
  if (pm && /جنيه|بـ|ب /u.test(text || '')) {
    const want = Number(String(pm[1]).replace(',', '.'));
    const hits = opts.filter((o) => Math.abs(o.price_cents / 100 - want) <= 1);
    if (hits.length === 1) return pick(hits[0]);
    if (hits.length > 1) return { action: 'again', why: 'price_ambiguous' };
  }

  if (/(الكبير|الاكبر|كبير)/u.test(t) || /(الصغير|الاصغر|صغير)/u.test(t)) {
    const val = (o) => (axis === 'price' ? o.price_cents : Number(String(o.diff || '').replace(/[^\d.]/g, '')) || 0);
    const sorted = [...opts].sort((a, b) => val(a) - val(b));
    return pick(/(الصغير|الاصغر|صغير)/u.test(t) ? sorted[0] : sorted[sorted.length - 1]);
  }

  const toks = t.split(' ').filter((x) => x.length > 1);
  const hits = opts.filter((o) => {
    const hay = (String(o.name_ar || '') + ' ' + String(o.diff || '')).toLowerCase()
      .replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه');
    return toks.length && toks.every((x) => hay.includes(x));
  });
  if (hits.length === 1) return pick(hits[0]);
  if (hits.length > 1) return { action: 'again', why: 'ambiguous' };
  return { action: 'again', why: 'unclear' };
}
