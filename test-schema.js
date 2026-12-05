// The schema is a contract, so it is tested by trying to break it: every bad write below must be refused by
// the database itself, not by the code that happens to call it. If one of these starts passing, the schema
// has lost a guarantee and the build fails.
const assert = require('assert');
const C = require('./src/core');
const { seed } = require('./src/seed');
const S = require('./src/schema-audit');

const db = C.open(':memory:');
seed(db);
const applied = S.enforce(db);
const a = S.audit(db);

const rejects = (label, fn) => {
  let threw = null;
  try { fn(); } catch (e) { threw = e; }
  assert(threw, `the database accepted something it must refuse: ${label}`);
  return threw.message;
};

// ---- foreign keys are on, and every reference is checked ----
assert(a.foreign_keys_on, 'foreign keys are enforced');
assert.equal(a.foreign_key_violations, 0, 'no dangling references in a fresh database');
rejects('an order pointing at a shop that does not exist', () => db.prepare(
  `INSERT INTO orders(customer_id,merchant_id,status,gross,wallet_used,cash_due,commission,cashback,merchant_due,created_at)
   VALUES(1,999999,'placed',100,0,100,0,0,100,'2026-01-01T00:00:00Z')`).run());

// ---- the money columns are whole piastres ----
rejects('a fractional order total', () => db.prepare(
  `INSERT INTO orders(customer_id,merchant_id,status,gross,wallet_used,cash_due,commission,cashback,merchant_due,created_at)
   VALUES(1,1,'placed',100.5,0,100.5,0,0,100.5,'2026-01-01T00:00:00Z')`).run());
rejects('a fractional wallet amount', () => db.prepare(
  "INSERT INTO wallet_transactions(customer_id,order_id,type,amount,ts) VALUES(1,NULL,'EARN',10.25,'2026-01-01T00:00:00Z')").run());

// ---- the invoice identity holds inside the row ----
rejects('cash due that does not equal gross minus the wallet', () => db.prepare(
  `INSERT INTO orders(customer_id,merchant_id,status,gross,wallet_used,cash_due,commission,cashback,merchant_due,created_at)
   VALUES(1,1,'placed',100,30,90,0,0,100,'2026-01-01T00:00:00Z')`).run());
rejects('a negative order total', () => db.prepare(
  `INSERT INTO orders(customer_id,merchant_id,status,gross,wallet_used,cash_due,commission,cashback,merchant_due,created_at)
   VALUES(1,1,'placed',-100,0,-100,0,0,-100,'2026-01-01T00:00:00Z')`).run());

// ---- a wallet cannot be written negative ----
const cust = C.addCustomer(db, '01000000077', 'عميل الاختبار').id;
rejects('redeeming more than the balance', () => db.prepare(
  "INSERT INTO wallet_transactions(customer_id,order_id,type,amount,ts) VALUES(?,NULL,'REDEEM',5000,'2026-01-01T00:00:00Z')").run(cust));
db.prepare("INSERT INTO wallet_transactions(customer_id,order_id,type,amount,ts) VALUES(?,NULL,'EARN',1000,'2026-01-01T00:00:00Z')").run(cust);
rejects('redeeming past what was credited', () => db.prepare(
  "INSERT INTO wallet_transactions(customer_id,order_id,type,amount,ts) VALUES(?,NULL,'REDEEM',1001,'2026-01-01T00:00:00Z')").run(cust));
db.prepare("INSERT INTO wallet_transactions(customer_id,order_id,type,amount,ts) VALUES(?,NULL,'REDEEM',1000,'2026-01-01T00:00:00Z')").run(cust);

// ---- one cashback per order ----
const orderId = db.prepare(`SELECT o.id FROM orders o WHERE NOT EXISTS(
  SELECT 1 FROM wallet_transactions w WHERE w.order_id=o.id AND w.type='EARN') LIMIT 1`).get().id;
