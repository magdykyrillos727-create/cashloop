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


// ---- 3. one ladder: the driver's stages are steps on it, and it refuses a jump ----
const o3 = C.createOrder(db, cust.id, { merchant_id: shopA, items: [{ product_id: pA, qty: 1 }] });
C.setOrderStatus(db, o3, 'preparing'); C.setOrderStatus(db, o3, 'ready');
assert.throws(() => C.setOrderStatus(db, o3, 'on_way'), /غير مسموح/, 'a ready order cannot jump straight to on_way');
const drv3 = C.addDriver(db, { name: 'مندوب تاني', fee_per_order: 1000 });
C.claimOrder(db, drv3, o3);
const claimed = db.prepare('SELECT status, delivery_status FROM orders WHERE id=?').get(o3);
assert.deepEqual([claimed.status, claimed.delivery_status], ['claimed', 'claimed'], 'claiming moves the one ladder');
assert.throws(() => C.cancelOrder(db, o3, { by: 'customer:7' }), /مع المندوب/, 'once the driver has it, the customer cannot cancel: it is the admin path or a return');
C.driverSetStatus(db, drv3, o3, 'picked_up');
assert.equal(db.prepare('SELECT delivery_status d FROM orders WHERE id=?').get(o3).d, 'picked_up', 'each driver step lands on both');

// ---- 4. the shop accepts the order, and the acceptance has a name on it ----
const o4 = C.createOrder(db, cust.id, { merchant_id: shopA, items: [{ product_id: pA, qty: 1 }] });
C.acceptOrder(db, o4, 'merchant:1');
const acc = db.prepare('SELECT status, confirmed_at, confirmed_by FROM orders WHERE id=?').get(o4);
assert.equal(acc.status, 'confirmed', 'accepting moves the ladder to confirmed');
assert.equal(acc.confirmed_by, 'merchant:1', 'and records who accepted');
assert.ok(acc.confirmed_at, 'and when');
// an order the shop never touches is never cancelled by a timer: it just waits
const o5 = C.createOrder(db, cust.id, { merchant_id: shopA, items: [{ product_id: pA, qty: 1 }] });
assert.equal(db.prepare('SELECT status FROM orders WHERE id=?').get(o5).status, 'placed', 'an unconfirmed order waits, it does not expire');
// a shop that goes straight to preparing still leaves the acceptance stamped
C.setOrderStatus(db, o5, 'preparing', 'merchant:1');
assert.equal(db.prepare('SELECT confirmed_by FROM orders WHERE id=?').get(o5).confirmed_by, 'merchant:1', 'preparing implies acceptance');

// ---- 5. a delivery pass grants nothing until an admin matches the transfer ----
const before = db.prepare('SELECT remaining_deliveries r FROM customers WHERE id=?').get(cust.id).r;
const rev0 = C.treasury(db).subscription_revenue;
// the owner's number ships with the code; with it removed there is no way to buy at all
assert.equal(C.tsetting(db, 'instapay_handle'), '01272788080', 'the transfer destination ships with the build');
C.setTsetting(db, 'instapay_handle', ''); C.setTsetting(db, 'vodafone_cash_number', '');
assert.throws(() => C.buyDeliveryPack(db, cust.id, { method: 'instapay', reference: 'REF-NOHANDLE' }), /مش متاح/, 'with no transfer number there is no way to buy a pass');
C.setTsetting(db, 'instapay_handle', 'test@instapay');
const packId = C.buyDeliveryPack(db, cust.id, { method: 'instapay', reference: 'REF-PENDING-1' });
assert.equal(db.prepare('SELECT remaining_deliveries r FROM customers WHERE id=?').get(cust.id).r, before, 'a typed reference grants no deliveries');
assert.equal(C.treasury(db).subscription_revenue, rev0, 'and books no revenue');
C.verifyPack(db, packId);
assert.equal(db.prepare('SELECT remaining_deliveries r FROM customers WHERE id=?').get(cust.id).r, before + 15, 'matching the transfer lands the 15 deliveries');
assert.equal(C.treasury(db).subscription_revenue, rev0 + 3000, 'and books the 30 EGP as subscription revenue');
// a delivery spends the pass it came from, and a cancel gives it back
C.useDeliveryPass(db, cust.id);
assert.equal(db.prepare('SELECT used FROM pack_purchases WHERE id=?').get(packId).used, 1, 'the pass knows what it spent');
const revd = C.revokePack(db, packId);
assert.deepEqual([revd.purchased, revd.used, revd.remaining, revd.money_reversed], [15, 1, 14, 3000], 'the cancel reports bought, used, returned and the money');
assert.equal(db.prepare('SELECT remaining_deliveries r FROM customers WHERE id=?').get(cust.id).r, before, 'the 14 unused deliveries come back, the one he used does not');
assert.equal(C.treasury(db).subscription_revenue, rev0, 'the 30 EGP leaves subscription revenue');
assert(C.treasury(db).books_balanced, 'the books still balance');
C.setTsetting(db, 'instapay_handle', '');

