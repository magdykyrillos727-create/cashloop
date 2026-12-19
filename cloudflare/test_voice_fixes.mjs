// Regression test for the voice assistant's everyday sentences: the article, "and" as its own word, price and
// suggestion questions, spoken quantities, confirming, and the basket (remove one, clear, the total).
//   node cloudflare/test_voice_fixes.mjs
import { readdirSync, readFileSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
import worker from './src/index.js';
import { searchProducts, quantityOf } from './src/assistant.js';

const here = dirname(fileURLToPath(import.meta.url));
const FILE = '/tmp/cashloop-voicefix-test.db';
rmSync(FILE, { force: true });
const db = new Database(FILE);
for (const f of readdirSync(join(here, 'migrations')).filter((x) => x.endsWith('.sql')).sort()) {
  db.exec(readFileSync(join(here, 'migrations', f), 'utf8'));
}

const stmt = (sql) => {
  let a = [];
  const st = {
    bind(...x) { a = x; return st; },
    async first() { return db.prepare(sql).get(...a) ?? null; },
    async all() { return { results: db.prepare(sql).all(...a) }; },
    async run() { return { success: true, meta: db.prepare(sql).run(...a) }; },
  };
  return st;
};
const DB = { prepare: stmt };
const env = { DB };

db.prepare("INSERT INTO merchants(id,name,sector,sector_ar,cashback_bp,show_cashback,emoji) VALUES(1,'هايبر بني مزار','hyper','هايبر',300,1,'🛒')").run();
const rows = [
  [9001, 'لبن جهينة كامل الدسم ١ لتر', 3200, 'لتر', 'ألبان'],
  [9002, 'بيض بلدي طبق ٣٠', 12500, 'طبق', 'بيض'],
  [9003, 'جبنة رومي قديمة كجم', 34000, 'كجم', 'ألبان'],
  [9004, 'أرز أبيض الساعة ١ كجم', 3850, 'كجم', 'بقالة'],
  // The shelf that made the live assistant answer a cold drink with noodles: the plain staples, their
  // variants, the drinks shelf, and the hot/spicy rows that used to win on the word ساقعة.
  [9005, 'لبن اللوز لمار ١ لتر', 12450, 'لتر', 'ألبان'],
  [9006, 'لبن خالي اللاكتوز ١ لتر', 4500, 'لتر', 'ألبان'],
  [9007, 'عصير مانجو بيتي ١ لتر', 3500, 'لتر', 'مشروبات'],
  [9008, 'مياه معدنية نستله ١.٥ لتر', 700, 'لتر', 'مشروبات'],
  [9009, 'ساميانج معكرونة حارة ١٤٠ جم', 16900, 'كيس', 'وجبات خفيفة'],
  [9010, 'تونة مبشورة حارة ٢٠٠ جم', 5485, 'علبة', 'بقالة'],
];
for (const [id, name, price, unit, category] of rows) {
  db.prepare('INSERT INTO products(id,merchant_id,sku,name_ar,category,price_cents,unit,in_stock) VALUES(?,?,?,?,?,?,?,1)')
    .run(id, 1, 'SKU-' + id, name, category, price, unit);
}

// The clothes shelf: a shirt is cut for a man or a woman, so the same word has two rows and the gender
// in the sentence is what picks one. This is the shelf the ask-first question is about.
db.prepare("INSERT INTO merchants(id,name,sector,sector_ar,cashback_bp,show_cashback,emoji) VALUES(2,'محل الأناقة للملابس','clothes','ملابس',200,1,'👕')").run();
db.prepare("INSERT INTO merchants(id,name,sector,sector_ar,cashback_bp,show_cashback,emoji) VALUES(3,'زينجر بني مزار','restaurant','مطاعم',600,1,'🍗')").run();
for (const [id, name, price] of [
  [9201, 'شاورما فراخ ساندوتش', 6500],
  [9202, 'برجر لحم وجبة', 9500],
]) {
  db.prepare('INSERT INTO products(id,merchant_id,sku,name_ar,category,price_cents,unit,in_stock) VALUES(?,?,?,?,?,?,?,1)')
    .run(id, 3, 'SKU-' + id, name, 'مطاعم', price, 'وجبة');
}
for (const [id, name, price] of [
  [9101, 'تيشيرت رجالي قطن كم قصير', 21200],
  [9102, 'تيشيرت نسائي قطن كم قصير', 19900],
  [9103, 'بنطلون رجالي قطن', 34900],
  [9104, 'تيشيرت رجالي قطن أبيض', 22900],
]) {
  db.prepare('INSERT INTO products(id,merchant_id,sku,name_ar,category,price_cents,unit,in_stock) VALUES(?,?,?,?,?,?,?,1)')
    .run(id, 2, 'SKU-' + id, name, 'ملابس', price, 'قطعة');
}

// A medicine whose name carries the number 32: this is the row a fragment of "32" matched on the live
// build, and the row that became an invoice of thirty-two boxes at 120 جنيه.
db.prepare("INSERT INTO merchants(id,name,sector,sector_ar,cashback_bp,show_cashback,emoji) VALUES(4,'صيدلية النور','pharmacy','صيدلية',100,1,'💊')").run();
for (const [id, name, price] of [
  [9301, 'بوستيكس 32 مجم 30 قرص', 12000],
  [9302, 'باراسيتامول 500 مجم', 2500],
]) {
  db.prepare('INSERT INTO products(id,merchant_id,sku,name_ar,category,price_cents,unit,in_stock) VALUES(?,?,?,?,?,?,?,1)')
    .run(id, 4, 'SKU-' + id, name, 'أدوية', price, 'علبة');
}

// A medicine he can name himself: the rule allows looking this up by its name.
db.prepare('INSERT INTO products(id,merchant_id,sku,name_ar,category,price_cents,unit,in_stock) VALUES(?,?,?,?,?,?,?,1)')
  .run(9303, 4, 'SKU-9303', 'انكريسينك 25/30 مجم 7 اقراص', 'أدوية', 4500, 'علبة');

// The two strengths of ارموويك, as the live catalogue holds them.
for (const [id, name, price, unit] of [[9358, 'ارموويك 150مجم 10 اقراص', 3200, 'أقراص'], [9359, 'ارموويك 50مجم 20 قرص شريط', 4300, 'شريط · 10']]) {
  db.prepare('INSERT INTO products(id,merchant_id,sku,name_ar,category,price_cents,unit,in_stock) VALUES(?,?,?,?,?,?,?,1)')
    .run(id, 4, 'SKU-' + id, name, 'أدوية', price, unit);
}

const call = async (method, path, { body, headers = {}, e = env } = {}) => {
  const res = await worker.fetch(
    new Request('https://cashloop.test' + path, {
      method,
      headers: { 'content-type': 'application/json', ...headers },
      body: body ? JSON.stringify(body) : undefined,
    }),
    e,
  );
  return { status: res.status, body: await res.json() };
};


const out = [];
let failed = 0;
const check = (name, ok, extra = '') => { if (!ok) failed++; out.push(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ' - ' + extra : ''}`); return ok; };
const ask = async (q, extra = {}) => (await call('POST', '/api/assistant', { body: { q, ...extra }, headers: { 'x-device-id': 'dev-vfix' } })).body;
const names = (b) => (b.items || []).map((i) => i.name).join(' | ');
const qtyOf = (b, re) => { const it = (b.items || []).find((i) => re.test(i.name)); return it ? Number(it.qty) : null; };


// How Egyptians say a count: the dual, a number with a plural, the fractions of a kilo, and the digits written
// Arabic. Each of these used to read as one of the thing.
for (const [q, want] of [
  ['علبتين', { count: 2 }], ['كيسين', { count: 2 }], ['تلات علب', { count: 3 }], ['خمس أزاز', { count: 5 }],
  ['خمس ازاز', { count: 5 }], ['ربع كيلو', { grams: 250 }], ['نص كيلو', { grams: 500 }],
  ['٢ علبة', { count: 2 }], ['٢علبة ملزوق', { count: 2 }], ['عايز علبتين لبن جهينة كامل الدسم ١ لتر', { count: 2 }],
  ['كام تمن البيض', { count: null, grams: null }], ['عايز تمن علب لبن', { count: 8 }],
]) {
  const got = quantityOf(q);
  const ok = Object.entries(want).every(([k, v]) => got[k] === v);
  check(`«${q}» reads as ${JSON.stringify(want)}`, ok, JSON.stringify(got));
}

// 1. The definite article is grammar. «الارز» is the shelf's «أرز».
for (const [q, re] of [['الارز', /أرز/], ['اللبن بكام', /لبن جهينة/], ['سعر اللبن', /لبن جهينة/], ['البيض ده بكام', /بيض/], ['عايز اعرف سعر الجبنة الرومي', /جبنة رومي/], ['ثمن اللبن كام', /لبن جهينة/]]) {
  const b = await ask(q);
  check(`«${q}» finds the product`, (b.items || []).length > 0 && re.test(names(b)), names(b) || b.answer);
}
check('the article does not turn plain milk into almond milk', !/لوز/.test(names(await ask('اللبن'))));
check('«اللبن اللوز» still asks for almond milk by name', /لوز/.test(names(await ask('عايز اللبن اللوز'))));

// 2. «و» written as its own word still splits the asks.
const and1 = await ask('عايز لبن جهينة كامل الدسم ١ لتر و بيض بلدي طبق ٣٠');
check('«عايز لبن جهينة… و بيض بلدي…» is two products', /لبن/.test(names(and1)) && /بيض/.test(names(and1)), names(and1) || and1.answer);
const and2 = await ask('عايز ٢ بيض بلدي طبق ٣٠ و ٣ لبن جهينة كامل الدسم ١ لتر');
check('«٢ بيض و ٣ لبن» keeps each count', qtyOf(and2, /بيض/) === 2 && qtyOf(and2, /لبن/) === 3, names(and2) || and2.answer);

// 3. Confirming is a sentence of nothing but confirming.
for (const q of ['اكد', 'أكد', 'تمام اكدلي الطلب', 'اطلب']) check(`«${q}» is a confirmation`, (await ask(q)).mode === 'confirm');
for (const q of ['هل انت متأكد', 'اطلب لبن', 'عايز اتأكد من سعر اللبن']) check(`«${q}» is not a confirmation`, (await ask(q)).mode !== 'confirm');
check('«عايز اتأكد من سعر اللبن» answers the price', /لبن جهينة/.test(names(await ask('عايز اتأكد من سعر اللبن'))));
check('«اطلب لبن» is an order for milk', /لبن جهينة/.test(names(await ask('اطلب لبن'))));

// 4. «تمن» is eight, and it is the price when the sentence asks how much.
// A fresh basket for each of these two: the device keeps its cart between sentences, and the count on an
// older line would answer a question about this sentence.
const askFresh = async (q, dev) => (await call('POST', '/api/assistant', { body: { q }, headers: { 'x-device-id': dev } })).body;
const bEgg = await askFresh('كام تمن البيض', 'dev-egg-price');
check('«كام تمن البيض» is one tray at its price, not eight', qtyOf(bEgg, /بيض/) === 1, JSON.stringify({ items: bEgg.items, answer: bEgg.answer }));
check('«عايز تمن علب لبن» is still eight', qtyOf(await ask('عايز تمن علب لبن'), /لبن جهينة/) === 8);

// 5. Spoken quantities.
check('«كيلو ونص جبنة رومي» is 1.5 kg', qtyOf(await ask('كيلو ونص جبنة رومي'), /جبنة/) === 1.5);
check('«اتنين كيلو ونص ارز» is 2.5 kg', qtyOf(await ask('اتنين كيلو ونص ارز'), /أرز/) === 2.5);
check('«كيلو وربع جبنة رومي» is 1.25 kg', qtyOf(await ask('كيلو وربع جبنة رومي'), /جبنة/) === 1.25);
check('«كيلوين ارز» is 2 kg', qtyOf(await ask('كيلوين ارز'), /أرز/) === 2);
check('«طبقين بيض» is 2 trays', qtyOf(await ask('طبقين بيض'), /بيض/) === 2);
const bDual = await askFresh('عايز علبتين لبن جهينة كامل الدسم ١ لتر', 'dev-dual');
check('«عايز علبتين لبن» is 2', qtyOf(bDual, /لبن جهينة/) === 2, JSON.stringify({ items: bDual.items, answer: bDual.answer }));
check('«نص كيلو جبنة رومي» is still half a kilo', qtyOf(await ask('نص كيلو جبنة رومي'), /جبنة/) === 0.5);
check('«اتنين كيلو ارز» is still 2', qtyOf(await ask('اتنين كيلو ارز'), /أرز/) === 2);

// 6. A suggestion is a request, not a product, and not a medicine.
const rec0 = await ask('رشحلي حاجة');
check('«رشحلي حاجة» asks what for, it is not a medicine question', rec0.mode === 'question' && !/حبوب|شراب/.test(rec0.answer) && !/مفيش/.test(rec0.answer), rec0.answer);
check('«رشحلي لبن» answers with the milk', /لبن جهينة/.test(names(await ask('رشحلي لبن'))));
const cold1 = await ask('عندي رشح');
check('a real runny nose (\"رشح\" as a word) still goes to the pharmacist guard, not a product search', /الصيدلي/.test(cold1.answer), cold1.answer);

// 7. The basket, spoken. The app sends its basket with every sentence and takes the new one back.
const basket = (b) => ({ items: (b.items || []).map((i) => ({ product_id: i.product_id, variant_id: i.variant_id || null, qty: i.qty })) });
let cart = basket(await ask('عايز ٢ لبن جهينة كامل الدسم ١ لتر و بيض بلدي طبق ٣٠'));
check('the basket starts with 2 milks and a tray of eggs', cart.items.length === 2 && cart.items.some((i) => Number(i.qty) === 2), JSON.stringify(cart.items));
const one = await ask('شيل واحد لبن', { cart });
check('«شيل واحد لبن» takes one off, it keeps the line', one.mode === 'cart' && qtyOf(one, /لبن جهينة/) === 1 && one.items.length === 2, one.answer);
cart = basket(one);
const total = await ask('الفاتورة كام', { cart });
check('«الفاتورة كام» says the total and shows the basket', total.mode === 'cart' && /الإجمالي/.test(total.answer) && total.items.length === 2 && total.total > 0, total.answer);
check('«اجمالي السلة» does the same', (await ask('اجمالي السلة', { cart })).mode === 'cart');
const rm = await ask('شيل البيض', { cart });
check('«شيل البيض» removes the line', rm.mode === 'cart' && rm.items.length === 1 && /بيض/.test(rm.answer));
const clr = await ask('امسح كل حاجة', { cart });
check('«امسح كل حاجة» empties the basket', clr.mode === 'cart' && clr.intent === 'clear_cart' && clr.items.length === 0 && clr.cart === null, clr.answer);
const clr2 = await ask('فضي السلة', { cart });
check('«فضي السلة» empties the basket', clr2.intent === 'clear_cart' && clr2.items.length === 0, clr2.answer);
const last = await ask('شيل اللبن', { cart: { items: cart.items.filter((i) => /9001/.test(String(i.product_id))) } });
check('removing the last line answers an empty basket (the app must clear its own)', last.mode === 'cart' && last.items.length === 0 && last.cart === null, last.answer);

// 8. A sentence that orders several things adds what is clear, and asks only about what is not (owner, 19 Dec).
{
  const c1 = await ask('عايز لبن جهينة ١ لتر وبيض بلدي طبق ٣٠');
  check('«عايز لبن جهينة ١ لتر وبيض بلدي طبق ٣٠» puts both in the basket, one each',
    c1.mode === 'search' && (c1.items || []).length === 2 && (c1.items || []).every((i) => Number(i.qty) === 1),
    JSON.stringify((c1.items || []).map((i) => [i.name, i.qty])) || c1.answer);
  const c2 = await ask('عايز ٢ بيض بلدي و٣ لبن جهينة');
  const q2 = (re) => { const it = (c2.items || []).find((i) => re.test(i.name)); return it ? Number(it.qty) : null; };
  check('«عايز ٢ بيض بلدي و٣ لبن جهينة» keeps each count', q2(/بيض/) === 2 && q2(/لبن/) === 3,
    JSON.stringify((c2.items || []).map((i) => [i.name, i.qty])) || c2.answer);
  // This shelf holds one milk and one egg, so both parts are clear and both go in. On a shelf with two rows that
  // answer the same word, that part is held and asked about on its own - which is the guard, not a refusal.
  const c3 = await ask('عايز لبن وبيض');
  check('«عايز لبن وبيض» adds what the shelf can settle', (c3.items || []).length === 2 && (c3.held || []).length === 0,
    JSON.stringify((c3.items || []).map((i) => i.name)) || c3.answer);
  const c4 = await ask('فيه لبن وبيض؟');
  check('«فيه لبن وبيض؟» is a question: it offers and writes nothing',
    (c4.items || []).length === 0 && c4.cart === null && /تحب أضيف/.test(c4.answer || ''), c4.answer);
}

console.log(out.join('\n'));
console.log(failed ? `\n${failed} FAILED` : '\nALL PASS');
process.exit(failed ? 1 : 0);
