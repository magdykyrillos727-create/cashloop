// Per-ask CPU split into our JS and sqlite (which is D1's CPU in production, not the Worker's).
import Database from 'better-sqlite3';
import { readFileSync } from 'node:fs';
const srcDir = process.argv[2], label = process.argv[3] || srcDir, N = Number(process.argv[4] || 400);
const worker = (await import(srcDir + '/src/index.js')).default;
const db = new Database(process.env.DBFILE || '/tmp/cashloop-packed.db');
let sqliteMs = 0;
const stmt = (s) => { let a = []; const st = {
  bind(...x) { a = x; return st; },
  async first() { const t = process.cpuUsage(); const r = db.prepare(s).get(...a) ?? null; const d = process.cpuUsage(t); sqliteMs += (d.user + d.system) / 1000; return r; },
  async all() { const t = process.cpuUsage(); const r = db.prepare(s).all(...a); const d = process.cpuUsage(t); sqliteMs += (d.user + d.system) / 1000; return { results: r }; },
  async run() { const t = process.cpuUsage(); const r = db.prepare(s).run(...a); const d = process.cpuUsage(t); sqliteMs += (d.user + d.system) / 1000; return { success: true, meta: r }; } }; return st; };
const env = { DB: { prepare: stmt }, LIVE_TEST: '1', GEMINI_API_KEY: 'test-key', ASK_FLOOR: '', SHARD_INDEX: '', MATCH_SQL: process.env.MATCH_SQL || '', SITE_ORIGIN: 'https://cashloop.test' };
const cpuMs = () => { const u = process.cpuUsage(); return (u.user + u.system) / 1000; };
const cases = JSON.parse(readFileSync('/tmp/first-try-cases.json', 'utf8')).slice(0, N);
const js = [];
for (const c of cases) {
  const url = 'https://cashloop.test/api/live/search?q=' + encodeURIComponent(c.q) + (c.sector ? '&sector=' + encodeURIComponent(c.sector) : '');
  sqliteMs = 0;
  const c0 = cpuMs();
  const r = await worker.fetch(new Request(url, { headers: { authorization: 'Bearer tok-owner' } }), env);
  await r.text();
  const total = cpuMs() - c0;
  js.push(total - sqliteMs);
}
const s = js.slice().sort((a, b) => a - b);
const q = (p) => +s[Math.min(s.length - 1, Math.floor(s.length * p))].toFixed(1);
console.log(JSON.stringify({ label, n: js.length, jsP50: q(0.5), jsP95: q(0.95), jsP99: q(0.99), jsMax: +s[s.length - 1].toFixed(1),
  jsMean: +(js.reduce((a, b) => a + b, 0) / js.length).toFixed(1), over10: js.filter((x) => x > 10).length }, null, 1));
