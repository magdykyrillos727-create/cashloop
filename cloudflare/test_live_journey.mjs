// The confirmation path, and the transcript that decides it.
//
// One order, end to end, as a guest with no address on file: search three items, add them, open the invoice, be stopped
// by the missing address, type it in the invoice, say «أيوه» once, and the order is placed. The app never speaks.
//
//   node test_live_journey.mjs
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const here = dirname(fileURLToPath(import.meta.url));
const out = [];
let failed = 0;
const check = (name, ok, extra = '') => { if (!ok) failed++; out.push(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ' - ' + extra : ''}`); return ok; };

function makePage({ quoteFails = false, prepareFails = false, hasPriceOnRequest = false, addr = '' } = {}) {
  const store = new Map(), calls = [], sandbox = {};
  sandbox.window = sandbox;
  sandbox.console = console;
  Object.assign(sandbox, { setTimeout, clearTimeout, AbortController, performance });
  // The page stores the address as a property (localStorage.addr = value), so the stub has to behave like the real one
  // for both shapes.
  sandbox.localStorage = { getItem(k) { return k in this ? String(this[k]) : null; }, setItem(k, v) { this[k] = String(v); }, removeItem(k) { delete this[k]; } };
  const spoken = []; sandbox.ai2SpeakDevice = (text, done) => { spoken.push(text); done?.(); return true; };
  if (addr) sandbox.localStorage.addr = addr;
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
    if (String(url).includes('/live/search')) return { ok: true, status: 200, json: async () => ({ ask_count: 1, items: [
      { product_id: 5, merchant_id: 3, name: 'كلير اير 10 مجم 7 أقراص', price_egp: 50, unit: 'شريط', shop: 'صيدلية الشفاء', in_stock: true, ask_index: 0 },
      { product_id: 6, merchant_id: 3, name: 'أرز المطعم 1 ك', price_egp: 28.5, unit: 'كيس', shop: 'صيدلية الشفاء', in_stock: true, ask_index: 0 },
      { product_id: 7, merchant_id: 3, name: 'بيتزا تشيكن باربيكيو وسط', price_egp: 160, unit: 'وسط', shop: 'صيدلية الشفاء', in_stock: true, ask_index: 0 },
    ] }) };
    if (String(url).includes('/orders/confirm')) return { ok: true, status: 200, json: async () => ({ order: { id: 42, status: 'placed', public_id: 'CL-LOCAL42' } }) };
    if (String(url).includes('/quote') || String(url).includes('/live/prepare-order')) {
      if (quoteFails) return { ok: false, status: 503, json: async () => ({ error: 'الخدمة مش متاحة دلوقتي' }) };
      if (prepareFails && String(url).includes('/live/prepare-order')) return { ok: false, status: 503, json: async () => ({ error: 'الخدمة مش متاحة دلوقتي' }) };
      const body = JSON.parse(opts.body || '{}');
      const PRICES = { 5: 5000, 6: 2850, 7: 16000 };
      const NAMES = { 5: 'كلير اير 10 مجم 7 أقراص', 6: 'أرز المطعم 1 ك', 7: 'بيتزا تشيكن باربيكيو وسط' };
      const lines = (body.items || []).map((i) => ({ product_id: i.product_id, name: NAMES[i.product_id], price: PRICES[i.product_id], qty: i.qty, line: Math.round(PRICES[i.product_id] * i.qty) }));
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
const said = (p) => (p.__chat && p.__chat.children ? p.__chat.children.map((n) => String(n.textContent || '')) : []);
const textOf = (n) => (!n ? '' : [n.textContent, ...(n.children || []).map(textOf)].flat().join(' '));
const findById = (n, id) => { if (!n) return null; if (n.id === id) return n; for (const c of (n.children || [])) { const hit = findById(c, id); if (hit) return hit; } return null; };
const confirmCalls = (p) => p.__calls.filter((c) => c.url.endsWith('/orders/confirm')).length;

const k = makePage({ addr: '' });
k.testBegin();

// 1. the search finds all three
const found = await k.liveRunTool({ name: 'search_products', args: { q: 'كلير اير وأرز وبيتزا' } });
check('1. the search returns the three items', (found.items || []).length === 3, `${(found.items || []).length} items`);
check('1. and the page shows their cards', ['كلير اير', 'أرز المطعم', 'بيتزا'].every((n) => textOf(k.__host).includes(n)), 'cards on screen');

// 2. each add is the customer's own words
for (const [pid, name] of [[5, 'كلير اير'], [6, 'الأرز'], [7, 'البيتزا']]) {
  simulated(k, `ضيف ${name}`);
  await k.liveRunTool({ name: 'add_to_cart', args: { product_id: pid, heard: `ضيف ${name}` } });
  await wait();
}
check('2. all three lines are in the basket', Object.keys(k.cart.i).length === 3, JSON.stringify(k.cart.i));

// 3. the invoice opens with the server total
simulated(k, 'وريني السلة');
await k.liveRunTool({ name: 'show_invoice', args: { heard: 'وريني السلة' } });
await wait();
const invoiceText = textOf(k.__host);
check('3. the invoice is on screen with the quoted total', /الفاتورة/.test(invoiceText) && /التوصيل: 20\.00/.test(invoiceText) && /الإجمالي: 258\.50/.test(invoiceText), invoiceText.slice(-70));

// 4. asking to place it is stopped by the missing address - once, in writing
await k.liveRunTool({ name: 'place_order', args: { heard: 'أكد الطلب' } });
await wait();
const blockedLine = said(k).filter((t) => /عنوان التوصيل/.test(t)).length;
check('4. the missing address is written once, and nothing is spoken', blockedLine === 1 && k.__spoken.length === 0, `${blockedLine} lines, ${k.__spoken.length} spoken`);
check('4. nothing was placed', confirmCalls(k) === 0);

// 5. he types it in the invoice itself
const input = typeof k.liveAddressField === 'function' ? k.liveAddressField() : findById(k.__host, 'lv-addr');
check('5. the invoice carries the address field', !!input, input ? 'input present' : 'missing');
input.value = '٥ شارع الجمهورية، المنيا';
input.oninput();
check('5. the address is stored where the drawer reads it', k.localStorage.getItem('addr') === input.value, k.localStorage.getItem('addr'));

// 6. one word confirms it
simulated(k, 'أيوه');
await k.liveRunTool({ name: 'place_order', args: { heard: 'أيوه' } });
await wait(); await wait();
check('6. one «أيوه» places exactly one order', confirmCalls(k) === 1, `${confirmCalls(k)} confirm calls`);
check('6. the order number is written on the screen', said(k).some((t) => /CL-LOCAL42/.test(t)), said(k).slice(-2).join(' | '));

// 7. the whole journey stayed silent
check('7. the app never called TTS', k.__calls.filter((c) => /\/tts$/.test(String(c.url))).length === 0);
check('7. and never used the phone voice', k.__spoken.length === 0, k.__spoken.join(' | '));
const live = readFileSync(join(here, 'site', 'live.js'), 'utf8');
check('7. the shipped page has no TTS call and no speech of its own', !/\/tts/.test(live) && !/ai2SpeakDevice/.test(live) && !/speechSynthesis\.(speak|cancel)/.test(live));

console.log(out.join('\n'));
console.log(`\n${out.length - failed}/${out.length} checks passed`);
process.exit(failed ? 1 : 0);
