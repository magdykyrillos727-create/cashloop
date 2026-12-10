// Function calling on the Worker: the loop, the dispatcher, and a whole sentence with three products.
//   node cloudflare/test_tools.mjs
//
// The model is scripted, not called: the point is to prove the dispatch itself - that three products in
// one sentence become three searches and three cart adds in ONE turn, that every line's price comes from
// a row, and that an id the model was never shown cannot reach the invoice.
import { readdirSync, readFileSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
import worker from './src/index.js';
import { runToolLoop } from './src/tools.js';
import { toolDispatcher, orderWithTools, loadCart, saveCart, wantsTools } from './src/assistant.js';

const here = dirname(fileURLToPath(import.meta.url));
const FILE = '/tmp/cashloop-tools-test.db';
rmSync(FILE, { force: true });
const db = new Database(FILE);
for (const f of readdirSync(join(here, 'migrations')).filter((x) => x.endsWith('.sql')).sort()) {
  db.exec(readFileSync(join(here, 'migrations', f), 'utf8'));
}

const stmt = (sql) => {
  let a = [];
  const st = {
    bind(...x) { a = x; return st; },
    async first() { return db.prepare(sql).get(...a) ?? null; },
    async all() { return { results: db.prepare(sql).all(...a) }; },
    async run() { return { success: true, meta: db.prepare(sql).run(...a) }; },
  };
  return st;
};
const DB = { prepare: stmt };

db.prepare("INSERT INTO merchants(id,name,sector,sector_ar,cashback_bp,show_cashback,emoji) VALUES(1,'هايبر بني مزار','hyper','هايبر',300,1,'🛒')").run();
const shelf = [
  [9101, 'بنادول اكسترا 48 قرص', 10800, 'علبة', 'أدوية'],
  [9102, 'شامبو هيد اند شولدرز 400 مل', 14500, 'زجاجة', 'عناية'],
  [9103, 'ميرندا برتقال ١ لتر', 1500, 'لتر', 'مشروبات'],
  [9104, 'لبن جهينة كامل الدسم ١ لتر', 3200, 'لتر', 'ألبان'],
];
for (const [id, name, price, unit, category] of shelf) {
  db.prepare('INSERT INTO products(id,merchant_id,sku,name_ar,category,price_cents,unit,in_stock) VALUES(?,?,?,?,?,?,?,1)')
    .run(id, 1, 'SKU-' + id, name, category, price, unit);
}

const env = { DB, GEMINI_API_KEY: 'test-key', GEMINI_MODEL: 'gemini-test' };
const out = [];
const check = (name, ok, extra = '') => { out.push(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ' - ' + extra : ''}`); return ok; };

// ── 1. The loop itself: three calls in one turn, three results in one turn ──────────────────────────
{
  const seen = [];
  const dispatched = [];
  const script = [
    { parts: [
      { functionCall: { name: 'search_products', args: { query: 'أ' } } },
      { functionCall: { name: 'search_products', args: { query: 'ب' } } },
      { functionCall: { name: 'search_products', args: { query: 'ج' } } },
    ] },
    { parts: [{ functionCall: { name: 'add_to_cart', args: { product_id: 1, qty: 2 } } }] },
    { parts: [{ text: 'تمام' }] },
  ];
  let round = 0;
  const run = await runToolLoop({
    question: 'جملة',
    callModel: async (contents) => { seen.push(JSON.parse(JSON.stringify(contents))); return { ok: true, parts: script[round++].parts, model: 'gemini-test' }; },
    dispatch: async (name, args) => { dispatched.push(name); return { ok: 1 }; },
  });
  check('the loop ends on the text round', run.ok && run.text === 'تمام', `rounds ${run.rounds}`);
  check('three calls in one turn are three dispatches', dispatched.length === 4 && dispatched.slice(0, 3).every((x) => x === 'search_products'));
  const second = seen[1];
  const last = second[second.length - 1];
  check('all three results go back in ONE turn', last.role === 'user' && last.parts.length === 3 && last.parts.every((p) => p.functionResponse));
  check('the model turn is replayed as it came', second[second.length - 2].role === 'model' && second[second.length - 2].parts.length === 3);
}

// A spent deadline stops the loop before another model call: the voice screen is waiting.
{
  let calls = 0;
  const r = await runToolLoop({ question: 'x', deadline: Date.now() - 1, callModel: async () => { calls++; return { ok: true, parts: [{ text: 'a' }] }; }, dispatch: async () => ({}) });
  check('a spent deadline stops the loop before another call', !r.ok && r.reason === 'deadline' && calls === 0, `reason ${r.reason} calls ${calls}`);
}

// ── 2. The dispatcher: an id it never searched cannot be added, a searched one can ─────────────────
{
  const made = toolDispatcher(env, []);
  const bogus = await made.dispatch('add_to_cart', { product_id: 9101 });
  check('an unsearched id is refused', !!bogus.error && made.cart.size() === 0, JSON.stringify(bogus).slice(0, 60));
  const found = await made.dispatch('search_products', { query: 'بنادول اكسترا' });
  check('search returns the real row with its price', found.count > 0 && found.results[0].price_egp === '108.00', JSON.stringify(found.results[0] || {}).slice(0, 90));
  const added = await made.dispatch('add_to_cart', { product_id: found.results[0].product_id, qty: 2 });
  check('the searched id goes in at the row price', added.cart.total_egp === '216.00', added.cart.total_egp);
}

// ── 3. A whole sentence, through the Worker, with the model scripted ────────────────────────────────
{
  const realFetch = globalThis.fetch;
  const calls = [];
  let round = 0;
  const reply = (obj) => new Response(JSON.stringify(obj), { status: 200, headers: { 'content-type': 'application/json' } });
  globalThis.fetch = async (url, init) => {
    const u = String(url);
    if (!u.includes('generativelanguage')) return realFetch(url, init);
    const body = JSON.parse(init.body);
    if (!body.tools) {
      // The single-JSON fallback, if the tool path gives up.
      return reply({ candidates: [{ content: { parts: [{ text: '{"r":"","i":[],"rec":[]}' }] } }] });
    }
    round++;
    calls.push(body);
    if (round === 1) {
      return reply({ candidates: [{ content: { role: 'model', parts: [
        { functionCall: { name: 'search_products', args: { query: 'بنادول اكسترا' } } },
        { functionCall: { name: 'search_products', args: { query: 'شامبو هيد اند شولدرز' } } },
        { functionCall: { name: 'search_products', args: { query: 'ميرندا لتر' } } },
      ] } }], usageMetadata: { promptTokenCount: 100, candidatesTokenCount: 20, totalTokenCount: 120 } });
    }
    if (round === 2) {
      const last = body.contents[body.contents.length - 1].parts;
      const ids = last.map((p) => p.functionResponse.response.results[0].product_id);
      return reply({ candidates: [{ content: { role: 'model', parts: ids.map((id) => ({ functionCall: { name: 'add_to_cart', args: { product_id: id, qty: 1 } } })) } }], usageMetadata: { promptTokenCount: 200, candidatesTokenCount: 30, totalTokenCount: 230 } });
    }
    return reply({ candidates: [{ content: { role: 'model', parts: [{ text: 'ضفت بنادول اكسترا وشامبو هيد اند شولدرز وميرندا.' }] } }], usageMetadata: { promptTokenCount: 300, candidatesTokenCount: 40, totalTokenCount: 340 } });
  };
  try {
    const res = await worker.fetch(new Request('https://cashloop.test/api/assistant', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      // Every item carries the number the customer said next to it: the invoice guard holds any line whose
      // quantity was not spoken, and that rule is older than this change.
      body: JSON.stringify({ q: 'عايز ٢ بنادول اكسترا و١ شامبو هيد اند شولدرز و٣ ميرندا' }),
    }), env);
    const body = await res.json();
    check('the sentence is answered', res.status === 200, `status ${res.status}`);
    check('three products in one sentence become three lines', body.items.length === 3, `${body.items.length} lines: ${body.items.map((i) => i.name).join(' | ')}`);
    check('the invoice total is the shelf, not the model', body.total === 2 * 10800 + 14500 + 3 * 1500, `total ${body.total}`);
    check('each line carries the quantity he said', body.items.map((i) => i.qty).join(',') === '2,1,3', body.items.map((i) => `${i.name} x${i.qty}`).join(' | '));
    check('the cart was built by tools, and the trace says so', Array.isArray(body.tool_calls) && body.tool_calls.length === 6, JSON.stringify((body.tool_calls || []).map((c) => c.name)));
    check('the three searches were in the same turn', (body.tool_calls || []).slice(0, 3).every((c) => c.name === 'search_products'));
    check('the three adds came after them', (body.tool_calls || []).slice(3).every((c) => c.name === 'add_to_cart'));
    check('the confirm line is the code built one', /راجع السلة وأكد/.test(body.answer), body.answer.slice(0, 70));
    // The readback says the goods, the delivery and the number the button charges, and nothing else: every
    // price in the sentence is one the invoice has, and the last one spoken is what he pays.
    const spoken = [...String(body.answer).matchAll(/(\d+(?:[.,]\d+)?)\s*جنيه/g)].map((m) => Number(m[1].replace(',', '.')));
    const due = body.cash_to_pay != null ? body.cash_to_pay : body.total;
    const goods = Number(body.total || 0), delivery = Number(body.delivery_fee || 0);
    const real = [goods, delivery, goods + delivery, due, Number(body.cashback || 0)].map((n) => Math.round(n) / 100);
    check('the readback says what the invoice asks for',
      spoken.length >= 1 && spoken.every((n) => real.some((r) => Math.abs(r - n) < 0.5)) && Math.abs(spoken[spoken.length - 1] - due / 100) < 0.5,
      `${JSON.stringify(spoken)} vs due ${due}`);
    check('and no other price is spoken', spoken.every((n) => real.some((r) => Math.abs(r - n) < 0.5)), body.answer.slice(0, 110));
  } finally {
    globalThis.fetch = realFetch;
  }
}

// ── 4. One product keeps the single call: no tool round trip for a one-item sentence ───────────────
{
  const got = await orderWithTools(env, 'عايز بنادول اكسترا', []);
  check('a one-product sentence does not use the tool path', got === null);
}

// ── 5. The three tools he approved: invoice, alternatives, store info ─────────────────────────────
{
  const rows = [
    { id: 9101, name_ar: 'بنادول اكسترا 48 قرص', price_cents: 10800, unit: 'علبة', category: 'أدوية', merchant_id: 1, merchant_name: 'صيدلية الشفاء', merchant_sector: 'pharmacy', in_stock: 1 },
    { id: 9102, name_ar: 'شامبو هيد اند شولدرز 400 مل', price_cents: 14500, unit: 'زجاجة', category: 'عناية', merchant_id: 1, merchant_name: 'هايبر بني مزار', merchant_sector: 'hyper', in_stock: 1 },
    { id: 9103, name_ar: 'ميرندا برتقال ١ لتر', price_cents: 1500, unit: 'لتر', category: 'مشروبات', merchant_id: 1, merchant_name: 'هايبر بني مزار', merchant_sector: 'hyper', in_stock: 1 },
  ];
  const ctx = { wallet_cents: 0, pass: 0, delivery_fee: 2000, text: '' };

  const med = toolDispatcher(env, rows, ctx);
  const medOut = await med.dispatch('suggest_alternatives', { query: 'بنادول اكسترا', product_id: 9101 });
  check('a medicine gets no alternative', medOut.allowed === false && (medOut.alternatives || []).length === 0, JSON.stringify(medOut).slice(0, 80));
  check('the refusal says why', medOut.reason === 'medicine');

  const pharm = toolDispatcher(env, rows, { ...ctx, store_hint: 'pharmacy' });
  const pharmOut = await pharm.dispatch('suggest_alternatives', { query: 'شامبو' });
  check('a pharmacy shop gets no alternatives at all', pharmOut.allowed === false && (pharmOut.alternatives || []).length === 0);

  const food = toolDispatcher(env, rows, ctx);
  const foodOut = await food.dispatch('suggest_alternatives', { query: 'ميرندا', product_id: 9103 });
  check('a drink gets real alternatives', foodOut.allowed !== false && Array.isArray(foodOut.alternatives), JSON.stringify(foodOut).slice(0, 90));

  const inv = toolDispatcher(env, rows, { ...ctx, text: 'عايز ٢ ميرندا برتقال' });
  await inv.dispatch('search_products', { query: 'ميرندا' });
  await inv.dispatch('add_to_cart', { product_id: 9103, qty: 2 });
  const bill = await inv.dispatch('review_and_confirm_invoice', {});
  check('the invoice is built', bill.ok === true, JSON.stringify(bill).slice(0, 90));
  check('goods come from the row: 2 x 15 = 30', Number(bill.goods_egp) === 30, String(bill.goods_egp));
  check('delivery is the setting', Number(bill.delivery_egp) === 20, String(bill.delivery_egp));
  check('the total is goods + delivery', Number(bill.total_egp) === 50, String(bill.total_egp));
  check('the confirm line is the code built one', bill.confirm_line === 'راجع السلة وأكد', String(bill.confirm_line));

  const guard = toolDispatcher(env, rows, { ...ctx, text: 'عايز ميرندا من غير رقم' });
  await guard.dispatch('search_products', { query: 'ميرندا' });
  await guard.dispatch('add_to_cart', { product_id: 9103, qty: 1 });
  const held = await guard.dispatch('review_and_confirm_invoice', {});
  check('an unspoken quantity holds the invoice', held.ok === false && held.needs_review === true, JSON.stringify(held).slice(0, 90));

  const info = toolDispatcher(env, rows, ctx);
  await info.dispatch('search_products', { query: 'شامبو' });
  const facts = await info.dispatch('get_store_and_item_info', { product_id: 9102 });
  check('the item comes with its pack and price', facts.item && facts.item.pack === 'زجاجة' && Number(facts.item.price_egp) === 145, JSON.stringify(facts.item));
  check('the shop says whether it is open', facts.store && facts.store.open_now === 1, JSON.stringify(facts.store));
}

// ── 5. The cart outlives the sentence: the next one removes from the same basket ───
{
  const ctx = { wallet_cents: 0, pass: false, delivery_fee: 2000, cashback_bp: 300 };
  const who = { deviceId: 'dev-cart-test' };
  const rows = [{ id: 9104, name_ar: 'لبن جهينة', price_cents: 3200, unit: 'لتر', in_stock: 1, merchant_id: 1, merchant_name: 'h', merchant_sector: 'hyper' }];
  check('a sentence about the cart is worth the tools', wantsTools('شيل اللبن من السلة', rows) === true);
  check('one product with a row keeps the cheap path', wantsTools('عايز لبن', rows) === false);
  check('an item the shelf does not have still gets the tools', wantsTools('عايز حاجة مش موجودة', []) === true);
  const written = await saveCart(env, who, [{ product_id: 9104, qty: 2 }], 1);
  check('the basket is written to the open cart', written === true);
  const loaded = await loadCart(env, who);
  check('the next sentence reads the same basket', loaded.lines.length === 1 && loaded.lines[0].product_id === '9104' && loaded.lines[0].qty === 2, JSON.stringify(loaded.lines));
  check('the cart line brings its price from the product row', Number(loaded.rows[0].price_cents) === 3200, JSON.stringify(loaded.rows[0]));
  const d = toolDispatcher(env, [], { ...ctx, cartLines: loaded.lines, cartRows: loaded.rows, preIds: loaded.lines.map((l) => l.product_id) });
  const view0 = await d.dispatch('view_cart', {});
  check('view_cart shows the basket that was already there', view0.count === 1 && Number(view0.total_egp) === 64, JSON.stringify(view0));
  await d.dispatch('remove_from_cart', { product_id: 9104 });
  await saveCart(env, who, d.cart.lines(), 1);
  const after = await loadCart(env, who);
  check('removing the line leaves the cart empty', after.lines.length === 0, JSON.stringify(after.lines));
  const inv = toolDispatcher(env, rows, { ...ctx, text: 'شيل اللبن', cartLines: [{ product_id: '9104', qty: 2 }], cartRows: rows, preIds: ['9104'] });
  const bill = await inv.dispatch('review_and_confirm_invoice', {});
  check('a line already in the cart invoices without being said again', bill.ok === true && Number(bill.goods_egp) === 64, JSON.stringify(bill).slice(0, 140));
  const fresh = toolDispatcher(env, rows, { ...ctx, text: 'عايز لبن', preIds: [] });
  await fresh.dispatch('search_products', { query: 'لبن' });
  await fresh.dispatch('add_to_cart', { product_id: 9104, qty: 1 });
  const freshBill = await fresh.dispatch('review_and_confirm_invoice', {});
  check('a line with no spoken number is still held', freshBill.ok === false && freshBill.needs_review === true, JSON.stringify(freshBill).slice(0, 120));
}

console.log(out.join('\n'));
const failed = out.filter((l) => l.startsWith('FAIL'));
console.log(`\n${out.length - failed.length}/${out.length} passed`);
process.exit(failed.length ? 1 : 0);
