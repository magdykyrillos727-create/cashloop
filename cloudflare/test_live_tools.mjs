import vm from 'node:vm'; import fs from 'node:fs'; import assert from 'node:assert/strict';
const calls = [];
const fetchStub = async (url, o = {}) => {
  calls.push([o.method || 'GET', url.replace('https://cashloop-api.cashloop.workers.dev', '')]);
  const ok = (b) => ({ ok: true, status: 200, json: async () => b });
  if (url.includes('/live/search')) return ok({ items: [{ product_id: 7, merchant_id: 1, name: 'رز', price_egp: 40, unit: 'كيلو', shop: 'هايبر', in_stock: true, rx: false }] });
  if (url.endsWith('/quote')) { const b = JSON.parse(o.body); return ok({ stores: [{ name: 'هايبر', lines: b.items.map(i => ({ name: 'رز', qty: i.qty, price: 4000, line: 4000 * i.qty })) }], subtotal: b.items.reduce((a, i) => a + 4000 * i.qty, 0), delivery_fee: 2000 }); }
  return { ok: false, status: 404, json: async () => ({}) };
};
const ctx = vm.createContext({ console, fetch: fetchStub, localStorage: { getItem: () => 'tok' }, location: { hash: '' },
  document: { getElementById: () => null, createElement: () => ({ style: {}, appendChild() {} }), head: { appendChild() {} }, body: { classList: { add() {}, remove() {} } } },
  navigator: {}, window: {}, WebSocket: class {}, URL, Blob, TextDecoder, btoa, atob });
ctx.window = ctx;
vm.runInContext('let cart={m:null,i:{}}; let saved=0,bar=0; const saveCart=()=>saved++; const cartBar=()=>bar++;', ctx);
vm.runInContext(fs.readFileSync('site/live.js', 'utf8'), ctx);
const run = async (n, a) => JSON.parse(JSON.stringify(await ctx.liveRunTool({ name: n, args: a })));
assert.deepEqual(await run('add_to_cart', { product_id: 7 }), { error: 'search_first' });      // id never searched: refused
const s = await run('search_products', { q: 'رز' });
assert.equal(s.items[0].merchant_id, undefined);                                                // merchant stays client-side
const a = await run('add_to_cart', { product_id: 7, qty: 2 });
assert.equal(vm.runInContext('JSON.stringify(cart)', ctx), '{"m":1,"i":{"1:7":2}}');
assert.equal(a.cart.total_egp, 100);                                                           // 2x40 + 20 delivery, from /quote
assert.equal(vm.runInContext('saved>0&&bar>0', ctx), true);
const r = await run('remove_from_cart', { product_id: 7 });
assert.equal(vm.runInContext('JSON.stringify(cart)', ctx), '{"m":null,"i":{}}');
assert.equal(r.cart.empty, true);
assert.deepEqual(await run('remove_from_cart', { product_id: 7 }), { error: 'not_in_cart' });
console.log('LIVE TOOLS OK', calls.map(c => c.join(' ')).join(' | '));
