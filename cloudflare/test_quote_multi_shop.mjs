// The quote across two shops, and what it says about a line it cannot price.
//
// A basket can name products from two merchants through the quote route (the assistant and the drawer do), and
// each store is priced and paid its own rate while the cashback total is one number. A line that is hidden,
// deleted or out of stock is never dropped in silence: the answer names it, because a smaller total with no
// word about it is how a customer pays for a basket he did not build.
//
//   node cloudflare/test_quote_multi_shop.mjs
import { readdirSync, readFileSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
import worker from './src/index.js';

const here = dirname(fileURLToPath(import.meta.url));
const FILE = '/tmp/cashloop-quote-multi.db';
rmSync(FILE, { force: true });
const db = new Database(FILE);
for (const f of readdirSync(join(here, 'migrations')).filter((x) => x.endsWith('.sql')).sort()) db.exec(readFileSync(join(here, 'migrations', f), 'utf8'));

const stmt = (sql) => {
  let a = [];
  const st = { bind(...x) { a = x; return st; }, async first() { return db.prepare(sql).get(...a) ?? null; },
    async all() { return { results: db.prepare(sql).all(...a) }; }, async run() { return { success: true, meta: db.prepare(sql).run(...a) }; } };
  return st;
};
const env = { DB: { prepare: stmt, async batch(list) { return list.map((it) => ({ success: true, meta: db.prepare(it.sql).run(...(it.args || [])) })); } } };

db.prepare("INSERT INTO merchants(id,name,sector,sector_ar,cashback_bp,show_cashback,emoji,open) VALUES(1,'هايبر بني مزار','hyper','هايبر',300,1,'🛒',1)").run();
db.prepare("INSERT INTO merchants(id,name,sector,sector_ar,cashback_bp,show_cashback,emoji,open) VALUES(4,'محل الأناقة للملابس','clothes','ملابس',1000,1,'👕',1)").run();
// الشفاء earns at 800 bp in this fixture. Its lines carry no chip on screen (his rule), but they still earn, so the
// invoice total must include them.
db.prepare("INSERT INTO merchants(id,name,sector,sector_ar,cashback_bp,show_cashback,emoji,open) VALUES(3,'صيدلية الشفاء','pharmacy','صيدلية',800,1,'💊',1)").run();
const add = (id, mid, name, price, stock = 1, hidden = 0) => db.prepare(
  "INSERT INTO products(id,merchant_id,sku,name_ar,price_cents,unit,in_stock,hidden) VALUES(?,?,?,?,?,'كيس',?,?)"
).run(id, mid, 'S' + id, name, price, stock, hidden);
add(9001, 1, 'أرز أبيض 1 كجم', 3850);
add(9002, 4, 'تيشيرت رجالي قطن', 21200);
add(9003, 1, 'سكر مخفي', 2600, 1, 1);
add(9004, 4, 'بنطلون خلص', 45000, 0);
add(9005, 3, 'فليكس بخاخ أنفي', 7600);

let pass = 0, fail = 0;
const ok = (cond, msg) => { if (cond) { pass++; console.log('ok   ' + msg); } else { fail++; console.log('FAIL ' + msg); } };

const quote = async (items) => {
  const res = await worker.fetch(new Request('https://cashloop.test/api/quote', {
    method: 'POST', headers: { 'content-type': 'application/json', 'x-device-id': 'test-quote-multi' },
    body: JSON.stringify({ items }),
  }), env);
  return { status: res.status, body: await res.json() };
};

// 1. two shops, both lines kept, each at its own rate, one summed cashback
const two = await quote([{ product_id: 9001, qty: 1 }, { product_id: 9002, qty: 1 }]);
const stores = two.body.stores || [];
ok(stores.length === 2, `a two-shop basket keeps both stores (${stores.map((s) => s.id).join(', ')})`);
ok(stores.some((s) => s.id === 1) && stores.some((s) => s.id === 4), 'both merchants are in the answer');
ok(stores.every((s) => (s.lines || []).length === 1), 'each store keeps its own line');
ok(two.body.subtotal === 3850 + 21200, `the subtotal adds both shops (${two.body.subtotal})`);
const cb1 = Math.floor(3850 * 300 / 10000), cb4 = Math.floor(21200 * 1000 / 10000);
ok(two.body.new_cashback === cb1 + cb4, `cashback is per store and summed once (${two.body.new_cashback} = ${cb1} + ${cb4})`);
ok((two.body.missing || []).length === 0, 'nothing is reported missing when everything is there');

// 2. a hidden line and an out-of-stock line are named, not dropped
const bad = await quote([{ product_id: 9001, qty: 1 }, { product_id: 9003, qty: 1 }, { product_id: 9004, qty: 1 }, { product_id: 999999, qty: 1 }]);
const miss = bad.body.missing || [];
ok(miss.length === 3, `the three lines it cannot price are named (${JSON.stringify(miss.map((m) => m.reason))})`);
ok(miss.some((m) => m.reason === 'hidden' && m.product_id === 9003), 'the hidden product is named as hidden');
ok(miss.some((m) => m.reason === 'out_of_stock' && m.product_id === 9004), 'the out-of-stock product is named as out of stock');
ok(miss.some((m) => m.reason === 'not_found' && m.product_id === 999999), 'an id that does not exist is named as not found');
ok((bad.body.stores || []).length === 1 && bad.body.subtotal === 3850, 'the priced line still quotes, and the total says what it covers');

// 3. the pharmacy earns even though its line shows no chip, and the invoice total includes it
const withPharm = await quote([{ product_id: 9001, qty: 1 }, { product_id: 9005, qty: 1 }]);
const cbPharm = Math.floor(7600 * 800 / 10000);
ok(withPharm.body.new_cashback === cb1 + cbPharm, `the total sums the الشفاء line too (${withPharm.body.new_cashback} = ${cb1} + ${cbPharm})`);
ok(withPharm.body.stores.length === 2, 'and the الشفاء store is quoted like any other');

// Verbal cashback carries the exact product rule and the same basket number as /quote.
db.prepare('UPDATE merchants SET cashback_bp=500 WHERE id=3').run();
db.prepare("UPDATE products SET cashback_kind='percent',cashback_value=700 WHERE id=9002").run();
const askCashback = async (body) => {
  const res = await worker.fetch(new Request('https://cashloop.test/api/assistant', { method: 'POST',
    headers: { 'content-type': 'application/json', 'x-device-id': 'test-quote-multi' }, body: JSON.stringify({ text: 'الكاش باك كام', ...body }) }), env);
  return await res.json();
};
for (const [product_id, cents, rate] of [[9001,115,3],[9002,1484,7],[9005,380,5]]) {
  const r = await askCashback({ cashback_product: { product_id } });
  ok(r.cashback === cents && r.answer.includes(rate+'٪') && r.answer.includes((cents/100).toFixed(2)), `product ${product_id} cashback uses its real rule (${r.answer})`);
}
const mixedItems = [9001,9002,9005].map(product_id => ({product_id,qty:1}));
const actual = await quote(mixedItems), spoken = await askCashback({ cart: { items: mixedItems } });
ok(spoken.cashback === actual.body.new_cashback && spoken.cashback === 1979, 'spoken mixed cashback equals invoice quote exactly');
ok(actual.body.stores.find(x=>x.id===3)?.lines[0].cashback.show_chip === false, 'the pharmacy earns but its item chip is hidden');
ok(actual.body.stores.find(x=>x.id===1)?.lines[0].cashback.show_chip === true, 'hyper item cashback chip is enabled');

console.log(`\n${pass}/${pass + fail} checks passed`);
process.exit(fail ? 1 : 0);
