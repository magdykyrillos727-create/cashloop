// Cashloop core: money in integer piasters (1 EGP = 100). All rules live here.
const Database = require('better-sqlite3');
const crypto = require('crypto');

const SECTORS = {
  hyper:      { ar: 'هايبر',          commission_bp: 500,  cashback_bp: 300 },
  pharmacy:   { ar: 'صيدلية',         commission_bp: 1200, cashback_bp: 800 },
  clothes:    { ar: 'ملابس وأحذية',   commission_bp: 1500, cashback_bp: 1000 },
  restaurant: { ar: 'مطاعم',          commission_bp: 1000, cashback_bp: 600 },
};

const pct = (amount, bp) => Math.floor((amount * bp + 5000) / 10000); // round half up

const SCHEMA = `
CREATE TABLE IF NOT EXISTS customers(id INTEGER PRIMARY KEY, phone TEXT UNIQUE, name TEXT, token TEXT UNIQUE, created_at TEXT);
CREATE TABLE IF NOT EXISTS merchants(id INTEGER PRIMARY KEY, name TEXT, sector TEXT, commission_bp INTEGER, cashback_bp INTEGER, emoji TEXT, CHECK(cashback_bp<=commission_bp));
CREATE TABLE IF NOT EXISTS products(id INTEGER PRIMARY KEY, merchant_id INTEGER, name TEXT, price INTEGER CHECK(price>0), emoji TEXT);
CREATE TABLE IF NOT EXISTS orders(id INTEGER PRIMARY KEY, customer_id INTEGER, merchant_id INTEGER, status TEXT, gross INTEGER, wallet_used INTEGER, cash_due INTEGER,
  commission INTEGER, cashback INTEGER, merchant_due INTEGER, commission_bp INTEGER, cashback_bp INTEGER, address TEXT, settlement_id INTEGER, created_at TEXT, delivered_at TEXT);
CREATE TABLE IF NOT EXISTS order_items(id INTEGER PRIMARY KEY, order_id INTEGER, product_id INTEGER, name TEXT, qty INTEGER, unit_price INTEGER);
CREATE TABLE IF NOT EXISTS settlements(id INTEGER PRIMARY KEY, merchant_id INTEGER, gross INTEGER, commission INTEGER, cashback_issued INTEGER, cashback_redeemed INTEGER, payout INTEGER, created_at TEXT);
CREATE TABLE IF NOT EXISTS journal(id INTEGER PRIMARY KEY, ts TEXT, kind TEXT, order_id INTEGER, memo TEXT);
CREATE TABLE IF NOT EXISTS lines(id INTEGER PRIMARY KEY, journal_id INTEGER, account TEXT, customer_id INTEGER, merchant_id INTEGER, debit INTEGER NOT NULL DEFAULT 0, credit INTEGER NOT NULL DEFAULT 0, CHECK(debit>=0 AND credit>=0));
`;
// Accounts: CASH(asset) WALLET_LIAB(liab, per customer) ORDER_HOLD(liab) MERCHANT_PAYABLE(liab, per merchant)
//           COMMISSION_REVENUE(income) CASHBACK_EXPENSE(expense)
const DEBIT_NORMAL = new Set(['CASH', 'CASHBACK_EXPENSE']);

function open(file = ':memory:') {
  const db = new Database(file);
  db.pragma('journal_mode = WAL');
  db.exec(SCHEMA);
  return db;
}

function post(db, kind, orderId, memo, entries) {
  const d = entries.reduce((s, e) => s + (e.debit || 0), 0);
  const c = entries.reduce((s, e) => s + (e.credit || 0), 0);
  if (d !== c) throw new Error(`unbalanced journal ${kind}: ${d} != ${c}`);
  const j = db.prepare('INSERT INTO journal(ts,kind,order_id,memo) VALUES(?,?,?,?)').run(new Date().toISOString(), kind, orderId, memo).lastInsertRowid;
  const ins = db.prepare('INSERT INTO lines(journal_id,account,customer_id,merchant_id,debit,credit) VALUES(?,?,?,?,?,?)');
  for (const e of entries) if (e.debit || e.credit) ins.run(j, e.account, e.customer_id || null, e.merchant_id || null, e.debit || 0, e.credit || 0);
  return j;
}

