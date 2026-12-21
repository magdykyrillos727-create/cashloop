// اختبار السلة على الكتالوج الحقيقي — منفصل عن `test_assistant` (اللي بيشتغل على رفّ صناعي).
//
//   CL_DB=/tmp/bench.db CL_DATA=/path/to/site/data node test_app_cart_real.mjs
//
// بيقرا `/data/*` من مجلد محلي (مش من النت)، وبيستخدم قاعدة الكتالوج الحقيقية،
// وبيضرب `/assistant/voice` زي الصفحة بالظبط — فبيشوف نفس المحرك اللي على اللينك.
//
// الغطاء: الأربع تشيكات بتوع قراءة السلة + الجملة المخلوطة (صنف دقيق + صنف تاني).
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const DB = process.env.CL_DB;
const DATA = process.env.CL_DATA;
if (!DB || !DATA) {
  console.log('SKIP test_app_cart_real — محتاج CL_DB و CL_DATA');
  process.exit(0);
}

// fetch بيقرا من المجلد المحلي. أي مسار مش موجود بيرجّع 404 — نفس سلوك اللايف،
// فالتست بيوريك الشاردات الناقصة بدل ما يخبيها.
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, opts) => {
  const u = String(url && url.url ? url.url : url);
  const m = /\/data\/([^?#]+)/.exec(u);
  if (m) {
    const p = join(DATA, decodeURIComponent(m[1]));
    if (existsSync(p)) return new Response(readFileSync(p), { status: 200, headers: { 'content-type': 'application/json' } });
    return new Response('{}', { status: 404 });
  }
  return realFetch(url, opts);
};

const { default: worker } = await import('./src/index.js');
const { DatabaseSync } = await import('node:sqlite');

const sqlite = new DatabaseSync(DB, { readOnly: true });
const stmt = (sql) => {
  let a = [];
  const st = {
    bind(...x) { a = x; return st; },
    async first() { return sqlite.prepare(sql).get(...a) ?? null; },
    async all() { return { results: sqlite.prepare(sql).all(...a) }; },
    async run() { return { success: true, meta: { changes: 0 } }; },
  };
  return st;
};
const kv = () => ({ get: async () => null, put: async () => {}, delete: async () => {}, list: async () => ({ keys: [] }) });
const env = {
  DB: { prepare: stmt, batch: async () => [], exec: async () => {} },
  SEARCH_CORE: '1', SITE_ORIGIN: 'https://cashloop.pages.dev',
  MULTI_ITEMS: '1', PHONE_REQUIRED: '0', GATE_MODE: 'off',
  CACHE: kv(), KV: kv(), SESSIONS: kv(), BANK: kv(), BUCKET: kv(), ASSETS: kv(),
};

let pass = 0, fail = 0;
const check = (name, ok, extra) => {
  if (ok) { pass++; console.log('PASS', name); }
  else { fail++; console.log('FAIL', name, extra === undefined ? '' : String(extra).slice(0, 160)); }
};

const ask = async (text, cart) => {
  const res = await worker.fetch(new Request('https://x/assistant/voice', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ text, cart: cart || null }),
  }), env);
  try { return await res.json(); } catch (e) { return { _bad: true }; }
};

// صفوف حقيقية من الكتالوج: اسم طويل فيه شكل + تركيز + عدد، واسم قصير.
const pick = (q) => sqlite.prepare(q).all();
// الاسم من البيئة لو موجود (`CL_DRUG`)، وإلا بحث عام على الصيدلية (merchant 3).
const longDrug = process.env.CL_DRUG
  ? pick(`SELECT id, merchant_id, name_ar, price_cents FROM products
      WHERE in_stock=1 AND name_ar LIKE '%${String(process.env.CL_DRUG).replace(/'/g, "''")}%' LIMIT 1`)[0]
  : pick(`SELECT id, merchant_id, name_ar, price_cents FROM products
      WHERE in_stock=1 AND merchant_id=3 AND name_ar LIKE '%مجم%قرص%' LIMIT 1`)[0];
const second = pick(`SELECT id, merchant_id, name_ar, price_cents FROM products
  WHERE in_stock=1 AND merchant_id=3 AND name_ar LIKE '%مجم%' AND id <> ${longDrug ? longDrug.id : 0} LIMIT 1`)[0];

if (!longDrug) { console.log('SKIP — مفيش صف مناسب في القاعدة'); process.exit(0); }

// ١) اسم دوا طويل: لازم يتلاقى ويتحط في السلة
const r1 = await ask(`عايز علبة ${longDrug.name_ar}`, { merchant_id: longDrug.merchant_id, items: [] });
const got1 = (r1.items || []).length + (r1.cart && r1.cart.items ? r1.cart.items.length : 0);
check('a long exact drug name is found, not asked about', got1 > 0 && r1.mode !== 'multi', JSON.stringify({ mode: r1.mode, got: got1 }));

// ٢) تاني لفة: **السلة اللي السيرفر نفسه رجّعها في اللفة الأولى**، مش سلة مصنوعة بإيدنا.
// العقد المقروء هو `body.cart.items` بـ`{product_id, qty}` (index.js:1416)، بس مسار القراءة
// (`assistantRespond(…, b.cart)`) بيمشي على السطور محلولة الاسم والسعر — وده اللي السيرفر
// بيرجّعه في `r1.cart` بعد الإضافة. فالسلة المصنوعة بإيدينا بترجع «مفيش سله».
let cart = (r1 && r1.cart) || { merchant_id: longDrug.merchant_id, items: [{ merchant_id: longDrug.merchant_id, product_id: longDrug.id, qty: 1 }] };
if (!cart.items || !cart.items.length) {
  const add = await ask(`ضيف ${longDrug.name_ar}`, { merchant_id: longDrug.merchant_id, items: [] });
  if (add && add.cart && add.cart.items && add.cart.items.length) cart = add.cart;
}
const r2 = await ask('اطلب اللي في السلة', cart);
const ans2 = String(r2.answer || r2.spoken || '');
check('the readback names the goods', ans2.includes(String(longDrug.name_ar).split(' ')[0]), ans2.slice(0, 120));
check('the readback has a delivery line', /توصيل|التوصيل/.test(ans2), ans2.slice(0, 120));
check('the readback has a total', /إجمالي|الاجمالي|جنيه/.test(ans2), ans2.slice(0, 120));

// ٣) الجملة المخلوطة: صنف دقيق + صنف تاني
if (second) {
  const r3 = await ask(`عايز ${longDrug.name_ar} و ${second.name_ar}`, { merchant_id: longDrug.merchant_id, items: [] });
  const n3 = (r3.items || []).length + (r3.cart && r3.cart.items ? r3.cart.items.length : 0);
  check('the mixed sentence adds both lines', n3 >= 2, JSON.stringify({ mode: r3.mode, n: n3 }));
}

console.log(`\n${pass} pass · ${fail} fail`);
process.exit(fail ? 1 : 0);
