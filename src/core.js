// Cashloop core: money in integer piasters (1 EGP = 100). All financial rules live here, inside DB transactions.
// Server-side transaction functions: createOrder, completeOrderAndSettle (deliver), cancelOrder, buyDeliveryPack (+confirmPackPayment), settleMerchant.
const Database = require('better-sqlite3');
const crypto = require('crypto');

const SECTORS = {
  hyper:      { ar: 'هايبر',        commission_bp: 500,  cashback_bp: 300 },
  pharmacy:   { ar: 'صيدلية',       commission_bp: 1200, cashback_bp: 800 },
  clothes:    { ar: 'ملابس وأحذية', commission_bp: 1500, cashback_bp: 1000 },
  restaurant: { ar: 'مطاعم',        commission_bp: 1000, cashback_bp: 600 },
};
const DEFAULT_SETTINGS = { pack_price: 3000, pack_deliveries: 15, fallback_delivery_fee: 1500 };

const pct = (amount, bp) => Math.floor((amount * bp + 5000) / 10000); // round half up, in piasters

const SCHEMA = `
CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY, value INTEGER NOT NULL CHECK(value>=0));
CREATE TABLE IF NOT EXISTS customers(id INTEGER PRIMARY KEY, phone TEXT UNIQUE NOT NULL, name TEXT NOT NULL, token TEXT UNIQUE,
  remaining_deliveries INTEGER NOT NULL DEFAULT 0 CHECK(remaining_deliveries>=0), created_at TEXT);
CREATE TABLE IF NOT EXISTS merchants(id INTEGER PRIMARY KEY, name TEXT NOT NULL, sector TEXT NOT NULL CHECK(sector IN ('hyper','pharmacy','clothes','restaurant')),
  commission_bp INTEGER NOT NULL CHECK(commission_bp BETWEEN 0 AND 10000), cashback_bp INTEGER NOT NULL CHECK(cashback_bp>=0), emoji TEXT, active INTEGER NOT NULL DEFAULT 1,
  CHECK(cashback_bp<=commission_bp));
CREATE TABLE IF NOT EXISTS staff(id INTEGER PRIMARY KEY, role TEXT NOT NULL CHECK(role IN ('admin','merchant')), username TEXT UNIQUE NOT NULL, pass_hash TEXT NOT NULL,
  token TEXT UNIQUE, merchant_id INTEGER REFERENCES merchants(id), CHECK((role='merchant' AND merchant_id IS NOT NULL) OR (role='admin' AND merchant_id IS NULL)));
CREATE TABLE IF NOT EXISTS products(id INTEGER PRIMARY KEY, merchant_id INTEGER NOT NULL REFERENCES merchants(id), sku TEXT, name TEXT NOT NULL, category TEXT, subcategory TEXT,
  unit TEXT, price INTEGER NOT NULL CHECK(price>0), in_stock INTEGER NOT NULL DEFAULT 1, image_url TEXT, emoji TEXT, UNIQUE(merchant_id, sku));
CREATE TABLE IF NOT EXISTS orders(id INTEGER PRIMARY KEY, customer_id INTEGER NOT NULL REFERENCES customers(id), merchant_id INTEGER NOT NULL REFERENCES merchants(id),
  status TEXT NOT NULL CHECK(status IN ('placed','preparing','ready','delivered','cancelled')),
  gross INTEGER NOT NULL CHECK(gross>0), wallet_used INTEGER NOT NULL CHECK(wallet_used>=0 AND wallet_used<=gross), cash_due INTEGER NOT NULL CHECK(cash_due>=0),
  commission INTEGER NOT NULL, cashback INTEGER NOT NULL CHECK(cashback>=0), merchant_due INTEGER NOT NULL, commission_bp INTEGER NOT NULL, cashback_bp INTEGER NOT NULL,
  delivery_fee INTEGER NOT NULL DEFAULT 0 CHECK(delivery_fee>=0), pass_used INTEGER NOT NULL DEFAULT 0,
  address TEXT, settlement_id INTEGER, created_at TEXT NOT NULL, delivered_at TEXT, CHECK(cash_due=gross-wallet_used));
CREATE TABLE IF NOT EXISTS order_items(id INTEGER PRIMARY KEY, order_id INTEGER NOT NULL REFERENCES orders(id), product_id INTEGER, name TEXT, qty INTEGER NOT NULL CHECK(qty>0), unit_price INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS wallet_transactions(id INTEGER PRIMARY KEY, customer_id INTEGER NOT NULL REFERENCES customers(id), order_id INTEGER REFERENCES orders(id),
  type TEXT NOT NULL CHECK(type IN ('EARN','REDEEM')), amount INTEGER NOT NULL CHECK(amount>0), ts TEXT NOT NULL, memo TEXT);
CREATE TABLE IF NOT EXISTS pack_purchases(id INTEGER PRIMARY KEY, customer_id INTEGER NOT NULL REFERENCES customers(id), price INTEGER NOT NULL, deliveries INTEGER NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('pending','paid')), created_at TEXT NOT NULL, paid_at TEXT);
CREATE TABLE IF NOT EXISTS settlements(id INTEGER PRIMARY KEY, merchant_id INTEGER NOT NULL REFERENCES merchants(id), period_from TEXT, period_to TEXT, orders_count INTEGER,
  gross INTEGER, commission INTEGER, cashback_issued INTEGER, cashback_redeemed INTEGER, payout INTEGER, created_at TEXT);
CREATE TABLE IF NOT EXISTS journal(id INTEGER PRIMARY KEY, ts TEXT NOT NULL, kind TEXT NOT NULL, order_id INTEGER, memo TEXT);
CREATE TABLE IF NOT EXISTS lines(id INTEGER PRIMARY KEY, journal_id INTEGER NOT NULL REFERENCES journal(id), account TEXT NOT NULL, customer_id INTEGER, merchant_id INTEGER,
  debit INTEGER NOT NULL DEFAULT 0, credit INTEGER NOT NULL DEFAULT 0, CHECK(debit>=0 AND credit>=0));
CREATE INDEX IF NOT EXISTS ix_orders_m ON orders(merchant_id,status,delivered_at);
CREATE INDEX IF NOT EXISTS ix_lines_acc ON lines(account,customer_id,merchant_id);
`;
// Accounts: CASH(asset) WALLET_LIAB(liab, per customer) ORDER_HOLD(liab) MERCHANT_PAYABLE(liab, per merchant) COMMISSION_REVENUE(income)
//           CASHBACK_EXPENSE(expense) SUBSCRIPTION_REVENUE(income) DELIVERY_FEE_REVENUE(income)
const DEBIT_NORMAL = new Set(['CASH', 'CASHBACK_EXPENSE']);

