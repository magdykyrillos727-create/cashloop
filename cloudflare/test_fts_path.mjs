// مسار FTS5 لازم يفضل شغال. الدرس: العطل اللي وقع الرقم من ٨٢.٨٪ لـ٥٥.٥٪ كان ReferenceError
// جوه لوب المرشحين، بلعه `catch {}` فالبند راح سؤال من غير أثر. الاختبار ده بيفشل لو رجع تاني:
//   (١) أسماء الكتالوج بالحرف لازم تتحط في السلة.
//   (٢) استرجاع FTS لازم يشتغل فعلًا، وصفر أخطاء مبلوعة في مسار الاسترجاع.
import Database from 'better-sqlite3';
import assert from 'node:assert';
import worker from './src/index.js';

const DBFILE = process.env.CL_DB || '/tmp/bench.db';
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
  SEARCH_CORE: '0', PHONE_REQUIRED: '0', GATE_MODE: 'off', MULTI_ITEMS: '1', SQL_RETR: '2', FTS_DEBUG: '1' };
for (const k of ['CACHE','KV','SESSIONS','CASHLOOP_BANK','BANK','BUCKET','R2','ASSETS']) env[k] = kv();

async function ask(text) {
  const req = new Request('https://x/assistant/voice', { method: 'POST',
    headers: { 'content-type': 'application/json', origin: 'https://cashloop.pages.dev', 'user-agent': 'Mozilla/5.0 test' },
    body: JSON.stringify({ text }) });
  return (await worker.fetch(req, env, { waitUntil() {}, passThroughOnException() {} })).json();
}

// ── ١) أسماء الكتالوج بالحرف ────────────────────────────────────────────────
const rows = db.prepare("SELECT id, name_ar FROM products WHERE in_stock=1 AND price_cents>0 AND length(name_ar)>=14 AND name_ar NOT LIKE '% - %' AND name_ar NOT LIKE '%+%' ORDER BY id LIMIT 12").all();
let ok = 0, items = 0;
for (let i = 0; i + 1 < rows.length; i += 2) {
  const pair = [rows[i], rows[i + 1]];
  const body = await ask('عايز ' + pair[0].name_ar + ' وكمان ' + pair[1].name_ar);
  for (const want of pair) {
    items++;
    const m = (body.multi || []).find((x) => String(x.q || '').includes(String(want.name_ar).split(' ')[0])) || null;
    if (m && m.cart_product && Number(m.cart_product.product_id) === Number(want.id)) ok++;
  }
}
assert.ok(items >= 10, 'not enough items generated');
assert.ok(ok >= Math.ceil(items * 0.75), `literal catalogue names matched ${ok}/${items} (need >= 75%)`);

// ── ٢) الاسترجاع من products_fts فعلًا، وصفر أخطاء مبلوعة ────────────────────
// أسماء فيها غلطة حرف واحد: المسار الأول مش بيلاقيها، فالفهرس هو اللي بيشتغل.
const typos = rows.slice(0, 6).map((r) => {
  const w = String(r.name_ar).split(' ');
  const k = w.findIndex((x) => x.length > 4);
  if (k >= 0) w[k] = w[k].slice(0, -1);
  return { id: r.id, name_ar: w.join(' ') };
});
let ftsHits = 0, retrRan = 0, swallowed = 0;
for (let i = 0; i + 1 < typos.length; i += 2) {
  const body = await ask('عايز ' + typos[i].name_ar + ' وكمان ' + typos[i + 1].name_ar);
  swallowed += Number((body._retr_err && body._retr_err.post) || 0);
  for (const m of (body.multi || [])) {
    if (m._dbg) retrRan++;
    if (m._fts && m._fts.length) ftsHits++;
  }
}
assert.strictEqual(swallowed, 0, 'the retrieval block threw and was swallowed: that is the 82.8 -> 55.5 bug');
assert.ok(retrRan >= 1, 'the retrieval block never ran: the FTS path is not reachable at all');
assert.ok(ftsHits >= 1, 'products_fts never retrieved anything for a misspelled name');
console.log(`PASS fts path: ${ok}/${items} literal names, ${ftsHits} FTS retrievals, ${retrRan} retrieval runs, 0 swallowed errors`);
