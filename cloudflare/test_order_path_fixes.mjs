// The rules fixed in this round, each as a fixture on a throwaway SQLite database built from the migrations.
// No network, no live database, no real customer data.
//
//   node cloudflare/test_order_path_fixes.mjs
import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { placeOrder } from './src/orders.js';
import { respond, orderContext } from './src/assistant.js';

const here = path.dirname(fileURLToPath(import.meta.url));
let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { if (cond) { pass++; console.log('  ok   ' + name); } else { fail++; console.log('  FAIL ' + name + (extra ? '  → ' + extra : '')); } };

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
  const env = { DB: {
    prepare: (sql) => new Stmt(db, sql),
    batch: async (stmts) => db.transaction(() => stmts.map((s) => s._raw()))().map((r) => ({ meta: { changes: r.changes } })),
    _db: db,
  }, SEARCH_CORE: '0', PHONE_REQUIRED: '0' };
  return { db, env };
}

function seed(db) {
  db.prepare("INSERT OR REPLACE INTO merchants (id,name,sector,sector_ar,cashback_bp,show_cashback,open,emoji,updated_at,pickup) VALUES (3,'صيدلية الشفاء','pharmacy','صيدلية',500,1,1,'P','2026-01-01',0)").run();
  db.prepare("INSERT OR REPLACE INTO products (id,merchant_id,name_ar,name_en,category,unit,price_cents,in_stock,rx,price_on_request) VALUES (16177,3,'كلير اير 10مجم 14قرص','Clair Air','أدوية','قرص',5000,1,0,0)").run();
  db.prepare("INSERT OR REPLACE INTO products (id,merchant_id,name_ar,name_en,category,unit,price_cents,in_stock,rx,price_on_request) VALUES (9001,3,'بنادول 500 مجم 12 قرص','Panadol','أدوية','قرص',1400,1,0,0)").run();
  db.prepare("INSERT OR REPLACE INTO users (id,phone,name) VALUES ('u1','01012345678','Kyrillos')").run();
  db.prepare("INSERT INTO addresses (user_id,line1,area,phone,is_default) VALUES ('u1','شارع الجمهورية 12','بني مزار','01012345678',1)").run();
}

const { db, env } = makeDb();
seed(db);

console.log('1. the assistant knows the address and the number it will put in the intent');
{
  const ctx = await orderContext(env, { userId: 'u1' });
  ok('the saved address is read from the account', !!(ctx.address && String(ctx.address).includes('الجمهورية')), String(ctx.address));
  ok('the number is read from the account', ctx.phone === '01012345678', String(ctx.phone));
  const ctx2 = await orderContext(env, { userId: 'u1', address: 'عنوان من الصفحة 5', phone: '01000000000' });
  ok('what the page sent wins over the saved one', ctx2.address === 'عنوان من الصفحة 5' && ctx2.phone === '01000000000', ctx2.address + ' / ' + ctx2.phone);
}

console.log('2. an intent without an address cannot become an order, one with it can');
{
  const cartId = 'c-' + Date.now();
  db.prepare("INSERT INTO carts (id,user_id,merchant_id,status) VALUES (?,?,3,'open')").run(cartId, 'u1');
  db.prepare("INSERT INTO cart_items (cart_id,product_id,qty,unit_price_cents) VALUES (?,?,1,5000)").run(cartId, 16177);
  const noAddr = await placeOrder(env, { userId: 'u1', cartId, address: null, phone: null, idemKey: 'k-noaddr', shownTotal: { subtotal: 5000, delivery: 2000, total: 7000, cashback: 250 } });
  ok('no address → refused by name', !!(noAddr.error && noAddr.rule === 'address_required'), JSON.stringify(noAddr).slice(0, 140));
  const withAddr = await placeOrder(env, { userId: 'u1', cartId, address: 'شارع الجمهورية 12 - بني مزار', phone: '01012345678', idemKey: 'k-addr', shownTotal: { subtotal: 5000, delivery: 2000, total: 7000, cashback: 250 } });
  ok('with the address → an order with a public id', !!(withAddr.order && withAddr.order.public_id), JSON.stringify(withAddr).slice(0, 160));
}

