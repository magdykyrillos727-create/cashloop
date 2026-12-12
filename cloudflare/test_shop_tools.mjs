// The two shelf tools: query_products (a filter on the shelf, not a name) and recommendation (cheapest,
// best value per 100 g, most ordered).
//   node cloudflare/test_shop_tools.mjs
//
// What these prove, in the order the customer would feel them:
//   - a filter answers from real rows and never dumps the catalogue when it was given nothing to filter on;
//   - a broad filter pays from the daily scan budget instead of reading 18,000 rows on every ask;
//   - "أرخص" is the cheapest row on the shelf, not the cheapest row a model remembered;
//   - "أوفر" is price per 100 g/مل, and a pack with no size written on it cannot win that comparison;
//   - "الأكثر طلبًا" comes from order history, and says so when there is none;
//   - a medicine is only ever weighed against itself: a cheaper neighbour drug is never recommended.
import { readdirSync, readFileSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
import { toolDispatcher } from './src/assistant.js';

const here = dirname(fileURLToPath(import.meta.url));
const FILE = '/tmp/cashloop-shop-tools.db';
rmSync(FILE, { force: true });
const db = new Database(FILE);
for (const f of readdirSync(join(here, 'migrations')).filter((x) => x.endsWith('.sql')).sort()) {
  db.exec(readFileSync(join(here, 'migrations', f), 'utf8'));
}

const reads = [];
const stmt = (sql) => {
  let a = [];
  const st = {
    bind(...x) { a = x; return st; },
    async first() { const r = db.prepare(sql).get(...a) ?? null; reads.push({ sql, rows: r ? 1 : 0 }); return r; },
    async all() { const r = db.prepare(sql).all(...a); reads.push({ sql, rows: r.length }); return { results: r }; },
    async run() { reads.push({ sql, rows: 0, write: true }); return { success: true, meta: db.prepare(sql).run(...a) }; },
  };
  return st;
};
const DB = { prepare: stmt, async batch(l) { for (const s of l) await s.run(); return []; } };
const env = { DB, GEMINI_API_KEY: 'test-key', GEMINI_MODEL: 'gemini-test' };

db.prepare("INSERT INTO merchants(id,name,sector,sector_ar,cashback_bp,show_cashback,emoji) VALUES(1,'هايبر بني مزار','hyper','هايبر',300,1,'🛒')").run();
db.prepare("INSERT INTO merchants(id,name,sector,sector_ar,cashback_bp,show_cashback,emoji) VALUES(2,'صيدلية النور','pharmacy','صيدلية',200,1,'💊')").run();
// id, merchant, name, price (piasters), unit, category
const shelf = [
  [9101, 1, 'زيت عافية ذرة 700 مل', 5350, 'زجاجة', 'زيوت'],
  [9102, 1, 'زيت عافية ذرة 1 لتر', 7000, 'زجاجة', 'زيوت'],
  [9103, 1, 'زيت هلا دوار الشمس 0.5 لتر', 7020, 'زجاجة', 'زيوت'],
  [9104, 1, 'زيت شعر أملا 200 مل', 9150, 'زجاجة', 'عناية'],
  [9201, 1, 'مياه نستله 600 مل', 500, 'زجاجة', 'مشروبات'],
  [9202, 1, 'مياه بركة 1.5 لتر', 700, 'زجاجة', 'مشروبات'],
  [9203, 1, 'مياه دلتا 1.5 لتر', 750, 'زجاجة', 'مشروبات'],
  [9301, 2, 'بنادول اكسترا 48 قرص', 10800, 'علبة', 'أدوية'],
  [9302, 2, 'بنادول 24 قرص', 6000, 'علبة', 'أدوية'],
  [9303, 2, 'سيتال 20 قرص', 1500, 'علبة', 'أدوية'],
];
for (const [id, mid, name, price, unit, category] of shelf) {
  db.prepare('INSERT INTO products(id,merchant_id,sku,name_ar,category,price_cents,unit,in_stock) VALUES(?,?,?,?,?,?,?,1)')
    .run(id, mid, 'SKU-' + id, name, category, price, unit);
}

const out = [];
let fails = 0;
const check = (name, ok, extra = '') => {
  if (!ok) fails++;
  out.push(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ' - ' + extra : ''}`);
  return ok;
};
const rows = () => [...db.prepare('SELECT id,name_ar,price_cents,unit,category,merchant_id,in_stock FROM products').all()]
  .map((r) => ({ ...r, merchant_name: r.merchant_id === 2 ? 'صيدلية النور' : 'هايبر بني مزار', merchant_sector: r.merchant_id === 2 ? 'pharmacy' : 'hyper' }));

// A dispatcher per test, so one test's ids cannot leak into another's allowed set.
const make = (ctx = {}) => toolDispatcher(env, rows(), ctx);

// 1. A category filter answers from rows, in price order, and stops at the limit.
{
  const d = make();
  const r = await d.dispatch('query_products', { category: 'مشروبات', limit: 2 });
  check('category filter returns rows', r.count === 2, JSON.stringify(r.items?.map((i) => i.name)));
  check('category filter is price-ordered', r.items[0].product_id === 9201 && r.items[1].product_id === 9202);
  check('category filter stays inside the category', r.items.every((i) => i.name.includes('مياه')));
  const r2 = await d.dispatch('query_products', { category: 'مشروبات', max_price_egp: 6 });
  check('a max price is honoured', r2.count === 1 && r2.items[0].product_id === 9201, JSON.stringify(r2.items?.map((i) => i.price_egp)));
}

// 2. A word plus a ceiling: the search narrows, the price filters, nothing outside comes back.
{
  const d = make();
  const r = await d.dispatch('query_products', { query: 'زيت', max_price_egp: 71 });
  const ids = (r.items || []).map((i) => i.product_id);
  check('word + ceiling keeps only rows under it', ids.includes(9102) && !ids.includes(9104), JSON.stringify(ids));
  check('word + ceiling returns real prices', (r.items || []).every((i) => Number(i.price_egp) > 0));
}

// 3. No filter at all: refused, and the catalogue is not read.
{
  const d = make();
  const before = reads.length;
  const r = await d.dispatch('query_products', {});
  check('an empty filter is refused', !!r.error, r.error);
  check('an empty filter reads no products', reads.slice(before).every((x) => !/FROM products/i.test(x.sql)));
}

// 4. A broad filter: indexed when the shelf has the category index, and paid for from the daily budget when it
// has to read the table.
{
  db.prepare('DELETE FROM scan_budget').run();
  const d = make();
  await d.dispatch('query_products', { category: 'زيوت' });
  const row = db.prepare("SELECT scans FROM scan_budget WHERE day = date('now')").get();
  check('an indexed category filter books no scan', !row, JSON.stringify(row));
  // a price with no category cannot use that index: it reads the table and books the read
  await d.dispatch('query_products', { max_price_egp: 30 });
  const after = db.prepare("SELECT scans FROM scan_budget WHERE day = date('now')").get();
  check('a price-only filter books a scan', after && after.scans === 1, JSON.stringify(after));
  // and once the day's budget is spent, it refuses instead of reading anyway
  db.prepare("UPDATE scan_budget SET scans = 60 WHERE day = date('now')").run();
  const r = await d.dispatch('query_products', { max_price_egp: 30 });
  check('a spent budget refuses the table read', !!r.error && /مش هقدر/.test(r.error), r.error);
  const ok = await d.dispatch('query_products', { category: 'مشروبات' });
  check('the indexed filter still answers with the budget spent', ok.count > 0, JSON.stringify(ok.error));
  db.prepare('DELETE FROM scan_budget').run();
}

// 5. Cheapest is the cheapest row on the shelf.
{
  const d = make();
  const r = await d.dispatch('recommendation', { query: 'مياه', basis: 'cheapest', limit: 2 });
  check('cheapest picks the cheapest row', r.items[0].product_id === 9201, JSON.stringify(r.items?.map((i) => i.name)));
  check('cheapest says why', r.why === 'أرخص سعر');
}

// 6. Best value is price per 100 ml, so the bigger pack wins even though it costs more.
{
  const d = make();
  const r = await d.dispatch('recommendation', { query: 'زيت عافية', basis: 'best_value', limit: 2 });
  check('best value picks the 1 litre over the 700 ml', r.items[0].product_id === 9102,
    JSON.stringify(r.items?.map((i) => [i.name, i.price_egp, i.price_per_100_egp])));
  check('best value shows the per-100 figure', r.items.every((i) => i.price_per_100_egp));
  check('best value keeps the cheaper pack second', r.items[1] && r.items[1].product_id === 9101);
}

// 7. Most ordered reads the order history for the pool, and orders by it.
{
  db.prepare("INSERT INTO users(id) VALUES('u1')").run();
  db.prepare(`INSERT INTO orders(id,public_id,user_id,subtotal_cents,total_cents) VALUES(1,'CL-T1','u1',0,0)`).run();
  const ins = db.prepare(`INSERT INTO order_items(order_id,merchant_id,product_id,name_snapshot,unit_price_cents,qty,line_total_cents)
                          VALUES(1,1,?,?,?,?,?)`);
  ins.run(9203, 'مياه دلتا 1.5 لتر', 750, 9, 6750);
  ins.run(9201, 'مياه نستله 600 مل', 500, 2, 1000);
  const d = make();
  const r = await d.dispatch('recommendation', { query: 'مياه', basis: 'most_ordered', limit: 2 });
  check('most ordered follows the history', r.items[0].product_id === 9203, JSON.stringify(r.items?.map((i) => [i.name, i.ordered_qty])));
  check('most ordered shows the count', r.items[0].ordered_qty === 9);
  check('most ordered has no fallback note', !r.note);
}

// 8. With no history at all it falls back to price and says so.
{
  db.prepare('DELETE FROM order_items').run();
  db.prepare('DELETE FROM orders').run();
  const d = make();
  const r = await d.dispatch('recommendation', { query: 'مياه', basis: 'most_ordered', limit: 2 });
  check('no history falls back to cheapest', r.items[0].product_id === 9201, JSON.stringify(r.items?.map((i) => i.name)));
  check('no history is said out loud', /مفيش طلبات/.test(r.note || ''), r.note);
}

// 9. A medicine is only weighed against itself: سيتال is cheaper than بنادول and is never offered.
{
  const d = make();
  const r = await d.dispatch('recommendation', { query: 'بنادول', basis: 'cheapest', limit: 3 });
  const ids = (r.items || []).map((i) => i.product_id);
  check('a medicine is never swapped for another drug', !ids.includes(9303), JSON.stringify(ids));
  check('the same medicine in another pack is still offered', ids.includes(9302), JSON.stringify(ids));
  check('cheapest of the same medicine wins', ids[0] === 9302, JSON.stringify(ids));
}

// 10. A recommended id can be added to the cart, and an id nobody showed still cannot.
{
  const d = make();
  const r = await d.dispatch('recommendation', { query: 'مياه', basis: 'cheapest' });
  const id = r.items[0].product_id;
  const add = await d.dispatch('add_to_cart', { product_id: id, qty: 2 });
  check('a recommended row can be added', add && add.cart && add.cart.count === 1, JSON.stringify(add));
  const bad = await d.dispatch('add_to_cart', { product_id: 9104, qty: 1 });
  check('an unshown row is still refused', !!bad.error, bad.error);
}

// 11. An unknown basis is refused instead of guessed.
{
  const d = make();
  const r = await d.dispatch('recommendation', { query: 'مياه', basis: 'best' });
  check('an unknown basis is refused', !!r.error, r.error);
}

console.log(out.join('\n'));
console.log(`\n${out.length - fails}/${out.length} checks passed`);
process.exit(fails ? 1 : 0);
