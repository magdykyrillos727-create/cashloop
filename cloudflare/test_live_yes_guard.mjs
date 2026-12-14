// The confirmation path, and the transcript that decides it.
//
// A yes has to be his voice. The assistant's own sentence coming back through the microphone, a phrase that copies what
// the assistant just said, and an answer from before the invoice was armed must all leave the order unplaced.
//
//   node test_live_yes_guard.mjs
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
const confirmCalls = (p) => p.__calls.filter((c) => c.url.endsWith('/orders/confirm')).length;
const ignored = (p) => (p.testTrace()?.events || []).filter((e) => e[2] === 'yes.ignored').map((e) => e[3]);

// An invoice open on screen, armed, one line in the basket.
async function armed() {
  const k = makePage({ addr: '٥ شارع الجمهورية' });
  k.cart.i['3:5'] = 1;
  k.testBegin();
  await k.liveRunTool({ name: 'search_products', args: { q: 'لبن' } });
  simulated(k, 'ورينى السلة');
  await k.liveRunTool({ name: 'show_invoice', args: { heard: 'ورينى السلة' } });
  await wait();
  await k.liveRunTool({ name: 'place_order', args: { heard: 'وريني السلة' } });
  await wait(); await wait();
  return k;
}

// 1. the assistant's own audio: a yes that lands while its voice is still going out is not his
{
  const k = await armed();
  const before = confirmCalls(k);
  k.testContent({ modelTurn: { parts: [{ inlineData: { data: 'AAAA', mimeType: 'audio/pcm;rate=24000' } }] } }); // its voice just played
  simulated(k, 'أيوه');
  await wait(); await wait();
  check('a yes while the assistant is still speaking places nothing', confirmCalls(k) === before && ignored(k).includes('model_audio'), `${confirmCalls(k) - before} orders, ignored ${JSON.stringify(ignored(k))}`);
}

// 2. the assistant said «أيوه» itself: the same word coming back is an echo, not an answer
{
  const k = await armed();
  const before = confirmCalls(k);
  k.testContent({ outputTranscription: { text: 'تمام، قول أيوه وأنا أأكد الطلب.' }, turnComplete: false });
  await new Promise((r) => setTimeout(r, 450)); // its audio is over; only the words are left
  simulated(k, 'أيوه');
  await wait(); await wait();
  check('a yes that copies what the assistant just said places nothing', confirmCalls(k) === before && ignored(k).includes('echo_of_model'), `${confirmCalls(k) - before} orders, ignored ${JSON.stringify(ignored(k))}`);
}

// 3. an answer that was spoken before the invoice existed is not its confirmation
{
  const k = makePage({ addr: '٥ شارع الجمهورية' });
  k.cart.i['3:5'] = 1;
  k.testBegin();
  await k.liveRunTool({ name: 'search_products', args: { q: 'لبن' } });
  simulated(k, 'ورينى السلة');
  await k.liveRunTool({ name: 'show_invoice', args: { heard: 'ورينى السلة' } });
  await wait();
  // his «أيوه» was said to the invoice as it was before it was priced
  k.testContent({ inputTranscription: { text: 'أيوه' } });
  await wait();
  await k.liveRunTool({ name: 'place_order', args: { heard: 'وريني السلة' } });
  await wait(); await wait();
  const before = confirmCalls(k);
  k.testContent({ turnComplete: true });
  await wait(); await wait();
  check('a yes spoken before the invoice was armed places nothing', confirmCalls(k) - before === 0 && ignored(k).includes('before_armed'), `${confirmCalls(k) - before} orders, ignored ${JSON.stringify(ignored(k))}`);
}

// 4. and a real yes, after everything settles, still places the order once
{
  const k = await armed();
  await new Promise((r) => setTimeout(r, 450));
  simulated(k, 'أيوه');
  await wait(); await wait();
  check('his own yes after the invoice settles places exactly one order', confirmCalls(k) === 1, `${confirmCalls(k)} confirm calls`);
}

console.log(out.join('\n'));
console.log(`\n${out.length - failed}/${out.length} checks passed`);
process.exit(failed ? 1 : 0);
