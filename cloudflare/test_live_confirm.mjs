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
  const drawerAddr = el(); drawerAddr.value = '';
  sandbox.__drawerAddr = drawerAddr;
  sandbox.document = { getElementById: (id) => (id === 'lv-structured' ? host : id === 'ai2' ? chat : id === 'addr' ? drawerAddr : null), createElement: () => el(), head: { appendChild() {} }, body: { children: [], appendChild(n) { if (n) { this.children.push(n); n.parentNode = this; } } }, querySelector: () => null, visibilityState: 'visible', addEventListener() {} };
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
}
const wait = () => new Promise((r) => setTimeout(r, 0));
// The app's own lines are written on the screen now; it never speaks.
const said = (p) => (p.__chat && p.__chat.children ? p.__chat.children.map((n) => String(n.textContent || '')) : []);
const textOf = (n) => (!n ? '' : [n.textContent, ...(n.children || []).map(textOf)].flat().join(' '));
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
  const before = said(k).length;
  const r = await k.liveRunTool({ name: 'place_order', args: { heard: 'وريني السلة' } });
  await wait();
  check('an armed invoice with a quote prepares', r?.status === 'confirm_shown' && blockedEvents(k).length === 0, `status ${r?.status}`);
  check('an armed invoice tells him what to say, once', said(k).length === before + 1 && /الفاتورة جاهزة، قول أيوه/.test(said(k).at(-1) || ''), `${said(k).length - before} new lines: ${said(k).at(-1)}`);
}
{
  const k = await openInvoice({ addr: '' });
  const r = await k.liveRunTool({ name: 'place_order', args: { heard: 'وريني السلة' } });
  await wait();
  check('a missing address is spoken, not swallowed', /عنوان التوصيل/.test(said(k).at(-1) || ''), said(k).at(-1));
  check('a missing address is in the trace', blockedEvents(k).includes('address_required'));
}
{
  const k = await openInvoice({ hasPriceOnRequest: true });
  const r = await k.liveRunTool({ name: 'place_order', args: { heard: 'وريني السلة' } });
  await wait();
  check('a price on request is spoken, not swallowed', /أسعار السلة/.test(said(k).at(-1) || ''), said(k).at(-1));
  check('a price on request is in the trace', blockedEvents(k).includes('quote_required'));
}
{
  const k = await openInvoice();
  k.cart.i = {}; k.saveCart();
  const r = await k.liveRunTool({ name: 'place_order', args: { heard: 'وريني السلة' } });
  await wait();
  check('an empty basket is spoken, not swallowed', /السلة فاضية/.test(said(k).at(-1) || ''), said(k).at(-1));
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
  check('a failed preparation is spoken with its reason', /مش متاحة|مقدرتش/.test(said(k).at(-1) || ''), said(k).at(-1));
  check('a failed preparation is in the trace', blockedEvents(k).includes('prepare_failed'));
  check('a failed preparation places nothing', prepared(k) === 0);
}

// ── the address, where he is ────────────────────────────────────────────────────────────────────────
{
  const k = await openInvoice({ addr: '' });
  const input = () => (typeof k.liveAddressField === 'function' ? k.liveAddressField() : null);
  const box = input();
  check('the invoice carries an address field when none is set', !!box, box ? 'input present' : 'no input');
  if (box) {
    box.value = '٥ شارع الجمهورية، المنيا';
    box.oninput();
    // The invoice is redrawn on every cart, quote and tool event (19 call sites), so a typed address has to survive
    // the redraw: the field used to be rebuilt each time and he could not type into it at all.
    k.liveRender();
    check('a redraw keeps the same address field', k.liveAddressField() === box, k.liveAddressField() === box ? 'same node' : 'a new node replaced it');
    check('and keeps what he typed', k.liveAddressField()?.value === box.value, JSON.stringify(k.liveAddressField()?.value));
    check('typing it writes the same address the drawer writes', k.localStorage.getItem('addr') === box.value, `value=${JSON.stringify(box.value)} ls=${JSON.stringify(k.localStorage.getItem('addr'))} hasOninput=${typeof box.oninput}`);
  }
  const before = said(k).length;
  const r = await k.liveRunTool({ name: 'place_order', args: { heard: 'وريني السلة' } });
  await wait();
  check('with the address typed in the invoice the order prepares', r?.status === 'confirm_shown' && !blockedEvents(k).includes('address_required'), `status ${r?.status}`);
  check('and nothing had to be said about a missing address', said(k).length === before + 1 && /الفاتورة جاهزة/.test(said(k).at(-1) || ''), said(k).at(-1));
}
{
  const k = await openInvoice({ addr: '' });
  for (let i = 0; i < 4; i++) { await k.liveRunTool({ name: 'place_order', args: { heard: 'وريني السلة' } }); await wait(); }
  const addressLines = said(k).filter((t) => /عنوان التوصيل/.test(t)).length;
  check('the missing-address sentence is written once, not once per attempt', addressLines === 1, `${addressLines} lines over 4 attempts`);
  check('and the attempts are still traced', blockedEvents(k).filter((r) => r === 'address_required').length === 4, blockedEvents(k).join(','));
}

