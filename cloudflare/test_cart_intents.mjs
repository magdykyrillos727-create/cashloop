// The three sentences the owner said to the app on 2026-12-11 and did not get:
//
//   «شيل الرز»            added شيلدال to the basket - شيل was searched as a product word
//   «اوريني السلة والفاتورة»  was not understood
//   «مواعيد المحل»        was answered with products
//
// They are all acts about the basket or the shop, not products, so they are code now and work with no model
// at all - which is the state the app is in whenever the day's model quota is spent.
//
//   node cloudflare/test_cart_intents.mjs
import { readdirSync, readFileSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
import { respond } from './src/assistant.js';

const here = dirname(fileURLToPath(import.meta.url));
const FILE = '/tmp/cashloop-cart-intents.db';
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
const env = { DB: { prepare: stmt } };
db.prepare("INSERT INTO merchants(id,name,sector,sector_ar,cashback_bp,show_cashback,emoji,open) VALUES(1,'هايبر بني مزار','hyper','هايبر',300,1,'🛒',1)").run();
db.prepare("INSERT INTO merchants(id,name,sector,sector_ar,cashback_bp,show_cashback,emoji,open) VALUES(3,'صيدلية الشفاء','pharmacy','صيدلية',200,1,'💊',1)").run();
const products = [
  [9004, 1, 'أرز أبيض الساعة ١ كجم', 'بقالة', 3850, 'كجم'],
  [9011, 1, 'شيلدال أرز باللبن', 'حلويات', 1500, 'علبة'],
  [9001, 1, 'لبن جهينة كامل الدسم ١ لتر', 'ألبان', 3200, 'لتر'],
  [9002, 1, 'بيض بلدي طبق ٣٠', 'بيض', 12500, 'طبق'],
];
for (const [id, mid, name, cat, price, unit] of products) {
  db.prepare('INSERT INTO products(id,merchant_id,sku,name_ar,category,price_cents,unit,in_stock) VALUES(?,?,?,?,?,?,?,1)')
    .run(id, mid, 'SKU-' + id, name, cat, price, unit);
}
const cartWith = (...ids) => ({ merchant_id: 1, items: ids.map((id) => ({ merchant_id: 1, product_id: id, variant_id: null, qty: 1 })) });

const out = [];
const check = (name, ok, extra = '') => { out.push(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ' - ' + extra : ''}`); return ok; };
const names = (r) => (r.items || []).map((i) => i.name).join(' | ');

// 1. removing an item is a removal, and شيل is never a product name
{
  const r = await respond(env, 'شيل الرز', null, null, cartWith(9004, 9001));
  check('«شيل الرز» removes the rice', /شلت/.test(String(r.answer)) && /أرز/.test(String(r.answer)), String(r.answer).slice(0, 70));
  check('and it is not read as a product (no شيلدال in the basket)', !names(r).includes('شيلدال'), names(r) || 'empty');
  check('and the basket keeps the milk', /لبن/.test(names(r)), names(r) || 'empty');
  check('and the cart it returns has one line', (r.cart && r.cart.items || []).length === 1, JSON.stringify((r.cart && r.cart.items || []).length));
}
// 2. removing something that is not there says so and changes nothing
{
  const r = await respond(env, 'شيل البيبسي', null, null, cartWith(9004));
  check('«شيل البيبسي» says it is not in the basket', /مفيش/.test(String(r.answer)), String(r.answer).slice(0, 60));
  check('and the rice stays', /أرز/.test(names(r)), names(r) || 'empty');
}
// 3. showing the basket and the invoice
{
  const r = await respond(env, 'اوريني السلة والفاتورة', null, null, cartWith(9004, 9002));
  check('«اوريني السلة والفاتورة» answers with the basket', /سلتك/.test(String(r.answer)), String(r.answer).slice(0, 70));
  check('with both lines', (r.items || []).length === 2, names(r));
  const goods = (r.items || []).reduce((s, i) => s + (i.line_total || 0), 0);
  check('and the goods are the sum of the lines', Number(r.goods) === goods && goods > 0, `${r.goods} vs ${goods}`);
  check('and the total is the goods plus the delivery fee', Number(r.total) === goods + Number(r.delivery || 0), `${r.total} = ${goods} + ${r.delivery}`);
}
// 4. an empty basket says it is empty instead of guessing
{
  const r = await respond(env, 'السلة', null, null, { merchant_id: null, items: [] });
  check('an empty basket says it is empty', /فاضيه|فاضية/.test(String(r.answer)), String(r.answer).slice(0, 60));
}
// 5. a question about the shop is answered with the shop's numbers, never a product
{
  const fee = await respond(env, 'التوصيل بكام؟', null, null, { items: [] });
  check('the delivery fee is a number, not a product', /20/.test(String(fee.answer)) && !(fee.items || []).length, String(fee.answer).slice(0, 60));
  const hours = await respond(env, 'مواعيد المحل ايه؟', null, null, { items: [] });
  check('opening hours answer honestly and name the open shops',
    /هايبر/.test(String(hours.answer)) && !(hours.items || []).length, String(hours.answer).slice(0, 80));
  check('and never invent hours that are not in the database', !/من \d|الساعة \d|صباح|مساء/.test(String(hours.answer)), String(hours.answer).slice(0, 60));
  const pass = await respond(env, 'باقة التوصيل بكام؟', null, null, { items: [] });
  check('the pass is priced from the settings', /30/.test(String(pass.answer)) && /15/.test(String(pass.answer)), String(pass.answer).slice(0, 70));
}
// 6. an ordinary order sentence is still an order
{
  const r = await respond(env, 'عايز لبن', null, null, { items: [] });
  check('«عايز لبن» still adds milk', /لبن/.test(names(r)), names(r) || String(r.answer).slice(0, 60));
}

console.log(out.join('\n'));
const failed = out.filter((l) => l.startsWith('FAIL'));
console.log(`\n${out.length - failed.length}/${out.length} passed`);
process.exit(failed.length ? 1 : 0);