function balance(db, account, { customer_id, merchant_id } = {}) {
  let q = 'SELECT COALESCE(SUM(debit),0) d, COALESCE(SUM(credit),0) c FROM lines WHERE account=?';
  const a = [account];
  if (customer_id) { q += ' AND customer_id=?'; a.push(customer_id); }
  if (merchant_id) { q += ' AND merchant_id=?'; a.push(merchant_id); }
  const r = db.prepare(q).get(...a);
  return DEBIT_NORMAL.has(account) ? r.d - r.c : r.c - r.d;
}
const walletBalance = (db, customer_id) => balance(db, 'WALLET_LIAB', { customer_id });

function addCustomer(db, phone, name) {
  const ex = db.prepare('SELECT * FROM customers WHERE phone=?').get(phone);
  if (ex) return ex;
  const token = crypto.randomBytes(16).toString('hex');
  const id = db.prepare('INSERT INTO customers(phone,name,token,created_at) VALUES(?,?,?,?)').run(phone, name, token, new Date().toISOString()).lastInsertRowid;
  return db.prepare('SELECT * FROM customers WHERE id=?').get(id);
}
function addMerchant(db, { name, sector, emoji = '🏪', commission_bp, cashback_bp }) {
  const s = SECTORS[sector];
  return db.prepare('INSERT INTO merchants(name,sector,commission_bp,cashback_bp,emoji) VALUES(?,?,?,?,?)')
    .run(name, sector, commission_bp ?? s.commission_bp, cashback_bp ?? s.cashback_bp, emoji).lastInsertRowid;
}
const addProduct = (db, merchant_id, name, price, emoji = '📦') =>
  db.prepare('INSERT INTO products(merchant_id,name,price,emoji) VALUES(?,?,?,?)').run(merchant_id, name, price, emoji).lastInsertRowid;

// Opening wallet balance: cash already held in the treasury as customer trust money (used by examples/seed only).
function openingWallet(db, customer_id, amount, memo = 'opening wallet balance') {
  return post(db, 'opening', null, memo, [{ account: 'CASH', debit: amount }, { account: 'WALLET_LIAB', customer_id, credit: amount }]);
}

function placeOrder(db, customer_id, { merchant_id, items, use_wallet = false, address = '' }) {
  return db.transaction(() => {
    const m = db.prepare('SELECT * FROM merchants WHERE id=?').get(merchant_id);
    if (!m) throw new Error('المتجر غير موجود');
    if (!items || !items.length) throw new Error('السلة فاضية');
    let gross = 0; const rows = [];
    for (const it of items) {
      const p = db.prepare('SELECT * FROM products WHERE id=? AND merchant_id=?').get(it.product_id, merchant_id);
      const qty = Math.floor(Number(it.qty));
      if (!p || !(qty > 0)) throw new Error('منتج غير صالح');
      gross += p.price * qty; rows.push({ p, qty });
    }
    const wallet_used = use_wallet ? Math.min(walletBalance(db, customer_id), gross) : 0;
    const cash_due = gross - wallet_used;
    const commission = pct(gross, m.commission_bp);
    const cashback = pct(cash_due, m.cashback_bp);               // rule 2: only on cash actually paid
    const id = db.prepare(`INSERT INTO orders(customer_id,merchant_id,status,gross,wallet_used,cash_due,commission,cashback,merchant_due,commission_bp,cashback_bp,address,created_at)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(customer_id, merchant_id, 'placed', gross, wallet_used, cash_due, commission, cashback, gross - commission, m.commission_bp, m.cashback_bp, address, new Date().toISOString()).lastInsertRowid;
    for (const { p, qty } of rows) db.prepare('INSERT INTO order_items(order_id,product_id,name,qty,unit_price) VALUES(?,?,?,?,?)').run(id, p.id, p.name, qty, p.price);
    if (wallet_used) post(db, 'wallet_hold', id, `order #${id}: wallet reserved`, [
      { account: 'WALLET_LIAB', customer_id, debit: wallet_used }, { account: 'ORDER_HOLD', customer_id, credit: wallet_used }]);
    return id;
  })();
}

function deliverOrder(db, orderId) {
  return db.transaction(() => {
    const o = db.prepare('SELECT * FROM orders WHERE id=?').get(orderId);
    if (!o || o.status !== 'placed') throw new Error('الأوردر لا يمكن تسليمه');
    // Revenue recognised: cash collected + held wallet = gross; merchant is owed gross - commission.
    post(db, 'order_delivered', o.id, `order #${o.id}: delivered`, [
      { account: 'CASH', debit: o.cash_due },
      { account: 'ORDER_HOLD', customer_id: o.customer_id, debit: o.wallet_used },
      { account: 'MERCHANT_PAYABLE', merchant_id: o.merchant_id, credit: o.merchant_due },
      { account: 'COMMISSION_REVENUE', merchant_id: o.merchant_id, credit: o.commission }]);
    if (o.cashback) post(db, 'cashback_issued', o.id, `order #${o.id}: cashback on cash paid`, [
      { account: 'CASHBACK_EXPENSE', merchant_id: o.merchant_id, debit: o.cashback },
      { account: 'WALLET_LIAB', customer_id: o.customer_id, credit: o.cashback }]);
    db.prepare("UPDATE orders SET status='delivered', delivered_at=? WHERE id=?").run(new Date().toISOString(), o.id);
  })();
}

