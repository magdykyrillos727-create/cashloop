const path = require('path');
const express = require('express');
const C = require('./core');
const { seed } = require('./seed');
const { runAll } = require('./examples');

const DB_FILE = process.env.DB_FILE || path.join(__dirname, '..', 'data', 'cashloop.db');
const ADMIN_KEY = process.env.ADMIN_KEY || 'admin123'; // set ADMIN_KEY in any real deployment
require('fs').mkdirSync(path.dirname(DB_FILE), { recursive: true });
const db = C.open(DB_FILE);
seed(db);

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, '..', 'public')));

const wrap = f => (req, res) => { try { res.json(f(req, res)); } catch (e) { res.status(400).json({ error: e.message }); } };
const auth = (req, res, next) => {
  const c = db.prepare('SELECT * FROM customers WHERE token=?').get(req.get('x-token') || '');
  if (!c) return res.status(401).json({ error: 'سجّل دخول الأول' });
  req.customer = c; next();
};
const admin = (req, res, next) => req.get('x-admin-key') === ADMIN_KEY ? next() : res.status(401).json({ error: 'مفتاح الإدارة غير صحيح' });

app.post('/api/login', wrap(req => {
  const phone = String(req.body.phone || '').replace(/\D/g, '');
  if (phone.length < 10) throw new Error('رقم الموبايل غير صحيح');
  const c = C.addCustomer(db, phone, String(req.body.name || 'عميل').slice(0, 40));
  return { token: c.token, name: c.name };
}));
app.get('/api/merchants', wrap(() => db.prepare('SELECT id,name,sector,cashback_bp,emoji FROM merchants').all().map(m => ({ ...m, sector_ar: C.SECTORS[m.sector].ar }))));
app.get('/api/merchants/:id', wrap(req => {
  const m = db.prepare('SELECT id,name,sector,cashback_bp,emoji FROM merchants WHERE id=?').get(req.params.id);
  if (!m) throw new Error('المتجر غير موجود');
  return { ...m, sector_ar: C.SECTORS[m.sector].ar, products: db.prepare('SELECT * FROM products WHERE merchant_id=?').all(m.id) };
}));
app.get('/api/me', auth, wrap(req => ({ name: req.customer.name, phone: req.customer.phone, wallet: C.walletBalance(db, req.customer.id), hold: C.balance(db, 'ORDER_HOLD', { customer_id: req.customer.id }) })));
app.get('/api/wallet', auth, wrap(req => {
  const rows = db.prepare(`SELECT j.id,j.ts,j.kind,j.order_id,j.memo,l.account,l.debit,l.credit FROM lines l JOIN journal j ON j.id=l.journal_id
    WHERE l.customer_id=? AND l.account IN ('WALLET_LIAB') ORDER BY j.id`).all(req.customer.id);
  let bal = 0; const entries = rows.map(r => { bal += r.credit - r.debit; return { ...r, balance: bal }; });
  return { balance: bal, entries: entries.reverse() };
}));
app.post('/api/orders', auth, wrap(req => {
  const id = C.placeOrder(db, req.customer.id, req.body);
  return db.prepare('SELECT * FROM orders WHERE id=?').get(id);
}));
app.get('/api/orders', auth, wrap(req => db.prepare(`SELECT o.*, m.name merchant_name, m.emoji FROM orders o JOIN merchants m ON m.id=o.merchant_id WHERE customer_id=? ORDER BY o.id DESC`).all(req.customer.id)
  .map(o => ({ ...o, items: db.prepare('SELECT name,qty,unit_price FROM order_items WHERE order_id=?').all(o.id) }))));

app.get('/api/admin/orders', admin, wrap(() => db.prepare('SELECT o.*, m.name merchant_name, c.name customer_name FROM orders o JOIN merchants m ON m.id=o.merchant_id JOIN customers c ON c.id=o.customer_id ORDER BY o.id DESC LIMIT 100').all()));
app.post('/api/admin/orders/:id/deliver', admin, wrap(req => { C.deliverOrder(db, +req.params.id); return { ok: true }; }));
app.post('/api/admin/orders/:id/cancel', admin, wrap(req => { C.cancelOrder(db, +req.params.id); return { ok: true }; }));
app.get('/api/admin/settlement', admin, wrap(() => ({ merchants: C.settlementView(db), treasury: C.treasury(db), history: db.prepare('SELECT s.*, m.name merchant_name FROM settlements s JOIN merchants m ON m.id=s.merchant_id ORDER BY s.id DESC LIMIT 20').all() })));
app.post('/api/admin/settle/:merchantId', admin, wrap(req => ({ settlement_id: C.settleMerchant(db, +req.params.merchantId) })));
app.get('/api/admin/ledger', admin, wrap(() => ({ treasury: C.treasury(db),
  journal: db.prepare('SELECT * FROM journal ORDER BY id DESC LIMIT 60').all().map(j => ({ ...j, lines: db.prepare('SELECT account,customer_id,merchant_id,debit,credit FROM lines WHERE journal_id=?').all(j.id) })) })));
app.get('/api/examples', wrap(() => runAll()));

const PORT = process.env.PORT || 3000;
if (require.main === module) app.listen(PORT, () => console.log(`Cashloop on http://localhost:${PORT}`));
module.exports = app;
