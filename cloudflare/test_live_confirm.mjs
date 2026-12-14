// The confirmation path, and the transcript that decides it.
//
// He said «أيوه» and nothing happened, with nothing in the trace to say why: every way out of the preparation was
// silent. These checks drive the real page and require that a blocked preparation always speaks, that the phrasings
// the model actually quotes are a yes, and that the provider's Latin spelling of an Arabic word cannot become what
// the page thinks he said.
//
//   node test_live_confirm.mjs
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const here = dirname(fileURLToPath(import.meta.url));
const out = [];
let failed = 0;
const check = (name, ok, extra = '') => { if (!ok) failed++; out.push(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ' - ' + extra : ''}`); return ok; };

function makePage({ quoteFails = false, prepareFails = false, hasPriceOnRequest = false } = {}) {
  const store = new Map(), calls = [], sandbox = {};
  sandbox.window = sandbox;
  sandbox.console = console;
  Object.assign(sandbox, { setTimeout, clearTimeout, AbortController, performance });
  sandbox.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
  const spoken = []; sandbox.ai2SpeakDevice = (text, done) => { spoken.push(text); done?.(); return true; };
  sandbox.addr = 'عنوان الاختبار';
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
  sandbox.saveCart = () => store.set('cart', JSON.stringify(sandbox.cart));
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
}
const wait = () => new Promise((r) => setTimeout(r, 0));
const simulated = (p, text) => vm.runInContext(`testContent({ inputTranscription: { text: ${JSON.stringify(text)} }, turnComplete: true })`, p);
const blockedEvents = (p) => (p.testTrace()?.events || []).filter((e) => e[2] === 'checkout.blocked').map((e) => e[3][0]);
const prepared = (p) => p.__calls.filter((c) => c.url.endsWith('/orders/confirm')).length;

// An invoice open on screen, one line in the basket, nothing prepared yet.
async function openInvoice(opts) {
  const k = makePage(opts);
  k.cart.i['3:5'] = 1;
  k.testBegin();
  await k.liveRunTool({ name: 'search_products', args: { q: 'لبن' } });
  simulated(k, 'ورينى السلة');
  await k.liveRunTool({ name: 'show_invoice', args: { heard: 'ورينى السلة' } });
  await wait();
  return k;
}

// ── every way the preparation can stop has to be said out loud, and traced ───────────────────────────
{
  const k = await openInvoice();
  const before = k.__spoken.length;
  const r = await k.liveRunTool({ name: 'place_order', args: { heard: 'وريني السلة' } });
  await wait();
  check('an armed invoice with a quote prepares', r?.status === 'confirm_shown' && blockedEvents(k).length === 0, `status ${r?.status}`);
  check('an armed invoice tells him what to say, once', k.__spoken.length === before + 1 && /الفاتورة جاهزة، قول أيوه/.test(k.__spoken.at(-1) || ''), `${k.__spoken.length - before} new lines: ${k.__spoken.at(-1)}`);
}
{
  const k = await openInvoice();
  k.addr = '';
  const r = await k.liveRunTool({ name: 'place_order', args: { heard: 'وريني السلة' } });
  await wait();
  check('a missing address is spoken, not swallowed', /عنوان التوصيل/.test(k.__spoken.at(-1) || ''), k.__spoken.at(-1));
  check('a missing address is in the trace', blockedEvents(k).includes('address_required'));
}
{
  const k = await openInvoice({ hasPriceOnRequest: true });
  const r = await k.liveRunTool({ name: 'place_order', args: { heard: 'وريني السلة' } });
  await wait();
  check('a price on request is spoken, not swallowed', /أسعار السلة/.test(k.__spoken.at(-1) || ''), k.__spoken.at(-1));
  check('a price on request is in the trace', blockedEvents(k).includes('quote_required'));
}
{
  const k = await openInvoice();
  k.cart.i = {}; k.saveCart();
  const r = await k.liveRunTool({ name: 'place_order', args: { heard: 'وريني السلة' } });
  await wait();
  check('an empty basket is spoken, not swallowed', /السلة فاضية/.test(k.__spoken.at(-1) || ''), k.__spoken.at(-1));
}
{
  const k = makePage();
  k.cart.i['3:5'] = 1;
  k.testBegin();
  const r = await k.liveRunTool({ name: 'place_order', args: { heard: 'وريني السلة' } });
  await wait();
  check('a confirmation asked for before the invoice is shown opens it and tells the model what to say', r?.status === 'invoice_opened' && /الفاتورة اتفتحت/.test(r?.say || ''), `${r?.status} / ${r?.say}`);
  check('and no order was prepared', !k.__calls.some((c) => c.url.endsWith('/live/prepare-order')));
}
{
  const k = await openInvoice({ prepareFails: true });
  const r = await k.liveRunTool({ name: 'place_order', args: { heard: 'وريني السلة' } });
  await wait();
  check('a failed preparation is spoken with its reason', /مش متاحة|مقدرتش/.test(k.__spoken.at(-1) || ''), k.__spoken.at(-1));
  check('a failed preparation is in the trace', blockedEvents(k).includes('prepare_failed'));
  check('a failed preparation places nothing', prepared(k) === 0);
}

// ── the phrasings the model actually quotes ─────────────────────────────────────────────────────────
for (const yes of ['تأكيد الطلب', 'اكيد الطلب', 'أأكد الطلب', 'تأكيد']) {
  const k = await openInvoice();
  const before = prepared(k);
  await k.liveRunTool({ name: 'place_order', args: { heard: yes } });
  await wait(); await wait();
  check(`«${yes}» is a yes and places once`, prepared(k) - before === 1, `confirm calls ${prepared(k) - before}`);
}

// ── a Latin transcription cannot become what the page thinks he said ────────────────────────────────
{
  const k = await openInvoice();
  simulated(k, 'a esclerose');
  await wait();
  check('a Latin-only transcription places nothing', prepared(k) === 0);
  check('a Latin-only transcription is marked in the trace', (k.testTrace()?.events || []).some((e) => e[2] === 'heard.latin'));
  // And the model quoting his real words still confirms after it.
  await k.liveRunTool({ name: 'place_order', args: { heard: 'أكد الطلب' } });
  await wait(); await wait();
  check('his quoted yes still confirms after a Latin transcription', prepared(k) === 1);
}

console.log(out.join('\n'));
console.log(`\n${out.length - failed}/${out.length} checks passed`);
process.exit(failed ? 1 : 0);
