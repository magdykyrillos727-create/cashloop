const assert = require('assert');
const C = require('./src/core');
const R = require('./src/reports');
const I = require('./src/importer');
const { runAll } = require('./src/examples');
const T = require('./src/tools');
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

// ---- returns: the customer is paid at once, the shop's debt is written down, the wallet never goes negative ----
{
  const tdb = C.open(':memory:');
  const c2 = C.addCustomer(tdb, '01000000099', 'عميل مرتجع');
  const shop = C.addMerchant(tdb, { name: 'محل جزمة', sector: 'clothes', commission_bp: 1500, cashback_bp: 1000, collection_mode: 'MERCHANT_COLLECTED' });
  const shoe = C.addProduct(tdb, shop, 'جزمة جلد', 60000);
  const vv = C.setVariants(tdb, shoe, [{ colour: 'أسود', size: '42', stock: 10 }])[0];
  tdb.prepare('UPDATE customers SET remaining_deliveries=5 WHERE id=?').run(c2.id);
  C.openingWallet(tdb, c2.id, 20000);
  const oid = C.createOrder(tdb, c2.id, { merchant_id: shop, items: [{ product_id: shoe, qty: 1, variant_id: vv.id }], use_wallet: true });
  assert.equal(tdb.prepare('SELECT collection_mode m FROM orders WHERE id=?').get(oid).m, 'MERCHANT_COLLECTED', 'the shop collects the cash');
  assert.throws(() => C.returnOrder(tdb, oid, { amount: 60000 }), 'no return before delivery');
  C.completeOrderAndSettle(tdb, oid);
  const before = C.settlementView(tdb).find(x => x.merchant.id === shop);
  assert.equal(before.settlement_delta, 11000, 'his case: 600 with 200 in the wallet leaves 110 for the shop');
  const r = C.returnOrder(tdb, oid, { amount: 60000 });
  assert.equal(r.wallet_credit, 56000, 'refund 600 less the 40 cashback');
  assert.equal(r.merchant_cash_refund_due, 40000, 'the shop owes the cash it collected');
  const after = C.settlementView(tdb).find(x => x.merchant.id === shop);
  assert.equal(after.net_settlement_balance, -40000, 'and the balance points from the shop to us');
  assert.equal(C.walletBalance(tdb, c2.id), 60000, 'the customer is whole, in the wallet');
  assert.throws(() => C.returnOrder(tdb, oid, { amount: 100 }), 'a fully returned order takes no more');
  // both ways of clearing land on the same balance
  C.clearReturnCash(tdb, shop);
  const cleared = C.settlementView(tdb).find(x => x.merchant.id === shop);
  assert.equal(cleared.net_settlement_balance, 0, 'remittance clears it');
  assert.equal(cleared.cash_refund_due_open, 0, 'and the return trail is closed');
  assert(C.treasury(tdb).equation_ok && C.walletConsistency(tdb), 'books hold after a return');
  // partial return on a second order paid mostly in cash, then the shop nets it off at settlement
  const c4 = C.addCustomer(tdb, '01000000088', 'عميل جزئي');
  C.openingWallet(tdb, c4.id, 5000);
  const oid2 = C.createOrder(tdb, c4.id, { merchant_id: shop, items: [{ product_id: shoe, qty: 1, variant_id: vv.id }], use_wallet: true });
  C.completeOrderAndSettle(tdb, oid2);
  const r2 = C.returnOrder(tdb, oid2, { amount: 24000 });
  assert.equal(r2.wallet_credit, 21800, 'partial refund');
  assert.equal(r2.clawback, 2200, 'cashback on the returned part is clawed back');
  assert.equal(r2.merchant_cash_refund_due, 22000, 'the shop owes the cash it took for the returned item');
  const mid = C.settlementView(tdb).find(x => x.merchant.id === shop);
  assert(mid.net_settlement_balance < 0, 'the shop still owes us after a partial return');
  C.settleMerchant(tdb, shop);
  const done = C.settlementView(tdb).find(x => x.merchant.id === shop);
  assert.equal(done.net_settlement_balance, 0, 'netting at settlement clears it too');
  assert.equal(done.cash_refund_due_open, 0, 'and closes the return line');
  assert(C.treasury(tdb).equation_ok, 'books hold after netting');
  // a clawback the wallet cannot cover waits for the next cashback instead of going negative
  const c3 = C.addCustomer(tdb, '01000000077', 'عميل تاني');
  tdb.prepare('UPDATE customers SET pending_clawback_due=? WHERE id=?').run(1500, c3.id);
  C.openingWallet(tdb, c3.id, 5000);
  const o3 = C.createOrder(tdb, c3.id, { merchant_id: shop, items: [{ product_id: shoe, qty: 1, variant_id: vv.id }] });
  C.completeOrderAndSettle(tdb, o3);
  assert.equal(tdb.prepare('SELECT pending_clawback_due p FROM customers WHERE id=?').get(c3.id).p, 0, 'the old clawback is taken off the new cashback');
  assert.equal(tdb.prepare('SELECT cashback_offset o FROM orders WHERE id=?').get(o3).o, 1500, 'and it is written on the order');
  assert.equal(C.walletBalance(tdb, c3.id), 9500, 'the 6000 cashback arrives as 4500 after the old debt');
  // one invoice cannot be paid at two different counters
  const shop2 = C.addMerchant(tdb, { name: 'محل تاني', sector: 'clothes', commission_bp: 1500, cashback_bp: 1000 });
  const shoe2 = C.addProduct(tdb, shop2, 'جزمة تانية', 50000);
  const v2 = C.setVariants(tdb, shoe2, [{ colour: 'بني', size: '41', stock: 5 }])[0];
  assert.throws(() => C.createGroupOrder(tdb, c3.id, { collection_mode: 'MERCHANT_COLLECTED',
    lines: [{ merchant_id: shop, product_id: shoe, qty: 1, variant_id: vv.id }, { merchant_id: shop2, product_id: shoe2, qty: 1, variant_id: v2.id }] }),
    'a shop-collected invoice is one shop');
}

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