function open(file = ':memory:') {
  const db = new Database(file);
  db.pragma('journal_mode = WAL'); db.pragma('foreign_keys = ON');
  db.exec(SCHEMA);
  const ins = db.prepare('INSERT OR IGNORE INTO settings(key,value) VALUES(?,?)');
  for (const [k, v] of Object.entries(DEFAULT_SETTINGS)) ins.run(k, v);
  return db;
}
const setting = (db, k) => db.prepare('SELECT value FROM settings WHERE key=?').get(k).value;
const setSetting = (db, k, v) => { if (!(k in DEFAULT_SETTINGS) || !Number.isInteger(v) || v < 0) throw new Error('إعداد غير صالح'); db.prepare('UPDATE settings SET value=? WHERE key=?').run(v, k); };
const now = () => new Date().toISOString();

function post(db, kind, orderId, memo, entries) {
  const d = entries.reduce((s, e) => s + (e.debit || 0), 0), c = entries.reduce((s, e) => s + (e.credit || 0), 0);
  if (d !== c) throw new Error(`unbalanced journal ${kind}: ${d} != ${c}`);
  const j = db.prepare('INSERT INTO journal(ts,kind,order_id,memo) VALUES(?,?,?,?)').run(now(), kind, orderId, memo).lastInsertRowid;
  const ins = db.prepare('INSERT INTO lines(journal_id,account,customer_id,merchant_id,debit,credit) VALUES(?,?,?,?,?,?)');
  for (const e of entries) if (e.debit || e.credit) ins.run(j, e.account, e.customer_id || null, e.merchant_id || null, e.debit || 0, e.credit || 0);
  return j;
}
function balance(db, account, { customer_id, merchant_id } = {}) {
  let q = 'SELECT COALESCE(SUM(debit),0) d, COALESCE(SUM(credit),0) c FROM lines WHERE account=?'; const a = [account];
  if (customer_id) { q += ' AND customer_id=?'; a.push(customer_id); }
  if (merchant_id) { q += ' AND merchant_id=?'; a.push(merchant_id); }
  const r = db.prepare(q).get(...a);
  return DEBIT_NORMAL.has(account) ? r.d - r.c : r.c - r.d;
}
const walletBalance = (db, customer_id) => balance(db, 'WALLET_LIAB', { customer_id });