// ── the app does not speak ─────────────────────────────────────────────────────────────────────────
{
  const k = await openInvoice({ addr: '' });
  await k.liveRunTool({ name: 'place_order', args: { heard: 'وريني السلة' } });
  await wait(); await wait();
  check('the app never asks the TTS route for audio', k.__calls.filter((c) => /\/tts$/.test(String(c.url))).length === 0, `${k.__calls.filter((c) => /\/tts$/.test(String(c.url))).length} TTS calls`);
  check('and it never speaks with the phone voice either', k.__spoken.length === 0, k.__spoken.join(' | '));
  check('the missing-address line is written on the screen', /عنوان التوصيل/.test(textOf(k.__chat)), textOf(k.__chat).slice(-90));
}

// ── the field is on the screen he is looking at, and the line is said by the model ──────────────────
{
  const k = await openInvoice({ addr: '' });
  const bar = k.liveAddressField ? k.liveAddressField() : null;
  // The owner's instruction (15 Dec): the field is asked for where he confirms, above the button that needs it. It used
  // to live in a bar above the composer, out of sight of «أكّد الطلب», which then answered about a field he could not see.
  check('with no address the field sits inside the invoice, in the address box', !!bar && bar.parentNode && bar.parentNode.className === 'lv-addr-box', bar ? `parent ${bar.parentNode && bar.parentNode.className}` : 'no field');
  check('and the old bar above the composer is gone, so there is one field', !(k.document.querySelector && k.document.querySelector('.lv-addr-bar')), 'lv-addr-bar present: ' + String(!!(k.document.querySelector && k.document.querySelector('.lv-addr-bar'))));
  const r = await k.liveRunTool({ name: 'place_order', args: { heard: 'وريني السلة' } });
  await wait();
  check('a blocked address still prepares nothing', blockedEvents(k).includes('address_required') && k.__calls.filter((c) => String(c.url).endsWith('/live/prepare-order')).length === 0, `${blockedEvents(k).join(',')} / ${k.__calls.filter((c) => String(c.url).endsWith('/live/prepare-order')).length} prepare calls`);
  const spokenLine = /عنوان التوصيل/.test(k.liveLastModelSay ? k.liveLastModelSay() : '');
  check('the app writes the missing-address line and hands the same words to the model', spokenLine, k.liveLastModelSay ? k.liveLastModelSay() : 'nothing');
  check('and the app still makes no sound of its own', k.__spoken.length === 0 && k.__calls.filter((c) => /\/tts$/.test(String(c.url))).length === 0, `${k.__spoken.length} spoken, ${k.__calls.filter((c) => /\/tts$/.test(String(c.url))).length} tts`);
  bar.value = '٥ شارع الجمهورية، المنيا';
  bar.oninput();
  check('typing it takes the bar away', !k.liveAddressField(), k.liveAddressField() ? 'still there' : 'gone');
  const before = prepared(k);
  const r2 = await k.liveRunTool({ name: 'place_order', args: { heard: 'أكد الطلب' } });
  await wait(); await wait();
  const blockedAfter = blockedEvents(k).filter((x) => x === 'address_required').length;
  check('and the same place_order now passes without address_required', blockedAfter === 1 && prepared(k) - before === 1, `${blockedAfter} address blocks in the session, ${prepared(k) - before} confirm calls`);
  const body = k.__calls.filter((c) => String(c.url).endsWith('/live/prepare-order')).pop();
  check('the address that was typed is the address sent with the order', !!body && JSON.parse(body.opts.body).address === '٥ شارع الجمهورية، المنيا', body ? JSON.parse(body.opts.body).address : 'no prepare call');
}

// ── the phrasings the model actually quotes ─────────────────────────────────────────────────────────
for (const yes of ['تأكيد الطلب', 'اكيد الطلب', 'أأكد الطلب', 'تأكيد']) {
  const k = await openInvoice();
  const before = prepared(k);
  await k.liveRunTool({ name: 'place_order', args: { heard: yes } });
  await wait(); await wait();
  check(`«${yes}» is a yes and places once`, prepared(k) - before === 1, `confirm calls ${prepared(k) - before}`);
}

// ── a yes is a yes in either script ─────────────────────────────────────────────────────────────────
// His trace came back «Ayo» for «أيوه», and the page answered «مش متأكد» on a yes he had already said.
for (const yes of ['Ayo', 'أيوة', 'ايوا', 'تمام']) {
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

// ── the Latin line never becomes a query the shelf is asked ─────────────────────────────────────────
{
  const k = makePage();
  const searches = () => k.__calls.filter((c) => /live\/search/.test(c.url)).map((c) => decodeURIComponent(c.url));
  simulated(k, 'a esclerose');
  await wait();
  await k.liveRunTool({ name: 'search_products', args: {} }); // the model sent no query of its own
  check('a Latin transcription never becomes a search query', !searches().some((u) => /esclerose/i.test(u)), searches().join(' | ') || 'no search sent');
  await k.liveRunTool({ name: 'search_products', args: { q: 'كلوروز' } });
  check('the Arabic query the model sends is still what gets searched', searches().some((u) => /كلوروز/.test(u)), searches().at(-1));
}

console.log(out.join('\n'));
console.log(`\n${out.length - failed}/${out.length} checks passed`);
process.exit(failed ? 1 : 0);
