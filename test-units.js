// Strip and box: a medicine can be sold by the strip, by the box, or both, each with its OWN price and its own count.
// What he decided: the customer's words pick the unit; if only one unit is priced the assistant offers that one and says
// the other is not available as a separate unit; one price is never derived from another. The unit travels with the cart
// line, the order line and the receipt.
const assert = require('assert');
const C = require('./src/core');
const { seed } = require('./src/seed');
const { ensureMedicines } = require('./src/test-medicines');
const A = require('./src/voice');

const db = C.open(); seed(db); ensureMedicines(db);
const ph = db.prepare("SELECT * FROM merchants WHERE sector='pharmacy' ORDER BY id LIMIT 1").get();
let k = 0;
const make = (name, units) => {
  const pid = db.prepare("INSERT INTO products(sku,name,name_ar,unit,price,active,rx,controlled,category,description) VALUES(?,?,?,?,?,1,0,0,'دواء','')")
    .run('UNIT-' + (++k), name, name, 'أقراص', units[0].price).lastInsertRowid;
  db.prepare('INSERT INTO store_products(merchant_id,product_id,price,in_stock) VALUES(?,?,?,1)').run(ph.id, pid, units[0].price);
  C.setUnits(db, pid, units);
  return pid;
};
const say = async (text, cid, cart) => A.handle(db, { customer_id: cid, text, cart: cart || { merchant_id: null, items: [] } });
const cust = () => C.addCustomer(db, '0176' + String(Math.floor(Math.random() * 1e7)).padStart(7, '0'), 'عميل').id;
const items = r => (r.cart || {}).items || [];
const vOf = it => db.prepare('SELECT * FROM product_variants WHERE id=?').get(it.variant_id);

