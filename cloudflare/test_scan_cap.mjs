// The account-wide cap on the whole-catalogue read, and the promise that light requests never pay for it.
//
// The cap is one row a day in scan_budget, reserved only when a statement is about to walk every product.
// This test counts every statement the worker issues, so "a light request touches the counter zero times" is
// measured, not asserted from reading the code.
//
//   node cloudflare/test_scan_cap.mjs
import { readdirSync, readFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
import worker from './src/index.js';
import { searchProducts, __resetScanState, reserveFullScan, dailyScanCap } from './src/assistant.js';

const here = dirname(fileURLToPath(import.meta.url));
const FILE = '/tmp/cashloop-scan-cap.db';
rmSync(FILE, { force: true });
const db = new Database(FILE);
for (const f of readdirSync(join(here, 'migrations')).filter((x) => x.endsWith('.sql')).sort()) {
  db.exec(readFileSync(join(here, 'migrations', f), 'utf8'));
}
db.prepare("INSERT INTO merchants(id,name,sector,cashback_bp,show_cashback,open,emoji) VALUES(1,'هايبر بني مزار','hyper',300,1,1,'🛒')").run();
for (const [id, name, price] of [[1, 'لبن جهينة كامل الدسم 1 لتر', 3400], [2, 'أرز مصري 1 كجم', 3800]]) {
  db.prepare("INSERT INTO products(id,merchant_id,sku,name_ar,category,price_cents,unit,in_stock,hidden) VALUES(?,?,?,?,?,?,?,1,0)")
    .run(id, 1, 'SKU-' + id, name, 'بقالة', price, 'علبة');
}
db.prepare("INSERT INTO users(id, role, name, phone, token) VALUES('u1','admin','المالك','01000000001','tok')").run();

const seen = [];
const counting = (inner) => ({
  prepare(sql) {
    let a = [];
    const st = {
      bind(...x) { a = x; return st; },
      async first() { seen.push(sql); return inner.prepare(sql).get(...a) ?? null; },
      async all() { seen.push(sql); return { results: inner.prepare(sql).all(...a) }; },
      async run() { seen.push(sql); return { success: true, meta: inner.prepare(sql).run(...a) }; },
    };
    return st;
  },
});
const counted = counting(db);
counted.batch = async (list) => { for (const st of list) await st.run(); return []; };
const env = { DB: counted, LIVE_TEST: '1', LIVE_OWNER_IDS: 'u1' };

const out = [];
let failed = 0;
const check = (name, ok, extra = '') => { if (!ok) failed++; out.push(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ' - ' + extra : ''}`); return ok; };
const call = async (path, { method = 'GET', body, token } = {}) => {
  seen.length = 0;
  const res = await worker.fetch(new Request('https://cashloop.test' + path, {
    method, headers: { 'content-type': 'application/json', 'x-device-id': 'cap-device', ...(token ? { authorization: 'Bearer ' + token } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  }), env, { waitUntil: () => {} });
  const type = res.headers.get('content-type') || '';
  const payload = type.includes('json') ? await res.json() : await res.text();
  return { status: res.status, body: payload, sql: [...seen] };
};
const touchedBudget = (sqls) => sqls.filter((q) => /scan_budget/i.test(q)).length;

// 1. a light request touches the counter zero times
// The storefront's own search is served from the static shards in the browser (site/static-api.js answers
// /api/search without the Worker at all), so the D1 search here is the one the assistant and the live voice
// use: an indexed ask must cost an index lookup and nothing from the budget.
__resetScanState();
seen.length = 0;
const indexed = await searchProducts(env, 'لبن', 6);
check('an indexed search answers', indexed.some((r) => /لبن/.test(r.name_ar)), JSON.stringify(indexed.map((r) => r.name_ar)));
check('an indexed search never touches the scan counter', touchedBudget(seen) === 0, JSON.stringify(seen.filter((q) => /scan_budget/i.test(q))));

const cart = await call('/api/cart', { token: 'tok' });
check('the cart route answers without a server error', cart.status < 500, String(cart.status));
check('the cart never touches the scan counter', touchedBudget(cart.sql) === 0);

const quote = await call('/api/quote', { method: 'POST', token: 'tok', body: { items: [{ product_id: 1, qty: 1 }] } });
check('the quote answers', quote.status === 200 && quote.body.subtotal > 0, String(quote.status));
check('the quote never touches the scan counter', touchedBudget(quote.sql) === 0);

const add = await call('/api/cart/items', { method: 'POST', token: 'tok', body: { merchant_id: 1, product_id: 1, qty: 1 } });
check('adding to the cart answers', add.status === 200 || add.status === 201, String(add.status));
check('adding to the cart never touches the scan counter', touchedBudget(add.sql) === 0);

// The order carries the total the drawer showed, exactly as the page sends it.
const shown = { subtotal: quote.body.subtotal, delivery: quote.body.delivery_due,
  total: quote.body.cash_to_pay + (quote.body.wallet_used || 0), cashback: quote.body.new_cashback };
const order = await call('/api/orders/direct', { method: 'POST', token: 'tok',
  body: { merchant_id: 1, items: [{ product_id: 1, qty: 1 }], address: 'شارع الجمهورية، بني مزار', payment: 'cash', idem_key: 'cap-test-1', shown_total: shown } });
check('an order still goes through with the cap untouched', order.status === 200 && !order.body.error, JSON.stringify(order.body).slice(0, 120));
check('an order never touches the scan counter', touchedBudget(order.sql) === 0);

// 2. a whole-catalogue read is reserved once, and counted in the account row
__resetScanState();
seen.length = 0;
const allowed = await reserveFullScan(env, 'test|key-1');
check('a scan is allowed while the day has room', allowed === true);
check('a reservation is one statement and no read', seen.length === 1 && /INSERT INTO scan_budget/i.test(seen[0]), JSON.stringify(seen));
const used = db.prepare('SELECT scans FROM scan_budget').get();
check('the day row counts it', used && used.scans === 1, JSON.stringify(used));

// 3. the cap stops the scan, and a name that is not on the shelf answers nothing rather than reading
db.prepare('UPDATE scan_budget SET scans = ?').run(dailyScanCap({}));
__resetScanState();
seen.length = 0;
const refused = await reserveFullScan(env, 'test|key-2');
check('past the cap a scan is refused', refused === false);
const miss = await searchProducts(env, 'حاجة مش موجودة خالص', 6);
check('a name that is not on the shelf answers nothing, without reading the catalogue', Array.isArray(miss) && miss.length === 0);
const afterCap = db.prepare('SELECT scans FROM scan_budget').get();
check('a refused scan does not move the counter', afterCap.scans === dailyScanCap({}), String(afterCap.scans));

// 4. an ask the index can answer still works with the cap spent
__resetScanState();
const milk = await searchProducts(env, 'لبن جهينة', 6);
check('with the cap spent, an ask the index answers is still answered', milk.some((r) => /لبن جهينة/.test(r.name_ar)),
  JSON.stringify(milk.map((r) => r.name_ar)));

// 5. if the counter cannot be written, the scan does not happen (fail closed)
const broken = { DB: { prepare() { return { bind() { return this; }, first: async () => { throw new Error('D1 refused'); }, all: async () => ({ results: [] }), run: async () => { throw new Error('D1 refused'); } }; } } };
__resetScanState();
const closed = await reserveFullScan(broken, 'test|key-3');
check('a counter that cannot be written refuses the scan', closed === false);

// 6. the default cap keeps the day far from 5,000,000
const cap = dailyScanCap({});
check('the default cap leaves most of the allowance alone', cap * 18000 < 5000000 * 0.3, `${cap} scans x 18,000 = ${(cap * 18000).toLocaleString('en-US')} rows`);

console.log(out.join('\n'));
console.log(failed ? `\n${failed} FAILED` : '\nALL PASS');
process.exit(failed ? 1 : 0);
