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
const ph = db.prepare("SELECT * FROM merchants WHERE sector='pharmacy'").get(), p = db.prepare('SELECT p.* FROM products p JOIN store_products sp ON sp.product_id=p.id WHERE sp.merchant_id=?').get(ph.id);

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
assert.equal(db.prepare('SELECT delivery_fee d FROM orders WHERE id=?').get(f).d, 2000, 'fallback fee 20 EGP');
const fee0 = C.treasury(db).delivery_fee_revenue; C.completeOrderAndSettle(db, f); assert.equal(C.treasury(db).delivery_fee_revenue - fee0, 2000);
ok(C.treasury(db));
// pack: self-activated with method+reference; unique reference; unverified until admin verifies; revoke reverses books
assert.throws(() => C.buyDeliveryPack(db, fresh.id, { method: 'visa', reference: 'ABC123' }), /طريقة/);
assert.throws(() => C.buyDeliveryPack(db, fresh.id, { method: 'instapay', reference: '1' }), /رقم العملية/);
const s0 = C.treasury(db).subscription_revenue;
const pk = C.buyDeliveryPack(db, fresh.id, { method: 'vodafone_cash', reference: 'VC-778899' });
assert.equal(db.prepare('SELECT remaining_deliveries r FROM customers WHERE id=?').get(fresh.id).r, 15, 'active immediately');
assert.equal(C.treasury(db).subscription_revenue - s0, 3000); assert.equal(C.treasury(db).unverified_pack_cash, 3000); ok(C.treasury(db));
assert.throws(() => C.buyDeliveryPack(db, fresh.id, { method: 'instapay', reference: 'VC-778899' }), /مستخدم/, 'reference reuse blocked');
const o9 = C.createOrder(db, fresh.id, { merchant_id: ph.id, items: [{ product_id: p.id, qty: 1 }] }); // uses 1 delivery
C.revokePack(db, pk);
assert.equal(db.prepare('SELECT remaining_deliveries r FROM customers WHERE id=?').get(fresh.id).r, 0, 'remaining taken back (never negative)');
assert.equal(C.treasury(db).subscription_revenue, s0); assert.equal(C.treasury(db).unverified_pack_cash, 0); ok(C.treasury(db));
const pk2 = C.buyDeliveryPack(db, fresh.id, { method: 'instapay', reference: 'IP-445566' }); C.verifyPack(db, pk2);
assert.throws(() => C.revokePack(db, pk2), /مؤكدة/, 'verified pack cannot be revoked'); assert.equal(C.treasury(db).unverified_pack_cash, 0);
C.cancelOrder(db, o9); ok(C.treasury(db));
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
assert.equal(db.prepare("SELECT price FROM products WHERE sku='A1'").get().price, 2550, 'new sku lands in the catalog');
assert.equal(db.prepare("SELECT sp.in_stock FROM store_products sp JOIN products p ON p.id=sp.product_id WHERE p.sku='A2' AND sp.merchant_id=?").get(ph.id).in_stock, 0, 'store selection carries the stock flag');
assert.equal(I.importProducts(db, ph.id, csv, 'x.csv').updated, 2, 'upsert by sku');
assert(I.importProducts(db, ph.id, Buffer.from('sku,name,price\nB,bad,abc\n'), 'b.csv').errors.length, 'bad price rejected, nothing written');
assert.throws(() => C.createOrder(db, cust.id, { merchant_id: ph.id, items: [{ product_id: db.prepare("SELECT id FROM products WHERE sku='A2'").get().id, qty: 1 }] }), /غير متوفر/, 'out of stock blocked');
// catalog: a product not selected by the store cannot be ordered from it, and catalog import touches no store
const other = db.prepare("SELECT id FROM products WHERE sku='A1'").get().id;
const hyper = db.prepare("SELECT id FROM merchants WHERE sector='hyper'").get();
assert.throws(() => C.createOrder(db, cust.id, { merchant_id: hyper.id, items: [{ product_id: other, qty: 1 }] }), /منتج غير صالح/, 'store cannot sell an unselected catalog item');
const cat = I.importCatalog(db, Buffer.from('sku,name,price\nCAT-1,منتج كتالوج,15\n'), 'c.csv');
assert.equal(cat.created, 1); assert.equal(db.prepare("SELECT COUNT(*) n FROM store_products sp JOIN products p ON p.id=sp.product_id WHERE p.sku='CAT-1'").get().n, 0, 'catalog import selects nothing');
assert.equal(C.selectProducts(db, hyper.id, [db.prepare("SELECT id FROM products WHERE sku='CAT-1'").get().id]), 1, 'store can select a catalog item');
assert.equal(C.storeProducts(db, hyper.id).some(x => x.sku === 'CAT-1'), true);
// ---- prescriptions ----
const IMG='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const rxId=db.prepare("SELECT id FROM products WHERE sku='A1'").get().id;
db.prepare('UPDATE products SET rx=1 WHERE id=?').run(rxId);
const noPhotoOrder = C.createOrder(db, cust.id, { merchant_id: ph.id, items: [{ product_id: rxId, qty: 1 }] });
assert.equal(db.prepare('SELECT rx_required FROM orders WHERE id=?').get(noPhotoOrder).rx_required, 1, 'Rx flag recorded, but ordering is never blocked');
assert.throws(() => C.addPrescription(db, cust.id, 'not-an-image'), /صورة/, 'non-image rejected');
const rxOrder = C.createOrder(db, cust.id, { merchant_id: ph.id, items: [{ product_id: rxId, qty: 1 }], prescriptions: [{ product_id: rxId, image: IMG }] });
assert.equal(db.prepare('SELECT COUNT(*) n FROM prescriptions WHERE order_id=?').get(rxOrder).n, 1, 'order carries the photo');
assert.equal(db.prepare('SELECT rx_required FROM orders WHERE id=?').get(rxOrder).rx_required, 1);
// standalone prescription -> pharmacy quote -> customer confirms
const sp = C.addPrescription(db, cust.id, IMG);
assert.equal(C.listPrescriptions(db, cust.id).find(x => x.id === sp).status, 'pending');
const q = C.quotePrescription(db, sp, ph.id, [{ product_id: rxId, qty: 2 }]);
assert(q.total > 0);
assert.equal(C.listPrescriptions(db, cust.id).find(x => x.id === sp).quote.total, q.total, 'customer sees the quote');
const spOrder = C.confirmPrescriptionQuote(db, cust.id, sp, { address: 'شارع النيل' });
assert.equal(db.prepare('SELECT order_id FROM prescriptions WHERE id=?').get(sp).order_id, spOrder, 'prescription links to the order');
assert.throws(() => C.quotePrescription(db, sp, ph.id, [{ product_id: rxId, qty: 1 }]), /اتقفلت/, 'confirmed prescription cannot be re-quoted');
// merchant override: same item without the flag no longer needs a photo
assert.equal(C.setStoreRx(db, ph.id, rxId, 0), 0);
C.createOrder(db, cust.id, { merchant_id: ph.id, items: [{ product_id: rxId, qty: 1 }] });
// controlled items can never be sold or imported
const bad = I.importCatalog(db, Buffer.from('sku,name,category,price\nCTL-1,ترامادول 50 مجم,ادوية الجدول,20\nCTL-2,منتج عادي,مكملات,30\n'), 'ctl.csv');
assert.equal(bad.created, 1, 'only the normal row lands');
assert.equal(bad.blocked.length, 1, 'the schedule item is reported');
assert.equal(db.prepare("SELECT COUNT(*) n FROM products WHERE sku='CTL-1'").get().n, 0, 'controlled row never enters the catalog');
const slip = db.prepare('INSERT INTO products(sku,name,category,price) VALUES(?,?,?,?)').run('SLIP-1', 'ترامادول كبسولات', 'مسكنات', 5000).lastInsertRowid;
assert.equal(C.markControlled(db), 1, 'a slipped-in schedule item is flagged');
assert.equal(db.prepare('SELECT controlled FROM products WHERE id=?').get(slip).controlled, 1);
assert.equal(C.selectProducts(db, ph.id, [slip]), 0, 'a controlled item cannot be selected into a store');
assert.throws(() => C.createOrder(db, cust.id, { merchant_id: ph.id, items: [{ product_id: slip, qty: 1 }] }), /منتج غير صالح/, 'controlled item cannot be ordered');
console.log('all tests passed');