console.log('3. a search answer writes no cart');
{
  const before = db.prepare('SELECT COUNT(*) AS n FROM cart_items').get().n;
  const cartsBefore = db.prepare('SELECT COUNT(*) AS n FROM carts').get().n;
  await respond(env, 'بنادول غالي', null, { userId: 'u1' }, null);
  const after = db.prepare('SELECT COUNT(*) AS n FROM cart_items').get().n;
  const cartsAfter = db.prepare('SELECT COUNT(*) AS n FROM carts').get().n;
  ok('no cart line was written by the answer', after === before, `before ${before} after ${after}`);
  ok('no cart row was created by the answer', cartsAfter === cartsBefore, `before ${cartsBefore} after ${cartsAfter}`);
}

console.log('4. saying the same line twice does not double it');
{
  db.prepare("DELETE FROM cart_items").run();
  db.prepare("DELETE FROM carts").run();
  const cartId = 'c2-' + Date.now();
  db.prepare("INSERT INTO carts (id,user_id,merchant_id,status) VALUES (?,?,3,'open')").run(cartId, 'u1');
  db.prepare("INSERT INTO cart_items (cart_id,product_id,qty,unit_price_cents) VALUES (?,?,2,5000)").run(cartId, 16177);
  // The page sends the basket it is showing, with the quantity on the screen: that is the number he has.
  await respond(env, 'عايز كلير اير', null, { userId: 'u1' }, { merchant_id: 3, items: [{ product_id: 16177, qty: 2 }] });
  const q = db.prepare("SELECT COALESCE(SUM(qty),0) AS n FROM cart_items WHERE cart_id=? AND product_id=16177").get(cartId).n;
  ok('the line stays at 2, not 3', Number(q) === 2, 'qty ' + q);
}


console.log('5. the sentence decides: an order verb adds, a mention does not');
{
  const cartOf = () => db.prepare("SELECT COALESCE(SUM(qty),0) AS n FROM cart_items ci JOIN carts c ON c.id=ci.cart_id WHERE c.user_id='u1' AND c.status='open'").get().n;
  db.prepare("DELETE FROM cart_items").run(); db.prepare("DELETE FROM carts").run();
  const r1 = await respond(env, 'عاوز بنادول', null, { userId: 'u1' }, null);
  ok('«عاوز بنادول» lands in the basket at once', Number(cartOf()) === 1, 'qty ' + cartOf());
  ok('and the reply carries the cart', !!(r1.cart && r1.cart.items && r1.cart.items.length), JSON.stringify(r1.cart));

  db.prepare("DELETE FROM cart_items").run(); db.prepare("DELETE FROM carts").run();
  const r2 = await respond(env, 'كلير اير غالي', null, { userId: 'u1' }, null);
  ok('a passing mention writes nothing', Number(cartOf()) === 0, 'qty ' + cartOf());
  ok('and the reply offers it as proposed', !!(r2.proposed && r2.proposed.length) && !r2.cart, JSON.stringify({ proposed: (r2.proposed || []).length, cart: r2.cart }));

  db.prepare("DELETE FROM cart_items").run(); db.prepare("DELETE FROM carts").run();
  await respond(env, 'هاته ٢ بنادول', null, { userId: 'u1' }, null);
  ok('«هاته ٢ بنادول» lands with quantity 2', Number(cartOf()) === 2, 'qty ' + cartOf());

  db.prepare("DELETE FROM cart_items").run(); db.prepare("DELETE FROM carts").run();
  await respond(env, 'عاوز بنادول', null, { userId: 'u1' }, null);
  await respond(env, 'عاوز بنادول', null, { userId: 'u1' }, null);
  ok('said twice without a number stays at 1', Number(cartOf()) === 1, 'qty ' + cartOf());

  const r5 = await respond(env, 'شيل بنادول', null, { userId: 'u1' }, { merchant_id: 3, items: [{ product_id: 9001, qty: 1 }] });
  ok('«شيل بنادول» removes it at once', Number(cartOf()) === 0, 'qty ' + cartOf() + ' / ' + String(r5.answer).slice(0, 60));
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
