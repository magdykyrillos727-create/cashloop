// The generated corpus, run for real: tens of thousands of sentences from the shop's own catalogue, split into
// shards that run side by side, each sentence checked against the outcome it must produce.
//
//   node test-phrasings.js                 the parent: builds the cases, runs the shards, prints the numbers
//   node test-phrasings.js --worker i N f  one shard: runs its slice and writes its result to file f
//
// The slice is taken by index, not by chunk, so every shard sees the same list and the split is stable.
const { fork } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const SHARDS = Math.max(1, Number(process.env.SHARDS || Math.min(8, os.cpus().length || 4)));
const MAX = Number(process.env.CASES || 40000);
// A slice of the corpus can be run on its own (CASES + OFFSET) so a long pass can be split across calls
// without changing which cases are in it: the list is built once and cut by position.
const OFFSET = Number(process.env.OFFSET || 0);
// Cases that are known to be wrong today. They are counted and printed as known open defects, never as
// passes, and each one carries the reason it is still open. The list only shrinks.
let KNOWN = {};
try { KNOWN = require('./known-open.json'); } catch (e) { KNOWN = {}; }
const FAILS_OUT = process.env.FAILS_OUT || null;

function runSlice(shard, shards) {
  const C = require('./src/core');
  const { seed } = require('./src/seed');
  const T = require('./src/tools');
  const calls = new Map();
  const realRunTool = T.runTool;
  T.runTool = (name, args, ctx) => { calls.set(name, (calls.get(name) || 0) + 1); return realRunTool(name, args, ctx); };
  const A = require('./src/voice');
  const { buildSets } = require('./src/phrasing-sets');

  const db = C.open();
  seed(db);
  const cases = buildSets(db, { max: MAX + OFFSET }).slice(OFFSET, MAX + OFFSET).filter((_, i) => i % shards === shard);

  const pending = cid => db.prepare('SELECT kind FROM pending_questions WHERE customer_id=?').get(cid) || null;
  const asked = (spoken, p) => !!p || /[?؟]/.test(String(spoken || '')) || /مش فاهم|مش فاهمة|تقولي مثلاً/.test(String(spoken || ''));
  const nameOf = it => { const p = db.prepare('SELECT name_ar, name FROM products WHERE id=?').get(it.product_id) || {}; return String(p.name_ar || p.name || ''); };

  return (async () => {
    const byCap = {}; const fails = []; let steps = 0;
    let n = 0;
    // A customer per sentence is 40,000 accounts for no gain: a pool is reused and its open question is
    // cleared between cases, so every sentence still starts from an empty basket and nothing to answer.
    const pool = [];
    for (let i = 0; i < 40; i++) pool.push(C.addCustomer(db, '015' + String(shard) + '0000' + String(10000 + i), 'عميل ' + i).id);
    for (const c of cases) {
      steps++;
      const cap = (byCap[c.cap] = byCap[c.cap] || { cases: 0, pass: 0, fail: 0 });
      cap.cases++;
      const cid = pool[n++ % pool.length];
      db.prepare('DELETE FROM pending_questions WHERE customer_id=?').run(cid);
      const cart = { merchant_id: null, items: [] };
      const fail = msg => {
        if (KNOWN[c.say]) { cap.known = (cap.known || 0) + 1; return; }
        cap.fail++; fails.push({ cap: c.cap, say: c.say, why: msg });
      };
      try {
        const r = await A.handle(db, { customer_id: cid, text: c.say, cart });
        const items = ((r.cart || cart).items || []).length;
        const spoken = String((r && r.spoken) || '');
        if (!spoken) { fail('answered nothing'); continue; }
        if (c.kind === 'ask') {
          if (!asked(spoken, pending(cid))) fail(`expected a question, said: ${spoken}`);
          else cap.pass++;
        } else if (c.kind === 'no-cart') {
          if (items > 0) fail(`filled the cart with ${items} item(s): ${spoken}`);
          else cap.pass++;
        } else if (c.kind === 'cart') {
          if (c.lines && items !== c.lines) fail(`expected ${c.lines} lines in the cart, got ${items}: ${spoken}`);
          else if (!items) fail(`expected the item in the cart, said: ${spoken}`);
          else if (c.has && !((r.cart || cart).items || []).some(i => nameOf(i).includes(c.has))) fail(`cart holds ${((r.cart || cart).items || []).map(nameOf).join(' | ')}, wanted ${c.has}`);
          else cap.pass++;
        } else { cap.pass++; }
      } catch (e) { fail(e.message); }
    }
    return { shard, cases: cases.length, steps, byCap, fails, known: cases.filter(c => KNOWN[c.say]).length, tools: Object.fromEntries(calls) };
  })();
}