function addCustomer(db, phone, name) {
  const ex = db.prepare('SELECT * FROM customers WHERE phone=?').get(phone);
  if (ex) return ex;
  const id = db.prepare('INSERT INTO customers(phone,name,token,created_at) VALUES(?,?,?,?)').run(phone, name, crypto.randomBytes(16).toString('hex'), now()).lastInsertRowid;
  return db.prepare('SELECT * FROM customers WHERE id=?').get(id);
}
const hashPw = (pw, salt = crypto.randomBytes(8).toString('hex')) => salt + ':' + crypto.scryptSync(pw, salt, 32).toString('hex');
const checkPw = (pw, h) => { const [salt] = h.split(':'); return crypto.timingSafeEqual(Buffer.from(hashPw(pw, salt)), Buffer.from(h)); };
function addStaff(db, { role, username, password, merchant_id = null }) {
  return db.prepare('INSERT INTO staff(role,username,pass_hash,merchant_id) VALUES(?,?,?,?)').run(role, username, hashPw(password), merchant_id).lastInsertRowid;
}
function staffLogin(db, username, password) {
  const s = db.prepare('SELECT * FROM staff WHERE username=?').get(username);
  if (!s || !checkPw(password, s.pass_hash)) throw new Error('بيانات الدخول غير صحيحة');
  const token = crypto.randomBytes(16).toString('hex');
  db.prepare('UPDATE staff SET token=? WHERE id=?').run(token, s.id);
  return { token, role: s.role, merchant_id: s.merchant_id, username: s.username };
}
function addMerchant(db, { name, sector, emoji = '🏪', commission_bp, cashback_bp }) {
  const s = SECTORS[sector]; if (!s) throw new Error('قطاع غير معروف');
  return db.prepare('INSERT INTO merchants(name,sector,commission_bp,cashback_bp,emoji) VALUES(?,?,?,?,?)').run(name, sector, commission_bp ?? s.commission_bp, cashback_bp ?? s.cashback_bp, emoji).lastInsertRowid;
}
function updateMerchant(db, id, { commission_bp, cashback_bp, active, name }) {
  const m = db.prepare('SELECT * FROM merchants WHERE id=?').get(id); if (!m) throw new Error('المتجر غير موجود');
  db.prepare('UPDATE merchants SET commission_bp=?, cashback_bp=?, active=?, name=? WHERE id=?')
    .run(commission_bp ?? m.commission_bp, cashback_bp ?? m.cashback_bp, active ?? m.active, name ?? m.name, id);
}
function addProduct(db, merchant_id, name, price, emoji = '📦', extra = {}) {
  return db.prepare('INSERT INTO products(merchant_id,sku,name,category,subcategory,unit,price,in_stock,image_url,emoji) VALUES(?,?,?,?,?,?,?,?,?,?)')
    .run(merchant_id, extra.sku ?? null, name, extra.category ?? null, extra.subcategory ?? null, extra.unit ?? null, price, extra.in_stock ?? 1, extra.image_url ?? null, emoji).lastInsertRowid;
}
// Opening wallet balance: cash already held in trust (examples/seed only). Logged as an EARN with no order.
function openingWallet(db, customer_id, amount, memo = 'opening wallet balance') {
  db.prepare("INSERT INTO wallet_transactions(customer_id,order_id,type,amount,ts,memo) VALUES(?,?,?,?,?,?)").run(customer_id, null, 'EARN', amount, now(), memo);
  return post(db, 'opening', null, memo, [{ account: 'CASH', debit: amount }, { account: 'WALLET_LIAB', customer_id, credit: amount }]);
}

