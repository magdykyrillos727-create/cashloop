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
import { toolDispatcher, orderWithTools } from './src/assistant.js';

const here = dirname(fileURLToPath(import.meta.url));
const FILE = '/tmp/cashloop-tools-test.db';
rmSync(FILE, { force: true });
const db = new Database(FILE);
for (const f of readdirSync(join(here, 'migrations')).filter((x) => x.endsWith('.sql')).sort()) {
  db.exec(readFileSync(join(here, 'migrations', f), 'utf8'));
}

// The migrations folder is behind production D1 on a few columns (products.cashback_kind and friends were
// added to the live table and never written as a migration). The test adds them so the search SQL can run;
// it changes nothing about the code under test.
{
  const have = new Set(db.prepare('PRAGMA table_info(products)').all().map((c) => c.name));
  for (const [n, t] of [['cashback_kind', 'TEXT'], ['cashback_value', 'INTEGER'], ['hidden', 'INTEGER'], ['name_en', 'TEXT']]) {
    if (!have.has(n)) db.exec(`ALTER TABLE products ADD COLUMN ${n} ${t}`);
  }
  const mh = new Set(db.prepare('PRAGMA table_info(merchants)').all().map((c) => c.name));
  for (const [n, t] of [['show_cashback', 'INTEGER DEFAULT 1'], ['emoji', 'TEXT']]) {
    if (!mh.has(n)) db.exec(`ALTER TABLE merchants ADD COLUMN ${n} ${t}`);
  }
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
    check('no price the invoice does not have', !/\d+\s*جنيه/.test(String(body.answer).replace(/راجع السلة وأكد/, '')), body.answer.slice(0, 70));
  } finally {
    globalThis.fetch = realFetch;
  }
}

// ── 4. One product keeps the single call: no tool round trip for a one-item sentence ───────────────
{
  const got = await orderWithTools(env, 'عايز بنادول اكسترا', []);
  check('a one-product sentence does not use the tool path', got === null);
}

console.log(out.join('\n'));
const failed = out.filter((l) => l.startsWith('FAIL'));
console.log(`\n${out.length - failed.length}/${out.length} passed`);
process.exit(failed.length ? 1 : 0);
