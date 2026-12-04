const assert = require('assert');
const C = require('./src/core');
const { runAll } = require('./src/examples');
const { seed } = require('./src/seed');
for (const e of runAll()) assert(e.ok, `example ${e.n} failed`);
const db = C.open(); seed(db);
let t = C.treasury(db); assert(t.books_balanced && t.equation_ok && t.covered, 'seed treasury');
const cust = db.prepare('SELECT * FROM customers').get();
const m = db.prepare("SELECT * FROM merchants WHERE sector='pharmacy'").get(), p = db.prepare('SELECT * FROM products WHERE merchant_id=?').get(m.id);
const before = C.walletBalance(db, cust.id);
const o = C.placeOrder(db, cust.id, { merchant_id: m.id, items: [{ product_id: p.id, qty: 3 }], use_wallet: true });
C.cancelOrder(db, o); assert.equal(C.walletBalance(db, cust.id), before, 'cancel returns wallet');
for (let i = 0; i < 20; i++) { const id = C.placeOrder(db, cust.id, { merchant_id: m.id, items: [{ product_id: p.id, qty: 1 + i % 3 }], use_wallet: i % 2 === 0 }); if (i % 5) C.deliverOrder(db, id); t = C.treasury(db); assert(t.books_balanced && t.equation_ok && t.covered, 'invariant at step ' + i); }
C.settleMerchant(db, m.id); t = C.treasury(db); assert(t.covered && t.equation_ok);
assert.throws(() => C.addMerchant(db, { name: 'x', sector: 'hyper', commission_bp: 100, cashback_bp: 300 }), 'cashback > commission rejected');
console.log('all tests passed');
