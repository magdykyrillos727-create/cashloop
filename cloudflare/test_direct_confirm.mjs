// The confirm at the server: the page sends the lines it is showing with the price on the drawer, the server
// prices exactly those rows in one read, works the money out in memory, and writes the order only when the
// numbers still agree. Three cases: they match, the shelf moved, the row is gone.
//
//   node cloudflare/test_direct_confirm.mjs
import { readdirSync, readFileSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
import worker from './src/index.js';

const here = dirname(fileURLToPath(import.meta.url));
const FILE = '/tmp/cashloop-direct-confirm.db';
rmSync(FILE, { force: true });
const db = new Database(FILE);
for (const f of readdirSync(join(here, 'migrations')).filter((x) => x.endsWith('.sql')).sort()) {
  db.exec(readFileSync(join(here, 'migrations', f), 'utf8'));
}

// Every statement the worker prepares is recorded, so the "one read for the basket" claim is checked and not
// just believed.
const statements = [];
const stmt = (sql) => {
  statements.push(sql.replace(/\s+/g, ' ').trim());
  let a = [];
  const st = {
    sql, args: a,
    bind(...x) { a = x; st.args = x; return st; },
    async first() { return db.prepare(sql).get(...a) ?? null; },
    async all() { return { results: db.prepare(sql).all(...a) }; },
    async run() { return { success: true, meta: db.prepare(sql).run(...a) }; },
  };
  return st;
};
const DB = {
  prepare: stmt,
  async batch(list) {
    const run = db.transaction((items) => items.map((it) => ({ success: true, meta: db.prepare(it.sql).run(...(it.args || [])) })));
    return run(list);
  },
};
const env = { DB };

db.prepare("INSERT INTO merchants(id,name,sector,sector_ar,cashback_bp,show_cashback,emoji) VALUES(1,'هايبر بني مزار','hyper','هايبر',300,1,'🛒')").run();
db.prepare("INSERT INTO products(id,merchant_id,sku,name_ar,price_cents,in_stock) VALUES(9001,1,'S-1','أرز أبيض',3850,1)").run();
db.prepare("INSERT INTO products(id,merchant_id,sku,name_ar,price_cents,in_stock) VALUES(9002,1,'S-2','سكر',2600,1)").run();
db.prepare("INSERT INTO product_variants(id,product_id,kind,unit_label,price_cents,stock) VALUES(7001,9001,'unit','كيس 1 كجم',4100,10)").run();

const call = async (body, headers = { 'x-device-id': 'phone-1' }) => {
  const res = await worker.fetch(new Request('https://cashloop.test/api/orders/direct', {
    method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body),
  }), env);
  return { status: res.status, body: await res.json() };
};
const out = [];
const check = (name, ok, extra = '') => { out.push(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ' - ' + extra : ''}`); return ok; };
const orders = () => db.prepare('SELECT COUNT(*) AS n FROM orders').get().n;

// 1. The numbers match: the order is written, priced on the unit the customer picked.
{
  const before = orders();
  const r = await call({ items: [
    { merchant_id: 1, product_id: 9001, variant_id: 7001, qty: 2, unit_price_cents: 4100 },
    { merchant_id: 1, product_id: 9002, qty: 1, unit_price_cents: 2600 },
  ], address: 'شارع الجمهورية', payment: 'cash', idem_key: 'direct-1',
    shown_total: { subtotal: 10800, delivery: 2000, total: 12800, cashback: 324 } });
  const placed = r.body && r.body.order;
  check('a matching confirm places the order', r.status === 200 && !!placed, JSON.stringify(r.body).slice(0, 120));
  check('one order was written, not two', orders() === before + 1, `orders ${orders()}`);
  const row = placed ? db.prepare('SELECT subtotal_cents FROM orders WHERE id=?').get(placed.id) : null;
  check('the unit price on the drawer is the price charged', row && row.subtotal_cents === 4100 * 2 + 2600, `subtotal ${row && row.subtotal_cents}`);
  // the two products came from one read of the rows the basket names
  const prodReads = statements.filter((s) => /FROM products WHERE id IN \(/.test(s));
  check('the basket is priced from one IN read, not one query per line', prodReads.length === 1, `${prodReads.length} product reads`);
}

// 2. The shelf moved: nothing is written, and the server says which line moved.
{
  const before = orders();
  // The drawer showed 3800 a unit and the shelf now says 4100: the totals are the shelf's, the line is not.
  const r = await call({ items: [{ merchant_id: 1, product_id: 9001, variant_id: 7001, qty: 2, unit_price_cents: 3800 }],
    address: 'شارع الجمهورية', payment: 'cash', idem_key: 'direct-2',
    shown_total: { subtotal: 8200, delivery: 2000, total: 10200, cashback: 246 } });
  check('a moved price is refused', r.status === 409 && r.body.rule === 'price_changed', `status ${r.status} rule ${r.body && r.body.rule}`);
  check('and it names the line that moved with both prices', Array.isArray(r.body.lines) && r.body.lines[0].shown === 3800 && r.body.lines[0].now === 4100,
    JSON.stringify(r.body.lines || []).slice(0, 100));
  check('nothing is written on a moved price', orders() === before, `orders ${orders()}`);
}

// 3. The row is gone (or the database cannot answer): the order is refused, not half-written.
{
  const before = orders();
  const r = await call({ items: [{ merchant_id: 1, product_id: 999999, qty: 1, unit_price_cents: 100 }],
    address: 'شارع الجمهورية', payment: 'cash', idem_key: 'direct-3',
    shown_total: { subtotal: 100, delivery: 2000, total: 2100, cashback: 3 } });
  check('a product the shelf no longer has is refused', r.status === 404, `status ${r.status}`);
  check('nothing is written for it', orders() === before, `orders ${orders()}`);
}

// 4. A line with no price from the page still works: the server is the reference when the page sends none.
{
  const before = orders();
  const r = await call({ items: [{ merchant_id: 1, product_id: 9002, qty: 1 }], address: 'شارع الجمهورية', payment: 'cash', idem_key: 'direct-4',
    shown_total: { subtotal: 2600, delivery: 2000, total: 4600, cashback: 78 } });
  check('a line with no shown price is priced by the server', r.status === 200 && !!r.body.order, `status ${r.status}`);
  check('and the order is written', orders() === before + 1);
}

// 5. A previously valid screen total cannot survive a delivery pass change or omit an old line.
{
  const before = orders();
  const buyer = { 'x-device-id': 'quote-guard' };
  const item = { merchant_id:1, product_id:9001, qty:1, unit_price_cents:3850 };
  const shown = {subtotal:3850, delivery:2000, total:5850, cashback:115};
  db.prepare("INSERT INTO delivery_passes(user_id, deliveries_total, deliveries_left, price_cents, paid_via, activated_by) VALUES('guest:quote-guard',1,1,3000,'fixture','fixture')").run();
  const stale = await call({items:[item], address:'شارع الجمهورية، بني مزار', payment:'cash', shown_total:shown, idem_key:'stale'},buyer);
  check('a stale delivery total cannot place an order', stale.status===409 && stale.body.rule==='price_changed' && orders()===before, JSON.stringify(stale.body).slice(0,140));
  const current = await call({items:[item], address:'شارع الجمهورية، بني مزار', payment:'cash', shown_total:{...shown,delivery:0,total:3850}, idem_key:'fresh'},buyer);
  check('a matching fresh total can place', current.status===200 && current.body.order.total_cents===3850 && orders()===before+1, JSON.stringify(current.body).slice(0,140));
}

db.close();
console.log(out.join('\n'));
const failed = out.filter((l) => l.startsWith('FAIL')).length;
console.log(failed ? `${failed} FAILED` : 'ALL PASS');
process.exit(failed ? 1 : 0);
