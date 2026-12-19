// The order path's hard rules, run locally against SQLite with a D1-shaped shim. No network, no live database.
//
//   node cloudflare/test-orders-local.mjs
//
// Each test states the rule it holds. A failure prints the rule and exits non-zero.
import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { placeOrder, cancelOrder, returnOrder, markDelivered, adoptGuestWallet, normalizePhone } from './src/orders.js';

const here = path.dirname(fileURLToPath(import.meta.url));

// ---- a D1-shaped shim over better-sqlite3 -------------------------------------------------------------
class Stmt {
  constructor(db, sql, args = []) { this.db = db; this.sql = sql; this.args = args; }
  bind(...a) { return new Stmt(this.db, this.sql, a.map((v) => (v === undefined ? null : v))); }
  async first() { const r = this.db.prepare(this.sql).get(...this.args); return r === undefined ? null : r; }
  async all() { return { results: this.db.prepare(this.sql).all(...this.args) }; }
  async run() { const r = this.db.prepare(this.sql).run(...this.args); return { meta: { changes: r.changes, last_row_id: r.lastInsertRowid } }; }
  _raw() { return this.db.prepare(this.sql).run(...this.args); }
}

function makeEnv() {
  const db = new Database(':memory:');
  db.pragma('journal_mode = MEMORY');
  for (const f of fs.readdirSync(path.join(here, 'migrations')).sort()) {
    if (!f.endsWith('.sql')) continue;
    try { db.exec(fs.readFileSync(path.join(here, 'migrations', f), 'utf8')); }
    catch (e) { console.log('  (migration skipped: ' + f + ': ' + e.message.slice(0, 60) + ')'); }
  }
  const env = { DB: {
    prepare: (sql) => new Stmt(db, sql),
    // D1's batch is one transaction: every statement lands or none does.
    batch: async (stmts) => {
      const tx = db.transaction(() => stmts.map((s) => s._raw()));
      const out = tx();
      return out.map((r) => ({ meta: { changes: r.changes } }));
    },
    _db: db,
  } };
  return env;
}

function seed(env) {
  const db = env.DB._db;
  db.exec(`
    INSERT INTO merchants (id,name,sector,cashback_bp) VALUES (1,'هايبر','hyper',300),(2,'صيدلية','pharmacy',500);
    INSERT INTO products (id,merchant_id,name_ar,price_cents,in_stock,hidden) VALUES
      (101,1,'شاي العروسة 250 جم',5000,1,0),
      (102,1,'سكر 1 كجم',3000,1,0),
      (201,2,'بنادول 500 مجم',1500,1,0);
    INSERT INTO users (id,phone,name,active,role) VALUES ('u1','01000000001','مستخدم',1,'customer');
    INSERT INTO wallet_entries (user_id,type,amount_cents,idem_key,note) VALUES ('u1','EARN',10000,'seed:1','رصيد تجريبي');
  `);
}

function cart(env, id, userId, lines) {
  const db = env.DB._db;
  db.prepare('INSERT INTO carts (id,user_id,merchant_id,status) VALUES (?,?,?,?)').run(id, userId, lines[0].merchant, 'open');
  for (const l of lines) {
    db.prepare('INSERT INTO cart_items (cart_id,product_id,qty,unit_price_cents) VALUES (?,?,?,?)')
      .run(id, l.product, l.qty || 1, l.price);
  }
}

let pass = 0, fail = 0;
const t = async (name, fn) => {
  try { await fn(); pass++; console.log('  ok   ' + name); }
  catch (e) { fail++; console.log('  FAIL ' + name + '\n       ' + (e && e.message)); }
};
const eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error((m || '') + ' expected ' + JSON.stringify(b) + ' got ' + JSON.stringify(a)); };
const ok = (v, m) => { if (!v) throw new Error(m || 'expected truthy'); };

console.log('phone normalization');
await t('accepts the four shapes the customer types', () => {
  eq(normalizePhone('01012345678'), '01012345678');
  eq(normalizePhone('+20 101 234 5678'), '01012345678');
  eq(normalizePhone('00201012345678'), '01012345678');
  eq(normalizePhone('1012345678'), '01012345678');
  eq(normalizePhone('12345'), null);
  eq(normalizePhone(''), null);
});

