// The confirmation path, and the transcript that decides it.
//
// A near miss is not the medicine he asked for. A row the shelf matched only approximately, or the same brand at a
// different strength, can be suggested and must never enter the basket on its own - the strict rule he set for the
// pharmacy stays exactly as it is.
//
//   node test_live_near_miss.mjs
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const here = dirname(fileURLToPath(import.meta.url));
const out = [];
let failed = 0;
const check = (name, ok, extra = '') => { if (!ok) failed++; out.push(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ' - ' + extra : ''}`); return ok; };

function makePage({ quoteFails = false, prepareFails = false, hasPriceOnRequest = false, addr = 'عنوان الاختبار' } = {}) {
  const store = new Map(), calls = [], sandbox = {};
  sandbox.window = sandbox;
  sandbox.console = console;
  Object.assign(sandbox, { setTimeout, clearTimeout, AbortController, performance });
  // The page stores the address as a property (localStorage.addr = value), so the stub has to behave like the real one
  // for both shapes.
  sandbox.localStorage = { getItem(k) { return k in this ? String(this[k]) : null; }, setItem(k, v) { this[k] = String(v); }, removeItem(k) { delete this[k]; } };
  const spoken = []; sandbox.ai2SpeakDevice = (text, done) => { spoken.push(text); done?.(); return true; };
  sandbox.addr = addr;
  const el = () => ({ parentNode: null, setAttribute() {}, getAttribute() { return null; }, children: [], replaceChildren() { this.children = []; }, textContent: '', innerHTML: '', className: '', style: { setProperty() {} }, scrollTop: 0, scrollHeight: 0,
    appendChild(n) { if (n) { this.children.push(n); n.parentNode = this; } }, insertBefore(n, b) { this.children.push(n); }, append() {},
    remove() { if (this.parentNode) this.parentNode.children = this.parentNode.children.filter((x) => x !== this); },
    scrollIntoView() {}, getBoundingClientRect() { return { top: 0 }; }, classList: { add() {}, remove() {}, toggle() {} },
    querySelector: () => null, querySelectorAll() { return []; } });
  sandbox.innerHeight = 844;
  const host = el(), chat = el();
  sandbox.document = { getElementById: (id) => (id === 'lv-structured' ? host : id === 'ai2' ? chat : null), createElement: () => el(), head: { appendChild() {} }, body: { appendChild() {} }, querySelector: () => null, visibilityState: 'visible', addEventListener() {} };
  sandbox.location = { hash: '', search: '' };
  sandbox.navigator = { userActivation: { isActive: true }, mediaDevices: { getUserMedia: async () => ({ getTracks: () => [] }) } };
  sandbox.WebSocket = function () {};
  sandbox.cart = { m: null, i: {} };
  sandbox.saveCart = () => { store.set('cart', JSON.stringify(sandbox.cart)); sandbox.localStorage.setItem('cart', JSON.stringify(sandbox.cart)); };
  sandbox.cartBar = () => {}; sandbox.cartRedraw = async () => {};
  sandbox.__host = host; sandbox.__chat = chat; sandbox.__spoken = spoken; sandbox.__calls = calls;
  sandbox.fetch = async (url, opts = {}) => {
    calls.push({ url, opts });
    if (String(url).includes('/live/search')) return { ok: true, status: 200, json: async () => ({ items: [{ product_id: 5, merchant_id: 3, name: 'لبن جهينة 1 لتر', price_egp: 34, unit: 'علبة', shop: 'صيدلية الشفاء', in_stock: true }] }) };
    if (String(url).includes('/orders/confirm')) return { ok: true, status: 200, json: async () => ({ order: { id: 42, status: 'placed', public_id: 'CL-LOCAL42' } }) };
    if (String(url).includes('/quote') || String(url).includes('/live/prepare-order')) {
      if (quoteFails) return { ok: false, status: 503, json: async () => ({ error: 'الخدمة مش متاحة دلوقتي' }) };
      if (prepareFails && String(url).includes('/live/prepare-order')) return { ok: false, status: 503, json: async () => ({ error: 'الخدمة مش متاحة دلوقتي' }) };
      const body = JSON.parse(opts.body || '{}');
      const lines = (body.items || []).map((i) => ({ product_id: i.product_id, name: 'لبن جهينة 1 لتر', price: 3400, qty: i.qty, line: 3400 * i.qty }));
      const subtotal = lines.reduce((a, l) => a + l.line, 0);
      const quote = { subtotal, delivery_fee: lines.length ? 2000 : 0, delivery_due: 2000, cash_to_pay: subtotal + 2000, new_cashback: 170,
        has_price_on_request: hasPriceOnRequest, missing: [], stores: lines.length ? [{ id: 3, name: 'صيدلية الشفاء', lines }] : [] };
      return { ok: true, status: 200, json: async () => (String(url).includes('/prepare-order') ? { intent_id: 'oi-local', quote } : quote) };
    }
    return { ok: false, status: 404, json: async () => ({}) };
  };
  const src = readFileSync(join(here, 'site', 'live.js'), 'utf8');
  vm.createContext(sandbox);
  vm.runInContext(readFileSync(join(here, 'site', 'quote.js'), 'utf8'), sandbox);
  vm.runInContext(src, sandbox, { filename: 'live.js' });
  return sandbox;
}const wait = () => new Promise((r) => setTimeout(r, 0));
const simulated = (p, text) => vm.runInContext(`testContent({ inputTranscription: { text: ${JSON.stringify(text)} }, turnComplete: true })`, p);
const textOf = (n) => (!n ? '' : [n.textContent, ...(n.children || []).map(textOf)].flat().join(' '));
const ids = (p) => Object.keys(p.cart.i);

const TEN = { product_id: 15539, merchant_id: 3, name: 'كلير اير 10 مجم 7 أقراص', price_egp: 50, unit: 'شريط', shop: 'صيدلية الشفاء', in_stock: true, ask_index: 0 };
const FOUR = { product_id: 15541, merchant_id: 3, name: 'كلير اير 4 مجم 7 أقراص', price_egp: 40, unit: 'شريط', shop: 'صيدلية الشفاء', in_stock: true, ask_index: 0 };

// 1. the shelf returns one exact row and one it only nearly matched
{
  const k = makePage({ addr: '٥ شارع الجمهورية' });
  const base = k.fetch;
  k.fetch = (u, o) => (String(u).includes('/live/search')
    ? Promise.resolve({ ok: true, status: 200, json: async () => ({ ask_count: 1, items: [TEN, { ...FOUR, approximate: true }] }) })
    : base(u, o));
  const r = await k.liveRunTool({ name: 'search_products', args: { q: 'كلير اير 10 مجم' } });
  console.log('DEBUG search return keys', Object.keys(r || {}), JSON.stringify(r).slice(0, 300));
  check('the near row is not one of the results the model is given', (r.items || []).every((x) => x.product_id !== 15541), `${(r.items || []).map((x) => x.product_id).join(',')}`);
  check('and the exact row is the one it gets', (r.items || []).length === 1 && (r.items || [])[0].product_id === 15539, `${(r.items || []).length} rows`);
  simulated(k, 'ضيفه');
  const near = await k.liveRunTool({ name: 'add_to_cart', args: { product_id: 15541, heard: 'ضيفه' } });
  await wait();
  check('and a near row cannot be added even with his words', near.added === false && !ids(k).includes('3:15541'), `added ${near.added}, cart ${ids(k).join(',') || 'empty'}`);
  check('nothing at all went into the basket', ids(k).length === 0);
}

// 2. the same brand at another strength is not the strength he asked for
{
  const k = makePage({ addr: '٥ شارع الجمهورية' });
  const base = k.fetch;
  k.fetch = (u, o) => (String(u).includes('/live/search')
    ? Promise.resolve({ ok: true, status: 200, json: async () => ({ ask_count: 1, items: [FOUR] }) }) // the shelf answered 4 mg only
    : base(u, o));
  await k.liveRunTool({ name: 'search_products', args: { q: 'كلير اير 4 مجم' } });
  simulated(k, 'ضيفه');
  const wrongDose = await k.liveRunTool({ name: 'add_to_cart', args: { product_id: 15539, heard: 'ضيفه' } });
  await wait();
  console.log('DEBUG after wrong dose', JSON.stringify(wrongDose), 'cart', JSON.stringify(k.cart.i));
  check('the 10 mg row cannot be added when the shelf showed the 4 mg one', wrongDose.added === false && ids(k).length === 0, `added ${wrongDose.added}, cart ${ids(k).join(',') || 'empty'}`);
  const right = await k.liveRunTool({ name: 'add_to_cart', args: { product_id: 15541, heard: 'ضيفه' } });
  console.log('DEBUG add return', JSON.stringify(right), 'cart', JSON.stringify(k.cart.i));
  await wait();
  check('the row he was actually shown still adds', ids(k).includes('3:15541'), `cart ${ids(k).join(',')}, tool said ${JSON.stringify(right)}`);
}

// 3. nothing approximate is ever in the basket, whatever the model asks for
{
  const k = makePage({ addr: '٥ شارع الجمهورية' });
  const base = k.fetch;
  k.fetch = (u, o) => (String(u).includes('/live/search')
    ? Promise.resolve({ ok: true, status: 200, json: async () => ({ ask_count: 1, items: [{ ...FOUR, approximate: true }] }) })
    : base(u, o));
  const only = await k.liveRunTool({ name: 'search_products', args: { q: 'كلير اير اربعة' } });
  check('a search that only matched approximately gives the model no row to act on', (only.items || []).length === 0, `${(only.items || []).length} rows`);
  check('and it is offered as a question instead', /تقصد/.test(String(only.suggested || '')) || /تقصد/.test(textOf(k.__host)) || /تقصد/.test(textOf(k.__chat)), `suggested: ${String(only.suggested || '').slice(0, 60)}`);
  simulated(k, 'ضيفه');
  const r = await k.liveRunTool({ name: 'add_to_cart', args: { product_id: 15541, heard: 'ضيفه' } });
  await wait();
  check('a search that only matched approximately leaves the basket empty', r.added === false && ids(k).length === 0, `added ${r.added}, cart ${ids(k).join(',') || 'empty'}`);
}

console.log(out.join('\n'));
console.log(`\n${out.length - failed}/${out.length} checks passed`);
process.exit(failed ? 1 : 0);