(async () => {
  // both units priced: strip of 5 at 15, box at 42
  const both = make('سيزرون', [{ kind: 'strip', per_count: 5, price: 1500 }, { kind: 'box', per_count: 20, price: 4200 }]);
  let r = await say('عايز شريط سيزرون', cust());
  assert.strictEqual(items(r).length, 1, `strip requested must add the strip, said: ${r.spoken}`);
  assert.strictEqual(vOf(items(r)[0]).kind, 'strip');
  assert.strictEqual(vOf(items(r)[0]).price, 1500, 'the strip is charged its own price');
  assert(String(r.spoken).includes('شريط 5'), 'the strip count is shown');
  r = await say('عايز علبة سيزرون', cust());
  assert.strictEqual(items(r).length, 1, `box requested must add the box, said: ${r.spoken}`);
  assert.strictEqual(vOf(items(r)[0]).kind, 'box');
  assert.strictEqual(vOf(items(r)[0]).price, 4200, 'the box is charged its own price, not a multiple of the strip');
  // no unit said while two are priced: ask, add nothing
  r = await say('عايز سيزرون', cust());
  assert.strictEqual(items(r).length, 0, 'two units priced and none named: it must ask');
  assert(/1500|15/.test(String(r.spoken)) || /جنيه/.test(String(r.spoken)), 'the question shows the prices');

  // strips of 3 and of 5 (the real case): the count decides
  const strips = make('ميجازيد', [{ kind: 'strip', per_count: 3, price: 1000 }, { kind: 'strip', per_count: 5, price: 1600 }]);
  const cid = cust();
  r = await say('عايز شريط ميجازيد', cid);
  assert.strictEqual(items(r).length, 0, 'a strip of 3 or 5: it must ask which');
  assert(String(r.spoken).includes('3') && String(r.spoken).includes('5'), 'both counts are shown');
  r = await say('شريط 5', cid, r.cart);
  assert.strictEqual(items(r).length, 1, `picking the strip of 5 adds it, said: ${r.spoken}`);
  assert.strictEqual(vOf(items(r)[0]).per_count, 5);
  assert.strictEqual(vOf(items(r)[0]).price, 1600);

  // only the box priced
  const boxOnly = make('أنتينال', [{ kind: 'box', per_count: 24, price: 5200 }]);
  r = await say('عايز علبة أنتينال', cust());
  assert.strictEqual(items(r).length, 1, 'only the box is priced and the box is asked for');
  assert.strictEqual(vOf(items(r)[0]).price, 5200);
  const cid2 = cust();
  r = await say('عايز شريط أنتينال', cid2);
  assert.strictEqual(items(r).length, 0, 'a strip of a product priced only by the box must not be added');
  assert(/مش متاح/.test(String(r.spoken)) && /علبة/.test(String(r.spoken)), `must say the strip is not available on its own and offer the box, said: ${r.spoken}`);
  assert(/52/.test(String(r.spoken)), 'the box price is the one on offer');
  r = await say('العلبة', cid2, r.cart);
  assert.strictEqual(items(r).length, 1, `accepting the offer adds the box, said: ${r.spoken}`);
  assert.strictEqual(vOf(items(r)[0]).kind, 'box');
  // no unit named, one unit priced: that unit
  r = await say('عايز أنتينال', cust());
  assert.strictEqual(items(r).length, 1);

  // the unit travels: order line, price and label; the invoice uses the unit's own price
  const c3 = cust();
  r = await say('عايز شريط سيزرون', c3);
  const it = items(r)[0];
  const inv = require('./src/tools').invoice(db, c3, { merchant_id: ph.id, items: [{ ...it, qty: 2 }] });
  assert.strictEqual(inv.lines[0].price, 1500, 'the invoice line charges the strip price');
  assert.strictEqual(inv.lines[0].line, 3000, 'two strips on the invoice');
  assert(String(inv.lines[0].variant).includes('شريط 5'), 'the invoice line names the unit and its count');
  const oid = C.createOrder(db, c3, { merchant_id: ph.id, items: [{ product_id: it.product_id, variant_id: it.variant_id, qty: 2 }], address: 'شارع ١' });
  const row = db.prepare('SELECT * FROM order_items WHERE order_id=?').get(oid);
  assert.strictEqual(row.unit_price, 1500, 'the order line carries the strip price');
  assert(String(row.variant_label).includes('شريط 5'), 'the order line carries the unit and its count');
  assert.strictEqual(db.prepare('SELECT gross FROM orders WHERE id=?').get(oid).gross, 3000, 'two strips = 2 x the strip price');
  // an order for a unit product with no unit named is refused, never guessed
  assert.throws(() => C.createOrder(db, c3, { merchant_id: ph.id, items: [{ product_id: both, qty: 1 }], address: 'x' }), /اختار/);
  // the importer reads by header NAME: the two extra columns go at the end, the original ones keep working,
  // and ingredient_ar is stored in its own column (not in name_en)
  {
    const I = require('./src/importer');
    const csv = '\ufeffsku,name,price,unit,name_ar_source,ingredient_ar\r\nIMP-1,زيرتك,45,أقراص,زيرتك أصلي,سيتريزين\r\n';
    const res = I.importCatalog(db, Buffer.from(csv, 'utf8'), 'x.csv');
    assert.deepStrictEqual(res.errors, [], 'extra trailing columns must not break the import');
    const row = db.prepare("SELECT name, name_en, ingredient_ar FROM products WHERE sku='IMP-1'").get();
    assert.strictEqual(row.ingredient_ar, 'سيتريزين');
    assert(!row.name_en, 'the ingredient must not be put into name_en');
    const old = I.importCatalog(db, Buffer.from('sku,name,price\r\nIMP-2,منتج,10\r\n', 'utf8'), 'y.csv');
    assert.deepStrictEqual(old.errors, [], 'the original columns alone still import');
  }
  console.log('unit tests passed: strip, box, both priced, only box priced, strips of 3 and 5, order line carries unit and count');
})().catch(e => { console.error(e.stack || e.message); process.exit(1); });
