// سلة مختلطة: صيدلية + هايبر = طلب واحد، توصيل واحد، دفع واحد (قاعدة كيرلس من ٤ ديسمبر).
// أوفلاين بالكامل: SQLite مؤقتة من migrations، من غير شبكة ومن غير أي بيانات إنتاج.
import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { placeOrder } from './src/orders.js';

const here = path.dirname(fileURLToPath(import.meta.url));
let pass = 0, fail = 0;
const ok = (n, c, x = '') => { if (c) { pass++; console.log('  ok   ' + n); } else { fail++; console.log('  FAIL ' + n + (x ? '  -> ' + x : '')); } };

class Stmt {
  constructor(db, sql, args = []) { this.db = db; this.sql = sql; this.args = args; }
  bind(...a) { return new Stmt(this.db, this.sql, a.map((v) => (v === undefined ? null : v))); }
  async first() { const r = this.db.prepare(this.sql).get(...this.args); return r === undefined ? null : r; }
  async all() { return { results: this.db.prepare(this.sql).all(...this.args) }; }
  async run() { const r = this.db.prepare(this.sql).run(...this.args); return { meta: { changes: r.changes, last_row_id: r.lastInsertRowid } }; }
  _raw() { return this.db.prepare(this.sql).run(...this.args); }
}
function makeDb() {
  const db = new Database(':memory:');
  for (const f of fs.readdirSync(path.join(here, 'migrations')).sort()) {
    if (!f.endsWith('.sql')) continue;
    try { db.exec(fs.readFileSync(path.join(here, 'migrations', f), 'utf8')); } catch (e) {}
  }
  const env = { DB: { prepare: (s) => new Stmt(db, s),
    batch: async (st) => db.transaction(() => st.map((x) => x._raw()))().map((r) => ({ meta: { changes: r.changes } })),
    _db: db }, SEARCH_CORE: '0', PHONE_REQUIRED: '0' };
  return { db, env };
}

const { db, env } = makeDb();
db.prepare("INSERT OR REPLACE INTO settings (key,value) VALUES ('delivery_fee_cents','2000')").run();
db.prepare("INSERT OR REPLACE INTO merchants (id,name,sector,sector_ar,cashback_bp,show_cashback,open,emoji,updated_at,pickup) VALUES (3,'صيدلية الشفاء','pharmacy','صيدلية',500,1,1,'P','2026-01-01',0)").run();
db.prepare("INSERT OR REPLACE INTO merchants (id,name,sector,sector_ar,cashback_bp,show_cashback,open,emoji,updated_at,pickup) VALUES (1,'هايبر بني مزار','hyper','هايبر',300,1,1,'H','2026-01-01',0)").run();
const P = (id, mid, name, cents) => db.prepare("INSERT OR REPLACE INTO products (id,merchant_id,name_ar,name_en,category,unit,price_cents,in_stock,rx,price_on_request) VALUES (?,?,?,?,?,?,?,1,0,0)").run(id, mid, name, name, 'عام', 'قطعة', cents);
P(2017, 3, 'بنادول اكسترا اوبتيزورب 24 قرص', 2900);
P(901684, 1, 'ميرندا برتقال - 1.5 لتر', 3995);
P(909130, 1, 'جهينه لبن رايب - 1 لتر', 5500);
P(915196, 1, 'شيبسي ملح - 74 جم', 1500);
db.prepare("INSERT OR REPLACE INTO users (id,phone,name) VALUES ('u1','01012345678','Kyrillos')").run();
db.prepare("INSERT INTO addresses (user_id,line1,area,phone,is_default) VALUES ('u1','شارع الجمهورية 12','بني مزار','01012345678',1)").run();

function cartWith(items) {
  const id = 'c-' + Math.random().toString(36).slice(2);
  db.prepare("INSERT INTO carts (id,user_id,merchant_id,status) VALUES (?,?,?, 'open')").run(id, 'u1', items[0][1]);
  for (const [pid, mid, qty, cents] of items) db.prepare("INSERT INTO cart_items (cart_id,product_id,qty,unit_price_cents) VALUES (?,?,?,?)").run(id, pid, qty, cents);
  return id;
}

console.log('1) mixed basket: 3 pharmacy + 1 hyper, no merchant_id');
{
  const cartId = cartWith([[2017,3,1,2900],[901684,1,1,3995],[909130,1,1,5500],[915196,1,1,1500]]);
  const r = await placeOrder(env, { userId: 'u1', cartId, address: 'شارع الجمهورية 12 - بني مزار', phone: '01012345678', idemKey: 'k-mixed-' + cartId });
  const o = r.order || {};
  const rows = o.id ? db.prepare('SELECT COUNT(*) AS n FROM order_items WHERE order_id = ?').get(o.id).n : 0;
  const mids = o.id ? db.prepare('SELECT DISTINCT merchant_id FROM order_items WHERE order_id = ?').all(o.id).map((x) => x.merchant_id) : [];
  console.log('   order', o.public_id, '| lines', rows, '| merchants', mids.join('+'), '| subtotal', o.subtotal_cents, '| delivery', o.delivery_fee_cents, '| total', o.total_cents, '| cashback', o.cashback_cents);
  ok('order created', !!o.public_id, JSON.stringify(r).slice(0, 180));
  ok('4 lines', rows === 4, String(rows));
  ok('2 merchants', mids.length === 2, mids.join(','));
  ok('subtotal 13895', o.subtotal_cents === 13895, String(o.subtotal_cents));
  ok('delivery charged once = 2000', o.delivery_fee_cents === 2000, String(o.delivery_fee_cents));
  ok('total 15895', o.total_cents === 15895, String(o.total_cents));
  ok('cashback on the whole basket', Number(o.cashback_cents) > 0, String(o.cashback_cents));
}

console.log('2) single-merchant basket (the old case)');
{
  const cartId = cartWith([[2017,3,2,2900]]);
  const r = await placeOrder(env, { userId: 'u1', cartId, address: 'شارع الجمهورية 12 - بني مزار', phone: '01012345678', idemKey: 'k-single-' + cartId });
  const o = r.order || {};
  const rows = o.id ? db.prepare('SELECT COUNT(*) AS n FROM order_items WHERE order_id = ?').get(o.id).n : 0;
  console.log('   order', o.public_id, '| lines', rows, '| subtotal', o.subtotal_cents, '| delivery', o.delivery_fee_cents, '| total', o.total_cents);
  ok('one line', rows === 1, String(rows));
  ok('subtotal 5800', o.subtotal_cents === 5800, String(o.subtotal_cents));
  ok('delivery 2000', o.delivery_fee_cents === 2000, String(o.delivery_fee_cents));
}

console.log('3) a mixed basket that still sends a merchant_id is refused, not split');
{
  const cartId = cartWith([[2017,3,1,2900],[901684,1,1,3995],[909130,1,1,5500],[915196,1,1,1500]]);
  const r = await placeOrder(env, { userId: 'u1', cartId, merchantId: 3, address: 'شارع الجمهورية 12 - بني مزار', phone: '01012345678', idemKey: 'k-split-' + cartId });
  console.log('   ->', JSON.stringify(r).slice(0, 140));
  ok('refused with a clear rule', !!r.error && r.rule === 'multi_merchant', JSON.stringify(r).slice(0, 140));
  ok('no order was written', !r.order, 'order present');
  const rows = db.prepare("SELECT COUNT(*) AS n FROM orders WHERE idem_key = ?").get('k-split-' + cartId).n;
  ok('no order row for that attempt', rows === 0, String(rows));
}

console.log(`\n${pass} passed · ${fail} failed`);
process.exit(fail ? 1 : 0);