// ---- 6. the admin can cancel an order a driver holds, with a reason and a name ----
const o6 = C.createOrder(db, cust.id, { merchant_id: shopA, items: [{ product_id: pA, qty: 2 }], use_wallet: 0 });
C.setOrderStatus(db, o6, 'preparing'); C.setOrderStatus(db, o6, 'ready');
const drv6 = C.addDriver(db, { name: 'مندوب ٦', fee_per_order: 900 });
C.claimOrder(db, drv6, o6);
const walletBefore = C.walletBalance(db, cust.id);
assert.throws(() => C.cancelOrder(db, o6, { by: 'customer:1' }), /مع المندوب/, 'the customer still cannot cancel once a driver has it');
assert.throws(() => C.cancelOrder(db, o6, { by: 'admin:owner' }), /سبب/, 'the admin cannot cancel it without a written reason');
const cancel6 = C.cancelOrder(db, o6, { by: 'admin:owner', reason: 'المندوب اتأخر ساعة والعميل مشي', override: true });
assert.equal(cancel6.cancelled_by, 'admin:owner', 'the cancel carries the admin name');
assert.equal(db.prepare('SELECT status FROM orders WHERE id=?').get(o6).status, 'cancelled', 'and the order is cancelled');
assert.equal(db.prepare('SELECT cancel_reason FROM orders WHERE id=?').get(o6).cancel_reason, 'المندوب اتأخر ساعة والعميل مشي', 'with the reason on it');
assert.equal(C.walletBalance(db, cust.id), walletBefore, 'no cashback was credited for a cancelled order');
assert(C.treasury(db).books_balanced, 'the books balance after an override cancel');

// ---- 7. a return names who took it back, and a full return gives the driver's fee back ----
const o7 = C.createOrder(db, cust.id, { merchant_id: shopA, items: [{ product_id: pA, qty: 3 }] });
C.setOrderStatus(db, o7, 'preparing'); C.setOrderStatus(db, o7, 'ready');
const drv7 = C.addDriver(db, { name: 'مندوب ٧', fee_per_order: 700 });
const owedBefore = C.balance(db, 'DRIVER_PAYABLE');
C.claimOrder(db, drv7, o7);
C.driverSetStatus(db, drv7, o7, 'picked_up'); C.driverSetStatus(db, drv7, o7, 'on_way'); C.driverSetStatus(db, drv7, o7, 'delivered');
assert.equal(C.balance(db, 'DRIVER_PAYABLE') - owedBefore, 700, 'the driver is owed his fee after delivering');
const r7 = C.returnOrder(db, o7, { reason: 'العميل رجّع الأوردر كله', by: 'admin:owner' });
assert.equal(r7.returned_by, 'admin:owner', 'the return records who took it back');
assert.equal(r7.driver_fee_reversed, 700, 'a full return reverses the driver fee');
assert.equal(C.balance(db, 'DRIVER_PAYABLE') - owedBefore, 0, 'so nothing is left owed to him for a returned order');
assert.equal(db.prepare('SELECT status FROM orders WHERE id=?').get(o7).status, 'returned', 'and the order is returned');
assert(C.treasury(db).books_balanced, 'the books balance after a full return');

console.log('order cycle tests passed');

// ---- 8. the database this app ships with predates the ladder: opening it must widen the status list ----
// Without this, the shop cannot accept an order and a driver cannot claim one on the box's own data: the
// old CHECK refuses 'confirmed', 'claimed', 'picked_up' and 'on_way'. The old guard tested the whole table
// definition for the word "confirmed", which is also the name of two columns, so it never fired.
{
  const fs = require('fs'), os = require('os'), path = require('path');
  const BetterSqlite = require('better-sqlite3');
  const src = path.join(__dirname, 'data', 'cashloop.db');
  const file = path.join(os.tmpdir(), 'cashloop-shipped-' + process.pid + '.db');
  for (const f of [file, file + '-wal', file + '-shm']) { try { fs.unlinkSync(f); } catch (e) {} }
  fs.copyFileSync(src, file);
  const peek = new BetterSqlite(file, { readonly: true });
  const oldList = (peek.prepare("SELECT sql FROM sqlite_master WHERE name='orders'").get().sql.match(/CHECK\(status IN \(([^)]*)\)\)/) || [])[1] || '';
  peek.close();
  const migrated = C.open(file);
  const newList = (migrated.prepare("SELECT sql FROM sqlite_master WHERE name='orders'").get().sql.match(/CHECK\(status IN \(([^)]*)\)\)/) || [])[1] || '';
  const orders = migrated.prepare('SELECT COUNT(*) c FROM orders').get().c;
  migrated.close();
  for (const f of [file, file + '-wal', file + '-shm']) { try { fs.unlinkSync(f); } catch (e) {} }
  if (/'confirmed'/.test(oldList)) console.log('shipped database already carries the wider list');
  else {
    assert(/'confirmed'/.test(newList), 'the shipped database gets the wider status list when it is opened');
    assert(/'claimed'/.test(newList) && /'on_way'/.test(newList), 'including the driver stages');
    assert(orders > 0, 'and its orders are still there');
    console.log('shipped-schema migration test passed');
  }
}
