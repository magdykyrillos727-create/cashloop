// الاختبار الحاسم: كل بند لوحده مقابل نفس البند جوه جملة.
// نجح لوحده وفشل جوه = تلوّث من الجيران. فشل لوحده ونجح جوه = السياق ساعده.
import Database from 'better-sqlite3';
import fs from 'node:fs';
import worker from './src/index.js';

const db = new Database(process.env.CL_DB || '/tmp/bench.db', { readonly: true });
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

const matrix = JSON.parse(fs.readFileSync('bank/bench/long-matrix.json', 'utf8')).cases;
const inside = new Map();
for (const r of JSON.parse(fs.readFileSync('/tmp/long_matrix.json', 'utf8')).results) {
  for (const l of r.lines) if (l.transform !== 'vague') inside.set(l.want_id + '|' + l.line, l.verdict);
}
const items = matrix.flatMap((c) => c.items.filter((i) => i.transform !== 'vague'));
let idx = 0; const out = [];
async function alone(it) {
  const req = new Request('https://x/assistant/voice', { method: 'POST',
    headers: { 'content-type': 'application/json', origin: 'https://cashloop.pages.dev', 'user-agent': 'Mozilla/5.0 alone' },
    body: JSON.stringify({ text: 'عايز ' + it.line }) });
  const body = await (await worker.fetch(req, env, { waitUntil() {}, passThroughOnException() {} })).json();
  const m = (body.multi || [])[0] || null;
  let cp = m && m.cart_product ? m.cart_product : null;
  if (!cp && body.cart && Array.isArray(body.cart.items) && body.cart.items.length) {
    const it0 = body.cart.items[0];
    cp = { product_id: it0.product_id, name_ar: it0.name_ar || it0.name, qty: it0.qty };
  }
  if (!cp && Array.isArray(body.results) && body.results.length && body.mode === 'search') {
    const r0 = body.results[0];
    if (r0 && r0.id) cp = { product_id: r0.id, name_ar: r0.name_ar || r0.name, qty: null };
  }
  const verdict = cp ? (Number(cp.product_id) === Number(it.id) ? 'match' : 'wrong') : 'asked';
  return { id: it.id, line: it.line, want: it.name_ar, verdict, mode: body.mode, got: cp ? cp.name_ar : null, q: m ? m.q : null };
}
const workers = Array.from({ length: 8 }, async () => { while (idx < items.length) out.push(await alone(items[idx++])); });
await Promise.all(workers);

const both = out.map((o) => ({ ...o, inSentence: inside.get(o.id + '|' + o.line) || 'unknown' }));
const c = { aloneOk_inOk: 0, aloneOk_inBad: 0, aloneBad_inOk: 0, aloneBad_inBad: 0 };
for (const b of both) {
  const a = b.verdict === 'match', i = b.inSentence === 'match';
  c[(a ? 'aloneOk' : 'aloneBad') + '_' + (i ? 'inOk' : 'inBad')]++;
}
const summary = {
  items: both.length,
  alone_match_pct: +(100 * both.filter((b) => b.verdict === 'match').length / both.length).toFixed(1),
  in_sentence_match_pct: +(100 * both.filter((b) => b.inSentence === 'match').length / both.length).toFixed(1),
  contaminated: c.aloneOk_inBad, helped_by_context: c.aloneBad_inOk,
  both_ok: c.aloneOk_inOk, both_bad: c.aloneBad_inBad,
  samples: both.filter((b) => b.verdict === 'match' && b.inSentence !== 'match').slice(0, 8)
    .map((b) => ({ want: b.want, line: b.line, in_sentence: b.inSentence, q: b.q })),
};
fs.writeFileSync('/tmp/items_alone.json', JSON.stringify({ summary, both }, null, 1));
console.log(JSON.stringify(summary, null, 1));