function createOrder(db, customer_id, { merchant_id, items, use_wallet = false, address = '' }) {
  return db.transaction(() => {
    const m = db.prepare('SELECT * FROM merchants WHERE id=?').get(merchant_id);
    if (!m || !m.active) throw new Error('المتجر غير متاح');
    if (!items || !items.length) throw new Error('السلة فاضية');
    let gross = 0; const rows = [];
    for (const it of items) {
      const p = db.prepare('SELECT * FROM products WHERE id=? AND merchant_id=?').get(it.product_id, merchant_id);
      const qty = Math.floor(Number(it.qty));
      if (!p || !(qty > 0)) throw new Error('منتج غير صالح');
      if (!p.in_stock) throw new Error('المنتج غير متوفر: ' + p.name);
      gross += p.price * qty; rows.push({ p, qty });
    }
    const wallet_used = use_wallet ? Math.min(walletBalance(db, customer_id), gross) : 0;     // never negative: capped at available balance
    const cash_due = gross - wallet_used;
    const commission = pct(gross, m.commission_bp);                                           // on the gross invoice
    const cashback = pct(cash_due, m.cashback_bp);                                            // only on cash actually paid
    const cust = db.prepare('SELECT remaining_deliveries r FROM customers WHERE id=?').get(customer_id);
    let delivery_fee = 0, pass_used = 0;
    if (cust.r > 0) { pass_used = 1; db.prepare('UPDATE customers SET remaining_deliveries=remaining_deliveries-1 WHERE id=?').run(customer_id); }
    else delivery_fee = setting(db, 'fallback_delivery_fee');
    const id = db.prepare(`INSERT INTO orders(customer_id,merchant_id,status,gross,wallet_used,cash_due,commission,cashback,merchant_due,commission_bp,cashback_bp,delivery_fee,pass_used,address,created_at)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(customer_id, merchant_id, 'placed', gross, wallet_used, cash_due, commission, cashback, gross - commission, m.commission_bp, m.cashback_bp, delivery_fee, pass_used, address, now()).lastInsertRowid;
    for (const { p, qty } of rows) db.prepare('INSERT INTO order_items(order_id,product_id,name,qty,unit_price) VALUES(?,?,?,?,?)').run(id, p.id, p.name, qty, p.price);
    if (wallet_used) post(db, 'wallet_hold', id, `order #${id}: wallet reserved`, [
      { account: 'WALLET_LIAB', customer_id, debit: wallet_used }, { account: 'ORDER_HOLD', customer_id, credit: wallet_used }]);
    return id;
  })();
}

const STATUS_FLOW = { placed: ['preparing', 'ready'], preparing: ['ready'], ready: [] };
function setOrderStatus(db, orderId, status) { // non-financial progress: placed -> preparing -> ready
  const o = db.prepare('SELECT * FROM orders WHERE id=?').get(orderId);
  if (!o || !(STATUS_FLOW[o.status] || []).includes(status)) throw new Error('تغيير الحالة غير مسموح');
  db.prepare('UPDATE orders SET status=? WHERE id=?').run(status, orderId);
}

