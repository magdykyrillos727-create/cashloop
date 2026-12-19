// The delivery pass: 30 EGP for 15 deliveries, activated by the admin when the transfer arrives, spent
// one delivery per order instead of the 20 EGP line, and visible to the customer as what is left.
//
//   node cloudflare/test_pass.mjs
import { readdirSync, readFileSync, rmSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
import worker from './src/index.js';

const here = dirname(fileURLToPath(import.meta.url));
const FILE = '/tmp/cashloop-pass-test.db';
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
db.prepare("INSERT INTO products(id,merchant_id,sku,name_ar,price_cents,in_stock) VALUES(9001,1,'S-1','أرز أبيض',3850,1)").run();
db.prepare("INSERT INTO products(id,merchant_id,sku,name_ar,price_cents,in_stock,price_on_request) VALUES(9002,1,'S-2','كولاجين مستورد',0,1,1)").run();
const adminToken = 'TEST-admin-token-2026';
db.prepare("INSERT INTO staff_tokens(token_hash,merchant_id,role,label) VALUES(?,NULL,'admin','TEST admin')")
  .run(createHash('sha256').update(adminToken).digest('hex'));

const call = async (method, path, { body, headers = {} } = {}) => {
  const res = await worker.fetch(new Request('https://cashloop.test' + path, {
    method, headers: { 'content-type': 'application/json', ...headers }, body: body ? JSON.stringify(body) : undefined,
  }), env);
  return { status: res.status, body: await res.json() };
};
const out = [];
const check = (name, ok, extra = '') => { out.push(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ' - ' + extra : ''}`); return ok; };

const reg = await call('POST', '/api/auth/register', { body: { phone: '01099990005', name: 'TEST pass - delete me', password: 'Test-pass-2026' } });
check('a customer exists to buy a pass', reg.status === 200 && !!reg.body.token, `status ${reg.status}`);
const userId = reg.body.user.id;
const auth = { authorization: 'Bearer ' + reg.body.token };
const staff = { authorization: 'Bearer ' + adminToken };

const before = await call('GET', '/api/pass', { headers: auth });
check('a new customer has no pass', before.status === 200 && before.body.deliveries_left === 0, JSON.stringify(before.body).slice(0, 80));

const act = await call('POST', '/api/staff/pass', { body: { phone: '01099990005', note: 'TEST transfer' }, headers: staff });
check('the admin activates a 15-delivery pass for 30 EGP',
  act.status === 200 && act.body.deliveries === 15 && act.body.price_cents === 3000 && act.body.deliveries_left === 15,
  JSON.stringify(act.body).slice(0, 120));

const noAuth = await call('POST', '/api/staff/pass', { body: { phone: '01099990005' } });
check('a customer cannot activate their own pass', noAuth.status === 401, `status ${noAuth.status}`);


// What the drawer showed: the order carries it, and the server refuses one it cannot check.
const shownFor = async (items, useWallet = false) => {
  const q = (await call('POST', '/api/quote', { body: { items, use_wallet: useWallet }, headers: auth })).body;
  return { subtotal: q.subtotal, delivery: q.delivery_due, total: q.cash_to_pay + (q.wallet_used || 0), cashback: q.new_cashback };
};
const ADDR = 'شارع الجمهورية، بني مزار';

const o1 = await call('POST', '/api/orders/direct', {
  body: { items: [{ product_id: 9001, merchant_id: 1, qty: 1 }], address: ADDR, payment: 'cash', idem_key: 'pass-order-1', shown_total: await shownFor([{ product_id: 9001, qty: 1 }]) },
  headers: auth,
});
const p1 = (o1.body && o1.body.order) || null;
const r1 = p1 ? db.prepare('SELECT subtotal_cents, delivery_fee_cents, total_cents, pass_id FROM orders WHERE id=?').get(p1.id) : null;
check('an order paid by the pass carries no 20 EGP delivery line', r1 && r1.delivery_fee_cents === 0 && r1.total_cents === r1.subtotal_cents, JSON.stringify(r1));
check('the order records which pass paid for the delivery', r1 && !!r1.pass_id, `pass_id ${r1 && r1.pass_id}`);
const left = db.prepare('SELECT deliveries_left FROM delivery_passes WHERE user_id=?').get(userId);
check('one delivery is taken off the pass', left && left.deliveries_left === 14, `left ${left && left.deliveries_left}`);
const seen = await call('GET', '/api/pass', { headers: auth });
check('the customer sees 14 deliveries left', seen.body.deliveries_left === 14, JSON.stringify(seen.body).slice(0, 80));

for (let i = 2; i <= 15; i++) {
  await call('POST', '/api/orders/direct', {
    body: { items: [{ product_id: 9001, merchant_id: 1, qty: 1 }], address: ADDR, payment: 'cash', idem_key: 'pass-order-' + i, shown_total: await shownFor([{ product_id: 9001, qty: 1 }]) },
    headers: auth,
  });
}
const drained = db.prepare('SELECT SUM(deliveries_left) AS n FROM delivery_passes WHERE user_id=?').get(userId);
check('fifteen orders drain the pass', drained.n === 0, `left ${drained.n}`);
const o16 = await call('POST', '/api/orders/direct', {
  body: { items: [{ product_id: 9001, merchant_id: 1, qty: 1 }], address: ADDR, payment: 'cash', idem_key: 'pass-order-16', shown_total: await shownFor([{ product_id: 9001, qty: 1 }]) },
  headers: auth,
});
const p16 = (o16.body && o16.body.order) || null;
const r16 = p16 ? db.prepare('SELECT delivery_fee_cents, total_cents, subtotal_cents FROM orders WHERE id=?').get(p16.id) : null;
check('with the pass empty the 20 EGP delivery is charged again', r16 && r16.delivery_fee_cents === 2000 && r16.total_cents === r16.subtotal_cents + 2000, JSON.stringify(r16));

const por = await call('POST', '/api/orders/direct', {
  body: { items: [{ product_id: 9002, merchant_id: 1, qty: 1 }], address: ADDR, payment: 'cash', idem_key: 'por-order-1', shown_total: await shownFor([{ product_id: 9002, qty: 1 }]) },
  headers: auth,
});
check('a price-on-request item cannot be ordered at zero', por.status === 409 && /عند الطلب/.test(por.body.error || ''), JSON.stringify(por.body).slice(0, 100));

// Cashback is on cash actually paid: a cash order earns its 3%, a wallet order earns nothing.
db.prepare('DELETE FROM cart_items').run();
db.prepare("UPDATE delivery_passes SET deliveries_left=50 WHERE user_id=?").run(userId);
const cashO = await call('POST', '/api/orders/direct', { body: { items: [{ product_id: 9001, merchant_id: 1, qty: 1 }], address: ADDR, payment: 'cash', idem_key: 'cb-cash', shown_total: await shownFor([{ product_id: 9001, qty: 1 }]) }, headers: auth });
const cashRow = db.prepare('SELECT id, cashback_cents FROM orders WHERE id=?').get(cashO.body.order.id);
check('a cash order earns its normal cashback', cashRow.cashback_cents === Math.floor(3850 * 300 / 10000), `cashback ${cashRow.cashback_cents}`);
db.prepare("INSERT INTO wallet_entries(user_id,type,amount_cents,idem_key,note) VALUES(?,'ADJUST',10000,'test-fund','TEST')").run(userId);
const walO = await call('POST', '/api/orders/direct', { body: { items: [{ product_id: 9001, merchant_id: 1, qty: 1 }], address: ADDR, payment: 'wallet', idem_key: 'cb-wallet', shown_total: await shownFor([{ product_id: 9001, qty: 1 }], true) }, headers: auth });
check('the wallet order went through', walO.status === 200 && !!walO.body.order, JSON.stringify(walO.body).slice(0, 90));
const walRow = walO.body.order ? db.prepare('SELECT id, cashback_cents FROM orders WHERE id=?').get(walO.body.order.id) : null;
check('a wallet order earns no cashback', walRow && walRow.cashback_cents === 0, `cashback ${walRow && walRow.cashback_cents}`);
const before2 = db.prepare("SELECT COALESCE(SUM(amount_cents),0) AS b FROM wallet_entries WHERE user_id=?").get(userId).b;
const { markDelivered } = await import('./src/orders.js');
await markDelivered(env, { orderId: walRow.id, actor: 'test' });
const after2 = db.prepare("SELECT COALESCE(SUM(amount_cents),0) AS b FROM wallet_entries WHERE user_id=?").get(userId).b;
check('delivering a wallet order credits nothing', after2 === before2, `before ${before2} after ${after2}`);
await markDelivered(env, { orderId: cashRow.id, actor: 'test' });
const earned = db.prepare("SELECT COALESCE(SUM(amount_cents),0) AS b FROM wallet_entries WHERE order_id=? AND type='EARN'").get(cashRow.id).b;
check('delivering a cash order credits its cashback', earned === cashRow.cashback_cents && earned > 0, `earned ${earned}`);

db.close();
console.log(out.join('\n'));
const failed = out.filter((l) => l.startsWith('FAIL')).length;
console.log(failed ? `${failed} FAILED` : 'ALL PASS');
process.exit(failed ? 1 : 0);
