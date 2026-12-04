const path = require('path');
const express = require('express');
const C = require('./core');
const R = require('./reports');
const I = require('./importer');
const { seed } = require('./seed');
const { runAll } = require('./examples');

const DB_FILE = process.env.DB_FILE || path.join(__dirname, '..', 'data', 'cashloop.db');
require('fs').mkdirSync(path.dirname(DB_FILE), { recursive: true });
const db = C.open(DB_FILE);
seed(db);

const app = express();
app.use(express.json({ limit: '6mb' }));
app.use(express.static(path.join(__dirname, '..', 'public')));

const wrap = f => (req, res) => { try { const r = f(req, res); if (r !== undefined) res.json(r); } catch (e) { res.status(e.status || 400).json({ error: e.message }); } };
const fail = (m, status) => Object.assign(new Error(m), { status });
const auth = (req, res, next) => {
  const c = db.prepare('SELECT * FROM customers WHERE token=?').get(req.get('x-token') || '');
  if (!c) return res.status(401).json({ error: 'سجّل دخول الأول' });
  req.customer = c; next();
};
const staff = roles => (req, res, next) => {
  const s = db.prepare('SELECT * FROM staff WHERE token=?').get(req.get('x-staff-token') || '');
  if (!s || !roles.includes(s.role)) return res.status(401).json({ error: 'غير مصرح' });
  req.staff = s; next();
};
// a merchant user can only touch their own merchant; admin picks :mid
const scopeMerchant = (req) => { const mid = req.staff.role === 'merchant' ? req.staff.merchant_id : +req.params.mid; if (!mid) throw fail('المتجر مطلوب', 400); return mid; };
const ownsOrder = (req, o) => { if (!o) throw fail('الأوردر غير موجود', 404); if (req.staff.role === 'merchant' && o.merchant_id !== req.staff.merchant_id) throw fail('غير مصرح', 403); };