function completeOrderAndSettle(db, orderId) {
  return db.transaction(() => {
    const o = db.prepare('SELECT * FROM orders WHERE id=?').get(orderId);
    if (!o || !['placed', 'preparing', 'ready'].includes(o.status)) throw new Error('الأوردر لا يمكن تسليمه');
    post(db, 'order_delivered', o.id, `order #${o.id}: delivered`, [
      { account: 'CASH', debit: o.cash_due + o.delivery_fee },
      { account: 'ORDER_HOLD', customer_id: o.customer_id, debit: o.wallet_used },
      { account: 'MERCHANT_PAYABLE', merchant_id: o.merchant_id, credit: o.merchant_due },
      { account: 'COMMISSION_REVENUE', merchant_id: o.merchant_id, credit: o.commission },
      { account: 'DELIVERY_FEE_REVENUE', credit: o.delivery_fee }]);
    const ts = now();
    if (o.wallet_used) db.prepare("INSERT INTO wallet_transactions(customer_id,order_id,type,amount,ts) VALUES(?,?,?,?,?)").run(o.customer_id, o.id, 'REDEEM', o.wallet_used, ts);
    if (o.cashback) {
      post(db, 'cashback_issued', o.id, `order #${o.id}: cashback on cash paid`, [
        { account: 'CASHBACK_EXPENSE', merchant_id: o.merchant_id, debit: o.cashback }, { account: 'WALLET_LIAB', customer_id: o.customer_id, credit: o.cashback }]);
      db.prepare("INSERT INTO wallet_transactions(customer_id,order_id,type,amount,ts) VALUES(?,?,?,?,?)").run(o.customer_id, o.id, 'EARN', o.cashback, ts);
    }
    db.prepare("UPDATE orders SET status='delivered', delivered_at=? WHERE id=?").run(ts, o.id);
  })();
}

function cancelOrder(db, orderId) {
  return db.transaction(() => {
    const o = db.prepare('SELECT * FROM orders WHERE id=?').get(orderId);
    if (!o || !['placed', 'preparing', 'ready'].includes(o.status)) throw new Error('الأوردر لا يمكن إلغاؤه');
    if (o.wallet_used) post(db, 'wallet_release', o.id, `order #${o.id}: cancelled, held wallet returned`, [
      { account: 'ORDER_HOLD', customer_id: o.customer_id, debit: o.wallet_used }, { account: 'WALLET_LIAB', customer_id: o.customer_id, credit: o.wallet_used }]);
    if (o.pass_used) db.prepare('UPDATE customers SET remaining_deliveries=remaining_deliveries+1 WHERE id=?').run(o.customer_id);
    db.prepare("UPDATE orders SET status='cancelled' WHERE id=?").run(o.id);
  })();
}

// Delivery pass: created pending, becomes active only when the money is received (confirmPackPayment).
function buyDeliveryPack(db, customer_id, { confirmed = false } = {}) {
  return db.transaction(() => {
    const id = db.prepare('INSERT INTO pack_purchases(customer_id,price,deliveries,status,created_at) VALUES(?,?,?,?,?)').run(customer_id, setting(db, 'pack_price'), setting(db, 'pack_deliveries'), 'pending', now()).lastInsertRowid;
    if (confirmed) confirmPackPayment(db, id);
    return id;
  })();
}
function confirmPackPayment(db, purchaseId) {
  return db.transaction(() => {
    const p = db.prepare('SELECT * FROM pack_purchases WHERE id=?').get(purchaseId);
    if (!p || p.status !== 'pending') throw new Error('طلب الباقة غير صالح');
    post(db, 'pack_paid', null, `delivery pack #${p.id}`, [{ account: 'CASH', debit: p.price }, { account: 'SUBSCRIPTION_REVENUE', credit: p.price }]);
    db.prepare('UPDATE customers SET remaining_deliveries=remaining_deliveries+? WHERE id=?').run(p.deliveries, p.customer_id);
    db.prepare("UPDATE pack_purchases SET status='paid', paid_at=? WHERE id=?").run(now(), p.id);
  })();
}

