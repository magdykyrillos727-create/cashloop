import Database from 'better-sqlite3';
import { readFileSync, appendFileSync } from 'node:fs';
const worker = (await import('./src/index.js')).default;
const db = new Database('/tmp/cashloop-first-try.db');
const stmt = (s) => { let a = []; const st = { bind(...x) { a = x; return st; }, async first() { return db.prepare(s).get(...a) ?? null; }, async all() { return { results: db.prepare(s).all(...a) }; }, async run() { return { success: true, meta: db.prepare(s).run(...a) }; } }; return st; };
const env = { DB: { prepare: stmt }, LIVE_TEST: '1', GEMINI_API_KEY: 'test-key' };
const cases = JSON.parse(readFileSync('/tmp/dump_bin.json', 'utf8'));
const asks = cases.map((c) => ({ q: c.q, sector: c.sector }));
const START = Number(process.argv[2] || 0), N = Number(process.argv[3] || 10000);
const read = () => { if (global.gc) { global.gc(); global.gc(); } const m = process.memoryUsage();
  return { heap: +(m.heapUsed / 1048576).toFixed(2), ext: +(m.external / 1048576).toFixed(2), ab: +(m.arrayBuffers / 1048576).toFixed(2) }; };
const ask = async (c) => { const r = await worker.fetch(new Request('https://cashloop.test/api/live/search?q=' + encodeURIComponent(c.q) + (c.sector ? '&sector=' + encodeURIComponent(c.sector) : ''), { headers: { authorization: 'Bearer tok-owner' } }), env); await r.text(); };
const log = (o) => appendFileSync('/tmp/backtest.out', JSON.stringify(o) + '\n');
const t0 = Date.now();
for (let done = 0; done < N; done += 1000) {
  for (let i = 0; i < 1000; i++) await ask(asks[(START + done + i) % asks.length]);
  log({ total: START + done + 1000, ...read(), ms: Date.now() - t0 });
}
