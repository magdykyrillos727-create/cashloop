// The prescription-only boundary, both ways round.
//
// What he decided: any medicine a customer names can be ordered, the way calling a pharmacy works, and only
// the scheduled/narcotic list is refused outright. What this file pins down is the step AFTER the order: a
// prescription-only line waits for a pharmacist to confirm it before it is handed over, and that step is a
// setting (`rx_pharmacist_confirm`), OFF by default (his decision: pharmacies dispense normally). Both settings are tested, so flipping the switch cannot
// silently change what the suite checks, and neither the orderable rule nor the scheduled refusal moves.
const assert = require('assert');
const C = require('./src/core');
const { seed } = require('./src/seed');
const { ensureMedicines } = require('./src/test-medicines');

const db = C.open();
seed(db);
ensureMedicines(db);

const ph = db.prepare("SELECT * FROM merchants WHERE sector='pharmacy' ORDER BY id LIMIT 1").get();
const prod = sku => db.prepare('SELECT * FROM products WHERE sku=?').get(sku);
const onShelf = sku => db.prepare('SELECT * FROM products WHERE sku=?').get(sku);
const customer = phone => C.addCustomer(db, phone, 'عميل ' + phone).id;
const setting = v => db.prepare("UPDATE settings SET value=? WHERE key='rx_pharmacist_confirm'").run(v);

const rxSku = 'TESTMED-013';    // أوغمنتين شراب للأطفال, prescription only
const otcSku = 'TESTMED-001';   // بنادول أقراص, over the counter
const ctrlSku = 'TESTMED-060';  // a scheduled medicine, if that row is controlled; found by flag below

let n = 0;
const order = (sku, qty = 1) => {
  const p = onShelf(sku);
  assert(p, `missing test medicine ${sku}`);
  return C.createOrder(db, customer('017000' + String(1000 + n++)), { merchant_id: ph.id, items: [{ product_id: p.id, qty }], address: 'شارع ١' });
};

// ---- 1. the setting exists and is OFF by default ----
const dflt = db.prepare("SELECT value FROM settings WHERE key='rx_pharmacist_confirm'").get();
assert(dflt && dflt.value === 0, 'the pharmacist confirmation must default to off');

// ---- 1b. default: a prescription-only order is handed over straight, no pharmacist step ----
const rxDefault = order(rxSku);
assert(db.prepare('SELECT rx_required FROM orders WHERE id=?').get(rxDefault).rx_required === 1);
C.completeOrderAndSettle(db, rxDefault);
assert(db.prepare('SELECT status FROM orders WHERE id=?').get(rxDefault).status === 'delivered', 'by default the handover must not wait');
C.rxGate(db, db.prepare('SELECT * FROM orders WHERE id=?').get(rxDefault)); // must not throw

// the rest of the file switches the confirmation ON to test it
setting(1);

// ---- 2. a named medicine is orderable: the order is accepted, not refused ----
const rxId = order(rxSku);   // createOrder returns the order id
assert(rxId, 'a prescription-only medicine must still create an order');
const row = db.prepare('SELECT * FROM orders WHERE id=?').get(rxId);
assert(row.rx_required === 1, 'the order must be marked as needing a prescription');

// ---- 3. with the setting on, the handover waits for the pharmacist ----
let blocked = false;
try { C.completeOrderAndSettle(db, rxId); } catch (e) { blocked = /الصيدلي/.test(e.message); }
assert(blocked, 'delivery must refuse until the pharmacist confirms');

// the same gate guards the counter: a shop that hands orders over in person records the confirmation too.
// (The seeded pharmacy delivers, so this order has no pickup code; the gate is asserted directly, and the
// counter path calls exactly this function.)
let gateBlocked = false;
try { C.rxGate(db, db.prepare('SELECT * FROM orders WHERE id=?').get(rxId)); } catch (e) { gateBlocked = /الصيدلي/.test(e.message); }
assert(gateBlocked, 'the handover gate must refuse until the pharmacist confirms');

// ---- 4. after the confirmation, both ways through work ----
C.confirmRx(db, rxId, 'pharmacist-1');
const after = db.prepare('SELECT * FROM orders WHERE id=?').get(rxId);
assert(after.rx_confirmed_at && after.rx_confirmed_by === 'pharmacist-1', 'the confirmation must record who did it');
C.completeOrderAndSettle(db, rxId);
assert(db.prepare('SELECT status FROM orders WHERE id=?').get(rxId).status === 'delivered', 'after confirmation the order is delivered');

// an over-the-counter order never waits, whatever the setting says
const otcId = order(otcSku);
C.completeOrderAndSettle(db, otcId);
assert(db.prepare('SELECT status FROM orders WHERE id=?').get(otcId).status === 'delivered', 'an ordinary order must not wait for a pharmacist');

// ---- 5. with the setting off, the same order goes straight through ----
setting(0);   // back to the default
const rxId2 = order(rxSku);
C.completeOrderAndSettle(db, rxId2);
assert(db.prepare('SELECT status FROM orders WHERE id=?').get(rxId2).status === 'delivered', 'with the setting off the handover must not wait');

