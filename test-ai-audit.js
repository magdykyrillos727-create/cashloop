// The AI audit. Two questions, both answered in numbers:
//   1. Is every database call the assistant makes wired to the real schema? Every statement it prepares while
//      answering is captured and checked by SQLite itself, so a wrong table name or a guessed column fails here.
//   2. Does it ask instead of guessing? Every phrasing in the corpus and in src/phrasings.js is run for real,
//      and a phrasing it does not understand must ask, and must not fill the cart.
const C = require('./src/core');
const { seed } = require('./src/seed');
const T = require('./src/tools');
const corpus = require('./src/corpus');
const phrasings = require('./src/phrasings');
const { buildSets } = require('./src/phrasing-sets');

// ---- every function call the assistant makes is checked against its own declared contract ----
// The tool specs are the contract: an undeclared argument is a guessed field, and a missing required one is a
// call that cannot mean what it says. This is the half of his complaint that is about arguments, not columns.
const SPECS = new Map(T.TOOL_SPECS.map(s => [s.name, s]));
const calls = [];
const realRunTool = T.runTool;
T.runTool = (name, args, ctx) => { calls.push({ name, args: args || {} }); return realRunTool(name, args, ctx); };
const A = require('./src/voice');   // required after the patch, so the assistant uses the checked runner

const db = C.open(); seed(db);

// ---- capture every statement the assistant prepares, and let SQLite judge it against the real schema ----
const seen = new Map();          // sql -> { n, error }
const realPrepare = db.prepare.bind(db);
db.prepare = (sql) => {
  const key = String(sql).replace(/\s+/g, ' ').trim();
  if (!seen.has(key)) {
    try { realPrepare(key); seen.set(key, { n: 0, error: null }); }
    catch (e) { seen.set(key, { n: 0, error: e.message }); }
  }
  seen.get(key).n++;
  return realPrepare(sql);
};

const newCustomer = phone => C.addCustomer(db, phone, 'عميل ' + phone).id;
// the built sets: hundreds of sentences from the shop's own catalogue, each with its expected outcome
const built = buildSets(db, { max: 4000 });   // the full corpus is test-phrasings.js; this audit keeps a fast sample
const pending = cid => db.prepare('SELECT kind FROM pending_questions WHERE customer_id=?').get(cid) || null;
const asked = (spoken, p) => !!p || /[?؟]/.test(String(spoken || '')) || /مش فاهم|مش فاهمة|تقولي مثلاً/.test(String(spoken || ''));
// a cart line carries the product id, not its name, so the name is read back from the catalogue
const nameOf = it => { const p = db.prepare('SELECT name_ar, name FROM products WHERE id=?').get(it.product_id) || {}; return String(p.name_ar || p.name || ''); };

