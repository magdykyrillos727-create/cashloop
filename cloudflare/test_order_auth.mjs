// The order path under a real session.
//
// identity() changed in this branch: a user is named by a session token now, not by a header. The
// money paths are the ones that break silently when that changes, so this places an order as a
// signed-in customer and checks the order landed on that customer, not on a guest device.
//
//   node cloudflare/test_order_auth.mjs
import { readdirSync, readFileSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
import worker from './src/index.js';

const here = dirname(fileURLToPath(import.meta.url));
const FILE = '/tmp/cashloop-order-test.db';
rmSync(FILE, { force: true });
const db = new Database(FILE);
for (const f of readdirSync(join(here, 'migrations')).filter((x) => x.endsWith('.sql')).sort()) {
  db.exec(readFileSync(join(here, 'migrations', f), 'utf8'));
}
// The order path writes in one D1 batch, so the shim has to have batch too, and it has to be a
// transaction: half an order is worse than no order.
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
db.prepare("INSERT INTO products(id,merchant_id,sku,name_ar,price_cents,in_stock) VALUES(9001,1,'S-1','أرز أبيض',3850,1)").run();

const call = async (method, path, { body, headers = {} } = {}) => {
  const res = await worker.fetch(new Request('https://cashloop.test' + path, {
    method, headers: { 'content-type': 'application/json', ...headers }, body: body ? JSON.stringify(body) : undefined,
  }), env);
  return { status: res.status, body: await res.json() };
};
const out = [];
const check = (name, ok, extra = '') => { out.push(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ' - ' + extra : ''}`); return ok; };

const reg = await call('POST', '/api/auth/register', { body: { phone: '01099990004', name: 'TEST - delete me', password: 'Test-cust-2026' } });
check('sign-up returns a session', reg.status === 200 && !!reg.body.token, `status ${reg.status}`);
const userId = reg.body.user.id;
const auth = { authorization: 'Bearer ' + reg.body.token };


// The page shows the customer a total before he taps, and the order must arrive with that total: the server
// refuses an order it cannot check against the drawer. So the test asks for the quote first, exactly as the
// page does, and sends what it was shown.
const shownFor = async (items) => {
  const q = (await call('POST', '/api/quote', { body: { items }, headers: auth })).body;
  return { subtotal: q.subtotal, delivery: q.delivery_due, total: q.cash_to_pay + (q.wallet_used || 0), cashback: q.new_cashback };
};

const orderItems = [{ product_id: 9001, merchant_id: 1, qty: 2 }];
const order = await call('POST', '/api/orders/direct', {
  body: { items: orderItems, address: 'شارع الجمهورية، بني مزار', payment: 'cash', idem_key: 'test-order-1', shown_total: await shownFor(orderItems) },
  headers: auth,
});
const placed = (order.body && order.body.order) || null;
check('a signed-in customer can place an order', order.status === 200 && !!placed, JSON.stringify(order.body).slice(0, 120));

const row = placed ? db.prepare('SELECT user_id, total_cents, subtotal_cents, delivery_fee_cents FROM orders WHERE id=?').get(placed.id) : null;
check('the order belongs to the customer, not a guest device', row && row.user_id === userId, `user_id ${row && row.user_id}`);
check('the goods total is the shelf price', row && row.subtotal_cents === 3850 * 2, `subtotal ${row && row.subtotal_cents}`);
check('the delivery fee is charged once on top', row && row.total_cents === row.subtotal_cents + row.delivery_fee_cents, `total ${row && row.total_cents}`);

const list = await call('GET', '/api/orders', { headers: auth });
const mine = (list.body && list.body.orders) || list.body || [];
check('the customer sees that order in their own list', Array.isArray(mine) && mine.some((o) => o.id === (placed && placed.id)), `orders ${Array.isArray(mine) ? mine.length : 'n/a'}`);

const guest = await call('GET', '/api/orders', { headers: { 'x-device-id': 'some-other-phone' } });
const guestList = (guest.body && guest.body.orders) || guest.body || [];
check('another device sees none of it', Array.isArray(guestList) && !guestList.some((o) => o.id === (placed && placed.id)));

// The storefront has to send that session with the order. It builds this one request by hand instead of
// through its api() helper, so the token is easy to leave out, and leaving it out files a signed-in
// customer's order under the guest device - it reaches the shop and their own list stays empty.
const shell = readFileSync(join(here, 'site', 'index.html'), 'utf8');
const placeFetch = (shell.match(/fetch\(window\.__API_BASE\+'\/api\/orders\/direct'[\s\S]{0,400}?body:/) || [''])[0];
// A bearer token, not x-token: the API's CORS allow-list has authorization and not x-token, so an
// x-token header on this cross-origin request fails the preflight and the order never goes out.
const sendsToken = /authorization:'Bearer '\+localStorage\.token/.test(placeFetch) && !/x-token/.test(placeFetch);
check('the storefront sends the session with the order it places', sendsToken, sendsToken ? '' : (placeFetch ? 'no token header on orders/direct' : 'orders/direct fetch not found'));
check('the storefront still sends the device id, so a guest can order', /x-device-id/.test(placeFetch));

const wallet = await call('GET', '/api/wallet', { headers: auth });
check('the wallet belongs to the customer', wallet.status === 200 && typeof wallet.body.balance_cents === 'number', JSON.stringify(wallet.body).slice(0, 80));

db.close();
console.log(out.join('\n'));
const failed = out.filter((l) => l.startsWith('FAIL')).length;
console.log(failed ? `${failed} FAILED` : 'ALL PASS');
process.exit(failed ? 1 : 0);