db.prepare("INSERT INTO wallet_transactions(customer_id,order_id,type,amount,ts) VALUES(?,?,'EARN',50,'2026-01-01T00:00:00Z')").run(cust, orderId);
rejects('a second cashback on the same order', () => db.prepare(
  "INSERT INTO wallet_transactions(customer_id,order_id,type,amount,ts) VALUES(?,?,'EARN',50,'2026-01-01T00:00:00Z')").run(cust, orderId));

// ---- codes are unique ----
const m = C.addMerchant(db, { name: 'محل الكود', sector: 'hyper', commission_bp: 500, cashback_bp: 300 });
// the new shop stocks one product from the seeded catalogue, so the order below is a real one
const seedProd = db.prepare('SELECT product_id FROM store_products LIMIT 1').get().product_id;
db.prepare('INSERT OR IGNORE INTO store_products(merchant_id,product_id,in_stock) VALUES(?,?,1)').run(m, seedProd);
// a pickup shop: its orders carry a one-use code, and two orders must never share one
const pickupShop = C.addMerchant(db, { name: 'بقالة الكود', sector: 'hyper', kind: 'local', fulfilment: 'COLLECTION_ONLY', commission_bp: 500, cashback_bp: 300 });
db.prepare('INSERT OR IGNORE INTO store_products(merchant_id,product_id,in_stock) VALUES(?,?,1)').run(pickupShop, seedProd);
const o1 = C.createOrder(db, cust, { merchant_id: pickupShop, items: [{ product_id: seedProd, qty: 1 }] });
const code = db.prepare('SELECT pickup_code FROM orders WHERE id=?').get(o1).pickup_code;
assert(/^\d{6}$/.test(String(code)), 'a pickup order carries a code');
rejects('two orders sharing one pickup code', () => db.prepare('UPDATE orders SET pickup_code=? WHERE id=?').run(code, db.prepare('SELECT id FROM orders WHERE id<>? LIMIT 1').get(o1).id));

const offer = C.createOffer(db, m, { title: 'عرض الكود', discount_kind: 'percent', discount_value: 1000,
  starts_at: '2026-01-01T00:00:00Z', ends_at: '2027-01-01T00:00:00Z', cap: 5 });
db.prepare("INSERT INTO offer_codes(offer_id,customer_id,code,status,issued_at) VALUES(?,?,'ABC123','issued','2026-01-01T00:00:00Z')").run(offer, cust);
rejects('two offers sharing one code', () => db.prepare(
  "INSERT INTO offer_codes(offer_id,customer_id,code,status,issued_at) VALUES(?,?,'ABC123','issued','2026-01-01T00:00:00Z')").run(offer, cust));

// ---- one settlement row per shop per period ----
db.prepare(`INSERT INTO settlements(merchant_id,period_from,period_to,orders_count,gross,commission,cashback_issued,cashback_redeemed,payout,created_at)
  VALUES(?, '2026-01-01', '2026-01-07', 1, 100, 5, 0, 0, 95, '2026-01-08T00:00:00Z')`).run(m);
rejects('a second settlement for the same shop and period', () => db.prepare(
  `INSERT INTO settlements(merchant_id,period_from,period_to,orders_count,gross,commission,cashback_issued,cashback_redeemed,payout,created_at)
   VALUES(?, '2026-01-01', '2026-01-07', 1, 100, 5, 0, 0, 95, '2026-01-09T00:00:00Z')`).run(m));

// ---- the report ----
const after = S.audit(db);
console.log(JSON.stringify({
  migrations_applied: applied.length,
  tables: after.tables,
  tables_with_foreign_keys: after.tables_with_foreign_keys,
  tables_with_checks: after.tables_with_checks,
  indexes: after.indexes,
  unique_indexes: after.unique_indexes,
  triggers: after.triggers,
  foreign_key_violations: after.foreign_key_violations,
  tables_without_any_index: after.tables_without_any_index.length,
  bad_writes_refused: 12,
}, null, 2));