// ---- customer accounts: phone + password, approved by the owner ----
(async () => {
  const d = C.open(); seed(d);
  assert.throws(() => C.registerCustomer(d, { phone: '01012', name: 'س', password: '123456' }), /الموبايل/);
  assert.throws(() => C.registerCustomer(d, { phone: '01012345678', name: 'مصطفى', password: '123' }), /الباسورد/);
  assert.throws(() => C.registerCustomer(d, { phone: '01012345678', name: '', password: '123456' }), /اسمك/);
  assert.throws(() => C.registerCustomer(d, { phone: '01012345678', name: 'س', password: '123456' }), /اسمك/);
  // signing up is open to anyone: the account is live at once and orders straight away (his decision)
  const r = C.registerCustomer(d, { phone: '01012345678', name: 'مصطفى عادل', password: 'safepass1' });
  assert.equal(r.status, 'approved', 'a new account is live at once, nothing waits for the owner');
  assert.equal(d.prepare('SELECT status FROM customers WHERE id=?').get(r.customer_id).status, 'approved');
  assert(!C.pendingCustomers(d).some(c => c.id === r.customer_id), 'nothing lands in the owner list to approve');
  const okLogin = C.userLogin(d, { identifier: '01012345678', password: 'safepass1' });
  assert.equal(okLogin.role, 'customer'); assert.equal(okLogin.customer_id, r.customer_id);
  assert.throws(() => C.userLogin(d, { identifier: '01012345678', password: 'wrong-pass' }), /صحيحة/, 'a wrong password is refused');
  assert.throws(() => C.registerCustomer(d, { phone: '01012345678', name: 'تاني', password: 'other123' }), /متسجل بالفعل/);
  // the owner refuses one, and it cannot sign in; it may register again after that
  const r2 = C.registerCustomer(d, { phone: '01098765432', name: 'حد تاني', password: 'pass1234' });
  C.setCustomerStatus(d, r2.customer_id, 'refused');
  assert.throws(() => C.userLogin(d, { identifier: '01098765432', password: 'pass1234' }), /مرفوض/);
  const again = C.registerCustomer(d, { phone: '01098765432', name: 'حد تاني', password: 'pass5678' });
  assert.equal(again.customer_id, r2.customer_id, 'a refused account can try again');
  C.setCustomerStatus(d, again.customer_id, 'approved');
  assert.equal(C.userLogin(d, { identifier: '01098765432', password: 'pass5678' }).role, 'customer', 'and its new password works');
  // an account with no password cannot sign in, and the owner sets one and hands it over
  const c2 = C.addCustomer(d, '01077778888', 'من غير باسورد'); C.migrateUsers(d);
  assert.throws(() => C.userLogin(d, { identifier: '01077778888', password: '' }), /من غير باسورد/, 'a phone alone never opens an account');
  assert.throws(() => C.userLogin(d, { identifier: '01077778888', password: 'anything' }), /من غير باسورد/);
  const handed = C.setCustomerPassword(d, c2.id);
  assert(handed.password.length >= 10, 'the owner gets a generated password to hand over');
  assert.equal(C.userLogin(d, { identifier: '01077778888', password: handed.password }).role, 'customer');
  assert.throws(() => C.userLogin(d, { identifier: '01077778888', password: '' }), /صحيحة/, 'after that, the password is the only way in');
  const handed2 = C.setCustomerPassword(d, c2.id);
  assert.notEqual(handed2.password, handed.password, 'a new password replaces the old one');
  assert.throws(() => C.userLogin(d, { identifier: '01077778888', password: handed.password }), /صحيحة/, 'the old password stops');
  // the SMS verification hook is off by default: nothing is sent, and sign-up behaves exactly as today
  const V = require('./src/verify');
  assert.equal(V.required(d), false, 'verification is off unless the owner turns it on');
  assert.equal(V.checkCode(d, '01012345678', '').ok, true, 'with it off there is nothing to check');
  const sent = await V.sendCode(d, '01012345678');
  assert.equal(sent.sent, false, 'nothing is sent while it is off');
  assert.equal(sent.enabled, false);
  // turned on with no provider configured, it refuses instead of letting people through
  d.prepare("UPDATE text_settings SET value='on' WHERE key='sms_verify'").run();
  assert.equal(V.required(d), true);
  assert.throws(() => V.checkCode(d, '01012345678', '1234'), /مزود/);
  await assert.rejects(() => V.sendCode(d, '01012345678'), /مزود/);
  d.prepare("UPDATE text_settings SET value='off' WHERE key='sms_verify'").run();
  assert.equal(V.required(d), false, 'and switching it back off restores today behaviour');
  // the forgotten-password path: the owner sets one and hands it over, and only that password signs in
  const forgot = C.setCustomerPassword(d, r.customer_id);
  assert(forgot.password.length >= 10);
  assert.equal(C.userLogin(d, { identifier: '01012345678', password: forgot.password }).role, 'customer', 'the handed-over password works after a forgotten one');
  assert.throws(() => C.userLogin(d, { identifier: '01012345678', password: 'safepass1' }), /صحيحة/, 'the forgotten password stops');
  // the seeded demo customer has a password, so no demo account is password-less
  assert.equal(C.userLogin(d, { identifier: '01000000001', password: 'demo123' }).role, 'customer');
  assert.throws(() => C.userLogin(d, { identifier: '01000000001', password: 'nope' }), /صحيحة/);
  console.log('customer account tests passed');
})().catch(e => { console.error(e); process.exit(1); });

