// The HTTP contract: one shop cannot reach another shop's data, and the quote and the order agree on money.
const assert = require('assert');
const C = require('./src/core');
const { spawn } = require('child_process');
const fs = require('fs');
const DB = '/tmp/cashloop-http-' + process.pid + '.db';
const PORT = 4100 + (process.pid % 500);
const base = 'http://127.0.0.1:' + PORT;
const srv = spawn('node', ['src/server.js'], { cwd: __dirname, env: { ...process.env, DB_FILE: DB, PORT: String(PORT) }, stdio: ['ignore', 'ignore', 'inherit'] });
const call = async (path, { token, body, method } = {}) => {
  const r = await fetch(base + path, { method: method || (body ? 'POST' : 'GET'), headers: { 'content-type': 'application/json', ...(token ? { 'x-token': token } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({}));
  return { status: r.status, ok: r.ok, body: j };
};
const must = async (path, o) => { const r = await call(path, o); assert(r.ok, `${path} ${r.status} ${JSON.stringify(r.body)}`); return r.body; };
const refused = async (path, o) => { const r = await call(path, o); assert(!r.ok && r.status >= 400, `${path} should have been refused, got ${r.status}`); return r.body; };

(async () => {
  for (let i = 0; i < 80; i++) { try { await fetch(base + '/api/health'); break; } catch { await new Promise(r => setTimeout(r, 200)); } }
  try {
    const admin = (await must('/api/staff/login', { body: { username: 'admin', password: 'admin123' } })).token;
    const mk = async (name, fulfilment) => {
      const s = await must('/api/admin/merchants', { token: admin, body: { name, sector: 'hyper', kind: 'local', fulfilment } });
      await must('/api/staff/products/' + s.id, { token: admin, body: { name: 'منتج ' + name, price: 35, category: 'بقالة' } });
      const t = (await must('/api/staff/login', { body: { username: s.login.username, password: s.login.password } })).token;
      return { id: s.id, token: t };
    };
    const X = await mk('بقالة الحتة', 'COLLECTION_ONLY');
    const Y = await mk('سوبر ماركت النور', 'DELIVERED');
    const prodOf = async m => (await must('/api/merchants/' + m.id)).products[0];
    const pX = await prodOf(X), pY = await prodOf(Y);
    const cust = (await must('/api/auth/login', { body: { identifier: '01000000001', password: 'demo123', role: 'customer' } })).token;

    // ---- quote and order agree on the delivery fee and the pass ----
    for (const [shop, prod] of [[X, pX], [Y, pY]]) {
      const q = await must('/api/quote', { token: cust, body: { use_wallet: false, items: [{ merchant_id: shop.id, product_id: prod.id, qty: 2 }] } });
      const o = await must('/api/orders', { token: cust, body: { items: [{ merchant_id: shop.id, product_id: prod.id, qty: 2 }], use_wallet: false, address: 'شارع الجمهورية' } });
      const row = o.orders[0];
      assert.equal(row.delivery_fee, q.delivery_fee, `shop ${shop.id}: the quote fee equals the order fee`);
      assert.equal(row.pass_used, q.pass_active ? 1 : 0, `shop ${shop.id}: the quote and the order agree on the pass`);
      assert.equal(q.cash_to_pay, row.cash_due + row.delivery_fee, `shop ${shop.id}: the customer pays what the quote said`);
    }
    // ---- the wallet pays at every partner, pickup shops included (his decision) ----
    const qx = await must('/api/quote', { token: cust, body: { use_wallet: true, items: [{ merchant_id: X.id, product_id: pX.id, qty: 2 }] } });
    assert.equal(qx.wallet_allowed, 1, 'a pickup shop still offers the wallet line');
    assert(qx.wallet_used > 0, 'and the wallet pays part of it');
    assert.equal(qx.delivery_fee, 0, 'collection-only: no delivery fee');
    // a delivered shop still takes the wallet
    const qy = await must('/api/quote', { token: cust, body: { use_wallet: true, items: [{ merchant_id: Y.id, product_id: pY.id, qty: 2 }] } });
    assert.equal(qy.wallet_allowed, 1, 'a delivered shop offers the wallet');
    assert(qy.wallet_used > 0, 'and uses it');
    const ox = await must('/api/orders', { token: cust, body: { items: [{ merchant_id: X.id, product_id: pX.id, qty: 2 }], use_wallet: true, address: '' } });
    const oxRow = ox.orders[0];
    assert.equal(oxRow.wallet_used, qx.wallet_used, 'collection-only order: the wallet pays what the quote said');
    assert.equal(oxRow.cash_due, oxRow.gross - oxRow.wallet_used, 'and the rest is cash at the counter');
    assert.equal(oxRow.delivery_fee, 0, 'collection-only order: no delivery fee is stored');
    const oxSeen = (await must('/api/orders', { token: cust })).find(x => x.id === oxRow.id);
    assert.equal(oxSeen.fulfilment, 'COLLECTION_ONLY', 'the order says it is picked up, so the customer card shows no delivery line');

    // ---- a customer signs up and orders straight away, nothing waits for the owner ----
    const reg = await must('/api/auth/register', { body: { name: 'عميل جديد', phone: '01055512345', password: 'mypass123' } });
    assert.equal(reg.status, 'approved', 'signing up makes a live account');
    const cust2 = (await must('/api/auth/login', { body: { identifier: '01055512345', password: 'mypass123', role: 'customer' } })).token;
    assert(cust2, 'and it signs in at once with its own password');
    const pend = await must('/api/admin/customers/pending', { token: admin });
    assert(!pend.some(c => c.phone === '01055512345'), 'nothing about it lands in the owner list');
    const reg2 = await must('/api/auth/register', { body: { name: 'عميل تاني', phone: '01055599999', password: 'mypass456' } });
    const own = await must('/api/orders', { token: cust2, body: { items: [{ merchant_id: X.id, product_id: pX.id, qty: 1 }], address: '' } });
    assert(own.orders[0].id > 0, 'the new account can order straight away, with no approval step');
    assert(reg2.status === 'approved' && reg2.customer_id > 0, 'the next sign-up is live too');
    const wrongPw = await call('/api/auth/login', { body: { identifier: '01055512345', password: 'not-it', role: 'customer' } });
    assert(!wrongPw.ok, 'a wrong password is refused');
    // and a customer's own token reaches only their own orders
    const mine = await must('/api/orders', { token: cust2 });
    assert(mine.every(o => o.customer_id === reg.customer_id), 'a customer sees only their own orders');

    // the owner sets a password for a customer and it works; the old phone-only route is gone
    const adminPw = await must('/api/admin/customers/' + reg.customer_id + '/password', { token: admin, body: {} });
    assert(adminPw.login.password.length >= 10, 'the owner gets a password to hand over');
    const cust3 = (await must('/api/auth/login', { body: { identifier: '01055512345', password: adminPw.login.password, role: 'customer' } })).token;
    assert(cust3, 'the handed-over password signs in');
    const gone = await call('/api/login', { body: { phone: '01055512345' } });
    assert(!gone.ok, 'the old phone-only sign-in route is gone');

    // ---- one shop cannot reach another shop ----
    const other = await must('/api/merchants/' + Y.id);
    await refused('/api/staff/product/' + pY.id + '/edit', { token: X.token, body: { name: 'اسم تاني', price: 1 } });
    await refused('/api/staff/product/' + pY.id + '/stock', { token: X.token, body: { in_stock: 0 } });
    await refused('/api/staff/product/' + pY.id + '/variants', { token: X.token, body: { variants: [] } });
    await refused('/api/staff/product/' + pY.id + '/rx', { token: X.token, body: { rx: true } });
    const yOrders = (await must('/api/staff/orders', { token: Y.token }));
    const anOrderOfY = yOrders.find(o => o.merchant_id === Y.id);
    if (anOrderOfY) {
      await refused('/api/staff/orders/' + anOrderOfY.id + '/status', { token: X.token, body: { status: 'cancelled' } });
      await refused('/api/staff/orders/' + anOrderOfY.id + '/return', { token: X.token, body: { amount: 100 } });
    }
    const xOrders = await must('/api/staff/orders', { token: X.token });
    assert(xOrders.every(o => o.merchant_id === X.id), 'a shop sees its own orders only');
    const xStatement = await must('/api/staff/statement?mid=' + Y.id, { token: X.token });
    assert.equal(xStatement.merchant.id, X.id, 'a shop cannot read another shop statement by asking for its id');
    const xDash = await must('/api/staff/dashboard?mid=' + Y.id, { token: X.token });
    assert.equal(xDash.merchant_id || (xDash.merchant && xDash.merchant.id), X.id, 'nor another shop dashboard');
    const yOffer = await must('/api/staff/offers', { token: Y.token, body: { title: 'عرض النور', discount_kind: 'percent', discount_value: 10, starts_at: '2026-12-01', ends_at: '2026-12-31' } });
    await refused('/api/staff/offers/' + yOffer.id + '/publish', { token: X.token, body: {} });
    await refused('/api/staff/offers/' + yOffer.id + '/status', { token: X.token, body: { status: 'ended' } });
    // prescriptions are a customer's medical paper: only a pharmacy sees them
    await refused('/api/staff/prescriptions', { token: X.token });
    await refused('/api/staff/prescriptions?mid=' + X.id, { token: X.token });
    const pharmacy = (await must('/api/staff/login', { body: { username: 'merchant3', password: 'demo123' } })).token;
    await must('/api/staff/prescriptions', { token: pharmacy });
    // the admin still reaches everything
    await must('/api/staff/products/' + Y.id, { token: admin });
    await must('/api/staff/statement/' + Y.id, { token: admin });
    // a shop applies with no account at all, and only the owner can decide
    const app = await must('/api/merchant/apply', { body: { name: 'محل الطلب', sector: 'hyper', phone: '01012345678' } });
    assert.equal(app.status, 'pending');
    await refused('/api/admin/applications', { token: X.token });
    const pending = await must('/api/admin/applications', { token: admin });
    assert(pending.some(a => a.id === app.id), 'the owner sees the application');
    const ok = await must('/api/admin/applications/' + app.id + '/decide', { token: admin, body: { action: 'approve' } });
    assert(ok.login && ok.login.username, 'approving hands over one login');
    const shopLogin = await must('/api/staff/login', { body: { username: ok.login.username, password: ok.login.password } });
    assert.equal(shopLogin.role, 'merchant', 'the new shop can sign in');
    await refused('/api/admin/applications/' + app.id + '/decide', { token: admin, body: { action: 'approve' } });
    // the shelf is paged: a phone gets one screenful and asks for the next, never the whole catalogue
    // A placeholder photo shared by more than one card is not a photo of either: those cards fall back to their emoji.
    const sharedShelf = await must('/api/merchants/1?limit=40');
    const noPhoto = sharedShelf.products.filter(p => p.no_photo);
    const dupUrl = sharedShelf.products.map(p => p.image_url).filter((u, i, a) => a.indexOf(u) !== i);
    assert.ok(noPhoto.length === 0 || noPhoto.every(p => dupUrl.includes(p.image_url)),
      'a card only loses its photo when that photo is shared with another card on the page');
    assert.ok(sharedShelf.products.every(p => !C.junkName(p.name)), 'no scraped junk names on the shelf');
    const shelf = await must('/api/merchants/1');
    assert(shelf.total >= 3, 'the seeded hypermarket has a shelf');
    const pg1 = await must('/api/merchants/1?limit=2&offset=0');
    assert.equal(pg1.products.length, 2, 'a page holds exactly what was asked for');
    assert.equal(pg1.has_more, shelf.total > 2, 'and says whether there is more');
    const pg2 = await must('/api/merchants/1?limit=2&offset=2');
    assert(pg2.products[0].id !== pg1.products[0].id, 'the second page is different products');
    const last = await must('/api/merchants/1?limit=2&offset=' + (shelf.total - 1));
    assert.equal(last.products.length, 1, 'the last page holds the remainder');
    assert.equal(last.has_more, false, 'and says there is nothing after it');
    // ---- the pass screen answers where the deliveries went ----
    const pack0 = await must('/api/pack', { token: cust });
    const before = pack0.summary;
    const bought = await must('/api/pack', { token: cust, body: { method: 'instapay', reference: 'TEST-PACK-' + process.pid } });
    const pack1 = await must('/api/pack', { token: cust });
    assert.equal(pack1.summary.bought, before.bought + 15, 'buying a pass adds its 15 deliveries to what was bought');
    assert.equal(pack1.summary.remaining, before.remaining + 15, 'and to what is left');
    assert.equal(pack1.summary.used, pack1.summary.bought - pack1.summary.remaining, 'used is what was bought minus what is left');
    console.log('http isolation and money tests passed');
  } catch (e) { console.error(e); process.exitCode = 1; }
  srv.kill(); try { fs.unlinkSync(DB); } catch {}
  setTimeout(() => process.exit(), 300);
})();
