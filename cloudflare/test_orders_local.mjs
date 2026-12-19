// The order path's hard rules, run locally against SQLite with a D1-shaped shim. No network, no live database.
//
//   node cloudflare/test-orders-local.mjs
//
// Each test states the rule it holds. A failure prints the rule and exits non-zero.
import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { placeOrder, cancelOrder, returnOrder, markDelivered, adoptGuestWallet, normalizePhone, publicId } from './src/orders.js';
import { activatePass } from './src/passes.js';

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
      (201,2,'بنادول 500 مجم',1500,1,0),
      (103,1,'زيت عافية 2 لتر',8000,1,0),
      (104,1,'زيت عافية 2 لتر + قرش',8001,1,0);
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

console.log('the schema the code writes against');
await t('every column the order INSERT names exists in the migrations', async () => {
  const env = makeEnv();
  const cols = new Set(env.DB._db.prepare('PRAGMA table_info(orders)').all().map((c) => c.name));
  for (const c of ['phone', 'client_ip', 'idem_key', 'address_text', 'merchant_count']) {
    ok(cols.has(c), 'orders is missing ' + c + ' after the migrations ran');
  }
});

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

await t('a balance exactly equal to the total pays and lands on zero', async () => {
  const env = makeEnv(); seed(env);
  cart(env, 'c1', 'u1', [{ merchant: 1, product: 103, qty: 1, price: 8000 }]);
  const r = await placeOrder(env, { userId: 'u1', cartId: 'c1', address: 'شارع الجمهورية 5', phone: '01012345678', payment: 'wallet', idemKey: 'ke1' });
  ok(!r.error, 'no error: ' + JSON.stringify(r));
  eq(env.DB._db.prepare('SELECT COALESCE(SUM(amount_cents),0) b FROM wallet_entries WHERE user_id=?').get('u1').b, 0, 'the balance is exactly zero');
});
await t('one piaster short is refused, and no order row is written', async () => {
  const env = makeEnv(); seed(env);
  cart(env, 'c1', 'u1', [{ merchant: 1, product: 104, qty: 1, price: 8001 }]);
  const r = await placeOrder(env, { userId: 'u1', cartId: 'c1', address: 'شارع الجمهورية 5', phone: '01012345678', payment: 'wallet', idemKey: 'ke2' });
  eq(r.rule, 'wallet_all_or_nothing');
  eq(env.DB._db.prepare('SELECT COUNT(*) n FROM orders').get().n, 0, 'no order row');
});
await t('two wallet orders at once, with enough for one, make one order', async () => {
  const env = makeEnv(); seed(env);
  const db = env.DB._db;
  const items = [{ product_id: 103, variant_id: null, qty: 1, unit_price_cents: 8000 }];
  for (const id of ['oi1', 'oi2']) {
    db.prepare(`INSERT INTO order_intents (id,user_id,items_json,subtotal_cents,delivery_cents,total_cents,expires_at)
                VALUES (?,?,?,8000,2000,10000,datetime('now','+5 minutes'))`).run(id, 'u1', JSON.stringify(items));
  }
  const frozenOf = (id) => ({ intentId: id, items, subtotal: 8000, delivery: 2000, total: 10000 });
  const shown = { subtotal: 8000, delivery: 2000, total: 10000, cashback: 0 };
  const [a, b] = await Promise.all([
    placeOrder(env, { userId: 'u1', address: 'شارع الجمهورية 5', phone: '01012345678', payment: 'wallet', idemKey: 'kc1', frozen: frozenOf('oi1'), shownTotal: shown }),
    placeOrder(env, { userId: 'u1', address: 'شارع الجمهورية 5', phone: '01012345678', payment: 'wallet', idemKey: 'kc2', frozen: frozenOf('oi2'), shownTotal: shown }),
  ]);
  const okCount = [a, b].filter((r) => !r.error).length;
  eq(okCount, 1, 'exactly one order went through');
  eq(env.DB._db.prepare('SELECT COUNT(*) n FROM orders').get().n, 1, 'one order row');
  eq(env.DB._db.prepare("SELECT COUNT(*) n FROM wallet_entries WHERE type='SPEND'").get().n, 1, 'one SPEND row');
});
await t('a SPEND that writes no rows leaves no live order behind', async () => {
  const env = makeEnv(); seed(env);
  cart(env, 'c1', 'u1', [{ merchant: 1, product: 101, qty: 1, price: 8000 }]);
  const realPrepare = env.DB.prepare;
  env.DB.prepare = (sql) => (String(sql).includes('INSERT INTO wallet_entries') && String(sql).includes("'SPEND'")
    ? new Stmt(env.DB._db, "INSERT INTO wallet_entries (user_id,order_id,type,amount_cents,idem_key,note) SELECT ?,NULL,'ADJUST',?,?,? WHERE 0")
    : realPrepare(sql));
  const r = await placeOrder(env, { userId: 'u1', cartId: 'c1', address: 'شارع الجمهورية 5', phone: '01012345678', payment: 'wallet', idemKey: 'kz1' });
  env.DB.prepare = realPrepare;
  eq(r.rule, 'wallet_unpaid', 'the answer says the payment did not happen');
  const o = env.DB._db.prepare('SELECT status FROM orders ORDER BY id DESC LIMIT 1').get();
  ok(!o || o.status !== 'placed', 'no order is left in placed: ' + JSON.stringify(o));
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
  // The goods come back, the delivery does not: the van went out. 20 EGP stays with the shop.
  eq(ret.refunded_cents, r.order.subtotal_cents, 'the goods came back, not the delivery');
  eq(ret.delivery_kept_cents, r.order.delivery_fee_cents, 'the delivery is kept');
  const again = await returnOrder(env, { publicId: r.order.public_id, userId: 'u1' });
  eq(again.already, true, 'a second return is a no-op');
  eq(env.DB._db.prepare("SELECT COUNT(*) n FROM wallet_entries WHERE type='REFUND'").get().n, 1, 'one REFUND only');
  eq(env.DB._db.prepare('SELECT COALESCE(SUM(amount_cents),0) b FROM wallet_entries WHERE user_id=?').get('u1').b, 10000 - r.order.delivery_fee_cents, 'the balance is back except the delivery');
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
await t('all four ways of writing the number store the same one; a short one is refused', async () => {
  const env = makeEnv(); seed(env);
  const db = env.DB._db;
  const forms = ['01012345678', '+201012345678', '00201012345678', '1012345678'];
  for (let i = 0; i < forms.length; i++) {
    cart(env, 'c' + i, 'u1', [{ merchant: 1, product: 101, qty: 1, price: 5000 }]);
    const r = await placeOrder(env, { userId: 'u1', cartId: 'c' + i, address: 'شارع الجمهورية 5', phone: forms[i], payment: 'cash', idemKey: 'kp' + i });
    ok(!r.error, 'form ' + forms[i] + ' refused: ' + JSON.stringify(r));
    eq(r.order.phone, '01012345678', 'stored as the local form for ' + forms[i]);
    db.prepare("UPDATE carts SET status='ordered' WHERE id=?").run('c' + i);
  }
  cart(env, 'cx', 'u1', [{ merchant: 1, product: 101, qty: 1, price: 5000 }]);
  const bad = await placeOrder(env, { userId: 'u1', cartId: 'cx', address: 'شارع الجمهورية 5', phone: '0123456', payment: 'cash', idemKey: 'kpbad' });
  eq(bad.rule, 'phone_invalid');
  eq(db.prepare('SELECT COUNT(*) n FROM orders').get().n, 4, 'only the four good ones were written');
});
await t('the number is optional until PHONE_REQUIRED says otherwise', async () => {
  const env = makeEnv(); seed(env);
  cart(env, 'c1', 'u1', [{ merchant: 1, product: 101, qty: 1, price: 5000 }]);
  const free = await placeOrder(env, { userId: 'u1', cartId: 'c1', address: 'شارع الجمهورية 5', payment: 'cash', idemKey: 'kn0' });
  ok(!free.error, 'an old client that sends no number still orders');
  eq(free.order.phone, null, 'and the order carries no number');
  env.PHONE_REQUIRED = '1';
  env.DB._db.prepare("UPDATE carts SET status='ordered' WHERE id='c1'").run();
  cart(env, 'c2', 'u1', [{ merchant: 1, product: 101, qty: 1, price: 5000 }]);
  const strict = await placeOrder(env, { userId: 'u1', cartId: 'c2', address: 'شارع الجمهورية 5', payment: 'cash', idemKey: 'kn1' });
  eq(strict.rule, 'phone_required');
  const noAddr = await placeOrder(env, { userId: 'u1', cartId: 'c2', address: '  ', phone: '01012345678', payment: 'cash', idemKey: 'kn2' });
  eq(noAddr.rule, 'address_required');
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

console.log('6. a guest\'s money follows the number that earned it');
await t('only the orders whose number is the one signing in move', async () => {
  const env = makeEnv(); seed(env);
  const db = env.DB._db;
  db.prepare("INSERT INTO orders (public_id,user_id,address_text,phone,subtotal_cents,total_cents,status) VALUES ('CL-G1','guest:dev1','x','01012345678',1000,1000,'delivered')").run();
  db.prepare("INSERT INTO orders (public_id,user_id,address_text,phone,subtotal_cents,total_cents,status) VALUES ('CL-G2','guest:dev1','x','01111111111',1000,1000,'delivered')").run();
  db.prepare("INSERT INTO wallet_entries (user_id,order_id,type,amount_cents,idem_key,note) SELECT 'guest:dev1',id,'EARN',450,'seed:g1','كاش باك' FROM orders WHERE public_id='CL-G1'").run();
  db.prepare("INSERT INTO wallet_entries (user_id,order_id,type,amount_cents,idem_key,note) SELECT 'guest:dev1',id,'EARN',900,'seed:g2','كاش باك' FROM orders WHERE public_id='CL-G2'").run();
  db.prepare("UPDATE users SET phone='01012345678' WHERE id='u1'").run();
  const r = await adoptGuestWallet(env, { userId: 'u1', deviceId: 'dev1', phone: '01012345678' });
  eq(r.wallet_cents, 10000 + 450, 'the account got its own cashback, not the other person\'s');
  eq(db.prepare("SELECT COUNT(*) n FROM orders WHERE user_id='guest:dev1'").get().n, 1, 'the other person\'s order stayed');
  eq(db.prepare("SELECT COUNT(*) n FROM wallet_entries WHERE user_id='guest:dev1'").get().n, 1, 'and so did their money');
});
await t('with no number on the account, nothing moves', async () => {
  const env = makeEnv(); seed(env);
  const db = env.DB._db;
  db.prepare("INSERT INTO wallet_entries (user_id,type,amount_cents,idem_key,note) VALUES ('guest:dev1','EARN',450,'seed:g','كاش باك')").run();
  const r = await adoptGuestWallet(env, { userId: 'u1', deviceId: 'dev1', phone: null });
  eq(r.skipped, 'no_phone');
  eq(db.prepare("SELECT COUNT(*) n FROM wallet_entries WHERE user_id='guest:dev1'").get().n, 1, 'the money stayed put');
});

console.log('7. the daily cap');
await t('a new device id on the same number does not get past the cap', async () => {
  const env = makeEnv(); seed(env);
  const db = env.DB._db;
  for (let i = 0; i < 20; i++) {
    db.prepare("INSERT INTO orders (public_id,user_id,address_text,phone,subtotal_cents,total_cents,status,placed_at) VALUES (?,?,?,?,?,?, 'placed', datetime('now'))")
      .run('CL-CAPB' + i, 'guest:other-device', 'x', '01012345678', 1000, 1000);
  }
  cart(env, 'c1', 'guest:fresh-device', [{ merchant: 1, product: 101, qty: 1, price: 5000 }]);
  const r = await placeOrder(env, { userId: 'guest:fresh-device', cartId: 'c1', address: 'شارع الجمهورية 5', phone: '01012345678', payment: 'cash', idemKey: 'k13b' });
  eq(r.rule, 'order_cap', 'the number is what ran out, not the device');
});
await t('a shared network address is a signal, not a cap: three devices under it all order', async () => {
  const env = makeEnv(); seed(env);
  const db = env.DB._db;
  for (let i = 0; i < 20; i++) {
    db.prepare("INSERT INTO orders (public_id,user_id,address_text,phone,client_ip,subtotal_cents,total_cents,status,placed_at) VALUES (?,?,?,?,?,?,?, 'placed', datetime('now'))")
      .run('CL-SHARED' + i, 'guest:x' + i, 'x', '0109999' + String(1000 + i), '41.33.1.9', 1000, 1000);
  }
  let n = 0;
  for (const d of ['dev-a', 'dev-b', 'dev-c']) {
    n++;
    cart(env, 'c-' + d, 'guest:' + d, [{ merchant: 1, product: 101, qty: 1, price: 5000 }]);
    const r = await placeOrder(env, { userId: 'guest:' + d, cartId: 'c-' + d, address: 'شارع الجمهورية 5', phone: '0111234567' + n, ip: '41.33.1.9', payment: 'cash', idemKey: 'ks-' + d });
    ok(!r.error, d + ' was refused on a shared address: ' + JSON.stringify(r));
  }
  eq(db.prepare('SELECT COUNT(*) n FROM orders').get().n, 23, 'the three orders went through');
});
await t('a device over the cap is refused, and the address alone does not refuse anyone else', async () => {
  const env = makeEnv(); seed(env);
  const db = env.DB._db;
  for (let i = 0; i < 20; i++) {
    db.prepare("INSERT INTO orders (public_id,user_id,address_text,phone,client_ip,subtotal_cents,total_cents,status,placed_at) VALUES (?,?,?,?,?,?,?, 'placed', datetime('now'))")
      .run('CL-ONE' + i, 'guest:heavy', 'x', '01177777777', '41.33.1.9', 1000, 1000);
  }
  cart(env, 'c1', 'guest:heavy', [{ merchant: 1, product: 101, qty: 1, price: 5000 }]);
  const heavy = await placeOrder(env, { userId: 'guest:heavy', cartId: 'c1', address: 'شارع الجمهورية 5', phone: '01177777777', ip: '41.33.1.9', payment: 'cash', idemKey: 'kh1' });
  eq(heavy.rule, 'order_cap');
  eq(heavy.blocked_by, 'phone', 'the number is what ran out, not the device');
  eq(heavy.ip_orders_24h, 20, 'the address is reported, not enforced');
  // Clearing the device is not a way round the cap: a new guest id with the same number is refused too.
  cart(env, 'c3', 'guest:newdevice', [{ merchant: 1, product: 101, qty: 1, price: 5000 }]);
  const fresh = await placeOrder(env, { userId: 'guest:newdevice', cartId: 'c3', address: 'شارع الجمهورية 5', phone: '01177777777', ip: '41.33.2.2', payment: 'cash', idemKey: 'kn1' });
  eq(fresh.rule, 'order_cap', 'a new device header does not reset the cap');
  cart(env, 'c2', 'guest:light', [{ merchant: 1, product: 101, qty: 1, price: 5000 }]);
  const light = await placeOrder(env, { userId: 'guest:light', cartId: 'c2', address: 'شارع الجمهورية 5', phone: '01188888888', ip: '41.33.1.9', payment: 'cash', idemKey: 'kl1' });
  ok(!light.error, 'the neighbour on the same address still orders: ' + JSON.stringify(light));
});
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

console.log('8. the route a stale client calls');
await t('POST /api/orders without idem_key answers 400 with a readable message, not 500', async () => {
  const env = makeEnv(); seed(env);
  const worker = (await import('./src/index.js')).default;
  const ctx = { waitUntil() {}, passThroughOnException() {} };
  const req = new Request('https://api.example.com/api/orders', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-device-id': 'dev-route' },
    body: JSON.stringify({ cart_id: 'c1' }),
  });
  const res = await worker.fetch(req, env, ctx);
  eq(res.status, 400, 'status');
  const body = await res.json();
  ok(String(body.error || '').includes('idem_key'), 'the message names what is missing: ' + JSON.stringify(body));
});

console.log('9. no header nobody reads');
await t('x-user-id is gone from the allowed headers', () => {
  const src = fs.readFileSync(path.join(here, 'src', 'index.js'), 'utf8');
  ok(!src.includes('x-user-id'), 'x-user-id still appears in index.js');
});

console.log('10. cashback belongs to an account tied to a number');
await t('an account with no number orders fine, earns nothing, and nothing lands on the device', async () => {
  const env = makeEnv(); seed(env);
  const db = env.DB._db;
  db.prepare("INSERT INTO users (id,phone,name,active,role) VALUES ('u9',NULL,'من غير رقم',1,'customer')").run();
  cart(env, 'c9', 'u9', [{ merchant: 1, product: 101, qty: 1, price: 5000 }]);
  const r = await placeOrder(env, { userId: 'u9', cartId: 'c9', address: 'شارع الجمهورية 5', phone: '01012345678', payment: 'cash', idemKey: 'k21' });
  ok(!r.error, 'the order goes through: ' + JSON.stringify(r));
  eq(r.cashback_cents, 0, 'no cashback for an untied account');
  ok(String(r.cashback_note || '').length > 0, 'and the answer says why');
  eq(db.prepare('SELECT COALESCE(cashback_cents,0) c FROM orders WHERE id=?').get(r.order.id).c, 0, 'the order carries no cashback');
  const d = await markDelivered(env, { orderId: r.order.id, actor: 'admin' });
  eq(d.credited, false, 'delivery credits nothing');
  eq(db.prepare("SELECT COUNT(*) n FROM wallet_entries WHERE order_id=?").get(r.order.id).n, 0, 'no ledger row on the order');
  eq(db.prepare("SELECT COUNT(*) n FROM wallet_entries WHERE user_id LIKE 'guest:%'").get().n, 0, 'nothing on any device id');
});
await t('a guest order earns nothing at all', async () => {
  const env = makeEnv(); seed(env);
  cart(env, 'cg', 'guest:dev9', [{ merchant: 1, product: 101, qty: 1, price: 5000 }]);
  const r = await placeOrder(env, { userId: 'guest:dev9', cartId: 'cg', address: 'شارع الجمهورية 5', phone: '01099998888', payment: 'cash', idemKey: 'k22' });
  ok(!r.error, 'the guest still orders: ' + JSON.stringify(r));
  eq(r.cashback_cents, 0, 'a device earns nothing');
  eq(env.DB._db.prepare('SELECT COALESCE(cashback_cents,0) c FROM orders WHERE id=?').get(r.order.id).c, 0, 'and the order carries none');
});
await t('after the number is linked the cashback lands on the account', async () => {
  const env = makeEnv(); seed(env);
  const db = env.DB._db;
  db.prepare("INSERT INTO users (id,phone,name,active,role) VALUES ('u8',NULL,'هيربط',1,'customer')").run();
  cart(env, 'c8', 'u8', [{ merchant: 1, product: 101, qty: 1, price: 5000 }]);
  const before = await placeOrder(env, { userId: 'u8', cartId: 'c8', address: 'شارع الجمهورية 5', phone: '01012345678', payment: 'cash', idemKey: 'k23' });
  eq(before.cashback_cents, 0, 'before the link: nothing');
  db.prepare("UPDATE users SET phone='01012345678' WHERE id='u8'").run();
  cart(env, 'c8b', 'u8', [{ merchant: 1, product: 101, qty: 1, price: 5000 }]);
  const after = await placeOrder(env, { userId: 'u8', cartId: 'c8b', address: 'شارع الجمهورية 5', phone: '01012345678', payment: 'cash', idemKey: 'k24' });
  ok(after.cashback_cents > 0, 'after the link the order earns: ' + JSON.stringify(after.cashback_cents));
  const d = await markDelivered(env, { orderId: after.order.id, actor: 'admin' });
  eq(d.credited, true, 'delivery credits it');
  const earn = db.prepare("SELECT user_id u, amount_cents a FROM wallet_entries WHERE order_id=? AND type='EARN'").get(after.order.id);
  ok(earn && earn.u === 'u8' && earn.a === after.cashback_cents, 'the entry is on the account, not a device: ' + JSON.stringify(earn));
});

await t('a basket that spans stores is delivered store by store, and each store credits its own share', async () => {
  const env = makeEnv(); seed(env);
  const db = env.DB._db;
  cart(env, 'cm', 'u1', [{ merchant: 1, product: 101, qty: 1, price: 5000 }, { merchant: 2, product: 201, qty: 2, price: 1500 }]);
  const r = await placeOrder(env, { userId: 'u1', cartId: 'cm', address: 'شارع الجمهورية 5', phone: '01012345678', payment: 'cash', idemKey: 'k31' });
  ok(!r.error, 'the order is placed: ' + JSON.stringify(r));
  eq(r.merchant_count, 2, 'two stores in one order');
  const whole = Number(db.prepare('SELECT cashback_cents c FROM orders WHERE id=?').get(r.order.id).c);
  const first = await markDelivered(env, { orderId: r.order.id, actor: 'shop1', merchantId: 1 });
  ok(first.partial === true, 'one store is not the whole order');
  eq(db.prepare('SELECT status s FROM orders WHERE id=?').get(r.order.id).s, 'placed', 'the order is still on its way');
  const e1 = db.prepare("SELECT amount_cents a, idem_key k FROM wallet_entries WHERE order_id=? AND type='EARN'").all(r.order.id);
  eq(e1.length, 1, 'one store credited one share');
  ok(e1[0].a < whole && e1[0].a > 0, 'its share is part of the order, not all of it: ' + e1[0].a + ' of ' + whole);
  const second = await markDelivered(env, { orderId: r.order.id, actor: 'shop2', merchantId: 2 });
  eq(second.credited, true, 'the second store credits its share');
  eq(db.prepare('SELECT status s FROM orders WHERE id=?').get(r.order.id).s, 'delivered', 'now the order is delivered');
  const sum = db.prepare("SELECT COALESCE(SUM(amount_cents),0) a FROM wallet_entries WHERE order_id=? AND type='EARN'").get(r.order.id).a;
  eq(sum, whole, 'the shares add up to the order cashback exactly');
  const again = await markDelivered(env, { orderId: r.order.id, actor: 'shop1', merchantId: 1 });
  eq(again.credited, false, 'a second tap credits nothing');
});

console.log('11. the delivery and the pass');
await t('a cancelled order gives its pass delivery back', async () => {
  const env = makeEnv(); seed(env);
  const db = env.DB._db;
  db.prepare("INSERT INTO delivery_passes (user_id,deliveries_total,deliveries_left,price_cents) VALUES ('u1',3,3,3000)").run();
  cart(env, 'cp', 'u1', [{ merchant: 1, product: 101, qty: 1, price: 5000 }]);
  const r = await placeOrder(env, { userId: 'u1', cartId: 'cp', address: 'شارع الجمهورية 5', phone: '01012345678', payment: 'cash', idemKey: 'k41' });
  ok(!r.error, 'the order used the pass: ' + JSON.stringify(r));
  eq(r.pass_used, true, 'the pass paid the delivery');
  eq(db.prepare('SELECT deliveries_left n FROM delivery_passes').get().n, 2, 'one delivery came off the pass');
  const c = await cancelOrder(env, { publicId: r.order.public_id, userId: 'u1' });
  eq(c.order.status, 'cancelled', 'cancelled');
  eq(db.prepare('SELECT deliveries_left n FROM delivery_passes').get().n, 3, 'the delivery came back to the pass');
});
await t('a return gives the pass delivery back once, and keeps the delivery money', async () => {
  const env = makeEnv(); seed(env);
  const db = env.DB._db;
  db.prepare("INSERT INTO delivery_passes (user_id,deliveries_total,deliveries_left,price_cents) VALUES ('u1',3,3,3000)").run();
  cart(env, 'cr', 'u1', [{ merchant: 1, product: 101, qty: 1, price: 5000 }]);
  const r = await placeOrder(env, { userId: 'u1', cartId: 'cr', address: 'شارع الجمهورية 5', phone: '01012345678', payment: 'wallet', idemKey: 'k42' });
  db.prepare("UPDATE orders SET status='packed' WHERE id=?").run(r.order.id);
  const ret = await returnOrder(env, { publicId: r.order.public_id, userId: 'u1' });
  ok(!ret.error, 'returned: ' + JSON.stringify(ret));
  eq(db.prepare('SELECT deliveries_left n FROM delivery_passes').get().n, 3, 'the delivery is back on the pass');
  eq(ret.refunded_cents, 5000, 'the goods money came back');
  const again = await returnOrder(env, { publicId: r.order.public_id, userId: 'u1' });
  eq(again.already, true, 'a second return does nothing');
  eq(db.prepare('SELECT deliveries_left n FROM delivery_passes').get().n, 3, 'and does not put a second delivery back');
});
await t('a clawback never takes the wallet below zero', async () => {
  const env = makeEnv(); seed(env);
  const db = env.DB._db;
  cart(env, 'cc', 'u1', [{ merchant: 1, product: 101, qty: 1, price: 5000 }]);
  const r = await placeOrder(env, { userId: 'u1', cartId: 'cc', address: 'شارع الجمهورية 5', phone: '01012345678', payment: 'cash', idemKey: 'k43' });
  await markDelivered(env, { orderId: r.order.id, actor: 'admin' });
  const earn = Number(db.prepare("SELECT amount_cents a FROM wallet_entries WHERE order_id=? AND type='EARN'").get(r.order.id).a);
  ok(earn > 0, 'cashback credited');
  // He spends the cashback, then returns the order: the clawback is capped at what is left.
  db.prepare("INSERT INTO wallet_entries (user_id,type,amount_cents,idem_key,note) VALUES ('u1','SPEND',?, 'spend:test','اختبار')").run(-earn);
  db.prepare("INSERT INTO wallet_entries (user_id,type,amount_cents,idem_key,note) VALUES ('u1','SPEND',-10000,'spend:all','اختبار')").run();
  const bal = Number(db.prepare('SELECT COALESCE(SUM(amount_cents),0) b FROM wallet_entries WHERE user_id=?').get('u1').b);
  eq(bal, 0, 'the wallet is empty');
  const ret = await returnOrder(env, { publicId: r.order.public_id, userId: 'u1' });
  ok(!ret.error, 'returned: ' + JSON.stringify(ret));
  eq(ret.clawed_back_cents, 0, 'nothing to claw back');
  ok(Number(db.prepare('SELECT COALESCE(SUM(amount_cents),0) b FROM wallet_entries WHERE user_id=?').get('u1').b) >= 0, 'the wallet never goes below zero');
});

await t('the delivery fee and the pass price are the shop numbers in settings, not constants', async () => {
  const env = makeEnv(); seed(env);
  const db = env.DB._db;
  db.prepare("UPDATE settings SET value='2500' WHERE key='delivery_fee_cents'").run();
  cart(env, 'cs', 'u1', [{ merchant: 1, product: 101, qty: 1, price: 5000 }]);
  const r = await placeOrder(env, { userId: 'u1', cartId: 'cs', address: 'شارع الجمهورية 5', phone: '01012345678', payment: 'cash', idemKey: 'k51' });
  eq(r.delivery_fee_cents, 2500, 'the order charges the number in settings');
  db.prepare("UPDATE settings SET value='3500' WHERE key='pass_price_cents'").run();
  db.prepare("UPDATE settings SET value='20' WHERE key='pass_deliveries'").run();
  const p2 = await activatePass(env, { userId: 'u1', deliveries: null, priceCents: null });
  ok(!p2.error, 'the pass is activated: ' + JSON.stringify(p2));
  const row = db.prepare('SELECT price_cents p, deliveries_total d FROM delivery_passes ORDER BY id DESC LIMIT 1').get();
  eq(row.p, 3500, 'the pass is sold at the price in settings');
  eq(row.d, 20, 'with the delivery count in settings');
});

console.log('12. a public id that is already taken');
await t('a collision on public_id is retried with a fresh id, and after three the answer is clear', async () => {
  const env = makeEnv(); seed(env);
  const db = env.DB._db;
  const realCrypto = globalThis.crypto;
  const realNow = Date.now;
  let queue = [];
  Object.defineProperty(globalThis, 'crypto', { configurable: true, value: {
    getRandomValues: (arr) => { arr[0] = queue.length ? queue.shift() : 123456789; return arr; },
  } });
  Date.now = () => 1700000000000;
  try {
    // The id the next call would produce, put into the table first: this is the collision.
    queue = [777777];
    const taken = publicId();
    db.prepare("INSERT INTO orders (public_id,user_id,subtotal_cents,total_cents,status) VALUES (?,?,0,0,'placed')").run(taken, 'u1');
    // Attempt 1 and 2 collide, attempt 3 gets a new number.
    queue = [777777, 777777, 999999];
    cart(env, 'cx', 'u1', [{ merchant: 1, product: 101, qty: 1, price: 5000 }]);
    const r = await placeOrder(env, { userId: 'u1', cartId: 'cx', address: 'شارع الجمهورية 5', phone: '01012345678', payment: 'cash', idemKey: 'k61' });
    ok(!r.error, 'the order landed on a later attempt: ' + JSON.stringify(r));
    ok(r.order && r.order.public_id !== taken, 'with an id of its own: ' + (r.order && r.order.public_id));
    eq(db.prepare('SELECT COUNT(*) n FROM orders WHERE user_id=? AND idem_key=?').get('u1','k61').n, 1, 'one order, not three');
    // Three collisions in a row: a clear error, not a 500 with nothing in it.
    queue = [777777, 777777, 777777];
    cart(env, 'cy', 'u1', [{ merchant: 1, product: 101, qty: 1, price: 5000 }]);
    const bad = await placeOrder(env, { userId: 'u1', cartId: 'cy', address: 'شارع الجمهورية 5', phone: '01012345678', payment: 'cash', idemKey: 'k62' });
    eq(bad.rule, 'public_id_collision', 'the answer names the rule');
    ok(String(bad.error || '').length > 0, 'and it is a sentence he can read');
    eq(db.prepare('SELECT COUNT(*) n FROM orders WHERE user_id=? AND idem_key=?').get('u1','k62').n, 0, 'nothing was written');
  } finally {
    Date.now = realNow;
    Object.defineProperty(globalThis, 'crypto', { configurable: true, value: realCrypto });
  }
});

console.log('13. what the customer is told when the database fails');
const brokenEnv = (message) => ({
  DB: {
    prepare: () => ({
      bind: () => ({ first: () => Promise.reject(new Error(message)), all: () => Promise.reject(new Error(message)), run: () => Promise.reject(new Error(message)) }),
      first: () => Promise.reject(new Error(message)), all: () => Promise.reject(new Error(message)), run: () => Promise.reject(new Error(message)),
    }),
    batch: () => Promise.reject(new Error(message)),
  },
});
const callWallet = async (message) => {
  const worker = (await import('./src/index.js')).default;
  const ctx = { waitUntil() {}, passThroughOnException() {} };
  const req = new Request('https://api.example.com/api/wallet', { method: 'GET', headers: { 'x-device-id': 'dev-err' } });
  const res = await worker.fetch(req, brokenEnv(message), ctx);
  return { status: res.status, body: await res.json() };
};
await t('a missing table is a 500 that says something is missing, not «مشغولة»', async () => {
  const r = await callWallet('D1_ERROR: no such table: product_images: SQLITE_ERROR');
  eq(r.status, 500, 'status');
  eq(r.body.code, 'schema', 'the code names the kind of failure');
  ok(!/مشغول/.test(String(r.body.error || '')), 'it does not tell him the shop is busy: ' + r.body.error);
  ok(!/product_images|SQLITE|D1_ERROR/.test(JSON.stringify(r.body)), 'no internals reach the customer');
});
await t('a missing column is the same 500', async () => {
  const r = await callWallet('D1_ERROR: table orders has no column named cashback_note: SQLITE_ERROR');
  eq(r.status, 500, 'status');
  eq(r.body.code, 'schema', 'code');
});
await t('a database that is really overloaded is still a 503 with a retry', async () => {
  const r = await callWallet('D1_ERROR: D1 DB is overloaded. Too many resources consumed within a 10 second window.');
  eq(r.status, 503, 'status');
  eq(r.body.code, 'busy', 'code');
  eq(r.body.retry_after_seconds, 600, 'and it says how long');
});
await t('anything else is a 500 with a general sentence and no internals', async () => {
  const r = await callWallet('TypeError: cannot read properties of undefined (reading x)');
  eq(r.status, 500, 'status');
  eq(r.body.code, 'server', 'code');
  ok(!/TypeError|undefined/.test(JSON.stringify(r.body)), 'no internals: ' + JSON.stringify(r.body));
});

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
