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
function makePage({ quoteFails = false, ordered = true } = {}) {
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
  const spoken = []; sandbox.ai2SpeakDevice = (text, done) => { spoken.push(text); done?.(); return true; };
  sandbox.addr = 'عنوان الاختبار';
  const el = () => ({ children: [], replaceChildren(){ this.children=[]; }, textContent: '', innerHTML: '', className: '', style: {}, scrollTop: 0, scrollHeight: 0,
    appendChild(n) { if(n) this.children.push(n); }, append() {}, remove() {}, classList: { add() {}, remove() {}, toggle() {} }, querySelector: () => null });
  const host = el(), chat = el();
  sandbox.document = {
    getElementById: (id) => id === 'lv-structured' ? host : id === 'ai2' ? chat : null,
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

  sandbox.__host = host; sandbox.__chat = chat; sandbox.__spoken = spoken;
  sandbox.fetch = async (url, opts = {}) => {
    calls.push({ url, opts });
    if (String(url).includes('/live/search')) {
      return { ok: true, status: 200, json: async () => ({ items: [
        { product_id: 5, merchant_id: 3, name: 'لبن جهينة 1 لتر', price_egp: 34, unit: 'علبة', shop: 'صيدلية الشفاء', in_stock: true },
      ] }) };
    }
    if (String(url).includes('/orders/confirm')) return { ok: ordered, status: ordered ? 200 : 409, json: async () => ordered ? { order: {id: 42, status:'placed', public_id:'CL-LOCAL42'} } : {error:'السعر اتغير', rule:'price_changed'} };
    if (String(url).includes('/quote') || String(url).includes('/live/prepare-order')) {
      if (quoteFails) return { ok: false, status: 503, json: async () => ({ error: 'الخدمة مش متاحة دلوقتي' }) };
      const body = JSON.parse(opts.body || '{}');
      const lines = (body.items || []).map((i) => ({
        product_id: i.product_id,
        name: i.product_id === 5 ? 'لبن جهينة 1 لتر' : 'بيض',
        price: i.product_id === 5 ? 3400 : 9000,
        qty: i.qty,
        line: (i.product_id === 5 ? 3400 : 9000) * i.qty,
      }));
      const subtotal = lines.reduce((a, l) => a + l.line, 0);
      const quote = { subtotal, delivery_fee: lines.length ? 2000 : 0, delivery_due: 2000, cash_to_pay: subtotal+2000, new_cashback: 170,
        stores: lines.length ? [{ id: 3, name: 'صيدلية الشفاء', lines }] : [] };
      return { ok: true, status: 200, json: async () => String(url).includes('/prepare-order') ? {intent_id:'oi-local', quote} : quote };
    }
    return { ok: false, status: 404, json: async () => ({}) };
  };
  sandbox.__calls = calls;
  sandbox.__store = store;

  const src = readFileSync(join(here, 'site', 'live.js'), 'utf8').replace('  window.liveRunTool = runTool;', '  window.liveRunTool = runTool; window.testContent = onContent;');
  vm.createContext(sandbox);
  vm.runInContext(src, sandbox, { filename: 'live.js' });
  return sandbox;
}

// Drive actual completed customer transcriptions without a provider session.
const simulated = (p, text) => vm.runInContext(`testContent({ inputTranscription: { text: ${JSON.stringify(text)} }, turnComplete: true })`, p);
const wait = () => new Promise(r => setTimeout(r, 0));
const p = makePage();
const tool = (name, args) => p.liveRunTool({ name, args });
const search = await tool('search_products', { q: 'لبن' });
check('structured search returns the catalogue row without adding', search.items.length === 1 && Object.keys(p.cart.i).length === 0);
check('the model cannot add without a customer turn', (await tool('add_to_cart', { product_id: 5, qty: 2 })).added === false);
simulated(p, 'لبن'); simulated(p, 'لأ'); await wait();
check('customer no leaves cart empty', Object.keys(p.cart.i).length === 0);
await tool('search_products', { q: 'لبن' }); simulated(p, 'لبن'); simulated(p, 'ضيف'); await wait();
check('customer adds the offered item, not the model quantity', p.cart.i['3:5'] === 1 && JSON.parse(p.__store.get('cart')).i['3:5'] === 1);
const quote = await tool('read_cart', {});
check('Live uses server quote', quote.total_egp === 54 && quote.items[0].price_egp === 34);
check('no removal without customer request', (await tool('remove_from_cart', { product_id: 5 })).error === 'customer_removal_required');
vm.runInContext(`testContent({ inputTranscription: { text: 'شيل اللبن' } })`, p);
await tool('remove_from_cart', { product_id: 5 });
check('named removal updates the cart', Object.keys(p.cart.i).length === 0 && p.cart.m === null);
const q = makePage({ quoteFails: true }); q.cart.i['3:5'] = 1;
const bad = await q.liveRunTool({ name: 'read_cart' });
check('a failed quote is not guessed', bad.error === 'quote_failed' && bad.status === 503);
const textOf = n => [n.textContent, ...n.children.map(textOf)].flat().join(' ');
for (const ordered of [true,false]) {
 const k = makePage({ordered}); k.cart.i['3:5'] = 1;
 const count = (suffix) => k.__calls.filter(c=>c.url.endsWith(suffix)).length;
 simulated(k, 'أكد الطلب'); await wait();
 check('confirm outside the invoice sends no placement', !count('/live/prepare-order') && !count('/orders/confirm'));
 simulated(k, 'ورينى السلة'); await wait();
 check('invoice opens by request, with the quoted cashback amount in one row', /الفاتورة/.test(textOf(k.__host)) && textOf(k.__host).includes('1.70 ج') && !k.__spoken.length);
 simulated(k, 'صوت عابر'); await wait();
 check('stray sound leaves the invoice open and silent', /الفاتورة/.test(textOf(k.__host)) && !k.__spoken.length);
 simulated(k, 'أكد الطلب'); await wait();
 check('preparing at the end of the invoice never places', count('/live/prepare-order') === 1 && !count('/orders/confirm'));
 simulated(k, 'مش دلوقتي'); await wait();
 check('unclear answer does not place and leaves invoice open', !count('/orders/confirm') && /الفاتورة/.test(textOf(k.__host)));
 simulated(k, 'أكد الطلب'); await wait(); simulated(k, 'أيوه'); await wait();
 check('only a fresh yes submits the frozen cart once', count('/orders/confirm') === 1);
 if (ordered) check('only verified row number is spoken', k.__spoken.join(' ').includes('CL-LOCAL42') && !Object.keys(k.cart.i).length);
 else check('refusal does not speak success and keeps cart', !k.__spoken.length && k.cart.i['3:5'] === 1 && /السعر اتغير/.test(textOf(k.__chat)));
}
console.log(out.join('\n'));
process.exit(failed ? 1 : 0);