// ---- 6. the boundary itself did not move: the scheduled list is still refused, at the order ----
const ctrl = db.prepare('SELECT * FROM products WHERE controlled=1 ORDER BY id LIMIT 1').get();
assert(ctrl, 'the test shelf must contain a controlled medicine');
let refused = false;
try {
  C.createOrder(db, customer('0179000001'), { merchant_id: ph.id, items: [{ product_id: ctrl.id, qty: 1 }], address: 'شارع ١' });
} catch (e) { refused = true; }
assert(refused, 'a scheduled medicine must still be refused at the order');

console.log('prescription boundary tests passed: order accepted, handover waits for the pharmacist, setting on and off, scheduled still refused');

// ---- 7. the strict shelf rule: exact match or "not available", never a near name or the same ingredient ----
// For each near-miss pair the wanted product is taken off the shelf while its look-alike stays on it. The cart
// must stay empty and the reply must say the product is not there. A positive control (product on the shelf)
// proves the same sentence does find it, so the test cannot pass just because search is broken.
(async () => {
  const A = require('./src/voice');
  const pairs = [
    // [sentence, products to take off the shelf (sku name), look-alike that must NOT be handed over, control name]
    ['عايز أموكسيسيلين شراب 125', ['أموكسيسيلين شراب 125'], 'أموكسيل شراب', 'أموكسيسيلين شراب 125'],
    ['عايز فولتارين حقن', ['فولتارين حقن'], 'ديكلوفيناك جل', 'فولتارين حقن'],
    ['عايز كانستين لبوس', ['كانستين لبوس', 'كانستين'], 'باراسيتامول لبوس', 'كانستين لبوس'],
    ['عايز زيثروماكس', ['زيثروماكس', 'زيثروماكس شراب'], 'بنادول', 'زيثروماكس'],
  ];
  const run = async (say, off) => {
    const d = C.open(); seed(d); ensureMedicines(d);
    for (const nm of off) d.prepare('UPDATE products SET active=0 WHERE name=?').run(nm);
    const cid = C.addCustomer(d, '0172' + String(Math.floor(Math.random() * 1e7)).padStart(7, '0'), 'عميل').id;
    return A.handle(d, { customer_id: cid, text: say, cart: { merchant_id: null, items: [] } });
  };
  const nameIn = (d, it) => { const p = d.prepare('SELECT name FROM products WHERE id=?').get(it.product_id) || {}; return p.name || ''; };
  for (const [say, off, lookalike, control] of pairs) {
    const miss = await run(say, off);
    const held = ((miss.cart || {}).items || []).length;
    assert.strictEqual(held, 0, `"${say}": not on the shelf, the cart must stay empty (look-alike: ${lookalike})`);
    assert(/مفيش/.test(String(miss.spoken || '')), `"${say}": the reply must say it is not available, said: ${miss.spoken}`);
    assert(!String(miss.spoken || '').includes('ضفت'), `"${say}": nothing may be added for a product that is not there`);
    const hit = await run(say, []);
    assert.strictEqual(((hit.cart || {}).items || []).length, 1, `"${say}": with the product on the shelf it must be added`);
    assert(String(hit.spoken || '').includes(control), `"${say}": must add exactly ${control}, said: ${hit.spoken}`);
  }
  // an ingredient lists the stocked medicines that contain it, adds nothing, and waits for his pick
  for (const [say, names] of [['عايز أموكسيسيلين كلافولانيك', ['أوجمنتين']], ['عايز بيسوبرولول', ['كونكور']], ['عايز أقراص أملوديبين', ['نورفاسك']]]) {
    const r = await run(say, []);
    assert.strictEqual(((r.cart || {}).items || []).length, 0, `"${say}": an ingredient must not add anything on its own`);
    assert(!/مفيش/.test(String(r.spoken || '')), `"${say}": we stock it, must not answer not available, said: ${r.spoken}`);
    for (const n of names) assert(String(r.spoken || '').includes(n), `"${say}": the list must show ${n}, said: ${r.spoken}`);
    assert(/جنيه/.test(String(r.spoken || '')), `"${say}": the list must show prices`);
  }
  // the pick: a second turn naming a listed product adds exactly that product
  {
    const d = C.open(); seed(d); ensureMedicines(d);
    const cid = C.addCustomer(d, '0173' + String(Math.floor(Math.random() * 1e7)).padStart(7, '0'), 'عميل').id;
    const r1 = await A.handle(d, { customer_id: cid, text: 'عايز بيسوبرولول', cart: { merchant_id: null, items: [] } });
    assert.strictEqual(((r1.cart || {}).items || []).length, 0, 'the list leaves the cart empty');
    const r2 = await A.handle(d, { customer_id: cid, text: 'كونكور', cart: r1.cart || { merchant_id: null, items: [] } });
    const items = (r2.cart || {}).items || [];
    assert.strictEqual(items.length, 1, `picking one listed product adds exactly one, said: ${r2.spoken}`);
    assert.strictEqual(nameIn(d, items[0]).startsWith('كونكور'), true, `must add the picked product, got ${nameIn(d, items[0])}`);
  }
  // a product NAME that is not on the shelf still answers "not available" with an empty cart (covered by the pairs above)
  console.log('strict shelf tests passed: near-miss pairs answer "not available"; an ingredient lists the shelf and waits for the pick');
})().catch(e => { console.error(e.stack || e.message); process.exit(1); });