console.log('1. wallet money and the order are one transaction');
await t('a paid order writes the order and the SPEND row together', async () => {
  const env = makeEnv(); seed(env);
  cart(env, 'c1', 'u1', [{ merchant: 1, product: 101, qty: 1, price: 5000 }]);
  const r = await placeOrder(env, { userId: 'u1', cartId: 'c1', address: 'شارع الجمهورية 5', phone: '01012345678', payment: 'wallet', idemKey: 'k1' });
  ok(!r.error, 'no error: ' + JSON.stringify(r));
  const db = env.DB._db;
  eq(db.prepare("SELECT COUNT(*) n FROM wallet_entries WHERE order_id=? AND type='SPEND'").get(r.order.id).n, 1, 'one SPEND row');
  eq(db.prepare('SELECT COALESCE(SUM(amount_cents),0) b FROM wallet_entries WHERE user_id=?').get('u1').b, 10000 - r.order.total_cents, 'balance fell by the total');
});
await t('a batch that fails part way leaves no order and no ledger row', async () => {
  const env = makeEnv(); seed(env);
  cart(env, 'c1', 'u1', [{ merchant: 1, product: 101, qty: 1, price: 5000 }]);
  // Break the last statement of the batch (the cart update) so the transaction rolls back after the order
  // and the SPEND have run: the old code committed the order first and spent afterwards, so this left a
  // placed-but-unpaid order behind.
  const real = env.DB.batch;
  env.DB.batch = async (stmts) => {
    const broken = stmts.slice();
    broken.push(new Stmt(env.DB._db, 'INSERT INTO no_such_table VALUES (1)'));
    return real(broken);
  };
  let threw = false;
  try { await placeOrder(env, { userId: 'u1', cartId: 'c1', address: 'شارع الجمهورية 5', phone: '01012345678', payment: 'wallet', idemKey: 'k2' }); }
  catch (e) { threw = true; }
  ok(threw, 'the batch error is raised');
  const db = env.DB._db;
  eq(db.prepare('SELECT COUNT(*) n FROM orders').get().n, 0, 'no order row');
  eq(db.prepare("SELECT COUNT(*) n FROM wallet_entries WHERE type='SPEND'").get().n, 0, 'no SPEND row');
});
await t('a balance below the total writes nothing at all', async () => {
  const env = makeEnv(); seed(env);
  cart(env, 'c1', 'u1', [{ merchant: 1, product: 101, qty: 3, price: 5000 }]);  // 150 EGP + 20 delivery > 100
  const r = await placeOrder(env, { userId: 'u1', cartId: 'c1', address: 'شارع الجمهورية 5', phone: '01012345678', payment: 'wallet', idemKey: 'k3' });
  eq(r.rule, 'wallet_all_or_nothing');
  const db = env.DB._db;
  eq(db.prepare('SELECT COUNT(*) n FROM orders').get().n, 0, 'no order');
  eq(db.prepare('SELECT status FROM carts WHERE id=?').get('c1').status, 'open', 'the basket is untouched');
});

await t('the same guarantee holds on the frozen /orders/direct path', async () => {
  const env = makeEnv(); seed(env);
  const db = env.DB._db;
  const items = [{ product_id: 101, variant_id: null, qty: 1, unit_price_cents: 5000 }];
  db.prepare(`INSERT INTO order_intents (id,user_id,items_json,subtotal_cents,delivery_cents,total_cents,expires_at)
              VALUES ('oi1','u1',?,5000,2000,7000,datetime('now','+5 minutes'))`).run(JSON.stringify(items));
  const frozen = { intentId: 'oi1', items, subtotal: 5000, delivery: 2000, total: 7000 };
  const shownTotal = { subtotal: 5000, delivery: 2000, total: 7000, cashback: 0 };
  const r = await placeOrder(env, { userId: 'u1', cartId: null, address: 'شارع الجمهورية 5', phone: '01012345678',
    payment: 'wallet', idemKey: 'kf1', frozen, shownTotal });
  ok(!r.error, 'no error: ' + JSON.stringify(r));
  eq(db.prepare("SELECT COUNT(*) n FROM wallet_entries WHERE order_id=? AND type='SPEND'").get(r.order.id).n, 1, 'SPEND written with the order');
  eq(db.prepare('SELECT COALESCE(SUM(amount_cents),0) b FROM wallet_entries WHERE user_id=?').get('u1').b, 10000 - 7000, 'balance fell by the total');
  eq(db.prepare("SELECT status FROM order_intents WHERE id='oi1'").get().status, 'placed', 'the intent is spent');
});

