import Database from 'better-sqlite3';
import { readFileSync } from 'node:fs';

const srcDir = process.argv[2];
const label = process.argv[3] || srcDir;
const worker = (await import(srcDir + '/src/index.js')).default;
const db = new Database('/tmp/cashloop-first-try.db');
const stmt = (s) => { let a = []; const st = { bind(...x) { a = x; return st; }, async first() { return db.prepare(s).get(...a) ?? null; }, async all() { return { results: db.prepare(s).all(...a) }; }, async run() { return { success: true, meta: db.prepare(s).run(...a) }; } }; return st; };
const env = { DB: { prepare: stmt }, LIVE_TEST: '1', GEMINI_API_KEY: 'test-key', ASK_FLOOR: '', SHARD_INDEX: '', SITE_ORIGIN: 'https://cashloop.test' };
const cpuMs = () => { const u = process.cpuUsage(); return (u.user + u.system) / 1000; };
const cases = JSON.parse(readFileSync('/tmp/first-try-cases.json', 'utf8'));
const cpus = [];
let firstCpu = null;
for (const c of cases) {
  const url = 'https://cashloop.test/api/live/search?q=' + encodeURIComponent(c.q) + (c.sector ? '&sector=' + encodeURIComponent(c.sector) : '');
  const c0 = cpuMs();
  const r = await worker.fetch(new Request(url, { headers: { authorization: 'Bearer tok-owner' } }), env);
  await r.text();
  const d = cpuMs() - c0;
  if (firstCpu === null) firstCpu = d; else cpus.push(d);
}
const s = cpus.slice().sort((a, b) => a - b);
const q = (p) => +s[Math.min(s.length - 1, Math.floor(s.length * p))].toFixed(1);
console.log(JSON.stringify({ label, n: cpus.length, firstAskCpu: +firstCpu.toFixed(1),
  p50: q(0.5), p95: q(0.95), p99: q(0.99), max: +s[s.length - 1].toFixed(1), mean: +(cpus.reduce((a, b) => a + b, 0) / cpus.length).toFixed(1),
  over10: cpus.filter((x) => x > 10).length }, null, 1));
