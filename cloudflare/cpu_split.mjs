// How much of the CPU is our JS and how much is sqlite (which is D1's own CPU in production, not the Worker's).
import Database from 'better-sqlite3';

const srcDir = process.argv[2];
const label = process.argv[3] || srcDir;
const mode = process.argv[4] || 'warm';
const worker = (await import(srcDir + '/src/index.js')).default;
const db = new Database(process.env.DBFILE || '/tmp/cashloop-first-try.db');
let sqliteMs = 0, sqliteBytes = 0, calls = 0;
const stmt = (s) => { let a = []; const st = {
  bind(...x) { a = x; return st; },
  async first() { const t = process.cpuUsage(); const r = db.prepare(s).get(...a) ?? null; const d = process.cpuUsage(t); sqliteMs += (d.user + d.system) / 1000; calls++; return r; },
  async all() { const t = process.cpuUsage(); const r = db.prepare(s).all(...a); const d = process.cpuUsage(t); sqliteMs += (d.user + d.system) / 1000; calls++; try { sqliteBytes += JSON.stringify(r).length; } catch {} return { results: r }; },
  async run() { const t = process.cpuUsage(); const r = db.prepare(s).run(...a); const d = process.cpuUsage(t); sqliteMs += (d.user + d.system) / 1000; calls++; return { success: true, meta: r }; } }; return st; };
const env = { DB: { prepare: stmt }, LIVE_TEST: '1', GEMINI_API_KEY: 'test-key', ASK_FLOOR: '', SHARD_INDEX: '', MATCH_SQL: process.env.MATCH_SQL || '', SITE_ORIGIN: 'https://cashloop.test' };
const cpuMs = () => { const u = process.cpuUsage(); return (u.user + u.system) / 1000; };
const path = mode === 'warm' ? '/api/live/warm' : '/api/live/search?q=' + encodeURIComponent('لبن جهينة');
const c0 = cpuMs();
const r = await worker.fetch(new Request('https://cashloop.test' + path, { headers: { authorization: 'Bearer tok-owner' } }), env);
const body = await r.text();
const total = cpuMs() - c0;
console.log(JSON.stringify({ label, mode, status: r.status, totalCpu: +total.toFixed(1), sqliteCpu: +sqliteMs.toFixed(1),
  jsCpu: +(total - sqliteMs).toFixed(1), calls, sqliteMB: +(sqliteBytes / 1048576).toFixed(2), bodyLen: body.length }, null, 1));