// ---- settlement (period filter on delivered_at; only delivered orders count) ----
const inRange = (from, to) => ({ clause: ' AND (? IS NULL OR delivered_at >= ?) AND (? IS NULL OR delivered_at < ?)', args: [from || null, from || null, to || null, to || null] });
function settlementView(db, { from = null, to = null } = {}) {
  const r = inRange(from, to);
  return db.prepare('SELECT * FROM merchants ORDER BY id').all().map(m => {
    const t = db.prepare(`SELECT COUNT(*) n, COALESCE(SUM(gross),0) gross, COALESCE(SUM(commission),0) commission, COALESCE(SUM(cashback),0) cashback_issued,
      COALESCE(SUM(wallet_used),0) cashback_redeemed, COALESCE(SUM(merchant_due),0) payout FROM orders WHERE merchant_id=? AND status='delivered' AND settlement_id IS NULL${r.clause}`).get(m.id, ...r.args);
    const paid = db.prepare('SELECT COALESCE(SUM(payout),0) p FROM settlements WHERE merchant_id=?').get(m.id).p;
    return { merchant: m, ...t, net_profit: t.commission - t.cashback_issued, paid_out_to_date: paid };
  });
}
function settleMerchant(db, merchant_id, { from = null, to = null } = {}) {
  return db.transaction(() => {
    const v = settlementView(db, { from, to }).find(x => x.merchant.id === merchant_id);
    if (!v || !v.n) throw new Error('لا توجد أوردرات للتسوية');
    const sid = db.prepare('INSERT INTO settlements(merchant_id,period_from,period_to,orders_count,gross,commission,cashback_issued,cashback_redeemed,payout,created_at) VALUES(?,?,?,?,?,?,?,?,?,?)')
      .run(merchant_id, from, to, v.n, v.gross, v.commission, v.cashback_issued, v.cashback_redeemed, v.payout, now()).lastInsertRowid;
    const r = inRange(from, to);
    db.prepare(`UPDATE orders SET settlement_id=? WHERE merchant_id=? AND status='delivered' AND settlement_id IS NULL${r.clause}`).run(sid, merchant_id, ...r.args);
    post(db, 'merchant_payout', null, `payout to merchant #${merchant_id}`, [{ account: 'MERCHANT_PAYABLE', merchant_id, debit: v.payout }, { account: 'CASH', credit: v.payout }]);
    return sid;
  })();
}

// Rule 3 (his words): vault cash must cover wallet balances + retained profit. Ours is stricter: it also covers held wallet and unpaid merchant dues.
function treasury(db) {
  const cash = balance(db, 'CASH'), wallets = balance(db, 'WALLET_LIAB'), hold = balance(db, 'ORDER_HOLD'), payable = balance(db, 'MERCHANT_PAYABLE');
  const commission = balance(db, 'COMMISSION_REVENUE'), cashback = balance(db, 'CASHBACK_EXPENSE');
  const sub = balance(db, 'SUBSCRIPTION_REVENUE'), fees = balance(db, 'DELIVERY_FEE_REVENUE');
  const profit = commission - cashback;              // platform profit from merchant commissions (his "platform_net_profit")
  const retained = profit + sub + fees;              // all retained earnings incl. delivery revenue
  const dr = db.prepare('SELECT COALESCE(SUM(debit),0) d, COALESCE(SUM(credit),0) c FROM lines').get();
  const owed = wallets + hold + payable + retained;
  return { cash, wallets, hold, payable, profit, commission, cashback_issued: cashback, subscription_revenue: sub, delivery_fee_revenue: fees, retained,
    required: owed, covered: cash >= owed, spec_covered: cash >= wallets + hold + retained, // spec form: cash >= wallet liabilities (+ retained)
    surplus: cash - owed, equation_ok: cash === owed, books_balanced: dr.d === dr.c };
}
// Cross-check: wallet_transactions (+ held) must equal ledger wallet liabilities, per customer.
function walletConsistency(db) {
  return db.prepare('SELECT id FROM customers').all().every(c => {
    const t = db.prepare("SELECT COALESCE(SUM(CASE type WHEN 'EARN' THEN amount ELSE -amount END),0) b FROM wallet_transactions WHERE customer_id=?").get(c.id).b;
    return t === walletBalance(db, c.id) + balance(db, 'ORDER_HOLD', { customer_id: c.id });
  });
}

module.exports = { SECTORS, DEFAULT_SETTINGS, pct, open, setting, setSetting, post, balance, walletBalance, addCustomer, addStaff, staffLogin, addMerchant, updateMerchant, addProduct,
  openingWallet, createOrder, placeOrder: createOrder, setOrderStatus, completeOrderAndSettle, deliverOrder: completeOrderAndSettle, cancelOrder, buyDeliveryPack, confirmPackPayment,
  settlementView, settleMerchant, treasury, walletConsistency };