async function parent() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'phrasing-'));
  const t0 = Date.now();
  const jobs = [];
  for (let i = 0; i < SHARDS; i++) {
    const out = path.join(tmp, `s${i}.json`);
    jobs.push(new Promise((res, rej) => {
      const p = fork(__filename, ['--worker', String(i), String(SHARDS), out], { stdio: ['ignore', 'ignore', 'pipe', 'ipc'] });
      let err = '';
      p.stderr.on('data', d => { err += d; });
      p.on('exit', code => {
        if (code !== 0) return rej(new Error(`shard ${i} died (${code}): ${err.slice(0, 400)}`));
        try { res(JSON.parse(fs.readFileSync(out, 'utf8'))); } catch (e) { rej(new Error(`shard ${i} wrote no result: ${e.message}`)); }
      });
    }));
  }
  const parts = await Promise.all(jobs);
  const byCap = {}, tools = {};
  let cases = 0, pass = 0, fails = [];
  for (const p of parts) {
    cases += p.cases;
    for (const [k, v] of Object.entries(p.byCap)) {
      const b = (byCap[k] = byCap[k] || { cases: 0, pass: 0, fail: 0 });
      b.cases += v.cases; b.pass += v.pass; b.fail += v.fail;
    }
    for (const [k, v] of Object.entries(p.tools || {})) tools[k] = (tools[k] || 0) + v;
    fails = fails.concat(p.fails);
    pass += Object.values(p.byCap).reduce((a, v) => a + v.pass, 0);
  }
  const report = {
    phrasings_generated: cases,
    shards: SHARDS,
    seconds: Number(((Date.now() - t0) / 1000).toFixed(1)),
    pass, fail: fails.length,
    capabilities: Object.fromEntries(Object.entries(byCap).sort((a, b) => b[1].cases - a[1].cases)),
    tool_calls: Object.values(tools).reduce((a, b) => a + b, 0),
    tools_used: Object.keys(tools).length,
    calls_per_tool: Object.fromEntries(Object.entries(tools).sort((a, b) => b[1] - a[1])),
  };
  report.known_open_defects = parts.reduce((a, p) => a + (p.known || 0), 0);
  console.log(JSON.stringify(report, null, 2));
  if (FAILS_OUT) { fs.writeFileSync(FAILS_OUT, JSON.stringify(fails, null, 1)); }
  if (fails.length) {
    // grouped so one broken rule reads as one line, not ten thousand
    const groups = new Map();
    for (const f of fails) {
      const key = `${f.cap} :: ${f.why.replace(/"([^"]{0,40})[^"]*"/g, '"$1…"').slice(0, 120)}`;
      const g = groups.get(key) || { n: 0, sample: [] };
      g.n++; if (g.sample.length < 3) g.sample.push(f.say);
      groups.set(key, g);
    }
    console.error('failures by rule:\n' + [...groups.entries()].sort((a, b) => b[1].n - a[1].n)
      .map(([k, g]) => ` - ${g.n}× ${k}\n     e.g. ${g.sample.map(s => `"${s}"`).join(' , ')}`).join('\n'));
    process.exit(1);
  }
}

if (process.argv[2] === '--worker') {
  const shard = Number(process.argv[3]), shards = Number(process.argv[4]), out = process.argv[5];
  runSlice(shard, shards).then(r => { fs.writeFileSync(out, JSON.stringify(r)); process.exit(0); })
    .catch(e => { console.error(e && e.stack || e); process.exit(1); });
} else {
  parent().catch(e => { console.error(e && e.stack || e); process.exit(1); });
}