function cancelOrder(db, orderId) {
  return db.transaction(() => {
    const o = db.prepare('SELECT * FROM orders WHERE id=?').get(orderId);
    if (!o || o.status !== 'placed') throw new Error('الأوردر لا يمكن إلغاؤه');
    if (o.wallet_used) post(db, 'wallet_release', o.id, `order #${o.id}: cancelled, wallet returned`, [
      { account: 'ORDER_HOLD', customer_id: o.customer_id, debit: o.wallet_used }, { account: 'WALLET_LIAB', customer_id: o.customer_id, credit: o.wallet_used }]);
    db.prepare("UPDATE orders SET status='cancelled' WHERE id=?").run(o.id);
  })();
}

// Per-merchant view of delivered orders not yet paid out.
function settlementView(db) {
  return db.prepare('SELECT * FROM merchants ORDER BY id').all().map(m => {
    const r = db.prepare(`SELECT COUNT(*) n, COALESCE(SUM(gross),0) gross, COALESCE(SUM(commission),0) commission, COALESCE(SUM(cashback),0) cashback_issued,
      COALESCE(SUM(wallet_used),0) cashback_redeemed, COALESCE(SUM(merchant_due),0) payout FROM orders WHERE merchant_id=? AND status='delivered' AND settlement_id IS NULL`).get(m.id);
    const paid = db.prepare('SELECT COALESCE(SUM(payout),0) p FROM settlements WHERE merchant_id=?').get(m.id).p;
    return { merchant: m, ...r, net_profit: r.commission - r.cashback_issued, paid_out_to_date: paid };
  });
}
function settleMerchant(db, merchant_id) {
  return db.transaction(() => {
    const v = settlementView(db).find(x => x.merchant.id === merchant_id);
    if (!v || !v.n) throw new Error('لا توجد أوردرات للتسوية');
    const sid = db.prepare('INSERT INTO settlements(merchant_id,gross,commission,cashback_issued,cashback_redeemed,payout,created_at) VALUES(?,?,?,?,?,?,?)')
      .run(merchant_id, v.gross, v.commission, v.cashback_issued, v.cashback_redeemed, v.payout, new Date().toISOString()).lastInsertRowid;
    db.prepare("UPDATE orders SET settlement_id=? WHERE merchant_id=? AND status='delivered' AND settlement_id IS NULL").run(sid, merchant_id);
    post(db, 'merchant_payout', null, `payout to merchant #${merchant_id}`, [
      { account: 'MERCHANT_PAYABLE', merchant_id, debit: v.payout }, { account: 'CASH', credit: v.payout }]);
    return sid;
  })();
}

// Rule 3: cash must cover wallet balances + retained profit (+ held wallet + unpaid merchant dues, which are also owed).
function treasury(db) {
  const cash = balance(db, 'CASH');
  const wallets = balance(db, 'WALLET_LIAB'), hold = balance(db, 'ORDER_HOLD'), payable = balance(db, 'MERCHANT_PAYABLE');
  const profit = balance(db, 'COMMISSION_REVENUE') - balance(db, 'CASHBACK_EXPENSE');
  const dr = db.prepare('SELECT COALESCE(SUM(debit),0) d, COALESCE(SUM(credit),0) c FROM lines').get();
  return { cash, wallets, hold, payable, profit,
    // wallet money on hold is not in the treasury until delivery (it was already there), so cash counts it as owed
    required: wallets + hold + profit,
    covered: cash >= wallets + hold + payable + profit,
    surplus: cash - (wallets + hold + payable + profit),
    equation_ok: cash === wallets + hold + payable + profit, books_balanced: dr.d === dr.c };
}

module.exports = { SECTORS, pct, open, post, balance, walletBalance, addCustomer, addMerchant, addProduct, openingWallet, placeOrder, deliverOrder, cancelOrder, settlementView, settleMerchant, treasury };