console.log('2. double tap');
await t('the same idem_key makes one order, twice', async () => {
  const env = makeEnv(); seed(env);
  cart(env, 'c1', 'u1', [{ merchant: 1, product: 101, qty: 1, price: 5000 }]);
  const a = await placeOrder(env, { userId: 'u1', cartId: 'c1', address: 'شارع الجمهورية 5', phone: '01012345678', payment: 'cash', idemKey: 'k4' });
  const b = await placeOrder(env, { userId: 'u1', cartId: 'c1', address: 'شارع الجمهورية 5', phone: '01012345678', payment: 'cash', idemKey: 'k4' });
  eq(env.DB._db.prepare('SELECT COUNT(*) n FROM orders').get().n, 1, 'one order');
  ok(b.duplicate === true, 'the second answer says duplicate');
});

console.log('3. cancel and return');
await t('cancel refunds the wallet once, and a second cancel refunds nothing', async () => {
  const env = makeEnv(); seed(env);
  cart(env, 'c1', 'u1', [{ merchant: 1, product: 101, qty: 1, price: 5000 }]);
  const r = await placeOrder(env, { userId: 'u1', cartId: 'c1', address: 'شارع الجمهورية 5', phone: '01012345678', payment: 'wallet', idemKey: 'k5' });
  const c1 = await cancelOrder(env, { publicId: r.order.public_id, userId: 'u1' });
  const c2 = await cancelOrder(env, { publicId: r.order.public_id, userId: 'u1' });
  const db = env.DB._db;
  eq(db.prepare("SELECT COUNT(*) n FROM wallet_entries WHERE type='REFUND'").get().n, 1, 'one REFUND');
  eq(c1.refunded_cents, r.order.total_cents, 'the whole paid amount came back');
  eq(c2.already, true, 'the second cancel is a no-op');
  eq(db.prepare('SELECT status FROM orders WHERE id=?').get(r.order.id).status, 'cancelled', 'status is cancelled');
});
await t('an order past packed cannot be cancelled but can be returned, with one REFUND', async () => {
  const env = makeEnv(); seed(env);
  cart(env, 'c1', 'u1', [{ merchant: 1, product: 101, qty: 1, price: 5000 }]);
  const r = await placeOrder(env, { userId: 'u1', cartId: 'c1', address: 'شارع الجمهورية 5', phone: '01012345678', payment: 'wallet', idemKey: 'k6' });
  env.DB._db.prepare("UPDATE orders SET status='packed' WHERE id=?").run(r.order.id);
  const c = await cancelOrder(env, { publicId: r.order.public_id, userId: 'u1' });
  eq(c.rule, 'use_return', 'cancel points at the return path');
  const ret = await returnOrder(env, { publicId: r.order.public_id, userId: 'u1', reason: 'رفض الاستلام' });
  ok(!ret.error, 'the return went through: ' + JSON.stringify(ret));
  eq(ret.order.status, 'returned', 'status is returned');
  eq(ret.refunded_cents, r.order.total_cents, 'the paid amount came back');
  const again = await returnOrder(env, { publicId: r.order.public_id, userId: 'u1' });
  eq(again.already, true, 'a second return is a no-op');
  eq(env.DB._db.prepare("SELECT COUNT(*) n FROM wallet_entries WHERE type='REFUND'").get().n, 1, 'one REFUND only');
  eq(env.DB._db.prepare('SELECT COALESCE(SUM(amount_cents),0) b FROM wallet_entries WHERE user_id=?').get('u1').b, 10000, 'the balance is whole again');
});
await t('a returned order takes its cashback back', async () => {
  const env = makeEnv(); seed(env);
  cart(env, 'c1', 'u1', [{ merchant: 1, product: 101, qty: 1, price: 5000 }]);
  const r = await placeOrder(env, { userId: 'u1', cartId: 'c1', address: 'شارع الجمهورية 5', phone: '01012345678', payment: 'cash', idemKey: 'k7' });
  await markDelivered(env, { orderId: r.order.id, actor: 'admin' });
  const earn = env.DB._db.prepare("SELECT amount_cents a FROM wallet_entries WHERE order_id=? AND type='EARN'").get(r.order.id);
  ok(earn && earn.a > 0, 'cashback was credited on delivery');
  const ret = await returnOrder(env, { publicId: r.order.public_id, userId: 'u1' });
  eq(ret.clawed_back_cents, earn.a, 'the cashback was clawed back');
  eq(env.DB._db.prepare("SELECT COUNT(*) n FROM wallet_entries WHERE order_id=? AND type='CLAWBACK'").get(r.order.id).n, 1, 'one CLAWBACK');
});

