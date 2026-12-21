// Local test for the assistant on the Worker: the catalogue answers, the model only speaks.
//   node cloudflare/test_assistant.mjs
import { readdirSync, readFileSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
import worker from './src/index.js';
import { searchProducts } from './src/assistant.js';

const here = dirname(fileURLToPath(import.meta.url));
const FILE = '/tmp/cashloop-assistant-test.db';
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
const check = (name, ok, extra = '') => { out.push(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ' - ' + extra : ''}`); return ok; };

// Pharmacy has a different shop rate; a product may override even that. A verbal answer must not quote the
// hyper's rate (or any blanket rate). It offers the invoice without changing the existing basket.
{
  db.prepare('UPDATE merchants SET cashback_bp=500 WHERE id=4').run();
  try {
    const cart = { items: [{ product_id: 9303, qty: 1 }] };
    const pharmacy = await call('POST', '/api/assistant/voice', { body: { text: 'الكاش باك كام', cart } });
    const named = await call('POST', '/api/assistant', { body: { text: 'الكاش باك كام في صيدلية النور' } });
    const generic = await call('POST', '/api/assistant', { body: { text: 'الكاش باك كام' } });
    check('pharmacy cashback asks for the real invoice amount, not a blanket rate', pharmacy.body.intent === 'cashback' && /2.25 جنيه/.test(pharmacy.body.answer) && !/3[%٪]/u.test(pharmacy.body.answer) && pharmacy.body.items?.length === 0 && !pharmacy.body.cart);
    check('named pharmacy cashback does not invent a rate', named.body.intent === 'cashback' && !/[\p{N}%٪]/u.test(named.body.answer));
    check('cashback without a basket says the shop and item matter', generic.body.intent === 'cashback' && /المحل والمنتج/.test(generic.body.answer) && !/[\p{N}%٪]/u.test(generic.body.answer));
  } finally { db.prepare('UPDATE merchants SET cashback_bp=100 WHERE id=4').run(); }
}

const a = await call('POST', '/api/assistant', { body: { q: 'عايز لبن وبيض' } });
check('assistant answers a signed-out customer', a.status === 200, `status ${a.status}`);
check('the answer names real products and a price', a.body.items.length >= 2 && /جنيه/.test(a.body.answer), a.body.answer.slice(0, 90));
check('the total comes from the shelf', a.body.total === 3200 + 12500, `total ${a.body.total}`);
check('cashback is the shop rate', a.body.cashback === Math.floor((a.body.total * 300) / 10000), `cashback ${a.body.cashback}`);
check('it points at the cart, it does not order', a.body.confirm_line === 'راجع السلة وأكد' && a.body.needs_confirm === true);
check('no model key means no model claim', a.body.mode === 'search' && !a.body.note, `mode ${a.body.mode}`);

const none = await call('POST', '/api/assistant', { body: { q: 'عايز شوكولاتة جالاكسي' } });
check('a product that is not on the shelf is refused, not swapped', none.status === 200 && none.body.items.length === 0 && /مفيش/.test(none.body.answer), none.body.answer.slice(0, 80));

// The live sentence that started this: a cold drink for the kids came back as noodles and spicy tuna.
const HOT = ['حار', 'حارة', 'مكرونة', 'تونة', 'مايونيز', 'مستردة'];
const sentence = 'عايز لبن وبيض وجبنة رومي، وحاجة ساقعة للعيال';
const s1 = await call('POST', '/api/assistant', { body: { q: sentence } });
const s1names = (s1.body.items || []).map((i) => i.name);
check('the full sentence keeps the staples it asked for', s1.body.items.some((i) => /لبن جهينة/.test(i.name)) && s1.body.items.some((i) => /بيض/.test(i.name)) && s1.body.items.some((i) => /رومي/.test(i.name)), s1names.join(' | '));
check('the cold drink is a drink, never a hot or spicy row', s1.body.items.some((i) => /عصير|مياه|مشروب/.test(i.name)) && !s1names.some((n) => HOT.some((h) => n.includes(h))), s1names.join(' | '));

const cold = await call('POST', '/api/assistant', { body: { q: 'حاجة ساقعة للعيال' } });
const coldNames = (cold.body.items || []).map((i) => i.name);
check('"حاجة ساقعة للعيال" alone answers from the drinks shelf only', cold.body.items.length > 0 && coldNames.every((n) => /عصير|مياه|مشروب/.test(n)), coldNames.join(' | '));

const milk = await call('POST', '/api/assistant', { body: { q: 'لبن' } });
const milkNames = (milk.body.items || []).map((i) => i.name);
check('"لبن" is plain milk, not almond or lactose-free', milk.body.items.length > 0 && /لبن جهينة/.test(milk.body.items[0].name) && !milkNames.some((n) => /لوز|لاكتوز/.test(n)), milkNames.join(' | '));
check('"لبن اللوز" still finds almond milk when it is asked for by name', (await call('POST', '/api/assistant', { body: { q: 'لبن اللوز' } })).body.items.some((i) => /لوز/.test(i.name)));

// The assistant asks instead of guessing: clothes with no gender are a question, the reply finishes it,
// and a clear part of the same sentence is answered while only the unclear part waits.
const q1 = await call('POST', '/api/assistant', { body: { q: 'عايز تيشيرت' } });
check('a shirt with no gender is a question with no items', q1.body.mode === 'question' && q1.body.items.length === 0 && /رجالي ولا نسائي/.test(q1.body.answer) && q1.body.pending && q1.body.pending.need === 'audience', q1.body.answer.slice(0, 50));
const q2 = await call('POST', '/api/assistant', { body: { q: 'رجالي', pending: q1.body.pending } });
check('the one-word reply completes the shirt ask', q2.body.items.length > 0 && q2.body.items.every((i) => /رجالي/.test(i.name)), (q2.body.items || []).map((i) => i.name).join(' | ').slice(0, 80));
const q3 = await call('POST', '/api/assistant', { body: { q: 'عايز لبن وتيشيرت' } });
check('the milk is answered and only the shirt is asked about', q3.body.items.some((i) => /لبن/.test(i.name)) && /رجالي ولا نسائي/.test(q3.body.answer) && q3.body.pending && /تيشيرت/.test(q3.body.pending.ask) && !/لبن/.test(q3.body.pending.ask), q3.body.answer.slice(0, 60));
const q4 = await call('POST', '/api/assistant', { body: { q: 'عايز حاجة' } });
check('a sentence with no product in it is asked about, not refused', q4.body.mode === 'question' && !/مفيش/.test(q4.body.answer), q4.body.answer.slice(0, 40));

// A colour, a size or a fabric narrows a product; it must never be what makes the answer "not available".
// The matcher is not allowed to be stricter than the shop's own search.
const white = await call('POST', '/api/assistant', { body: { q: 'عايز تيشيرت رجالي أبيض' } });
check('a shirt with a colour and a gender finds the shirt', (white.body.items || []).length > 0 && white.body.items.every((i) => /تيشيرت/.test(i.name)), (white.body.items || []).map((i) => i.name).join(' | ').slice(0, 80));
check('and it is the white one, because the colour is on the shelf', (white.body.items || []).some((i) => /أبيض|ابيض/.test(i.name)), white.body.answer.slice(0, 70));
const blue = await call('POST', '/api/assistant', { body: { q: 'عايز تيشيرت رجالي أزرق' } });
check('a colour that is not there still answers with the shirt', (blue.body.items || []).length > 0 && (blue.body.items || []).every((i) => /تيشيرت/.test(i.name)), blue.body.answer.slice(0, 80));
check('and says which one it picked instead', /أزرق|ازرق/.test(blue.body.answer) && /جبتلك/.test(blue.body.answer), blue.body.answer.slice(0, 90));
check('and the shirt it picked is a men\'s one, not a woman\'s', (blue.body.items || []).every((i) => !/نسائ|حريم/.test(i.name)), (blue.body.items || []).map((i) => i.name).join(' | '));
const jeans = await call('POST', '/api/assistant', { body: { q: 'بنطلون جينز مقاس 32 رجالي' } });
check('a size word does not block the product', (jeans.body.items || []).length > 0 && (jeans.body.items || []).every((i) => /بنطلون|جينز/.test(i.name)), jeans.body.answer.slice(0, 90));

// The "not available" line names the thing asked for, never the verb or the place it was asked with.
const koshary = await call('POST', '/api/assistant', { body: { q: 'اطلب كشري من المطعم' } });
check('a missing dish says there is no koshary', /مفيش/.test(koshary.body.answer) && /كشري/.test(koshary.body.answer), koshary.body.answer.slice(0, 90));
check('and does not echo the ordering verb as a product', !/مفيش\s+اطلب/.test(koshary.body.answer) && !/مفيش[^.]*المطعم على الرف/.test(koshary.body.answer), koshary.body.answer.slice(0, 90));
// CHANGED 2026-12-09: a named dish that is not on the shelf is refused, never swapped for another shop's dish.
// The old expectation wanted the restaurants that do exist named as alternatives; that is a substitute for a
// named item, which the owner's rule forbids. The correct answer says it is not available and offers to search
// for something else, so the check now holds that instead.
check('a named dish not on the shelf is refused, never swapped', /مفيش/.test(koshary.body.answer) && !/زينجر|برجر ستيشن/.test(koshary.body.answer), koshary.body.answer.slice(0, 120));
check('the missing list does not carry the verb either', !(koshary.body.missing || []).some((m) => /اطلب|المطعم/.test(m.ask)), JSON.stringify(koshary.body.missing || []).slice(0, 80));
const sized = await call('POST', '/api/assistant', { body: { q: 'بنطلون جينز مقاس 32' } });
check('a size is a size, not a quantity', (jeans.body.items || []).every((i) => i.qty === 1), (jeans.body.items || []).map((i) => i.qty).join(','));
check('a size word never becomes the item in the reply', !/مفيش\s+مقاس/.test(sized.body.answer) && !/مفيش[^.]*مقاس\s*$/.test(sized.body.answer), sized.body.answer.slice(0, 80));

// A recognizer writes the same word more than one way, and the commonest word in the wardrobe is the one it
// writes short: "تيشيرت" comes back "تيشرت". Spelling must not decide whether the assistant asks or guesses.
const shortShirt = await call('POST', '/api/assistant', { body: { q: 'عايز تيشرت' } });
check('a shirt spelled short still asks for the gender', shortShirt.body.mode === 'question' && /رجالي ولا نسائي/.test(shortShirt.body.answer) && (shortShirt.body.items || []).length === 0, shortShirt.body.answer.slice(0, 50));
check('and it carries the waiting part', shortShirt.body.pending && shortShirt.body.pending.need === 'audience');
const shortShirtMen = await call('POST', '/api/assistant', { body: { q: 'عايز تيشرت رجالي' } });
check('a short shirt with a gender answers with the shirt', (shortShirtMen.body.items || []).length > 0 && (shortShirtMen.body.items || []).every((i) => /تيشيرت/.test(i.name)), (shortShirtMen.body.items || []).map((i) => i.name).join(' | ').slice(0, 60));
const alefMaqsura = await call('POST', '/api/assistant', { body: { q: 'عايز تيشيرت رجالى' } });
check('a final ى instead of ي is the same word', (alefMaqsura.body.items || []).length > 0 && (alefMaqsura.body.items || []).every((i) => /رجال/.test(i.name)), (alefMaqsura.body.items || []).map((i) => i.name).join(' | ').slice(0, 60));
const extraLetter = await call('POST', '/api/assistant', { body: { q: 'رجاليا', pending: { need: 'audience', ask: 'عايز تيشرت' } } });
check('a one-word reply with an extra letter still finishes the ask', (extraLetter.body.items || []).length > 0, (extraLetter.body.items || []).map((i) => i.name).join(' | ').slice(0, 60));
const pants = await call('POST', '/api/assistant', { body: { q: 'عايز بنطال رجالي' } });
check('بنطال is the same garment as بنطلون', (pants.body.items || []).length > 0 && (pants.body.items || []).every((i) => /بنطلون/.test(i.name)), (pants.body.items || []).map((i) => i.name).join(' | ').slice(0, 60));
const shoe = await call('POST', '/api/assistant', { body: { q: 'عايز جزمه' } });
check('another wardrobe word spelled short also asks for the gender', shoe.body.mode === 'question' && /رجالي ولا نسائي/.test(shoe.body.answer), shoe.body.answer.slice(0, 50));

// A microphone that loses the sentence leaves a fragment. "32" alone is not a request: it must never
// become a product, a quantity or an invoice. It asks the customer to say it again, and builds nothing.
const fragments = ['32', '٣٢', 'مقاس', 'عايز', 'مقاس 32', 'اتنين'];
for (const f of fragments) {
  const r = await call('POST', '/api/assistant', { body: { q: f } });
  check(`a fragment is not a request: "${f}"`, r.status === 200 && r.body.mode === 'question' && (r.body.items || []).length === 0 && r.body.total === 0 && /مسمعتكش/.test(r.body.answer), `${r.body.mode} | ${r.body.answer.slice(0, 40)} | total ${r.body.total}`);
}
const fragmentPending = await call('POST', '/api/assistant', { body: { q: '32', pending: { need: 'audience', ask: 'عايز تيشرت' } } });
check('a fragment does not ride a waiting question either', (fragmentPending.body.items || []).length === 0 && fragmentPending.body.mode === 'question' && /مسمعتكش|تقصد/.test(fragmentPending.body.answer), fragmentPending.body.answer.slice(0, 50));
const bigNumber = await call('POST', '/api/assistant', { body: { q: 'عايز تيشيرت رجالي 32' } });
check('a number next to a product is a size, not a quantity', (bigNumber.body.items || []).length > 0 && bigNumber.body.items.every((i) => i.qty === 1), (bigNumber.body.items || []).map((i) => `${i.name} x${i.qty}`).join(' | ').slice(0, 70));
const counted = await call('POST', '/api/assistant', { body: { q: 'عايز ٣ علبة لبن' } });
check('a number with a counting unit is still how many', (counted.body.items || []).length > 0 && counted.body.items[0].qty === 3, (counted.body.items || []).map((i) => `x${i.qty}`).join(','));
const twenty = await call('POST', '/api/assistant', { body: { q: 'عايز 20 مياه' } });
check('a bare number in a shop that sells by the piece is still how many', (twenty.body.items || []).length > 0 && twenty.body.items[0].qty === 20, (twenty.body.items || []).map((i) => `x${i.qty}`).join(','));
const bigLine = await call('POST', '/api/assistant', { body: { q: 'عايز 32 بوستيكس' } });
check('a big bare number does not become a big invoice', (bigLine.body.items || []).length > 0 && bigLine.body.items[0].qty === 1 && bigLine.body.total < 100000, `${(bigLine.body.items || []).map((i) => `x${i.qty}`).join(',')} total ${bigLine.body.total}`);

// People speak numbers. The recognizer never returns "3": it returns "تلاته". A spoken count must count,
// and a spoken number with nothing to count is still a fragment.
for (const [q, n, item] of [['عايز تلاته مياه', 3, /مياه/], ['عايز اتنين لبن', 2, /لبن/], ['عايز خمسه بيض', 5, /بيض/], ['عايز عشرين مياه', 20, /مياه/], ['عايز حداشر مياه', 11, /مياه/]]) {
  const r = await call('POST', '/api/assistant', { body: { q } });
  check(`a spoken count counts: "${q}"`, (r.body.items || []).length > 0 && r.body.items[0].qty === n && item.test(r.body.items[0].name), (r.body.items || []).map((i) => `${i.name} x${i.qty}`).join(' | ').slice(0, 60));
}
for (const f of ['تلاته', 'خمسه', 'عشرين']) {
  const r = await call('POST', '/api/assistant', { body: { q: f } });
  check(`a spoken number alone is still a fragment: "${f}"`, r.body.mode === 'question' && (r.body.items || []).length === 0 && /مسمعتكش/.test(r.body.answer), `${r.body.mode} | ${r.body.answer.slice(0, 40)}`);
}

// The recognizer hears ميه as a hundred, so the commonest sentence in the shop arrives as a bare number.
// Nothing is added from a number, but the customer is asked what they meant, water offered first.
// The recognizer hears ميه as a hundred: "عايز ميه" arrives as "عايز 100". With no product word in the
// sentence that is water, and the answer is the water.
for (const q of ['100', 'عايز 100', '١٠٠']) {
  const hundred = await call('POST', '/api/assistant', { body: { q } });
  check(`a hundred with nothing else is water: "${q}"`, (hundred.body.items || []).length > 0 && /مياه/.test(hundred.body.items[0].name), `${hundred.body.mode} | ${(hundred.body.items || []).map((i) => i.name).join(',')}`);
}
// Every other "did not hear you" offers ميه as a tap, and never builds anything.
for (const q of ['32', 'مقاس', 'تلاته']) {
  const lost = await call('POST', '/api/assistant', { body: { q } });
  check(`a lost sentence offers ميه as a tap: "${q}"`, lost.body.mode === 'question' && (lost.body.items || []).length === 0 && (lost.body.options || []).includes('ميه') && /تقصد ميه/.test(lost.body.answer), `${lost.body.mode} | ${(lost.body.options || []).join(',')} | ${lost.body.answer.slice(0, 40)}`);
}
const tapped = await call('POST', '/api/assistant', { body: { q: 'ميه' } });
check('and the tap on ميه answers water', (tapped.body.items || []).length > 0 && /مياه/.test(tapped.body.items[0].name), (tapped.body.items || []).map((i) => i.name).join(' | ').slice(0, 50));
const countForEarlier = await call('POST', '/api/assistant', { body: { q: '2', pending: { need: 'product', ask: 'عايز لبن' } } });
check('a bare number with an earlier ask becomes a count for it, still a question', countForEarlier.body.mode === 'question' && (countForEarlier.body.items || []).length === 0 && /2 لبن|٢ لبن/.test(countForEarlier.body.answer), countForEarlier.body.answer.slice(0, 50));

const conf = await call('POST', '/api/assistant', { body: { q: 'أكد' } });
check('confirming in chat does not place an order', conf.body.mode === 'confirm' && conf.body.needs_confirm === false);

const vOut = await call('POST', '/api/assistant/voice', { body: { text: 'عايز لبن' } });
// CHANGED 2026-12-09: the app was deliberately opened to signed-out customers, so the voice path answers a
// guest from the catalogue instead of refusing with 401. The old expectation still assumed a sign-in wall.
check('the voice path answers a signed-out customer', vOut.status === 200, `status ${vOut.status}`);

const reg = await call('POST', '/api/auth/register', { body: { phone: '01099990002', name: 'TEST - delete me', password: 'Test-cust-2026' } });
const vIn = await call('POST', '/api/assistant/voice', { body: { text: 'عايز لبن' }, headers: { authorization: 'Bearer ' + reg.body.token } });
check('a signed-in customer gets an answer', vIn.status === 200 && vIn.body.items.length > 0, `status ${vIn.status}`);

// a key that cannot work: the answer must still come back, from the catalogue
const withBadKey = { ...env, GEMINI_API_KEY: 'not-a-real-key', GEMINI_MODEL: 'gemini-flash-latest' };
const t0 = Date.now();
const fallback = await call('POST', '/api/assistant', { body: { q: 'عايز أرز' }, e: withBadKey });
check('a broken model key falls back to the catalogue', fallback.status === 200 && fallback.body.mode === 'search' && fallback.body.items.length > 0, `mode ${fallback.body.mode} in ${Date.now() - t0}ms`);

// His rule from Dec 5: looking up a medicine he names is fine, recommending one for a condition is not. A
// condition is never searched, never sent to the model, and never answered with a drug name.
const DRUGS = ['باراسيتامول', 'كتافلام', 'سيتامول', 'بنادول', 'بانادول', 'بروفين', 'اوميبرازول', 'كونجستال', 'كلاريتين'];
const noDrug = (txt) => !DRUGS.some((d) => String(txt || '').includes(d));
const ask = async (q) => (await call('POST', '/api/assistant/voice', { body: { text: q } })).body;

const bare = await ask('عايز حاجة للصداع');
check('a bare condition gets the safe line, not a suggestion', (bare.options||[]).length + (bare.suggestions||[]).length + (bare.items||[]).length > 0 && /صيدلي/.test(bare.answer), bare.answer.slice(0, 90));
check('the safe line names no drug', noDrug(bare.answer) && noDrug(JSON.stringify(bare.items)), bare.answer.slice(0, 90));
check('the safe line is built in code', bare.brain === 'code', `brain ${bare.brain}`);

const placed = await ask('عايز حاجة للصداع من الصيدليه');
check('a condition plus a place is the same safe line', (placed.options||[]).length + (placed.suggestions||[]).length + (placed.items||[]).length > 0 && /صيدلي/.test(placed.answer) && noDrug(placed.answer), placed.answer.slice(0, 90));

const mixed = await ask('عايز جبنة رومي وحاجة للصداع و٢ لبن');
const mixedNames = (mixed.items || []).map((i) => i.name);
check('a mixed sentence keeps the grocery part', mixed.items.some((i) => /رومي/.test(i.name)) && mixed.items.some((i) => /لبن/.test(i.name)), mixedNames.join(' | '));
check('and answers the condition with the safe line', /صيدلي/.test(mixed.answer) && noDrug(mixed.answer), mixed.answer.slice(0, 120));
check('no medicine from the pharmacy joins that basket', !mixedNames.some((n) => /باراسيتامول|انكريسينك/.test(n)), mixedNames.join(' | '));

const named = await ask('عايز انكريسينك للصداع');
check('a medicine he names is still looked up', named.items.some((i) => /انكريسينك/.test(i.name)), (named.items || []).map((i) => i.name).join(' | '));
check('the condition is not carried into the lookup', noDrug(named.answer.replace(/انكريسينك/g, '')) && !/للصداع/.test(named.answer), named.answer.slice(0, 90));

const bareName = await ask('عايز انكريسينك');
check('the named lookup on its own is unchanged', bareName.items.some((i) => /انكريسينك/.test(i.name)), (bareName.items || []).map((i) => i.name).join(' | '));

// ── The readback is the whole basket, not this turn's lines. Two turns on one device: the second answer
// must state the goods, the delivery and the total the confirm button charges for BOTH lines, and that
// total must be the same number /quote gives for the same basket. This is the defect that told a customer
// 126 while the cart held 378.
{
  const dev = { 'x-device-id': 'dev-two-turn' };
  const realFetch = globalThis.fetch;
  // Only the model call is faked: everything else in this turn is the Worker itself, on the test database.
  globalThis.fetch = async (url, init) => {
    if (!String(url).includes('generativelanguage')) return realFetch(url, init);
    const sent = String((init && init.body) || '');
    const items = sent.includes('بوستيكس') ? [{ id: 9301, qty: 1 }] : [{ id: 9302, qty: 1 }];
    return {
      ok: true, status: 200,
      json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify({ r: 'تمام', i: items }) }] } }],
        usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 5, totalTokenCount: 15 } }),
    };
  };
  const e2 = { ...env, GEMINI_API_KEY: 'test-key' };
  try {
    const t1 = await call('POST', '/api/assistant', { body: { q: 'عايز علبة بوستيكس 32 مجم 30 قرص' }, headers: dev, e: e2 });
    const t2 = await call('POST', '/api/assistant', { body: { q: 'وكمان علبة باراسيتامول 500 مجم' }, headers: dev, e: e2 });
    const b2 = t2.body || {};
    const names = (b2.items || []).map((i) => i.name).join(' | ');
    check('TWO TURN the second readback carries both lines', (b2.items || []).length === 2, names);
    check('TWO TURN the goods are the whole basket, 120 + 25', b2.total === 14500, String(b2.total));
    check('TWO TURN the delivery is on the readback', b2.delivery_fee === 2000, String(b2.delivery_fee));
    check('TWO TURN the button charges 165, not the 25 of this turn', b2.cash_to_pay === 16500, String(b2.cash_to_pay));
    check('TWO TURN the sentence says the goods, the delivery and the total',
      /المنتجات 145/.test(b2.answer || '') && /التوصيل 20/.test(b2.answer || '') && /165/.test(b2.answer || ''), (b2.answer || '').slice(0, 120));
    // The cart screen prices the same basket through /quote: the readback and the cart must agree to the piastre.
    const qt = await call('POST', '/quote', { body: { items: [{ product_id: 9301, qty: 1 }, { product_id: 9302, qty: 1 }] }, headers: dev, e: e2 });
    const grand = (qt.body.subtotal || 0) + (qt.body.pass_active ? 0 : (qt.body.delivery_fee || 0));
    check('TWO TURN the readback equals the cart grand total', grand === b2.cash_to_pay, `quote ${grand} vs readback ${b2.cash_to_pay}`);
  } finally {
    globalThis.fetch = realFetch;
  }
}

// ── The same rule on the code-built path, with the cart the screen sends: the app's own basket, priced from
// its rows, plus this turn's line. This is the path a turn takes when the model is not available, and it
// used to state the goods of one sentence while the cart held more.
{
  const dev = { 'x-device-id': 'dev-app-cart' };
  const t1 = await call('POST', '/assistant/voice', {
    body: { text: 'عايز علبة بوستيكس 32 مجم 30 قرص', cart: { merchant_id: 4, items: [] } }, headers: dev,
  });
  const cart = { merchant_id: 4, items: [{ merchant_id: 4, product_id: 9301, qty: 1 }] };
  const t2 = await call('POST', '/assistant/voice', {
    body: { text: 'وكمان علبة باراسيتامول 500 مجم', cart }, headers: dev,
  });
  const a2 = String((t2.body || {}).answer || '');
  check('APP CART the second turn names both lines', (t2.body.items || []).length === 2, (t2.body.items || []).map((i) => i.name).join(' | '));
  check('APP CART the readback says the goods of the whole basket', /المنتجات 145/.test(a2), a2.slice(0, 120));
  check('APP CART and the delivery and the total he pays', /التوصيل 20/.test(a2) && /الإجمالي 165/.test(a2), a2.slice(0, 120));
  const qt = await call('POST', '/quote', { body: { items: cart.items.concat([{ product_id: 9302, qty: 1 }]) }, headers: dev });
  const grand = (qt.body.subtotal || 0) + (qt.body.pass_active ? 0 : (qt.body.delivery_fee || 0));
  check('APP CART the readback equals the cart grand total', /الإجمالي 165/.test(a2) && grand === 16500, `quote ${grand}`);
}

// ── Two strengths of one drug, and the customer says only the number: the 50 mg row answers and the 150 mg
// row is not a substitute. This is the production shape that answered the wrong strength on 2026-12-10.
{
  const rows = await searchProducts(env, 'عايز ارموويك 50', 8);
  const names = rows.map((r) => r.name_ar);
  check('SEARCH a bare strength keeps only that strength', names.length === 1 && /50/.test(names[0]), names.join(' | '));
  const other = await searchProducts(env, 'عايز ارموويك 150', 8);
  check('SEARCH the other strength still finds its own row', (other.map((r) => r.name_ar).join(' ') || '').includes('150'), other.map((r) => r.name_ar).join(' | '));
}

db.close();

console.log(out.join('\n'));
const failed = out.filter((l) => l.startsWith('FAIL')).length;
console.log(failed ? `${failed} FAILED` : 'ALL PASS');
process.exit(failed ? 1 : 0);