// Arabic-aware search: strip diacritics/tatweel, unify alef/ya/ta-marbuta/digits
const norm = s => String(s || '').toLowerCase().replace(/[\u064B-\u065F\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
  .replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/\s+/g, ' ').trim();
const matches = (p, q) => { const n = norm([p.name, p.category, p.subcategory, p.sku].join(' ')); return norm(q).split(' ').every(t => n.includes(t)); };

// ---------- public / customer ----------
app.post('/api/login', wrap(req => {
  const phone = String(req.body.phone || '').replace(/\D/g, '');
  if (phone.length < 10) throw new Error('رقم الموبايل غير صحيح');
  const c = C.addCustomer(db, phone, String(req.body.name || 'عميل').slice(0, 40));
  return { token: c.token, name: c.name };
}));
app.get('/api/settings', wrap(() => ({ pack_price: C.setting(db, 'pack_price'), pack_deliveries: C.setting(db, 'pack_deliveries'), fallback_delivery_fee: C.setting(db, 'fallback_delivery_fee') })));
app.get('/api/merchants', wrap(() => db.prepare('SELECT id,name,sector,cashback_bp,emoji FROM merchants WHERE active=1').all().map(m => ({ ...m, sector_ar: C.SECTORS[m.sector].ar }))));
app.get('/api/merchants/:id', wrap(req => {
  const m = db.prepare('SELECT id,name,sector,cashback_bp,emoji FROM merchants WHERE id=? AND active=1').get(req.params.id);
  if (!m) throw fail('المتجر غير موجود', 404);
  let products = db.prepare('SELECT * FROM products WHERE merchant_id=? ORDER BY category, id').all(m.id);
  const categories = [...new Set(products.map(p => p.category).filter(Boolean))];
  if (req.query.category) products = products.filter(p => p.category === req.query.category);
  if (req.query.q) products = products.filter(p => matches(p, req.query.q));
  return { ...m, sector_ar: C.SECTORS[m.sector].ar, categories, products };
}));
app.get('/api/search', wrap(req => {
  const q = req.query.q || ''; if (!norm(q)) return [];
  return db.prepare('SELECT p.*, m.name merchant_name, m.cashback_bp FROM products p JOIN merchants m ON m.id=p.merchant_id WHERE m.active=1').all().filter(p => matches(p, q)).slice(0, 40);
}));
app.get('/api/me', auth, wrap(req => ({ name: req.customer.name, phone: req.customer.phone, wallet: C.walletBalance(db, req.customer.id),
  hold: C.balance(db, 'ORDER_HOLD', { customer_id: req.customer.id }), remaining_deliveries: db.prepare('SELECT remaining_deliveries r FROM customers WHERE id=?').get(req.customer.id).r })));
app.get('/api/wallet', auth, wrap(req => {
  const rows = db.prepare(`SELECT id,order_id,type,amount,ts,memo FROM wallet_transactions WHERE customer_id=? ORDER BY id`).all(req.customer.id);
  let bal = 0; const entries = rows.map(r => { bal += r.type === 'EARN' ? r.amount : -r.amount; return { ...r, balance_after: bal }; }).reverse();
  return { available: C.walletBalance(db, req.customer.id), held: C.balance(db, 'ORDER_HOLD', { customer_id: req.customer.id }), entries };
}));
// Cart preview, same maths as createOrder (read-only)
app.post('/api/quote', auth, wrap(req => {
  const { merchant_id, items = [], use_wallet = false } = req.body;
  const m = db.prepare('SELECT * FROM merchants WHERE id=?').get(merchant_id); if (!m) throw new Error('المتجر غير موجود');
  let gross = 0; for (const it of items) { const p = db.prepare('SELECT * FROM products WHERE id=? AND merchant_id=?').get(it.product_id, merchant_id); if (p) gross += p.price * Math.max(0, Math.floor(+it.qty || 0)); }
  const bal = C.walletBalance(db, req.customer.id), wallet_used = use_wallet ? Math.min(bal, gross) : 0, cash = gross - wallet_used;
  const rem = db.prepare('SELECT remaining_deliveries r FROM customers WHERE id=?').get(req.customer.id).r;
  const fee = rem > 0 ? 0 : C.setting(db, 'fallback_delivery_fee');
  return { subtotal: gross, wallet_used, wallet_balance: bal, delivery_fee: fee, pass_active: rem > 0, remaining_deliveries: rem, cash_to_pay: cash + fee, new_cashback: C.pct(cash, m.cashback_bp), cashback_bp: m.cashback_bp };
}));
app.post('/api/orders', auth, wrap(req => db.prepare('SELECT * FROM orders WHERE id=?').get(C.createOrder(db, req.customer.id, req.body))));
app.get('/api/orders', auth, wrap(req => db.prepare('SELECT o.*, m.name merchant_name, m.emoji FROM orders o JOIN merchants m ON m.id=o.merchant_id WHERE customer_id=? ORDER BY o.id DESC').all(req.customer.id)
  .map(o => ({ ...o, items: db.prepare('SELECT name,qty,unit_price FROM order_items WHERE order_id=?').all(o.id) }))));
app.post('/api/orders/:id/cancel', auth, wrap(req => {
  const o = db.prepare('SELECT * FROM orders WHERE id=? AND customer_id=?').get(req.params.id, req.customer.id);
  if (!o || o.status !== 'placed') throw new Error('لا يمكن إلغاء الأوردر بعد بدء التجهيز');
  C.cancelOrder(db, o.id); return { ok: true };
}));
app.post('/api/pack', auth, wrap(req => ({ purchase_id: C.buyDeliveryPack(db, req.customer.id), note: 'هتتفعل الباقة أول ما الدفع يتأكد' })));
app.get('/api/pack', auth, wrap(req => db.prepare('SELECT * FROM pack_purchases WHERE customer_id=? ORDER BY id DESC').all(req.customer.id)));

// ---------- staff (merchant + admin) ----------
app.post('/api/staff/login', wrap(req => C.staffLogin(db, String(req.body.username || ''), String(req.body.password || ''))));
const both = staff(['merchant', 'admin']), adminOnly = staff(['admin']);

app.get('/api/staff/orders', both, wrap(req => {
  const where = req.staff.role === 'merchant' ? 'WHERE o.merchant_id=?' : 'WHERE (? IS NULL OR 1)'; const arg = req.staff.role === 'merchant' ? req.staff.merchant_id : null;
  return db.prepare(`SELECT o.*, m.name merchant_name, c.name customer_name, c.phone customer_phone FROM orders o JOIN merchants m ON m.id=o.merchant_id JOIN customers c ON c.id=o.customer_id ${where} ORDER BY o.id DESC LIMIT 150`).all(...(arg ? [arg] : [null]))
    .map(o => ({ ...o, items: db.prepare('SELECT name,qty,unit_price FROM order_items WHERE order_id=?').all(o.id) }));
}));
app.post('/api/staff/orders/:id/status', both, wrap(req => {
  const o = db.prepare('SELECT * FROM orders WHERE id=?').get(req.params.id); ownsOrder(req, o);
  const s = req.body.status;
  if (s === 'cancelled') { if (req.staff.role === 'merchant' && o.status !== 'placed') throw new Error('التاجر يرفض الأوردر الجديد فقط'); C.cancelOrder(db, o.id); }
  else if (s === 'delivered') { if (req.staff.role !== 'admin') throw new Error('التسليم وتحصيل الكاش بتأكيد الإدارة/المندوب'); C.completeOrderAndSettle(db, o.id); }
  else C.setOrderStatus(db, o.id, s);
  return { ok: true };
}));
app.get('/api/staff/me', both, wrap(req => ({ role: req.staff.role, username: req.staff.username, merchant: req.staff.merchant_id ? db.prepare('SELECT id,name,sector,commission_bp,cashback_bp FROM merchants WHERE id=?').get(req.staff.merchant_id) : null })));

// statements (JSON or ?format=csv), default period = current week
app.get('/api/staff/statement{/:mid}', both, wrap((req, res) => {
  const st = R.merchantStatement(db, scopeMerchant(req), req.query);
  if (req.query.format === 'csv') { res.type('text/csv; charset=utf-8').set('Content-Disposition', `attachment; filename="statement-${st.merchant.id}.csv"`).send(R.statementCsv(st)); return; }
  return st;
}));
// products (merchant: own; admin: any)
app.get('/api/staff/products{/:mid}', both, wrap(req => db.prepare('SELECT * FROM products WHERE merchant_id=? ORDER BY id').all(scopeMerchant(req))));
app.post('/api/staff/products{/:mid}', both, wrap(req => {
  const mid = scopeMerchant(req), b = req.body, price = Math.round(parseFloat(b.price) * 100);
  if (!b.name || !(price > 0)) throw new Error('الاسم والسعر مطلوبين');
  return { id: C.addProduct(db, mid, b.name, price, '📦', { sku: b.sku || null, category: b.category, subcategory: b.subcategory, unit: b.unit, image_url: b.image_url, in_stock: b.in_stock === 0 ? 0 : 1 }) };
}));
app.post('/api/staff/product/:id/stock', both, wrap(req => {
  const p = db.prepare('SELECT * FROM products WHERE id=?').get(req.params.id);
  if (!p || (req.staff.role === 'merchant' && p.merchant_id !== req.staff.merchant_id)) throw fail('غير مصرح', 403);
  db.prepare('UPDATE products SET in_stock=? WHERE id=?').run(req.body.in_stock ? 1 : 0, p.id); return { ok: true };
}));
app.get('/api/staff/import-template', both, (req, res) => res.type('text/csv; charset=utf-8').set('Content-Disposition', 'attachment; filename="products-template.csv"').send(I.TEMPLATE_CSV));
// import: JSON {filename, data_base64, dry_run}
app.post('/api/staff/import{/:mid}', both, wrap(req => {
  const buf = Buffer.from(String(req.body.data_base64 || ''), 'base64'); if (!buf.length) throw new Error('الملف فاضي');
  return I.importProducts(db, scopeMerchant(req), buf, req.body.filename || '', { dryRun: !!req.body.dry_run });
}));

// ---------- admin ----------
app.get('/api/admin/merchants', adminOnly, wrap(() => db.prepare('SELECT * FROM merchants ORDER BY id').all()));
app.post('/api/admin/merchants', adminOnly, wrap(req => ({ id: C.addMerchant(db, { name: req.body.name, sector: req.body.sector, emoji: req.body.emoji || '🏪' }) })));
app.post('/api/admin/merchants/:id', adminOnly, wrap(req => { const b = req.body; C.updateMerchant(db, +req.params.id, { name: b.name, active: b.active, commission_bp: b.commission_bp, cashback_bp: b.cashback_bp }); return { ok: true }; }));
app.post('/api/admin/settings', adminOnly, wrap(req => { for (const [k, v] of Object.entries(req.body)) C.setSetting(db, k, Math.round(+v)); return { ok: true }; }));
app.get('/api/admin/packs', adminOnly, wrap(() => db.prepare("SELECT p.*, c.name customer_name, c.phone FROM pack_purchases p JOIN customers c ON c.id=p.customer_id ORDER BY (status='pending') DESC, p.id DESC LIMIT 100").all()));
app.post('/api/admin/packs/:id/confirm', adminOnly, wrap(req => { C.confirmPackPayment(db, +req.params.id); return { ok: true }; }));
app.get('/api/admin/settlement', adminOnly, wrap(req => ({ merchants: C.settlementView(db, req.query), treasury: C.treasury(db),
  history: db.prepare('SELECT s.*, m.name merchant_name FROM settlements s JOIN merchants m ON m.id=s.merchant_id ORDER BY s.id DESC LIMIT 30').all() })));
app.post('/api/admin/settle/:merchantId', adminOnly, wrap(req => ({ settlement_id: C.settleMerchant(db, +req.params.merchantId, req.body || {}) })));
app.get('/api/admin/treasury-report', adminOnly, wrap((req, res) => {
  const r = R.treasuryReport(db, req.query);
  if (req.query.format === 'csv') { res.type('text/csv; charset=utf-8').set('Content-Disposition', 'attachment; filename="treasury.csv"').send(R.treasuryCsv(r)); return; }
  return r;
}));
app.get('/api/admin/ledger', adminOnly, wrap(() => ({ treasury: C.treasury(db),
  journal: db.prepare('SELECT * FROM journal ORDER BY id DESC LIMIT 60').all().map(j => ({ ...j, lines: db.prepare('SELECT account,customer_id,merchant_id,debit,credit FROM lines WHERE journal_id=?').all(j.id) })) })));
app.get('/api/examples', wrap(() => runAll()));

const PORT = process.env.PORT || 3000;
if (require.main === module) app.listen(PORT, () => console.log(`Cashloop on http://localhost:${PORT}`));
module.exports = app;