console.log('4. the courier has a number');
await t('an order without a phone or an address is refused, and one with both keeps them', async () => {
  const env = makeEnv(); seed(env);
  cart(env, 'c1', 'u1', [{ merchant: 1, product: 101, qty: 1, price: 5000 }]);
  const noPhone = await placeOrder(env, { userId: 'u1', cartId: 'c1', address: 'شارع الجمهورية 5', payment: 'cash', idemKey: 'k8' });
  eq(noPhone.rule, 'phone_required');
  const badPhone = await placeOrder(env, { userId: 'u1', cartId: 'c1', address: 'شارع الجمهورية 5', phone: '12345', payment: 'cash', idemKey: 'k9' });
  eq(badPhone.rule, 'phone_required');
  const noAddr = await placeOrder(env, { userId: 'u1', cartId: 'c1', address: '  ', phone: '01012345678', payment: 'cash', idemKey: 'k10' });
  eq(noAddr.rule, 'address_required');
  const good = await placeOrder(env, { userId: 'u1', cartId: 'c1', address: 'شارع الجمهورية 5', phone: '+201012345678', payment: 'cash', idemKey: 'k11' });
  ok(!good.error, 'the order went through');
  eq(good.order.phone, '01012345678', 'the stored number is the local form');
  eq(good.order.address_text, 'شارع الجمهورية 5', 'the address is stored');
});

console.log('5. a basket from two stores');
await t('ordering one store leaves the other store\'s lines in the basket, and names them', async () => {
  const env = makeEnv(); seed(env);
  cart(env, 'c1', 'u1', [{ merchant: 1, product: 101, qty: 1, price: 5000 }, { merchant: 2, product: 201, qty: 2, price: 1500 }]);
  const r = await placeOrder(env, { userId: 'u1', cartId: 'c1', merchantId: 1, address: 'شارع الجمهورية 5', phone: '01012345678', payment: 'cash', idemKey: 'k12' });
  ok(!r.error, 'the order went through');
  eq(r.not_ordered.length, 1, 'the other store\'s line is reported');
  eq(r.not_ordered[0].name, 'بنادول 500 مجم', 'and named');
  ok(r.not_ordered_note.includes('بنادول'), 'the note names it too');
  const db = env.DB._db;
  eq(db.prepare('SELECT COUNT(*) n FROM cart_items WHERE cart_id=?').get('c1').n, 1, 'one line is left in the basket');
  eq(db.prepare('SELECT status FROM carts WHERE id=?').get('c1').status, 'open', 'the basket stays open');
  eq(db.prepare('SELECT COUNT(*) n FROM order_items WHERE order_id=?').get(r.order.id).n, 1, 'the order holds one line');
});

console.log('6. a guest\'s money follows them into the account');
await t('wallet rows and orders move on adopt', async () => {
  const env = makeEnv(); seed(env);
  const db = env.DB._db;
  db.prepare("INSERT INTO wallet_entries (user_id,type,amount_cents,idem_key,note) VALUES ('guest:dev1','EARN',450,'seed:g','كاش باك')").run();
  db.prepare("INSERT INTO orders (public_id,user_id,address_text,phone,subtotal_cents,total_cents,status) VALUES ('CL-G1','guest:dev1','x','01012345678',1000,1000,'delivered')").run();
  const r = await adoptGuestWallet(env, { userId: 'u1', deviceId: 'dev1' });
  eq(r.wallet_cents, 10000 + 450, 'the guest balance joined the account');
  eq(db.prepare("SELECT COUNT(*) n FROM wallet_entries WHERE user_id='guest:dev1'").get().n, 0, 'nothing is left on the guest');
  eq(db.prepare("SELECT COUNT(*) n FROM orders WHERE user_id='guest:dev1'").get().n, 0, 'the order moved with it');
});

console.log('7. the daily cap');
await t('the 21st order in a day is refused', async () => {
  const env = makeEnv(); seed(env);
  const db = env.DB._db;
  for (let i = 0; i < 20; i++) {
    db.prepare("INSERT INTO orders (public_id,user_id,address_text,phone,subtotal_cents,total_cents,status,placed_at) VALUES (?,?,?,?,?,?, 'placed', datetime('now'))")
      .run('CL-CAP' + i, 'u1', 'x', '01012345678', 1000, 1000);
  }
  cart(env, 'c1', 'u1', [{ merchant: 1, product: 101, qty: 1, price: 5000 }]);
  const r = await placeOrder(env, { userId: 'u1', cartId: 'c1', address: 'شارع الجمهورية 5', phone: '01012345678', payment: 'cash', idemKey: 'k13' });
  eq(r.rule, 'order_cap');
  eq(r.code, 429);
});

console.log('8. no header nobody reads');
await t('x-user-id is gone from the allowed headers', () => {
  const src = fs.readFileSync(path.join(here, 'src', 'index.js'), 'utf8');
  ok(!src.includes('x-user-id'), 'x-user-id still appears in index.js');
});

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