// ---- admin add-a-shop: real shop, own login, rate rules, archive-not-delete ----
{
  const d = C.open(); seed(d);
  const before = d.prepare('SELECT COUNT(*) n FROM merchants').get().n;
  const demoCount = d.prepare('SELECT COUNT(*) n FROM merchants WHERE is_demo=1').get().n;
  assert(demoCount >= 5, 'the seed shops are marked demo');
  const id = C.addMerchant(d, { name: 'سوبر ماركت النور', sector: 'hyper', kind: 'local', fulfilment: 'DELIVERED', address: 'شارع الجمهورية', phone: '01099998888' });
  assert.equal(d.prepare('SELECT COUNT(*) n FROM merchants').get().n, before + 1, 'shop added');
  const m = d.prepare('SELECT * FROM merchants WHERE id=?').get(id);
  assert.equal(m.is_demo, 0, 'a real shop is never marked demo');
  assert.equal(m.kind, 'local'); assert.equal(m.fulfilment, 'DELIVERED');
  assert.equal(m.commission_bp, 500, 'rates default from the sector'); assert.equal(m.cashback_bp, 300);

  // the shop gets its own login, handed over once, and it works
  const login = C.resetShopLogin(d, id);
  assert(/^shop\d+x*$/.test(login.username), 'username derived from the shop id');
  assert(login.password.length >= 10, 'generated password');
  const s = C.userLogin(d, { identifier: login.username, password: login.password, role: 'merchant' });
  assert.equal(s.merchant_id, id, 'the shop login is bound to this shop only');
  assert.throws(() => C.userLogin(d, { identifier: login.username, password: 'wrong-password', role: 'merchant' }), /صحيحة/);
  const again = C.resetShopLogin(d, id);
  assert.equal(again.username, login.username, 'reset reuses the same account');
  assert.notEqual(again.password, login.password, 'reset makes a new password');
  assert.throws(() => C.userLogin(d, { identifier: login.username, password: login.password, role: 'merchant' }), /صحيحة/, 'the old password stops');

  // rates and kind are checked before anything is written
  assert.throws(() => C.addMerchant(d, { name: 'غلط', sector: 'hyper', commission_bp: 10001 }), /العمولة/);
  assert.throws(() => C.addMerchant(d, { name: 'غلط', sector: 'hyper', commission_bp: 500, cashback_bp: 800 }), /الكاش باك لا يزيد/);
  assert.throws(() => C.addMerchant(d, { name: 'غلط', sector: 'hyper', kind: 'online', fulfilment: 'COLLECTION_ONLY' }), /أونلاين/);
  assert.throws(() => C.addMerchant(d, { name: '  ', sector: 'hyper' }), /الاسم|مطلوب/);
  assert.throws(() => C.addMerchant(d, { name: 'غلط', sector: 'hyper', commission_bp: 500.5 }), /العمولة/);

  // a collection-only shop: no delivery line, no pass, no delivery money at all
  const co = C.addMerchant(d, { name: 'بقالة الحتة', sector: 'hyper', kind: 'local', fulfilment: 'COLLECTION_ONLY' });
  const pid = C.addProduct(d, co, 'زيت ١ لتر', 6500, '🫙', { category: 'زيوت' });
  const cust2 = C.addCustomer(d, '01033334444', 'عميل استلام');
  const pass0 = d.prepare('SELECT remaining_deliveries r FROM customers WHERE id=?').get(cust2.id).r;
  const o2 = C.createOrder(d, cust2.id, { merchant_id: co, items: [{ product_id: pid, qty: 2 }] });
  const o2row = d.prepare('SELECT * FROM orders WHERE id=?').get(o2);
  assert.equal(o2row.delivery_fee, 0, 'collection-only: no delivery fee');
  assert.equal(d.prepare('SELECT remaining_deliveries r FROM customers WHERE id=?').get(cust2.id).r, pass0, 'collection-only: no pass used');
  assert.equal(o2row.gross, 13000, 'the customer pays the goods only'); assert.equal(o2row.cash_due, 13000, 'nothing added on top');
  const t0 = C.treasury(d); C.completeOrderAndSettle(d, o2); const t1 = C.treasury(d);
  assert.equal(t1.delivery_fee_revenue - t0.delivery_fee_revenue, 0, 'no delivery revenue');
  ok(t1);

  // the wallet pays at a pickup shop too: he decided the balance works at every partner, and the
  // rest of the invoice is cash at the counter, settled like any other order
  const wBefore = C.walletBalance(d, cust2.id);
  d.prepare('UPDATE customers SET remaining_deliveries=5 WHERE id=?').run(cust2.id);
  const passB = d.prepare('SELECT remaining_deliveries r FROM customers WHERE id=?').get(cust2.id).r;
  const o3 = C.createOrder(d, cust2.id, { merchant_id: co, items: [{ product_id: pid, qty: 1 }], use_wallet: true });
  const o3r = d.prepare('SELECT * FROM orders WHERE id=?').get(o3);
  const expectW = Math.min(wBefore, o3r.gross);
  assert(expectW > 0, 'the fixture has a balance to spend');
  assert.equal(o3r.wallet_used, expectW, 'collection-only: the wallet pays what it holds, up to the invoice');
  assert.equal(o3r.cash_due, o3r.gross - expectW, 'the rest is cash at the counter');
  assert.equal(C.walletBalance(d, cust2.id), wBefore - expectW, 'the balance drops by what it paid');
  assert.equal(d.prepare('SELECT remaining_deliveries r FROM customers WHERE id=?').get(cust2.id).r, passB, 'and the pass is untouched');
  // ---- a prescription medicine is off the public shelf and in a section of its own ----
  const phId = 3;   // صيدلية الشفاء
  const phProd = d.prepare('SELECT product_id FROM store_products WHERE merchant_id=? LIMIT 1').get(phId).product_id;
  d.prepare('UPDATE products SET rx=1 WHERE id=?').run(phProd);
  const shelfAll = C.storeShelf(d, phId);
  assert(!shelfAll.products.some(p => p.rx), 'no prescription item on the الكل shelf');
  const rxSection = shelfAll.sections.find(x => x.category === '__rx');
  assert(rxSection && rxSection.count === 1, 'the shelf offers a section of its own for prescription items');
  const shelfRx = C.storeShelf(d, phId, '__rx');
  assert(shelfRx.products.length === 1 && shelfRx.products[0].rx === 1, 'that section holds the prescription items and only them');
  assert.equal(shelfRx.products[0].id, phProd, 'and it is the right product');
  d.prepare('UPDATE products SET rx=0 WHERE id=?').run(phProd);
  assert(!C.storeShelf(d, phId).sections.some(x => x.category === '__rx'), 'with nothing sensitive there is no empty section');

  // ---- pickup code: one use, this shop only, and handing it over is what delivers the order ----
  const pk = d.prepare('SELECT pickup_code, pickup_code_used_at FROM orders WHERE id=?').get(o3);
  assert(/^\d{6}$/.test(String(pk.pickup_code || '')), 'a pickup order gets a six-digit code');
  assert.equal(pk.pickup_code_used_at, null, 'and it is unused');
  const dsel = d.prepare("SELECT sp.merchant_id, sp.product_id FROM store_products sp JOIN merchants mm ON mm.id=sp.merchant_id WHERE mm.fulfilment='DELIVERED' LIMIT 1").get();
  const delivOrder = C.createOrder(d, cust2.id, { merchant_id: dsel.merchant_id, items: [{ product_id: dsel.product_id, qty: 1 }] });
  assert.equal(d.prepare('SELECT pickup_code FROM orders WHERE id=?').get(delivOrder).pickup_code, null,
    'an order we deliver carries no pickup code');
  assert.throws(() => C.verifyPickupCode(d, { merchant_id: co, code: '12' }), /٦ أرقام/, 'a short code is refused');
  assert.throws(() => C.verifyPickupCode(d, { merchant_id: co, code: '000000' }), /مش موجود/, 'an unknown code is refused');
  assert.throws(() => C.verifyPickupCode(d, { merchant_id: co + 999, code: pk.pickup_code }), /مش لمحلّك/, 'another shop cannot take it');
  const wBeforePk = C.walletBalance(d, cust2.id);
  const done = C.verifyPickupCode(d, { merchant_id: co, code: pk.pickup_code });
  assert.equal(done.order_id, o3, 'the code hands over the right order');
  assert.equal(d.prepare('SELECT status FROM orders WHERE id=?').get(o3).status, 'delivered', 'and marks it delivered');
  assert(done.cashback > 0, 'cashback lands on the handover, on the cash paid');
  assert.equal(C.walletBalance(d, cust2.id), wBeforePk + done.cashback, 'the wallet gets exactly that cashback');
  assert.throws(() => C.verifyPickupCode(d, { merchant_id: co, code: pk.pickup_code }), /اتستخدم قبل كده/, 'the same code never works twice');
  // a cancelled pickup order cannot be collected
  const o4 = C.createOrder(d, cust2.id, { merchant_id: co, items: [{ product_id: pid, qty: 1 }], use_wallet: false });
  const c4 = d.prepare('SELECT pickup_code FROM orders WHERE id=?').get(o4).pickup_code;
  C.cancelOrder(d, o4);
  assert.throws(() => C.verifyPickupCode(d, { merchant_id: co, code: c4 }), /ملغي/, 'a cancelled order is never handed over');
  // ---- offer commission: one setting, 5% by default, on the full bill ----
  assert.equal(C.setting(d, 'offer_commission_bp'), 500, 'the offer commission is a setting, 5% by default');
  const offerId = C.createOffer(d, co, { title: 'خصم البقالة', discount_kind: 'percent', discount_value: 2000,
    starts_at: new Date(Date.now() - 3600e3).toISOString(), ends_at: new Date(Date.now() + 864e5).toISOString(), cap: 10 });
  const offerRow = C.getOffer(d, offerId);
  assert.equal(offerRow.commission_bp, 500, 'a new offer takes the setting, not the shop sales rate');
  assert.equal(C.offerCommission(offerRow, 10000), 500, '5% of the full bill');
  C.setSetting(d, 'offer_commission_bp', 700);
  const offerId2 = C.createOffer(d, co, { title: 'خصم تاني', discount_kind: 'fixed', discount_value: 1000,
    starts_at: new Date(Date.now() - 3600e3).toISOString(), ends_at: new Date(Date.now() + 864e5).toISOString(), cap: 5 });
  assert.equal(C.getOffer(d, offerId2).commission_bp, 700, 'and changing the setting changes the next offer');
  C.setSetting(d, 'offer_commission_bp', 500);
  // archive touches only demo shops; a real shop keeps trading and keeps its login
  const realActive = () => d.prepare('SELECT active FROM merchants WHERE id=?').get(id).active;
  const a = C.archiveDemo(d);
  assert.equal(a.archived, demoCount, 'every seed shop is archived');
  assert.equal(realActive(), 1, 'the real shop stays active');
  assert.equal(d.prepare('SELECT active FROM merchants WHERE id=?').get(co).active, 1, 'the second real shop too');
  assert.equal(d.prepare("SELECT COUNT(*) n FROM merchants WHERE active=1 AND is_demo=1").get().n, 0, 'no demo shop left visible');
  assert.equal(d.prepare('SELECT COUNT(*) n FROM orders').get().n > 0, true, 'orders are kept, not deleted');
  assert(C.userLogin(d, { identifier: login.username, password: again.password, role: 'merchant' }).merchant_id === id, 'the real shop can still sign in');
  const ds = C.demoStatus(d);
  assert.equal(ds.real_shops, 2, 'demoStatus counts real shops separately'); assert.equal(ds.archived, a.archived);
  const r = C.restoreDemo(d);
  assert.equal(r.restored, a.archived, 'restore brings them all back');
  assert.equal(d.prepare("SELECT COUNT(*) n FROM merchants WHERE is_demo=1 AND active=1").get().n, a.archived);
  // archiving is a toggle the admin can flip back and forth; it never reaches a real shop
  assert.equal(C.archiveDemo(d).archived, demoCount, 'archive works again after a restore');
  assert.equal(realActive(), 1, 'the real shop is still active after a second archive');
  assert.equal(d.prepare('SELECT COUNT(*) n FROM orders WHERE merchant_id=?').get(id).n, 0, 'a real shop has no demo orders');

  // the seed switch: demo off means an empty platform with only the admin
  const e = C.open(); seed(e, { demo: false });
  assert.equal(e.prepare('SELECT COUNT(*) n FROM merchants').get().n, 0, 'no shops when demo is off');
  assert.equal(e.prepare('SELECT COUNT(*) n FROM orders').get().n, 0, 'no orders when demo is off');
  assert.equal(e.prepare("SELECT COUNT(*) n FROM users WHERE role='admin'").get().n, 1, 'the admin still exists');
  
  // the invoice counts in the unit the shelf uses: 2 kg of rice is not 2 pieces, and a mixed basket says both
  // Scraped junk never reaches his shop window; a real product name always does.
  assert.equal(C.junkName('99999999999RR'), true, 'digits with no words is junk');
  assert.equal(C.junkName('ر 9999999999'), true, 'one letter and a barcode is junk');
  assert.equal(C.junkName('اااااا'), true, 'the same letter six times is junk');
  assert.equal(C.junkName(''), true, 'no name is junk');
  assert.equal(C.junkName('شراب كحة للأطفال'), false, 'a real medicine stays');
  assert.equal(C.junkName('5-HT 200 MG 60 CAPS.'), false, 'a real import label stays');
  assert.deepEqual(C.basketCounts([{ name: 'أرز', qty: 2, unit: 'كجم' }, { name: 'أرز', qty: 0.5, unit: 'كجم' }]), [{ name: 'أرز', unit: 'كجم', qty: 2.5 }], 'the same product adds up as kilos');
  assert.deepEqual(C.basketCounts([{ name: 'أرز', qty: 1, unit: 'كجم' }, { name: 'سكر', qty: 1, unit: 'كجم' }]),
    [{ name: 'أرز', unit: 'كجم', qty: 1 }, { name: 'سكر', unit: 'كجم', qty: 1 }], 'two weighed products stay two lines, never one "2 كجم"');
  assert.deepEqual(C.basketCounts([{ name: 'شاي', qty: 3, unit: null }, { name: 'لبن', qty: 1, unit: '1.5 لتر' }]),
    [{ name: 'شاي', unit: 'قطعة', qty: 3 }, { name: 'لبن', unit: 'قطعة', qty: 1 }], 'no unit and a pack size both count as pieces');
  const rice = db.prepare("SELECT p.id, sp.merchant_id FROM products p JOIN store_products sp ON sp.product_id=p.id WHERE p.unit='كجم' LIMIT 1").get();
  const riceInv = T.invoice(db, cust.id, { items: [{ merchant_id: rice.merchant_id, product_id: rice.id, qty: 2 }] });
  assert.deepEqual(riceInv.counts, [{ name: riceInv.lines[0].name, unit: 'كجم', qty: 2 }], 'the invoice carries the unit count, not a piece count');
  assert.equal(T.invoice(db, cust.id, { items: [] }).counts.length, 0, 'an empty basket has no count');


  // the shop's headline: today is today's orders only, and the running balance never changes with the period
  const hm = d.prepare('SELECT DISTINCT sp.merchant_id m FROM store_products sp JOIN merchants m2 ON m2.id=sp.merchant_id WHERE m2.active=1 AND COALESCE(m2.open,1)=1').get().m;
  const hProd = C.storeProducts(d, hm)[0];
  const hd = C.merchantDashboard(d, hm);
  assert.equal(hd.headline.today.date, C.cairoDay().date, 'the headline day is the Cairo day');
  const todayBefore = hd.headline.today;
  const allTimeBefore = hd.headline.all_time.sales;
  const hOrder = C.createOrder(d, cust2.id, { merchant_id: hm, items: [{ product_id: hProd.id, qty: 1 }], use_wallet: false });
  C.completeOrderAndSettle(d, hOrder);
  const after = C.merchantDashboard(d, hm);
  assert.equal(after.headline.today.orders, todayBefore.orders + 1, 'today counts the order just delivered');
  const hGross = d.prepare('SELECT gross FROM orders WHERE id=?').get(hOrder).gross;
  assert.equal(after.headline.today.sales, todayBefore.sales + hGross, 'today sales grew by exactly that invoice');
  assert(after.headline.all_time.sales > allTimeBefore, 'the all-time figure grew with it');
  const past = C.merchantDashboard(d, hm, { from: '2020-01-01T00:00:00.000Z', to: '2020-02-01T00:00:00.000Z' });
  assert.equal(past.metrics.orders, 0, 'an old period has no orders');
  assert.equal(past.headline.all_time.balance, after.headline.all_time.balance, 'the balance is from the first day, not from the period');
  assert.equal(past.headline.today.orders, todayBefore.orders + 1, 'and today does not move because a period was picked');


  // a shop applies from the public form: a row only, then the owner approves and the login works
  const ap = C.applyMerchant(d, { name: 'محل النور', sector: 'hyper', phone: '01011112222', address: 'بني مزار', collection_mode: 'MERCHANT_COLLECTED' });
  assert.equal(ap.status, 'pending', 'an application lands as pending');
  assert.equal(d.prepare('SELECT COUNT(*) n FROM merchants WHERE name=?').get('محل النور').n, 0, 'no shop exists before approval');
  assert.equal(C.listApplications(d).length, 1, 'the owner sees it pending');
  assert.throws(() => C.applyMerchant(d, { name: 'محل تاني', sector: 'hyper', phone: '01011112222' }), /مستني الرد/, 'the same phone cannot apply twice while pending');
  const appr = C.decideApplication(d, ap.id, 'approve');
  assert.equal(appr.status, 'approved', 'approving approves');
  const newShop = d.prepare('SELECT * FROM merchants WHERE id=?').get(appr.merchant_id);
  assert.equal(newShop.name, 'محل النور', 'the shop is created on approval');
  assert.equal(newShop.collection_mode, 'MERCHANT_COLLECTED', 'the collection mode the shop asked for is kept');
  assert(C.userLogin(d, { identifier: appr.login.username, password: appr.login.password, role: 'merchant' }).merchant_id === appr.merchant_id, 'the handed-over login opens the shop');
  assert.equal(C.listApplications(d).length, 0, 'nothing is left pending');
  assert.throws(() => C.decideApplication(d, ap.id, 'approve'), /اتحسم قبل كده/, 'the same application cannot be approved twice');
  const ref = C.applyMerchant(d, { name: 'محل مرفوض', sector: 'clothes', phone: '01099998888' });
  const nShops = d.prepare('SELECT COUNT(*) n FROM merchants').get().n;
  assert.equal(C.decideApplication(d, ref.id, 'refuse').status, 'refused', 'refusing refuses');
  assert.equal(d.prepare('SELECT COUNT(*) n FROM merchants').get().n, nShops, 'a refusal creates no shop');
  assert.throws(() => C.applyMerchant(d, { name: 'س', sector: 'hyper', phone: '01011112222' }), /اسم المحل/, 'a nameless application is refused');
  assert.throws(() => C.applyMerchant(d, { name: 'محل بلا نوع', sector: 'unknown', phone: '01011113333' }), /نوع المحل/, 'an unknown sector is refused');

console.log('shop tests passed');
}
