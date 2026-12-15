import Database from 'better-sqlite3';
import { readFileSync } from 'node:fs';
const srcDir = process.argv[2], label = process.argv[3], N = Number(process.argv[4] || 300);
const worker = (await import(srcDir + '/src/index.js')).default;
const db = new Database(process.env.DBFILE || '/tmp/cashloop-packed.db');
let rows = 0, queries = 0;
const stmt = (s) => { let a = []; const st = {
  bind(...x) { a = x; return st; },
  async first() { const r = db.prepare(s).get(...a) ?? null; queries++; rows += r ? 1 : 0; return r; },
  async all() { const r = db.prepare(s).all(...a); queries++; rows += r.length; return { results: r }; },
  async run() { const r = db.prepare(s).run(...a); queries++; return { success: true, meta: r }; } }; return st; };
const env = { DB: { prepare: stmt }, LIVE_TEST: '1', GEMINI_API_KEY: 'test-key', ASK_FLOOR: '', SHARD_INDEX: '', MATCH_SQL: process.env.MATCH_SQL || '', SITE_ORIGIN: 'https://cashloop.test' };
const cases = JSON.parse(readFileSync('/tmp/first-try-cases.json', 'utf8')).slice(0, N);
const per = [], qs = [];
for (const c of cases) {
  rows = 0; queries = 0;
  const url = 'https://casloop.test/api/live/search?q='.replace('casloop', 'cashloop') + encodeURIComponent(c.q) + (c.sector ? '&sector=' + encodeURIComponent(c.sector) : '');
  const r = await worker.fetch(new Request(url, { headers: { authorization: 'Bearer tok-owner' } }), env);
  await r.text();
  per.push(rows); qs.push(queries);
}
const s = per.slice().sort((a, b) => a - b), sq = qs.slice().sort((a, b) => a - b);
const p = (arr, x) => arr[Math.min(arr.length - 1, Math.floor(arr.length * x))];
console.log(JSON.stringify({ label, n: per.length, rowsP50: p(s, 0.5), rowsP95: p(s, 0.95), rowsMax: s[s.length - 1],
  rowsMean: +(per.reduce((a, b) => a + b, 0) / per.length).toFixed(0), queriesP50: p(sq, 0.5), queriesP95: p(sq, 0.95) }, null, 1));
