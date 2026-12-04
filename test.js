const assert = require('assert');
const C = require('./src/core');
const R = require('./src/reports');
const I = require('./src/importer');
const { runAll } = require('./src/examples');
const { seed } = require('./src/seed');
const ok = t => assert(t.books_balanced && t.equation_ok && t.covered && t.spec_covered, 'treasury invariant');

for (const e of runAll()) assert(e.ok, `example ${e.n} failed`);

// seed + invariants
const db = C.open(); seed(db);
ok(C.treasury(db)); assert(C.walletConsistency(db), 'wallet_transactions match ledger');
const cust = db.prepare('SELECT * FROM customers').get();
const ph = db.prepare("SELECT * FROM merchants WHERE sector='pharmacy'").get(), p = db.prepare('SELECT * FROM products WHERE merchant_id=?').get(ph.id);

// cancel restores wallet and pass
const w0 = C.walletBalance(db, cust.id), r0 = db.prepare('SELECT remaining_deliveries r FROM customers WHERE id=?').get(cust.id).r;
let o = C.createOrder(db, cust.id, { merchant_id: ph.id, items: [{ product_id: p.id, qty: 3 }], use_wallet: true });
assert.equal(db.prepare('SELECT remaining_deliveries r FROM customers WHERE id=?').get(cust.id).r, r0 - 1, 'pass decremented');
C.cancelOrder(db, o);
assert.equal(C.walletBalance(db, cust.id), w0, 'cancel returns wallet'); assert.equal(db.prepare('SELECT remaining_deliveries r FROM customers WHERE id=?').get(cust.id).r, r0, 'pass restored');
assert.throws(() => C.completeOrderAndSettle(db, o), /تسليم/, 'cancelled cannot be delivered');
assert.equal(db.prepare('SELECT COUNT(*) n FROM wallet_transactions WHERE order_id=?').get(o).n, 0, 'cancelled order: no wallet tx');

// 60 mixed orders: balance never negative, invariants hold at each step
for (let i = 0; i < 60; i++) {
  const id = C.createOrder(db, cust.id, { merchant_id: ph.id, items: [{ product_id: p.id, qty: 1 + i % 4 }], use_wallet: i % 2 === 0 });
  assert(C.walletBalance(db, cust.id) >= 0, 'never negative');
  if (i % 7 === 0) C.cancelOrder(db, id); else if (i % 5) C.completeOrderAndSettle(db, id);
  ok(C.treasury(db)); assert(C.walletConsistency(db));
}
// delivery pass runs out -> fallback fee 15 EGP goes to delivery fee revenue, not to merchant/commission
const fresh = C.addCustomer(db, '01222222222', 'جديد');
const f = C.createOrder(db, fresh.id, { merchant_id: ph.id, items: [{ product_id: p.id, qty: 1 }] });
assert.equal(db.prepare('SELECT delivery_fee d FROM orders WHERE id=?').get(f).d, 1500, 'fallback fee 15 EGP');
const fee0 = C.treasury(db).delivery_fee_revenue; C.completeOrderAndSettle(db, f); assert.equal(C.treasury(db).delivery_fee_revenue - fee0, 1500);
ok(C.treasury(db));
// pack: pending gives nothing until paid; 30 EGP => 15 deliveries, separate revenue
const pk = C.buyDeliveryPack(db, fresh.id); assert.equal(db.prepare('SELECT remaining_deliveries r FROM customers WHERE id=?').get(fresh.id).r, 0);
const s0 = C.treasury(db).subscription_revenue; C.confirmPackPayment(db, pk);
assert.equal(db.prepare('SELECT remaining_deliveries r FROM customers WHERE id=?').get(fresh.id).r, 15); assert.equal(C.treasury(db).subscription_revenue - s0, 3000);
assert.throws(() => C.confirmPackPayment(db, pk), /الباقة/, 'cannot confirm twice');
ok(C.treasury(db));
// settlement + reports
for (const m of db.prepare('SELECT id FROM merchants').all()) { try { C.settleMerchant(db, m.id); } catch {} }
const rep = R.treasuryReport(db, { from: '2000-01-01T00:00:00Z', to: '2100-01-01T00:00:00Z' });
assert(rep.health.strict_check && rep.health.wallets_match_transactions);
const st = R.merchantStatement(db, ph.id, { from: '2000-01-01T00:00:00Z', to: '2100-01-01T00:00:00Z' });
assert.equal(st.totals.gross, st.orders.reduce((s, x) => s + x.gross, 0)); assert.equal(st.totals.status, 'SETTLED');
assert(R.statementCsv(st).includes('PENDING') || R.statementCsv(st).includes('SETTLED'));
// constraints
assert.throws(() => C.addMerchant(db, { name: 'x', sector: 'hyper', commission_bp: 100, cashback_bp: 300 }), 'cashback > commission rejected');
assert.throws(() => db.prepare("INSERT INTO wallet_transactions(customer_id,type,amount,ts) VALUES(1,'REDEEM',-5,'x')").run(), 'negative amount rejected');
// importer
const csv = Buffer.from('\ufeffsku,الاسم,القسم,السعر,الوحدة,متوفر\nA1,منتج جديد,قسم,٢٥٫٥,علبة,1\nA2,آخر,قسم,10,علبة,نفذ\n');
const dry = I.importProducts(db, ph.id, csv, 'x.csv', { dryRun: true }); assert.equal(dry.errors.length, 0);
const imp = I.importProducts(db, ph.id, csv, 'x.csv'); assert.equal(imp.created, 2);
assert.equal(db.prepare("SELECT price FROM products WHERE merchant_id=? AND sku='A1'").get(ph.id).price, 2550);
assert.equal(db.prepare("SELECT in_stock FROM products WHERE merchant_id=? AND sku='A2'").get(ph.id).in_stock, 0);
assert.equal(I.importProducts(db, ph.id, csv, 'x.csv').updated, 2, 'upsert by sku');
assert(I.importProducts(db, ph.id, Buffer.from('sku,name,price\nB,bad,abc\n'), 'b.csv').errors.length, 'bad price rejected, nothing written');
assert.throws(() => C.createOrder(db, cust.id, { merchant_id: ph.id, items: [{ product_id: db.prepare("SELECT id FROM products WHERE sku='A2' AND merchant_id=?").get(ph.id).id, qty: 1 }] }), /غير متوفر/, 'out of stock blocked');
console.log('all tests passed');