(async () => {
  let steps = 0, cases = 0, bad = [], askedOk = 0, cartMoved = 0;
  let n = 0;
  for (const c of corpus) {
    cases++;
    const cid = newCustomer('0130000' + String(3000 + n++));
    let cart = { merchant_id: null, items: [] };
    try {
      for (const st of c.steps) {
        steps++;
        const before = (cart.items || []).length;
        const r = await A.handle(db, { customer_id: cid, text: st.say, cart });
        cart = r.cart || cart;
        if (st.asks && !(pending(cid) && pending(cid).kind === st.asks)) bad.push(`${c.id}: "${st.say}" did not ask ${st.asks}`);
        if (st.cart && (cart.items || []).length !== st.cart.length) bad.push(`${c.id}: "${st.say}" cart ${(cart.items || []).length} != ${st.cart.length}`);
        if ((cart.items || []).length > before) cartMoved++;
        if (!r || typeof r.spoken !== 'string' || !r.spoken.length) bad.push(`${c.id}: "${st.say}" answered nothing`);
      }
    } catch (e) { bad.push(`${c.id}: ${e.message}`); }
  }

  // ---- the phrasings: a phrasing it does not understand asks, and never fills the cart ----
  for (const ph of [...phrasings, ...built]) {
    steps++;
    const cid = newCustomer('0140000' + String(4000 + n++));
    const cart = { merchant_id: null, items: [] };
    try {
      const r = await A.handle(db, { customer_id: cid, text: ph.say, cart });
      const items = ((r.cart || cart).items || []).length;
      if (ph.kind === 'ask') { if (!asked(r.spoken, pending(cid))) bad.push(`"${ph.say}": expected a question, said: ${r.spoken}`); else askedOk++; }
      if (ph.kind === 'no-cart') {
        if (items > 0 && !ph.known) bad.push(`"${ph.say}": filled the cart with ${items} item(s): ${r.spoken}`);
        if (!r || typeof r.spoken !== 'string' || !r.spoken.length) bad.push(`"${ph.say}": answered nothing`);
      }
      if (ph.kind === 'ingredient') {
        // an ingredient lists the stocked medicines that carry it and leaves the cart alone until he picks one
        if (items > 0) bad.push(`"${ph.say}": an ingredient must not add anything on its own, but the cart has ${items} item(s)`);
        else if (/^\s*مفيش|مفيش عندنا/.test(String(r.spoken || '')) || !String(r.spoken || '').includes(ph.has)) bad.push(`"${ph.say}": should list the medicines that contain it (including ${ph.has}), said: ${r.spoken}`);
        else if (!pending(cid)) bad.push(`"${ph.say}": the list must wait for his pick`);
      }
      if (ph.kind === 'unavailable') {
        // the strict shelf rule: not on the shelf under that name means an empty cart and a plain "not available"
        if (items > 0) bad.push(`"${ph.say}": filled the cart with ${items} item(s) for a product that is not on the shelf: ${r.spoken}`);
        else if (!/مفيش/.test(String(r.spoken || ''))) bad.push(`"${ph.say}": should say it is not available, said: ${r.spoken}`);
      }
      if (ph.kind === 'cart') {
        if (ph.lines && items !== ph.lines && !ph.known) bad.push(`"${ph.say}": expected ${ph.lines} lines in the cart, got ${items}`);
        if (!items && !ph.known) bad.push(`"${ph.say}": expected the item in the cart, said: ${r.spoken}`);
        if (!items && ph.known) { /* counted as a known open defect, not a pass */ }
        else if (ph.has && !((r.cart || cart).items || []).some(i => nameOf(i).includes(ph.has))) bad.push(`"${ph.say}": cart holds ${((r.cart || cart).items || []).map(nameOf).join(' | ')}, wanted ${ph.has}`);
      }
    } catch (e) { bad.push(`"${ph.say}": ${e.message}`); }
  }

  // ---- the call audit ----
  const violations = [];
  const usedTools = new Set();
  for (const c of calls) {
    const spec = SPECS.get(c.name);
    if (!spec) { violations.push(`unknown tool ${c.name}`); continue; }
    usedTools.add(c.name);
    const props = (spec.parameters && spec.parameters.properties) || {};
    for (const [k, v] of Object.entries(c.args)) {
      if (k === 'db' || k === 'customer_id' || k === 'cart') continue;         // the runner's own context
      if (!(k in props)) { violations.push(`${c.name}: undeclared argument ${k}`); continue; }
      const want = props[k].type;
      if (v === null || v === undefined) continue;                              // an optional argument left empty
      if (want === 'number' && typeof v !== 'number') violations.push(`${c.name}.${k}: expected number, got ${typeof v} ${JSON.stringify(v).slice(0, 160)}`);
      if (want === 'string' && typeof v !== 'string') violations.push(`${c.name}.${k}: expected string, got ${typeof v}`);
    }
    for (const req of (spec.parameters && spec.parameters.required) || []) {
      if (!(req in c.args) || c.args[req] === undefined || c.args[req] === null) violations.push(`${c.name}: missing required ${req}`);
    }
  }

  const statements = seen.size;
  const broken = [...seen.entries()].filter(([, v]) => v.error);
  // coverage per capability: a capability with one phrasing is thin cover, and the report says so
  const caps = {};
  for (const ph of [...phrasings, ...built]) { caps[ph.cap] = caps[ph.cap] || { phrasings: 0, ask: 0, no_cart: 0, cart: 0 };
    caps[ph.cap].phrasings++; caps[ph.cap][ph.kind.replace('-', '_')]++; }
  const report = {
    capabilities: caps,
    corpus_cases: cases, steps_run: steps, phrasings: phrasings.length + built.length,
    asked_instead_of_guessing: askedOk, cart_filled_from_corpus: cartMoved,
    known_open_defects: [...phrasings, ...built].filter(p => p.known).length,
    tool_calls: calls.length, tools_declared: SPECS.size, tools_used: usedTools.size, tools_not_exercised: [...SPECS.keys()].filter(k => !usedTools.has(k)),
    call_contract_violations: violations.length,
    statements_checked_against_schema: statements,
    statements_not_matching_schema: broken.length,
    failures: bad.length,
  };
  console.log(JSON.stringify(report, null, 2));
  if (broken.length) console.error('schema mismatches:\n - ' + broken.map(([sql, v]) => `${v.error} :: ${sql.slice(0, 160)}`).join('\n - '));
  if (bad.length) console.error('behaviour failures:\n - ' + bad.join('\n - '));
  const unexercised = [...SPECS.keys()].filter(k => !usedTools.has(k));
  if (unexercised.length) violations.push(`function never exercised by any phrasing: ${unexercised.join(', ')}`);
  if (violations.length) console.error('call contract violations:\n - ' + violations.join('\n - '));
  if (bad.length || broken.length || violations.length) process.exit(1);
})().catch(e => { console.error(e); process.exit(1); });
