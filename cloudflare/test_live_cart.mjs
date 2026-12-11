// The live voice's cart tools, against the basket the app actually shows.
//
// The storefront keeps the basket in this browser (localStorage.cart = {m, i:{"merchant:product": qty}}) and
// the order is placed from those lines. The voice tools used to call the server's /cart rows instead, so a
// line the voice added never reached the cart bar, and a line the voice removed stayed on screen. This test
// drives the tools exactly as the page does and checks the basket, the persistence and where prices come from.
//
//   node cloudflare/test_live_cart.mjs
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const here = dirname(fileURLToPath(import.meta.url));
const out = [];
let failed = 0;
const check = (name, ok, extra = '') => { if (!ok) failed++; out.push(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ' - ' + extra : ''}`); return ok; };

// ── a page, small enough to hold ────────────────────────────────────────────────────────────────────────
function makePage({ quoteFails = false } = {}) {
  const store = new Map();
  const calls = [];
  const sandbox = {};
  sandbox.window = sandbox;
  sandbox.console = console;
  sandbox.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  };
  const el = () => ({ textContent: '', innerHTML: '', className: '', style: {}, scrollTop: 0, scrollHeight: 0,
    appendChild() {}, append() {}, remove() {}, classList: { add() {}, remove() {}, toggle() {} }, querySelector: () => null });
  sandbox.document = {
    getElementById: () => null,
    createElement: () => el(),
    head: { appendChild() {} },
    body: { appendChild() {} },
    querySelector: () => null,
  };
  sandbox.location = { hash: '' };
  sandbox.WebSocket = function () {};
  // The page's own basket, as index.html declares it, plus the three functions the tools call.
  sandbox.cart = JSON.parse(store.get('cart') || '{"m":null,"i":{}}');
  sandbox.saveCart = () => store.set('cart', JSON.stringify(sandbox.cart));
  sandbox.cartBar = () => { sandbox.__barCalls = (sandbox.__barCalls || 0) + 1; };
  sandbox.cartRedraw = async () => { sandbox.__redrawCalls = (sandbox.__redrawCalls || 0) + 1; };

  const quote = { subtotal: 0, delivery_fee: 2000, stores: [] };
  sandbox.fetch = async (url, opts = {}) => {
    calls.push({ url, opts });
    if (String(url).includes('/live/search')) {
      return { ok: true, status: 200, json: async () => ({ items: [
        { product_id: 5, merchant_id: 3, name: 'لبن جهينة 1 لتر', price_egp: 34, unit: 'علبة', shop: 'صيدلية الشفاء', in_stock: true },
        { product_id: 9, merchant_id: 3, name: 'بيض', price_egp: 90, unit: 'طبق', shop: 'صيدلية الشفاء', in_stock: true },
      ] }) };
    }
    if (String(url).includes('/quote')) {
      if (quoteFails) return { ok: false, status: 503, json: async () => ({ error: 'الخدمة مش متاحة دلوقتي' }) };
      const body = JSON.parse(opts.body || '{}');
      const lines = (body.items || []).map((i) => ({
        name: i.product_id === 5 ? 'لبن جهينة 1 لتر' : 'بيض',
        price: i.product_id === 5 ? 3400 : 9000,
        qty: i.qty,
        line: (i.product_id === 5 ? 3400 : 9000) * i.qty,
      }));
      const subtotal = lines.reduce((a, l) => a + l.line, 0);
      return { ok: true, status: 200, json: async () => ({ subtotal, delivery_fee: lines.length ? 2000 : 0,
        stores: lines.length ? [{ id: 3, name: 'صيدلية الشفاء', lines }] : [] }) };
    }
    return { ok: false, status: 404, json: async () => ({}) };
  };
  sandbox.__calls = calls;
  sandbox.__store = store;

  const src = readFileSync(join(here, 'site', 'live.js'), 'utf8');
  vm.createContext(sandbox);
  vm.runInContext(src, sandbox, { filename: 'live.js' });
  return sandbox;
}

// ── the tools ────────────────────────────────────────────────────────────────────────────────────────────
const p = makePage();
const tool = (name, args) => p.window.liveRunTool({ name, args });

const search = await tool('search_products', { q: 'لبن' });
check('the search the model runs hands back rows', (search.items || []).length === 2);
check('the merchant id never reaches the model', search.items.every((i) => i.merchant_id === undefined),
  JSON.stringify(search.items[0]));

const added = await tool('add_to_cart', { product_id: 5, qty: 2 });
check('a line the voice adds lands in the app basket', p.cart.i['3:5'] === 2, JSON.stringify(p.cart));
check('the basket gets a shop, so the cart bar can open it', p.cart.m === 3, String(p.cart.m));
check('the cart bar is redrawn after the add', (p.__barCalls || 0) >= 1);
check('the line survives a reload', JSON.parse(p.__store.get('cart')).i['3:5'] === 2, p.__store.get('cart'));

const name = added.cart.items[0] && added.cart.items[0].name;
check('the name in the answer comes from the server quote', name === 'لبن جهينة 1 لتر', String(name));
check('the price comes from the server quote', added.cart.items[0].price_egp === 34, String(added.cart.items[0].price_egp));
check('the delivery and the total are the quote\'s', added.cart.delivery_egp === 20 && added.cart.total_egp === 88,
  `delivery ${added.cart.delivery_egp} total ${added.cart.total_egp}`);
const quoteCall = p.__calls.filter((c) => String(c.url).includes('/quote')).pop();
check('the quote is asked with the lines, not with prices', JSON.parse(quoteCall.opts.body).items[0].product_id === 5
  && JSON.parse(quoteCall.opts.body).items[0].price === undefined, quoteCall.opts.body);

const again = await tool('add_to_cart', { product_id: 5, qty: 1 });
check('adding the same row again counts up', p.cart.i['3:5'] === 3 && again.ok === true, JSON.stringify(p.cart));

const stray = await tool('add_to_cart', { product_id: 777, qty: 1 });
check('an id the search never returned is refused', stray.error === 'search_first', JSON.stringify(stray));

const removed = await tool('remove_from_cart', { product_id: 5 });
check('remove takes the line out of the app basket', !p.cart.i['3:5'] && removed.ok === true, JSON.stringify(p.cart));
check('the empty basket drops its shop', p.cart.m === null, String(p.cart.m));
const emptyRead = await tool('read_cart', {});
check('an emptied basket reads as empty, with no invented price', emptyRead.empty === true && emptyRead.items.length === 0
  && emptyRead.total_egp === 0, JSON.stringify(emptyRead));

const gone = await tool('remove_from_cart', { product_id: 5 });
check('removing what is not there says so', gone.error === 'not_in_cart');

// clear, the way «فضي السلة» reaches the page: every key gone, the basket empty
await tool('search_products', { q: 'بيض' });
await tool('add_to_cart', { product_id: 9, qty: 1 });
check('a second shop row can be added', p.cart.i['3:9'] === 1, JSON.stringify(p.cart));
p.cart.i = {};
p.cart.m = null;
p.saveCart();
const afterClear = await tool('read_cart', {});
check('after a clear the basket reads empty', afterClear.empty === true && afterClear.items.length === 0);

// a quote the server cannot answer must not turn into a price made up on the phone
const q = makePage({ quoteFails: true });
await q.window.liveRunTool({ name: 'search_products', args: { q: 'لبن' } });
const bad = await q.window.liveRunTool({ name: 'add_to_cart', args: { product_id: 5, qty: 1 } });
check('a quote that fails is reported, not guessed', bad.cart && bad.cart.error === 'quote_failed' && bad.cart.status === 503,
  JSON.stringify(bad.cart));

console.log(out.join('\n'));
console.log(failed ? `\n${failed} FAILED` : '\nALL PASS');
process.exit(failed ? 1 : 0);
