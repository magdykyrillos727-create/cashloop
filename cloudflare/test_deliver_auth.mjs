// Who is allowed to mark an order delivered.
//
// Delivering is the only thing in the system that creates cashback in a wallet. The route used to
// take no credential at all, so anyone who could reach the internet could deliver any order - their
// own, unpaid - and mint wallet money. This checks the door: no token, a customer token, another
// shop's token, the right shop's token, and an admin token.
//
//   node cloudflare/test_deliver_auth.mjs
import { readdirSync, readFileSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import Database from 'better-sqlite3';
import worker from './src/index.js';

const here = dirname(fileURLToPath(import.meta.url));
const FILE = '/tmp/cashloop-deliver-test.db';
rmSync(FILE, { force: true });
const db = new Database(FILE);
for (const f of readdirSync(join(here, 'migrations')).filter((x) => x.endsWith('.sql')).sort()) {
  db.exec(readFileSync(join(here, 'migrations', f), 'utf8'));
}
const stmt = (sql) => {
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
db.prepare("INSERT INTO merchants(id,name,sector,sector_ar,cashback_bp,show_cashback,emoji) VALUES(2,'محل تاني','clothes','ملابس',1000,1,'👕')").run();
db.prepare("INSERT INTO products(id,merchant_id,sku,name_ar,price_cents,in_stock) VALUES(9001,1,'S-1','أرز أبيض',3850,1)").run();
db.prepare("INSERT INTO products(id,merchant_id,sku,name_ar,price_cents,in_stock) VALUES(9002,2,'S-2','تيشرت',25000,1)").run();

const sha = (t) => createHash('sha256').update(t).digest('hex');
const staff = (token, merchantId, role) =>
  db.prepare('INSERT INTO staff_tokens(token_hash,merchant_id,role,label) VALUES(?,?,?,?)')
    .run(sha(token), merchantId, role, `${role}-${merchantId || 'all'}`);

staff('token-shop-1', 1, 'merchant');
staff('token-shop-2', 2, 'merchant');
staff('token-admin', null, 'admin');

const call = async (method, path, { body, headers = {} } = {}) => {
  const res = await worker.fetch(new Request('https://cashloop.test' + path, {
    method, headers: { 'content-type': 'application/json', ...headers }, body: body ? JSON.stringify(body) : undefined,
  }), env);
  return { status: res.status, body: await res.json() };
};
const out = [];
const check = (name, ok, extra = '') => { out.push(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ' - ' + extra : ''}`); return ok; };

const reg = await call('POST', '/api/auth/register', { body: { phone: '01099990005', name: 'TEST - delete me', password: 'Test-cust-2026' } });
const auth = { authorization: 'Bearer ' + reg.body.token };
// The drawer's total goes with the order, as the page sends it (index.html:1106).
const shownFor = async (items) => {
  const q = (await call('POST', '/api/quote', { body: { items }, headers: auth })).body;
  return { subtotal: q.subtotal, delivery: q.delivery_due, total: q.cash_to_pay + (q.wallet_used || 0), cashback: q.new_cashback };
};
const ADDR = 'شارع الجمهورية، بني مزار';
const order = await call('POST', '/api/orders/direct', {
  body: { items: [{ product_id: 9001, merchant_id: 1, qty: 2 }], address: ADDR, payment: 'cash', idem_key: 'deliver-1', shown_total: await shownFor([{ product_id: 9001, qty: 2 }]) },
  headers: auth,
});
const id = (order.body.order && order.body.order.id) || null;
if (!id) console.log('ORDER FAILED:', JSON.stringify(order.body).slice(0, 200));
const balance = () => db.prepare('SELECT COALESCE(SUM(amount_cents),0) AS b FROM wallet_entries WHERE user_id=?').get(reg.body.user.id).b;
const status = () => db.prepare('SELECT status FROM orders WHERE id=?').get(id).status;

const anon = await call('POST', `/api/orders/${id}/deliver`, { body: {} });
check('a stranger with no token cannot deliver', anon.status === 401, `status ${anon.status}`);
check('and the order is still undelivered', status() === 'placed', status());
check('and no cashback was minted', balance() === 0, `balance ${balance()}`);

const customer = await call('POST', `/api/orders/${id}/deliver`, { body: {}, headers: auth });
check('a customer session is not a staff token', customer.status === 401, `status ${customer.status}`);
check('and nothing was credited', balance() === 0 && status() === 'placed');

const other = await call('POST', `/api/orders/${id}/deliver`, { body: {}, headers: { authorization: 'Bearer token-shop-2' } });
check('another shop cannot deliver this order', other.status === 403, `status ${other.status}`);
check('and nothing was credited', balance() === 0 && status() === 'placed');

const own = await call('POST', `/api/orders/${id}/deliver`, { body: {}, headers: { authorization: 'Bearer token-shop-1' } });
check('the shop that owns the order can deliver it', own.status === 200 && own.body.credited === true, `status ${own.status}`);
check('and the cashback lands in the customer wallet', balance() === 231, `balance ${balance()}`);
const ev = db.prepare("SELECT actor FROM order_events WHERE order_id=? AND to_status='delivered'").get(id);
check('the order event names the staff member, not "admin"', ev && ev.actor === 'merchant-1', `actor ${ev && ev.actor}`);

// A second delivery is refused on purpose (orders.js markDelivered: «الطلب متسلّم خلاص», 409, credited
// false) so a repeated tap cannot look like it worked. What matters for money is the ledger: one credit.
const again = await call('POST', `/api/orders/${id}/deliver`, { body: {}, headers: { authorization: 'Bearer token-admin' } });
check('delivering twice credits once', again.status === 409 && again.body.credited === false && balance() === 231, `status ${again.status} credited ${again.body.credited} balance ${balance()}`);

// A basket that spans stores: the admin may deliver it, and each shop's token may too.
const multi = await call('POST', '/api/orders/direct', {
  body: { items: [{ product_id: 9001, merchant_id: 1, qty: 1 }, { product_id: 9002, merchant_id: 2, qty: 1 }], address: ADDR, payment: 'cash', idem_key: 'deliver-2',
    shown_total: await shownFor([{ product_id: 9001, qty: 1 }, { product_id: 9002, qty: 1 }]) },
  headers: auth,
});
const mid = multi.body.order.id;
const shop2 = await call('POST', `/api/orders/${mid}/deliver`, { body: {}, headers: { authorization: 'Bearer token-shop-2' } });
check('a shop in a multi-store basket may deliver it', shop2.status === 200, `status ${shop2.status}`);
const stray = await call('POST', '/api/orders/99999/deliver', { body: {}, headers: { authorization: 'Bearer token-admin' } });
check('an order that does not exist answers 404', stray.status === 404, `status ${stray.status}`);

db.close();
console.log(out.join('\n'));
const failed = out.filter((l) => l.startsWith('FAIL')).length;
console.log(failed ? `${failed} FAILED` : 'ALL PASS');
process.exit(failed ? 1 : 0);
