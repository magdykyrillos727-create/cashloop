// A meal's size is a choice with its own price, and it has to survive the card, the cart and the invoice.
//
// The storefront keeps the basket in this browser (localStorage.cart = {m, i:{"merchant:product": qty}}) and
// the order is placed from those lines. The voice tools used to call the server's /cart rows instead, so a
// line the voice added never reached the cart bar, and a line the voice removed stayed on screen. This test
// drives the tools exactly as the page does and checks the basket, the persistence and where prices come from.
//
//   node cloudflare/test_live_cart.mjs
import { readFileSync, readdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import Database from 'better-sqlite3';
import worker from './src/index.js';

const here = dirname(fileURLToPath(import.meta.url));
const out = [];
let failed = 0;
const check = (name, ok, extra = '') => { if (!ok) failed++; out.push(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ' - ' + extra : ''}`); return ok; };

// ── a page, small enough to hold ────────────────────────────────────────────────────────────────────────
let scrollLog = [];
function makePage({ quoteFails = false, ordered = true, liveFetch } = {}) {
  scrollLog = [];
  const store = new Map();
  const calls = [];
  const sandbox = {};
  sandbox.window = sandbox;
  sandbox.console = console;
  Object.assign(sandbox,{setTimeout,clearTimeout,AbortController});
  sandbox.localStorage = {
    getItem: (k) => k === 'cl_token' && liveFetch ? 'local-live-token' : store.get(k) || null,
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  };
  const spoken = []; sandbox.ai2SpeakDevice = (text, done) => { spoken.push(text); done?.(); return true; };
  sandbox.localStorage.addr = 'عنوان الاختبار';
  const el = () => ({ parentNode:null, setAttribute(key,value){this[key]=value;}, getAttribute(key) { return this[key] || null; }, children: [], replaceChildren(){ this.children=[]; }, textContent: '', innerHTML: '', className: '', style: {setProperty(){}}, scrollTop: 0, scrollHeight: 0,
    appendChild(n) { if(n) { this.children.push(n); n.parentNode=this; } },
    insertBefore(n,b){this.children.splice(this.children.indexOf(b),0,n);n.parentNode=this;}, append() {},
    remove() { if(this.parentNode) this.parentNode.children=this.parentNode.children.filter(n=>n!==this); },
    scrollIntoView(opts){ this.__scrolled = opts || true; scrollLog.push(String(this.textContent || '')); }, getBoundingClientRect(){return {top:0};},
    classList: { add() {}, remove() {}, toggle() {} }, querySelector: () => null,
    querySelectorAll(sel){return this.children.filter(n=>n.className.split(/\s+/).includes(sel.slice(1)));} });
  sandbox.innerHeight=844;
  sandbox.__scrolls = scrollLog;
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
  sandbox.saveCart = () => { store.set('cart', JSON.stringify(sandbox.cart)); sandbox.localStorage.setItem('cart', JSON.stringify(sandbox.cart)); };
  sandbox.cartBar = () => { sandbox.__barCalls = (sandbox.__barCalls || 0) + 1; };
  sandbox.cartRedraw = async () => { sandbox.__redrawCalls = (sandbox.__redrawCalls || 0) + 1; };

  sandbox.__host = host; sandbox.__chat = chat; sandbox.__spoken = spoken;
  sandbox.fetch = async (url, opts = {}) => {
    calls.push({ url, opts });
    if (liveFetch) return liveFetch(url, opts);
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

  const src = readFileSync(join(here, 'site', 'live.js'), 'utf8').replace('  window.liveRunTool = runTool;', '  window.liveRunTool = runTool; window.testContent = onContent; window.testCloseInvoice = closeInvoice;');
  vm.createContext(sandbox);
  vm.runInContext(readFileSync(join(here,'site','quote.js'),'utf8'), sandbox);
  vm.runInContext(src, sandbox, { filename: 'live.js' });
  return sandbox;
}

// Drive actual completed customer transcriptions without a provider session.
// The app's own lines are written on the screen and never spoken, so "what the app said" is the chat.
const said = (p) => (p.__chat && p.__chat.children ? p.__chat.children.map((n) => String(n.textContent || '')) : []);
const simulated = (p, text) => vm.runInContext(`testContent({ inputTranscription: { text: ${JSON.stringify(text)} }, turnComplete: true })`, p);
const wait = () => new Promise(r => setTimeout(r, 0));

// ── the shelf: a pizza with two sizes, a shirt with three fits, a drug with strip and box ────────────────
const DBFILE = '/tmp/cashloop-live-sizes.db';
rmSync(DBFILE, { force: true });
const db = new Database(DBFILE);
for (const f of readdirSync(join(here, 'migrations')).filter((x) => x.endsWith('.sql')).sort()) db.exec(readFileSync(join(here, 'migrations', f), 'utf8'));
const stmt = (sql) => { let a = []; const st = { bind(...x) { a = x; return st; }, async first() { return db.prepare(sql).get(...a) ?? null; }, async all() { return { results: db.prepare(sql).all(...a) }; }, async run() { return { success: true, meta: db.prepare(sql).run(...a) }; } }; return st; };
const DB = { prepare: stmt, async batch(l) { for (const s of l) await s.run(); return []; } };
const now = new Date().toISOString();
// The page harness sends this token for every live call, so the owner's row carries it.
db.prepare('INSERT INTO users(id,phone,name,created_at,active,token,token_issued_at) VALUES(?,?,?,?,1,?,?)').run('u-owner','01000000001','owner',now,'local-live-token',now);
db.prepare("INSERT INTO merchants(id,name,sector,sector_ar,cashback_bp,show_cashback,emoji) VALUES(7,'زينجر بني مزار','restaurant','مطعم',200,1,'🍕')").run();
db.prepare("INSERT INTO merchants(id,name,sector,sector_ar,cashback_bp,show_cashback,emoji) VALUES(4,'محل الأناقة للملابس','clothes','ملابس',200,1,'👕')").run();
db.prepare("INSERT INTO merchants(id,name,sector,sector_ar,cashback_bp,show_cashback,emoji) VALUES(3,'صيدلية الشفاء','pharmacy','صيدلية',200,1,'💊')").run();
const product = (id, mid, name, unit, price, cat) => db.prepare("INSERT INTO products(id,merchant_id,sku,name_ar,category,unit,price_cents,in_stock,hidden) VALUES(?,?,?,?,?,?,?,1,0)").run(id, mid, 'S' + id, name, cat, unit, price);
const variant = (id, pid, size, price) => db.prepare("INSERT INTO product_variants(id,product_id,size,price_cents,stock) VALUES(?,?,?,?,999)").run(id, pid, size, price);
product(11792, 7, 'بيتزا فاهيتا', 'وسط', 16000, 'بيتزا');
variant(87, 11792, 'وسط', 16000); variant(88, 11792, 'كبير', 19000);
product(9001, 4, 'تيشيرت قطن', 'قطعة', 25000, 'تيشيرتات');
variant(901, 9001, 'S', 25000); variant(902, 9001, 'M', 25000); variant(903, 9001, 'L', 25000);
product(5001, 3, 'كلير اير 10 مجم', 'علبة', 4500, 'أدوية');
variant(501, 5001, 'شريط', 1200); variant(502, 5001, 'علبة', 4500);

const env = { DB, LIVE_TEST: '1', GEMINI_API_KEY: 'test-key' };
// The page asks the real Worker for the search, so the sizes and the cart rules are the shipped ones; the quote and
// the preparation are stubbed so the test can read exactly what was asked for, size and all.
const stub = async (url, opts = {}) => {
  const body = JSON.parse(opts.body || '{}');
  const items = body.items || [];
  const lines = items.map((i) => ({ product_id: i.product_id, variant_id: i.variant_id || null, name: 'بيتزا فاهيتا', price: Number(i.variant_id) === 88 ? 19000 : 16000, qty: i.qty || 1, line: (Number(i.variant_id) === 88 ? 19000 : 16000) * (i.qty || 1) }));
  const subtotal = lines.reduce((a, l) => a + l.line, 0);
  const quote = { subtotal, delivery_fee: 2000, delivery_due: 2000, cash_to_pay: subtotal + 2000, new_cashback: 0, missing: [], has_price_on_request: false, stores: lines.length ? [{ id: 7, name: 'زينجر', lines }] : [] };
  if (String(url).includes('/live/prepare-order')) return { ok: true, status: 200, json: async () => ({ intent_id: 'oi-sizes', quote }) };
  return { ok: true, status: 200, json: async () => quote };
};
const liveFetch = (url, opts = {}) => (String(url).includes('/live/search') ? worker.fetch(new Request(url, opts), env) : stub(url, opts));
const page = () => { const k = makePage({ liveFetch }); k.__store.set('cl_token', 'tok-owner'); return k; };
const find = (n, cls) => { if (!n) return []; const hit = String(n.className || '').split(/\s+/).includes(cls) ? [n] : []; return hit.concat(...(n.children || []).map((c) => find(c, cls))); };
const textOf = (n) => n ? [n.textContent, ...(n.children || []).map(textOf)].join(' ') : '';

// 1. The search carries both sizes, with their own prices.
{
  const k = page();
  const r = await k.liveRunTool({ name: 'search_products', args: { q: 'بيتزا فاهيتا' } });
  const item = (r.items || [])[0] || {};
  const vs = item.variants || [];
  check('the pizza comes back with both sizes', vs.length === 2 && vs.map((v) => v.size).join(',') === 'وسط,كبير', JSON.stringify(vs.map((v) => [v.size, v.price_egp])));
  check('and each size carries its own price', vs[0]?.price_egp === 160 && vs[1]?.price_egp === 190, `${vs[0]?.price_egp} / ${vs[1]?.price_egp}`);
  // 2. The card offers them as taps and adds nothing until one is picked.
  const chips = find(k.__host, 'lv-size');
  check('the card shows a tap for each size', chips.length === 2 && chips.map((c) => c.textContent).join(',') === 'وسط,كبير', chips.map((c) => c.textContent).join(','));
  const addBtn = find(k.__host, 'lv-add').find((b) => /اختار الحجم|أضف/.test(b.textContent));
  check('and adding waits for the size', !!addBtn && addBtn.disabled === true && /اختار الحجم/.test(addBtn.textContent), addBtn ? `${addBtn.textContent} disabled=${addBtn.disabled}` : 'no button');
  // 3. Picking the large one moves the price, then adds that size and only that size.
  chips[1].onclick();
  const priceNode = find(k.__host, 'lv-price')[0];
  check('picking كبير moves the card price to 190', priceNode && /190\.00/.test(priceNode.textContent), priceNode && priceNode.textContent);
  addBtn.onclick();
  await wait();
  check('the cart holds the large one under its own variant id', k.cart.i['7:11792:88'] === 1, JSON.stringify(k.cart.i));
  check('and no line without a size was written', !('7:11792' in k.cart.i), JSON.stringify(k.cart.i));
  // 4. The quote and the invoice are for that size.
  await k.liveRunTool({ name: 'read_cart' });
  await wait();
  const quoteCall = k.__calls.filter((c) => /\/quote/.test(String(c.url))).pop();
  const quoted = quoteCall ? JSON.parse(quoteCall.opts.body || '{}').items || [] : [];
  check('the quote asks for the size that was picked', quoted.some((i) => Number(i.variant_id) === 88), JSON.stringify(quoted));
}

// 5. He says the size: the row comes back as that size, at that size's price.
{
  const k = page();
  const r = await k.liveRunTool({ name: 'search_products', args: { q: 'بيتزا فاهيتا كبير' } });
  const item = (r.items || [])[0] || {};
  check('«بيتزا فاهيتا كبير» is the large one', Number(item.variant_id) === 88 && item.size === 'كبير' && item.price_egp === 190, `${item.variant_id} ${item.size} ${item.price_egp}`);
  check('and it is not answered with the medium price', item.price_egp !== 160, String(item.price_egp));
}

// 6. The model can add a named size, and is refused when it names none of two.
{
  const k = page();
  await k.liveRunTool({ name: 'search_products', args: { q: 'بيتزا فاهيتا' } });
  simulated(k, 'عايز بيتزا فاهيتا');
  const none = await k.liveRunTool({ name: 'add_to_cart', args: { product_id: 11792, heard: 'ضيف' } });
  check('adding with no size is refused and the sizes are offered', none.status === 'size_required' && (none.sizes || []).length === 2 && !Object.keys(k.cart.i).length, `${none.status} ${JSON.stringify(none.sizes)}`);
  simulated(k, 'ضيف الكبير');
  const big = await k.liveRunTool({ name: 'add_to_cart', args: { product_id: 11792, variant_id: 88, heard: 'ضيف الكبير' } });
  check('adding the size he named writes that line', big.added === 1 && k.cart.i['7:11792:88'] === 1, JSON.stringify(k.cart.i));
  const wrong = await k.liveRunTool({ name: 'add_to_cart', args: { product_id: 11792, variant_id: 999, heard: 'ضيف' } });
  check('a size the dish does not have is refused, never swapped', wrong.status === 'size_not_found' && !('7:11792:999' in k.cart.i), wrong.status);
}

// 7. A shirt's S/M/L is a fit, not a meal size: the shop's sizes are shown, but nothing is priced as a meal size.
{
  const k = page();
  const r = await k.liveRunTool({ name: 'search_products', args: { q: 'تيشيرت قطن' } });
  const item = (r.items || [])[0] || {};
  check('a shirt keeps its own price', item.price_egp === 250, String(item.price_egp));
  check('and its fits are not read as meal sizes, so no size was chosen for him', !item.variant_id && !item.size, `${item.variant_id} ${item.size}`);
}

// 8. The invoice line carries the size and the size's price.
{
  const k = page();
  await k.liveRunTool({ name: 'search_products', args: { q: 'بيتزا فاهيتا' } });
  k.cart.i['7:11792:88'] = 1; k.cart.m = 7;
  simulated(k, 'وريني السلة');
  await k.liveRunTool({ name: 'show_invoice', args: { heard: 'وريني السلة' } });
  await wait(); await wait();
  await k.liveRunTool({ name: 'place_order', args: { heard: 'أكد الطلب' } });
  await wait(); await wait();
  const prep = k.__calls.filter((c) => String(c.url).endsWith('/live/prepare-order')).pop();
  const body = prep ? JSON.parse(prep.opts.body || '{}') : null;
  check('the invoice is prepared for the size that is in the basket', !!body && (body.items || []).some((i) => Number(i.variant_id) === 88), body ? JSON.stringify(body.items) : 'no prepare call');
}

console.log(out.join('\n'));
const fails = out.filter((l) => l.startsWith('FAIL')).length;
console.log(`\n${out.length - fails}/${out.length} checks passed`);
process.exit(fails ? 1 : 0);
