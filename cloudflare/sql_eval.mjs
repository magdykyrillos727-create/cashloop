// What the D1-side path would cost: how much of the accuracy rides on levels that SQL reproduces exactly,
// and how many rows each level reads.
import Database from 'better-sqlite3';
import { readFileSync } from 'node:fs';
const db = new Database('/tmp/cashloop-packed.db');
const mod = await import('./src/index.js');
const worker = mod.default;
const { skeletonKeys, skelOf } = mod;

const stmt = (s) => { let a = []; const st = { bind(...x) { a = x; return st; },
  async first() { return db.prepare(s).get(...a) ?? null; },
  async all() { return { results: db.prepare(s).all(...a) }; },
  async run() { return { success: true, meta: db.prepare(s).run(...a) }; } }; return st; };
const env = { DB: { prepare: stmt }, LIVE_TEST: '1', GEMINI_API_KEY: 'test-key', ASK_FLOOR: '', SHARD_INDEX: '', SKEL_DEBUG: '1', SITE_ORIGIN: 'https://cashloop.test' };

// --- token table, the same words the in-memory SKEL_TOK holds
const has = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='product_tokens'").get();
if (!has) {
  db.exec('CREATE TABLE product_tokens(product_id INTEGER, tok TEXT); CREATE INDEX idx_pt_tok ON product_tokens(tok);');
  const ins = db.prepare('INSERT INTO product_tokens(product_id, tok) VALUES (?,?)');
  const words = (n) => String(n || '').toLowerCase().split(/[^\u0621-\u064A0-9a-z]+/u).map(skelOf).filter((t) => t.length >= 2);
  db.exec('BEGIN');
  for (const r of db.prepare('SELECT id, name_ar, name_en FROM products').all()) {
    for (const t of new Set([...words(r.name_ar), ...words(r.name_en)])) ins.run(r.id, t);
  }
  db.exec('COMMIT');
}
const tokRows = db.prepare('SELECT COUNT(*) n FROM product_tokens').get().n;

const lines = [];
const realErr = console.error;
console.error = (...a) => { const s = a.join(' '); if (s.startsWith('[skel]')) lines.push(s); else realErr(...a); };

const cases = JSON.parse(readFileSync('/tmp/first-try-cases.json', 'utf8'));
const stats = { n: 0, hit: 0, byLevel: {}, rowsExact: [], rowsTok: [], rowsFullScan: [] };
const q1 = db.prepare('SELECT product_id FROM product_skel WHERE skel = ? AND ok = 1');
for (const c of cases) {
  lines.length = 0;
  const url = 'https://cashloop.test/api/live/search?q=' + encodeURIComponent(c.q) + (c.sector ? '&sector=' + encodeURIComponent(c.sector) : '');
  const r = await worker.fetch(new Request(url, { headers: { authorization: 'Bearer tok-owner' } }), env);
  const body = await r.json().catch(() => ({}));
  const items = body.items || body.results || [];
  const got = items.some((x) => Number(x.product_id) === Number(c.target));
  const lv = (lines.find((s) => s.includes('level=')) || '').match(/level=(\w+)/);
  const level = lv ? lv[1] : 'none';
  stats.n++; if (got) stats.hit++;
  const k = level + (got ? '' : ' (miss)');
  stats.byLevel[k] = (stats.byLevel[k] || 0) + 1;
  // rows the same level costs in SQL
  const keys = skeletonKeys(c.q);
  let rows = 0;
  for (const key of keys) rows += q1.all(key).length;
  stats.rowsExact.push(rows);
  const toks = String(c.q).toLowerCase().split(/[^\u0621-\u064A0-9a-z]+/u).map(skelOf).filter((t) => t.length >= 2);
  if (toks.length) {
    const ph = toks.map(() => '?').join(',');
    const n = db.prepare(`SELECT COUNT(*) n FROM product_tokens WHERE tok IN (${ph})`).get(...toks).n;
    stats.rowsTok.push(n);
  }
}
console.error = realErr;
const pct = (arr, p) => { const s = arr.slice().sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * p))] : 0; };
console.log(JSON.stringify({ cases: stats.n, hitRate: +(100 * stats.hit / stats.n).toFixed(1), byLevel: stats.byLevel,
  tokTableRows: tokRows,
  exactRowsPerAsk: { p50: pct(stats.rowsExact, 0.5), p95: pct(stats.rowsExact, 0.95), max: Math.max(...stats.rowsExact), mean: +(stats.rowsExact.reduce((a, b) => a + b, 0) / stats.rowsExact.length).toFixed(1) },
  tokenRowsPerAsk: { p50: pct(stats.rowsTok, 0.5), p95: pct(stats.rowsTok, 0.95), max: Math.max(...stats.rowsTok), mean: +(stats.rowsTok.reduce((a, b) => a + b, 0) / stats.rowsTok.length).toFixed(1) },
  fullScanRows: db.prepare('SELECT COUNT(*) n FROM product_skel').get().n }, null, 1));
