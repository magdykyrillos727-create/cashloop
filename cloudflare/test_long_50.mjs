// ٥٠ جملة × ٥–٧ بنود: وين بيفشل بالظبط — تقطيع ولا مطابقة ولا ترتيب. كله محلي.
import Database from 'better-sqlite3';
import fs from 'node:fs';
import worker from './src/index.js';

const DBFILE = process.env.CL_DB || '/tmp/bench.db';
const CASES = process.env.CASES || 'bank/bench/long-50.json';
const CONC = Number(process.env.CONC || 8);
const OUT = process.env.OUT || '/tmp/long50.json';
const db = new Database(DBFILE, { readonly: true });
class Stmt {
  constructor(d, sql, args = []) { this.d = d; this.sql = sql; this.args = args; }
  bind(...a) { return new Stmt(this.d, this.sql, a.map((v) => (v === undefined ? null : v))); }
  async first() { const r = this.d.prepare(this.sql).get(...this.args); return r === undefined ? null : r; }
  async all() { return { results: this.d.prepare(this.sql).all(...this.args) }; }
  async run() { const r = this.d.prepare(this.sql).run(...this.args); return { meta: { changes: r.changes, last_row_id: r.lastInsertRowid } }; }
  _raw() { return this.d.prepare(this.sql).run(...this.args); }
}
const kv = () => ({ get: async () => null, put: async () => {}, delete: async () => {}, list: async () => ({ keys: [] }) });
const env = { DB: { prepare: (s) => new Stmt(db, s), batch: async () => [], exec: async (s) => db.exec(s) },
  SEARCH_CORE: '0', PHONE_REQUIRED: '0', GATE_MODE: 'off', MULTI_ITEMS: '1', FTS_DEBUG: '1' };
for (const k of ['CACHE','KV','SESSIONS','CASHLOOP_BANK','BANK','BUCKET','R2','ASSETS']) env[k] = kv();

const nm = (x) => String(x || '').toLowerCase().replace(/[أإآ]/g,'ا').replace(/ى/g,'ي').replace(/ة/g,'ه')
  .replace(/[^\p{L}\p{N} ]+/gu, ' ').replace(/\s+/g, ' ').trim();
const toks = (x) => nm(x).split(' ').filter((t) => t.length > 1);
const overlap = (a, b) => {
  const want = toks(a), got = new Set(toks(b));
  const hit = want.filter((t) => got.has(t)).length;
  return hit / Math.max(1, Math.min(want.length, Math.max(1, got.size)));
};

const data = JSON.parse(fs.readFileSync(CASES, 'utf8'));
const cases = data.cases;
const results = [];
let idx = 0;
async function runOne(c) {
  const t0 = Date.now();
  let body = null, err = null;
  try {
    const req = new Request('https://x/assistant/voice', { method: 'POST',
      headers: { 'content-type': 'application/json', origin: 'https://cashloop.pages.dev', 'user-agent': 'Mozilla/5.0 long' },
      body: JSON.stringify({ text: c.text }) });
    body = await (await worker.fetch(req, env, { waitUntil() {}, passThroughOnException() {} })).json();
  } catch (e) { err = String((e && e.message) || e); }
  const ms = Date.now() - t0;
  const multi = (body && body.multi) || [];
  const asks = (body && body.ask) || [];
  const assign = new Map();
  let j = 0;
  for (let k = 0; k < c.items.length && j < multi.length; k++) {
    if (overlap(c.items[k].name_ar, multi[j].q) >= 0.5) { assign.set(k, multi[j]); j++; }
  }
  const lines = c.items.map((it, k) => {
    const m = assign.get(k) || null;
    const cp = m && m.cart_product ? m.cart_product : null;
    let verdict, why;
    if (cp && Number(cp.product_id) === Number(it.id)) { verdict = 'match'; why = 'ok'; }
    else if (cp) { verdict = 'wrong'; why = (m && m.match_reason) || 'wrong_product'; }
    else if (m) { verdict = 'asked'; why = m.match_reason || 'asked'; }
    else if (asks.some((a) => overlap(it.name_ar, a) >= 0.5)) { verdict = 'asked'; why = 'asked_in_text'; }
    else { verdict = 'missing'; why = 'not_in_reply'; }
    let source = null;
    if (verdict === 'missing') source = 'تقطيع';
    else if (verdict === 'wrong') source = 'مطابقة';
    else if (verdict === 'asked') source = (why === 'not_segmented') ? 'تقطيع' : 'مطابقة';
    const misplaced = !!(m && k + 1 < c.items.length && overlap(c.items[k + 1].name_ar, m.q) > overlap(it.name_ar, m.q));
    return { pos: k + 1, want_id: it.id, want: it.name_ar, transform: it.transform, category: it.category,
      got: cp ? cp.name_ar : null, got_id: cp ? Number(cp.product_id) : null, verdict, why, source,
      misplaced, line: it.line, q: m ? m.q : null, fts_n: (m && m._fts) ? m._fts.length : 0 };
  });
  return { text: c.text, len: c.len, ms, mode: body && body.mode, err, lines };
}
const workers = Array.from({ length: CONC }, async () => { while (idx < cases.length) results.push(await runOne(cases[idx++])); });
await Promise.all(workers);

const all = results.flatMap((r) => r.lines);
const perSentence = results.map((r) => ({ text: r.text, len: r.len, ok: r.lines.filter((l) => l.verdict === 'match').length, total: r.lines.length }));
const full = perSentence.filter((s) => s.ok === s.total).length;
const byLen = {};
for (const s of perSentence) { byLen[s.len] = byLen[s.len] || { sentences: 0, items: 0, match: 0 }; byLen[s.len].sentences++; byLen[s.len].items += s.total; byLen[s.len].match += s.ok; }
const byPos = {};
for (const l of all) { byPos[l.pos] = byPos[l.pos] || { n: 0, ok: 0 }; byPos[l.pos].n++; if (l.verdict === 'match') byPos[l.pos].ok++; }
const byTransform = {};
for (const l of all) { byTransform[l.transform] = byTransform[l.transform] || { n: 0, ok: 0 }; byTransform[l.transform].n++; if (l.verdict === 'match') byTransform[l.transform].ok++; }
const summary = {
  sentences: perSentence.length, items: all.length,
  full_sentences: full, full_pct: +(100 * full / perSentence.length).toFixed(1),
  item_match_pct: +(100 * all.filter((l) => l.verdict === 'match').length / all.length).toFixed(1),
  fails_per_sentence: perSentence.reduce((a, s) => (a[s.total - s.ok] = (a[s.total - s.ok] || 0) + 1, a), {}),
  by_len: byLen, by_pos: byPos, by_transform: byTransform,
  by_source: all.filter((l) => l.source).reduce((a, l) => (a[l.source] = (a[l.source] || 0) + 1, a), {}),
  misplaced: all.filter((l) => l.misplaced).length,
  verdicts: all.reduce((a, l) => (a[l.verdict] = (a[l.verdict] || 0) + 1, a), {}),
};
fs.writeFileSync(OUT, JSON.stringify({ summary, results }, null, 1));
console.log(JSON.stringify(summary, null, 1));
