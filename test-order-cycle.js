// The order cycle's hard rules, as tests rather than intentions:
//  1. one invoice across several stores is delivered all-or-nothing: if one store's settle refuses, no
//     store is left delivered and no money has moved for any of them;
//  2. a cancellation names who did it and why, the way a return already does.
const assert = require('assert');
const C = require('./src/core');
const { seed } = require('./src/seed');

const db = C.open(':memory:');
seed(db);
const cust = db.prepare('SELECT * FROM customers').get();

const shopA = C.addMerchant(db, { name: 'متجر أ', sector: 'hyper', commission_bp: 500, cashback_bp: 300 });
const shopB = C.addMerchant(db, { name: 'متجر ب', sector: 'hyper', commission_bp: 500, cashback_bp: 300 });
const pA = C.addProduct(db, shopA, 'شيبسي أ', 1000);
const pB = C.addProduct(db, shopB, 'شيبسي ب', 2000);

// ---- 1. a group invoice is delivered all-or-nothing ----
const { group_id: gid } = C.createGroupOrder(db, cust.id, { lines: [
  { merchant_id: shopA, product_id: pA, qty: 1 },
  { merchant_id: shopB, product_id: pB, qty: 1 }] });
const subs = db.prepare('SELECT * FROM orders WHERE group_id=? ORDER BY id').all(gid);
assert.equal(subs.length, 2, 'two stores, two sub-orders');
for (const o of subs) { C.setOrderStatus(db, o.id, 'preparing'); C.setOrderStatus(db, o.id, 'ready'); }
const drv = C.addDriver(db, { name: 'مندوب تجريبي', fee_per_order: 1500 });
C.claimOrder(db, drv, gid);
// The second store's transfer was never confirmed, so its settle has to refuse. The first store must not be
// left delivered and paid out behind it.
db.prepare("UPDATE orders SET payment_method='instapay', payment_verified=0 WHERE id=?").run(subs[1].id);
C.driverSetStatus(db, drv, gid, 'picked_up');
C.driverSetStatus(db, drv, gid, 'on_way');
assert.throws(() => C.driverSetStatus(db, drv, gid, 'delivered'), /التحويل/, 'an unconfirmed transfer blocks the delivery');
const after = db.prepare('SELECT id,status,delivery_status FROM orders WHERE group_id=? ORDER BY id').all(gid);
assert.equal(after[0].status, 'on_way', 'the first store is not delivered when the second refused');
assert.equal(after[0].delivery_status, 'on_way', 'delivery_status is read off the status, it is not a second opinion');
assert.equal(db.prepare("SELECT COUNT(*) n FROM journal WHERE kind='order_delivered' AND order_id IN (?,?)").get(subs[0].id, subs[1].id).n, 0, 'no delivery was posted for either store');
assert.equal(db.prepare('SELECT COUNT(*) n FROM wallet_transactions WHERE order_id IN (?,?)').get(subs[0].id, subs[1].id).n, 0, 'no wallet movement for either store');
assert(C.treasury(db).books_balanced, 'the books still balance');
// and once the transfer is confirmed, the same call settles both
db.prepare('UPDATE orders SET payment_verified=1 WHERE id=?').run(subs[1].id);
C.driverSetStatus(db, drv, gid, 'delivered');
const done = db.prepare('SELECT id,status FROM orders WHERE group_id=? ORDER BY id').all(gid);
assert.deepEqual(done.map(o => o.status), ['delivered', 'delivered'], 'both stores are delivered together');
assert(C.treasury(db).books_balanced, 'the books balance after the delivery');

// ---- 2. a cancellation names who cancelled and why ----
const o1 = C.createOrder(db, cust.id, { merchant_id: shopA, items: [{ product_id: pA, qty: 1 }] });
C.cancelOrder(db, o1, { by: 'customer:7', reason: 'غيّرت رأيي' });
const c1 = db.prepare('SELECT status,cancelled_by,cancel_reason,cancelled_at FROM orders WHERE id=?').get(o1);
assert.equal(c1.status, 'cancelled');
assert.equal(c1.cancelled_by, 'customer:7', 'the cancelling side is on the order');
assert.equal(c1.cancel_reason, 'غيّرت رأيي', 'and so is the reason');
assert(c1.cancelled_at, 'with the moment it happened');
const o2 = C.createOrder(db, cust.id, { merchant_id: shopA, items: [{ product_id: pA, qty: 1 }] });
C.cancelOrder(db, o2, { by: 'merchant:1', reason: 'الصنف خلص' });
assert.equal(db.prepare('SELECT cancelled_by b FROM orders WHERE id=?').get(o2).b, 'merchant:1', 'a merchant rejection records the shop, not the customer');

console.log('order cycle tests passed');

// ---- 3. one ladder: the driver's stages are steps on it, and it refuses a jump ----
const o3 = C.createOrder(db, cust.id, { merchant_id: shopA, items: [{ product_id: pA, qty: 1 }] });
C.setOrderStatus(db, o3, 'preparing'); C.setOrderStatus(db, o3, 'ready');
assert.throws(() => C.setOrderStatus(db, o3, 'on_way'), /غير مسموح/, 'a ready order cannot jump straight to on_way');
const drv3 = C.addDriver(db, { name: 'مندوب تاني', fee_per_order: 1000 });
C.claimOrder(db, drv3, o3);
const claimed = db.prepare('SELECT status, delivery_status FROM orders WHERE id=?').get(o3);
assert.deepEqual([claimed.status, claimed.delivery_status], ['claimed', 'claimed'], 'claiming moves the one ladder');
assert.throws(() => C.cancelOrder(db, o3, { by: 'customer:7' }), /لا يمكن إلغاؤه/, 'once the driver has it, it is a return, not a cancel');
C.driverSetStatus(db, drv3, o3, 'picked_up');
assert.equal(db.prepare('SELECT delivery_status d FROM orders WHERE id=?').get(o3).d, 'picked_up', 'each driver step lands on both');
console.log('order cycle tests passed');