// ---- assistant: meals become a priced basket from one store ----
const A = require('./src/assistant');
(async () => {
  // the seed store has no meal ingredients, so add a small hyper basket the assistant can shop
  const hyper2 = db.prepare("SELECT id FROM merchants WHERE sector='hyper'").get();
  const addItem = (sku, ar, price, unit) => {
    const pid = db.prepare('INSERT INTO products(sku,name,name_ar,name_en,price,unit,category) VALUES(?,?,?,?,?,?,?)').run(sku, ar, ar, null, price, unit, 'بقالة').lastInsertRowid;
    C.selectProducts(db, hyper2.id, [pid]); return pid;
  };
  const pasta = addItem('T-PASTA', 'مكرونة بيني ٤٠٠ جرام', 1250, 'كيس');
  const milk = addItem('T-MILK', 'لبن كامل الدسم ١ لتر', 3600, 'لتر');
  const flour = addItem('T-FLOUR', 'دقيق فاخر ١ كيلو', 2100, 'كيلو');
  addItem('T-BUTTER', 'زبدة طبيعية ٢٥٠ جرام', 9500, 'قطعة');
  const onion = addItem('T-ONION', 'بصل أحمر ١ كيلو', 1500, 'كيلو');

  // the assistant may never place an order: it only suggests a basket
  const ordersBefore = db.prepare('SELECT COUNT(*) n FROM orders').get().n;
  const r = await A.respond(db, 'عايز أعمل مكرونة بشاميل', { key: '', models: [] });
  assert.equal(db.prepare('SELECT COUNT(*) n FROM orders').get().n, ordersBefore, 'the assistant creates no order');
  assert.equal(r.intent, 'meal'); assert.equal(r.meal, 'مكرونة بشاميل');
  assert(r.items.length >= 3, 'the basket has the ingredients the store actually sells');
  assert(r.items.every(i => i.sku && i.price > 0 && i.qty >= 1), 'every line carries sku, price and quantity');
  assert.equal(r.total, r.items.reduce((a, i) => a + i.line_total, 0), 'total is the sum of the lines');
  assert(r.answer.includes('جنيه'), 'the answer always states a price');
  assert(r.missing.includes('جبنة موزاريلا') && r.missing.includes('لحمة مفرومة'), 'missing ingredients are named');
  assert.equal(new Set(r.items.map(i => i.merchant_id)).size, 1, 'one basket, one store');
  assert.equal(r.merchant.id, r.items[0].merchant_id);

  // the basket is a real order the customer can place in one tap
  const orderId = C.createOrder(db, cust.id, { merchant_id: r.merchant.id, items: r.items.map(i => ({ product_id: i.product_id, qty: i.qty })) });
  assert(db.prepare('SELECT id FROM orders WHERE id=?').get(orderId));
  C.cancelOrder(db, orderId); ok(C.treasury(db));

  // a plain product question still comes back priced, in the same shape
  const s2 = await A.respond(db, 'عايز لبن', { key: '', models: [] });
  assert.equal(s2.intent, 'search'); assert(s2.items.length >= 1);
  assert(s2.items[0].price > 0 && s2.total > 0 && s2.answer.includes('جنيه'));

  // a controlled item can never land in a basket
  db.prepare("UPDATE products SET controlled=1 WHERE sku='T-MILK'").run();
  const s3 = await A.respond(db, 'عايز لبن', { key: '', models: [] });
  assert(!s3.items.some(i => i.sku === 'T-MILK'), 'controlled item never enters a basket');
  db.prepare("UPDATE products SET controlled=0 WHERE sku='T-MILK'").run();

  // health question: a warm line first, then the items that fit, children's version for a child
  const ph2 = db.prepare("SELECT id FROM merchants WHERE sector='pharmacy'").get();
  const addRx = (sku, ar, price) => { const pid = db.prepare('INSERT INTO products(sku,name,name_ar,price,unit,category) VALUES(?,?,?,?,?,?)').run(sku, ar, ar, price, 'علبة', 'أدوية').lastInsertRowid; C.selectProducts(db, ph2.id, [pid]); return pid; };
  addRx('T-PARA', 'باراسيتامول ٥٠٠ مجم أقراص', 1500);
  const syrup = addRx('T-PARA-KID', 'باراسيتامول شراب للأطفال ١٠٠ مل', 2200);
  addRx('T-VITC', 'فيتامين سي فوار', 4500);
  // The owner's rule: a medicine can be ordered by name, but a medicine for an illness is never
  // recommended. A symptom therefore produces no product at all, for an adult or for a child.
  const sick = await A.respond(db, 'عندي برد', { key: '', models: [] });
  assert(/سلامة/.test(sick.answer.split('.')[0]), 'a sick customer hears a warm line first');
  assert.equal(sick.items.length, 0, 'a symptom never becomes a basket');
  assert(/الصيدلي|الدكتور/.test(sick.answer), 'and it points at the pharmacist or the doctor');
  const kid = await A.respond(db, 'ابني عنده سخونة', { key: '', models: [] });
  assert(/سلامة/.test(kid.answer.split('.')[0]), 'warmth for the child too');
  assert.equal(kid.items.length, 0, 'no medicine for the child either');
  // naming the medicine is an order, not a recommendation
  const named = await A.respond(db, 'عايز باراسيتامول', { key: '', models: [] });
  assert(named.items.length >= 1, 'a named medicine is ordered normally');

  // nonsense gets a plain answer, never an invented price
  const s4 = await A.respond(db, 'زززززز', { key: '', models: [] });
  assert.equal(s4.items.length, 0); assert(!s4.answer.includes('جنيه'));
  console.log('assistant tests passed');
})().catch(e => { console.error(e); process.exit(1); });
