// place_order: the tool prepares, the screen confirms, the server re-prices.
//   node cloudflare/test_place_order.mjs
//
// The rules this file exists to hold, in the words they were given:
//   - it never commits on the voice alone: the tool writes a prepared intent and no order, ever;
//   - it reads back the items, the quantities and the full total including the 20 EGP delivery;
//   - the order is placed only when the confirm control is tapped, and a second tap is the same order;
//   - it stops on an empty cart, on a price that changed since it was read, and on short stock;
//   - every placement is logged with the items and the total;
//   - an expired intent has to be read back and confirmed again.
import { readdirSync, readFileSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
import worker from './src/index.js';
import { toolDispatcher } from './src/assistant.js';

const here = dirname(fileURLToPath(import.meta.url));
const FILE = '/tmp/cashloop-place-order.db';
rmSync(FILE, { force: true });
const db = new Database(FILE);
for (const f of readdirSync(join(here, 'migrations')).filter((x) => x.endsWith('.sql')).sort()) {
  db.exec(readFileSync(join(here, 'migrations', f), 'utf8'));
}

const stmt = (sql) => {
  let a = [];
  const st = {
    sql, args: a,
    bind(...x) { a = x; st.args = x; return st; },
    async first() { return db.prepare(sql).get(...a) ?? null; },
    async all() { return { results: db.prepare(sql).all(...a) }; },
    async run() { return { success: true, meta: db.prepare(sql).run(...a) }; },
  };
  return st;
};
const DB = {
  prepare: stmt,
  async batch(list) {
    const run = db.transaction((items) => items.map((it) => ({ success: true, meta: db.prepare(it.sql).run(...(it.args || [])) })));
    return run(list);
  },
};
const env = { DB };

db.prepare("INSERT INTO merchants(id,name,sector,sector_ar,cashback_bp,show_cashback,emoji) VALUES(1,'هايبر بني مزار','hyper','هايبر',300,1,'🛒')").run();
db.prepare("INSERT INTO products(id,merchant_id,sku,name_ar,price_cents,unit,in_stock) VALUES(9001,1,'S-1','أرز أبيض 1 كجم',3850,'كيس',1)").run();
db.prepare("INSERT INTO products(id,merchant_id,sku,name_ar,price_cents,unit,in_stock) VALUES(9002,1,'S-2','سكر 1 كجم',2600,'كيس',1)").run();

const rowsOf = () => db.prepare('SELECT id,name_ar,price_cents,unit,category,merchant_id,in_stock FROM products').all()
  .map((r) => ({ ...r, merchant_name: 'هايبر بني مزار', merchant_sector: 'hyper' }));

// The assistant's context, as the order path builds it: who is asking, the delivery fee, and the basket the
// screen is showing. The tool works from the basket the app has, not from a basket invented for a sentence.
const ctxFor = (lines, over = {}) => ({
  user_id: 'guest:phone-1', delivery_fee: 2000, cashback_bp: 300, wallet_cents: 0, pass: false,
  cartLines: lines, cartRows: rowsOf(), ...over,
});

const orders = () => db.prepare('SELECT COUNT(*) AS n FROM orders').get().n;
const out = [];
const check = (name, ok, extra = '') => { out.push(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ' - ' + extra : ''}`); return ok; };

const prepare = async (lines, over = {}) => {
  const d = toolDispatcher(env, rowsOf(), ctxFor(lines, over));
  return d.dispatch('place_order', {});
};

// 1. The tool prepares and never places.
let intentId = null;
{
  const r = await prepare([{ product_id: '9001', qty: 2 }, { product_id: '9002', qty: 1 }]);
  intentId = r.intent_id;
  check('the tool returns a prepared order', r.ok === true && r.needs_confirmation === true && !!intentId, JSON.stringify(r).slice(0, 120));
  check('no order is written by the tool', orders() === 0, `orders=${orders()}`);
  check('the items are read back with quantities', r.items.length === 2 && r.items[0].qty === 2, JSON.stringify(r.items?.map((i) => [i.name, i.qty])));
  // 2 x 38.50 + 26.00 = 103.00 goods, + 20.00 delivery = 123.00
  check('the total carries the 20 EGP delivery', r.goods_egp === '103.00' && r.delivery_egp === '20.00' && r.total_egp === '123.00',
    `${r.goods_egp} + ${r.delivery_egp} = ${r.total_egp}`);
  check('the tool says it is not ordered yet', /مش متسجل/.test(r.note || ''), r.note);
  check('the confirm line is on the read-back', r.confirm_line === 'راجع السلة وأكد');
}

// 2. An empty cart is refused, and no intent is written.
{
  const before = db.prepare('SELECT COUNT(*) AS n FROM order_intents').get().n;
  const r = await prepare([]);
  check('an empty cart is refused', r.ok === false && /فاضية/.test(r.error), r.error);
  check('an empty cart writes no intent', db.prepare('SELECT COUNT(*) AS n FROM order_intents').get().n === before);
}

// 3. The tap: the confirm route places the order, at the price that was read back.
const confirm = async (id, device = 'phone-1', replace = {}) => {
  const saved = db.prepare('SELECT items_json FROM order_intents WHERE id=?').get(id);
  const items = saved ? JSON.parse(saved.items_json).items : [];
  const res = await worker.fetch(new Request('https://cashloop.test/api/orders/confirm', {
    method: 'POST', headers: { 'content-type': 'application/json', 'x-device-id': device },
    // The address is required since 19 Dec (placeOrder refuses a delivery with nowhere to go), so the tap
    // carries it exactly as the app does.
    body: JSON.stringify({ intent_id: id, items, address: 'شارع الجمهورية، بني مزار', ...replace }),
  }), env);
  return { status: res.status, body: await res.json() };
};
{
  db.prepare("INSERT INTO carts(id,device_id,merchant_id,status) VALUES('extra-cart','phone-1',1,'open')").run();
  db.prepare("INSERT INTO products(id,merchant_id,sku,name_ar,price_cents,in_stock) VALUES(9003,1,'extra','Extra',9900,1)").run();
  db.prepare("INSERT INTO cart_items(cart_id,product_id,qty,unit_price_cents) VALUES('extra-cart',9003,1,9900)").run();
  const r = await confirm(intentId);
  check('the extra server cart line stays out of the frozen order', !r.body.items?.some(i => i.product_id === 9003) && db.prepare("SELECT COUNT(*) n FROM cart_items WHERE cart_id='extra-cart'").get().n === 1);
  db.prepare("DELETE FROM cart_items WHERE cart_id='extra-cart'").run();
  db.prepare("DELETE FROM carts WHERE id='extra-cart'").run();
  check('the confirm control places the order', r.status === 200 && r.body.order && !!r.body.order.public_id, JSON.stringify(r.body).slice(0, 140));
  check('the order total is the read-back total', r.body.order && r.body.order.total_cents === 12300, JSON.stringify(r.body.order && r.body.order.total_cents));
  check('the order holds the items', (r.body.items || []).length === 2, JSON.stringify((r.body.items || []).map((i) => i.qty)));
  const it = db.prepare('SELECT status, order_id FROM order_intents WHERE id=?').get(intentId);
  check('the intent is marked placed with its order', it && it.status === 'placed' && it.order_id === r.body.order.id, JSON.stringify(it));
  const log = db.prepare("SELECT text FROM assistant_console WHERE kind='order' ORDER BY id DESC LIMIT 1").get();
  check('the placement is logged with items and total', log && /items 2/.test(log.text) && /total 12300/.test(log.text), log && log.text);
}

// 4. A double tap is the same order, not a second one.
{
  const n = orders();
  const r = await confirm(intentId);
  check('a second tap answers the same order', r.status === 200 && r.body.already === true, JSON.stringify(r.body).slice(0, 100));
  check('a second tap writes no second order', orders() === n, `orders=${orders()}`);
  check('a second tap returns the actual order row with its number', r.body.order?.public_id === r.body.public_id && !!r.body.public_id && r.body.order.status === 'placed');
  const dbId = r.body.order.id;
  db.prepare('UPDATE order_intents SET order_id=NULL WHERE id=?').run(intentId);
  try {
    const orphan = await confirm(intentId);
    check('an orphaned repeat intent is refused without a success receipt', orphan.status === 409 && orphan.body.rule === 'order_unverified' && !orphan.body.ok && !orphan.body.order);
    check('an orphaned repeat writes no replacement order', orders() === n);
  } finally {
    db.prepare('UPDATE order_intents SET order_id=? WHERE id=?').run(dbId, intentId);
  }
}

// 5. The shelf moved between the read-back and the tap: nothing is written, and it says so.
{
  const r0 = await prepare([{ product_id: '9001', qty: 1 }]);
  db.prepare('UPDATE products SET price_cents=4200 WHERE id=9001').run();
  const n = orders();
  const r = await confirm(r0.intent_id);
  check('a price change stops the order', r.status === 409 && r.body.rule === 'price_changed', JSON.stringify(r.body).slice(0, 140));
  check('a price change writes no order', orders() === n, `orders=${orders()}`);
  check('a price change names the new number', (r.body.lines || [])[0] && r.body.lines[0].now === 4200, JSON.stringify(r.body.lines));
  const it = db.prepare('SELECT status FROM order_intents WHERE id=?').get(r0.intent_id);
  check('a price change expires the intent', it && it.status === 'expired', JSON.stringify(it));
  db.prepare('UPDATE products SET price_cents=3850 WHERE id=9001').run();
}

// 6. Short stock stops it too.
{
  const r0 = await prepare([{ product_id: '9002', qty: 1 }]);
  db.prepare('UPDATE products SET in_stock=0 WHERE id=9002').run();
  const n = orders();
  const r = await confirm(r0.intent_id);
  check('out of stock stops the order', r.status === 409 && r.body.rule === 'stock', JSON.stringify(r.body).slice(0, 120));
  check('out of stock writes no order', orders() === n);
  db.prepare('UPDATE products SET in_stock=1 WHERE id=9002').run();
}

// 7. Somebody else's intent cannot be confirmed.
{
  const r0 = await prepare([{ product_id: '9002', qty: 1 }]);
  const n = orders();
  const r = await confirm(r0.intent_id, 'someone-else');
  check('another device cannot confirm the order', r.status === 403, JSON.stringify(r.body).slice(0, 100));
  check('another device writes no order', orders() === n);
}

// 8. An expired intent has to be read back again.
{
  const r0 = await prepare([{ product_id: '9002', qty: 1 }]);
  db.prepare("UPDATE order_intents SET expires_at=datetime('now','-1 minute') WHERE id=?").run(r0.intent_id);
  const n = orders();
  const r = await confirm(r0.intent_id);
  check('an expired intent is refused', r.status === 410 && r.body.rule === 'expired', JSON.stringify(r.body).slice(0, 100));
  check('an expired intent writes no order', orders() === n);
}

// 9. An intent id nobody issued is not an order.
{
  const n = orders();
  const r = await confirm('oi-doesnotexist123456');
  check('an unknown intent is refused', r.status === 404, JSON.stringify(r.body).slice(0, 80));
  check('an unknown intent writes no order', orders() === n);
}

// 10. The tool refuses to prepare from a basket whose quantity was never said.
{
  const d = toolDispatcher(env, rowsOf(), ctxFor([{ product_id: '9001', qty: 1 }], { text: 'أرز' }));
  const r = await d.dispatch('place_order', {});
  check('a line whose quantity was not said stops the order', r.ok === false && r.needs_review === true, JSON.stringify(r).slice(0, 140));
}

// 11. The read-back the screen shows carries the exact pack, the quantity and the seller.
{
  const r = await prepare([{ product_id: '9001', qty: 3 }]);
  const i = (r.items || [])[0] || {};
  check('the read-back names the seller', i.merchant === 'هايبر بني مزار', JSON.stringify(i.merchant));
  check('the read-back carries the exact pack', !!i.pack || !!i.unit, JSON.stringify(i.pack || i.unit));
  check('the read-back carries the quantity', i.qty === 3, JSON.stringify(i.qty));
  check('the read-back carries the total', r.total_egp === '135.50', JSON.stringify(r.total_egp));
}

// 12. Editing the basket kills the token: an order the screen is no longer showing cannot be placed.
{
  const r0 = await prepare([{ product_id: '9001', qty: 1 }]);
  const add = await worker.fetch(new Request('https://cashloop.test/api/cart/items', {
    method: 'POST', headers: { 'content-type': 'application/json', 'x-device-id': 'phone-1' },
    body: JSON.stringify({ merchant_id: 1, product_id: 9002, qty: 1 }),
  }), env);
  check('the basket edit itself works', add.status === 200, String(add.status));
  const n = orders();
  const r = await confirm(r0.intent_id);
  check('editing the basket invalidates the token', r.status === 409 && !r.body.order, JSON.stringify(r.body).slice(0, 120));
  check('a stale token places nothing', orders() === n, `orders=${orders()}`);
  db.prepare('DELETE FROM cart_items').run();
}

// A browser-only cart edit, changed payment, or changed delivery cannot reuse an old total.
for (const [body, expected] of [[{ items: [{ product_id: 9002, qty: 2 }] }, 'cart_changed'], [{ payment: 'wallet' }, 'price_changed']]) {
  const r0 = await prepare([{ product_id: '9002', qty: 1 }]);
  const n = orders();
  const r = await confirm(r0.intent_id, 'phone-1', body);
  check('edited browser cart/payment refuses and expires', r.status === 409 && r.body.rule === expected && orders() === n && db.prepare('SELECT status FROM order_intents WHERE id=?').get(r0.intent_id).status === 'expired');
}
{
  const r0 = await prepare([{ product_id: '9002', qty: 1 }], { delivery_fee: 2100 });
  const n = orders();
  const r = await confirm(r0.intent_id);
  check('changed delivery fee cannot charge a different frozen total', r.status === 409 && r.body.rule === 'price_changed' && orders() === n);
}
{
  db.prepare("INSERT INTO product_variants(id,product_id,size,price_cents,stock) VALUES(7001,9001,'pack',4100,10)").run();
  const row = { ...rowsOf().find(r => r.id === 9001), variant_id: 7001, price_cents: 4100, size: 'pack' };
  const r0 = await prepare([{ product_id: '9001', variant_id: 7001, qty: 2 }], { cartRows: [row] });
  const frozen = JSON.parse(db.prepare('SELECT items_json FROM order_intents WHERE id=?').get(r0.intent_id).items_json);
  check('readback freezes the selected variant, its amount and cash payment', frozen.payment === 'cash' && frozen.items[0].variant_id === 7001 && frozen.items[0].unit_price_cents === 4100 && frozen.items[0].qty === 2 && r0.total_egp === '102.00');
  const n = orders();
  const r = await confirm(r0.intent_id);
  const item = r.body.order && db.prepare('SELECT variant_id, unit_price_cents, qty FROM order_items WHERE order_id=?').get(r.body.order.id);
  check('the exact variant survives placement', r.status === 200 && item?.variant_id === 7001 && item.unit_price_cents === 4100 && item.qty === 2 && orders() === n+1);
}

// A race after pricing but before the write cannot create an order with stale numbers.
{
  const r0 = await prepare([{ product_id: '9002', qty: 1 }]);
  const n = orders(), baseBatch = DB.batch;
  DB.batch = async (list) => {
    db.prepare('UPDATE products SET price_cents=9999 WHERE id=9002').run();
    return baseBatch(list);
  };
  try {
    const r = await confirm(r0.intent_id);
    check('a late price change stops the atomic write', r.status === 409 && orders() === n && !r.body.order);
  } finally {
    DB.batch = baseBatch;
    db.prepare('UPDATE products SET price_cents=2600 WHERE id=9002').run();
  }
}

// 13. Closing the screen kills the token too.
{
  const r0 = await prepare([{ product_id: '9002', qty: 1 }]);
  const res = await worker.fetch(new Request('https://cashloop.test/api/orders/intent/cancel', {
    method: 'POST', headers: { 'content-type': 'application/json', 'x-device-id': 'phone-1' },
    body: JSON.stringify({ intent_id: r0.intent_id }),
  }), env);
  const body = await res.json();
  check('closing the screen cancels the token', res.status === 200 && body.cancelled === true, JSON.stringify(body));
  const n = orders();
  const r = await confirm(r0.intent_id);
  check('a cancelled token places nothing', r.status === 409 && orders() === n, JSON.stringify(r.body).slice(0, 120));
}

// 14. No spoken phrase can confirm an order: the words go to the assistant, and the order table does not move.
{
  const n = orders();
  for (const q of ['أكد', 'أكد الطلب', 'أيوه اطلبه', 'confirm']) {
    await worker.fetch(new Request('https://cashloop.test/api/assistant', {
      method: 'POST', headers: { 'content-type': 'application/json', 'x-device-id': 'phone-1' },
      body: JSON.stringify({ q }),
    }), env);
  }
  check('no spoken phrase places an order', orders() === n, `orders=${orders()}`);
}

console.log(out.join('\n'));
const fails = out.filter((l) => l.startsWith('FAIL')).length;
console.log(`\n${out.length - fails}/${out.length} checks passed`);
process.exit(fails ? 1 : 0);
