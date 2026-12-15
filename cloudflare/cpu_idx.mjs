import Database from 'better-sqlite3';

const srcDir = process.argv[2];
const label = process.argv[3] || srcDir;
const worker = (await import(srcDir + '/src/index.js')).default;
const db = new Database('/tmp/cashloop-first-try.db');

const stmt = (s) => { let a = []; const st = { bind(...x) { a = x; return st; }, async first() { return db.prepare(s).get(...a) ?? null; }, async all() { return { results: db.prepare(s).all(...a) }; }, async run() { return { success: true, meta: db.prepare(s).run(...a) }; } }; return st; };
const env = { DB: { prepare: stmt }, LIVE_TEST: '1', GEMINI_API_KEY: 'test-key', ASK_FLOOR: '', SHARD_INDEX: '', SITE_ORIGIN: 'https://cashloop.test' };

const cpuMs = () => { const u = process.cpuUsage(); return (u.user + u.system) / 1000; };
const heapMB = () => { if (global.gc) global.gc(); return process.memoryUsage().heapUsed / 1048576; };

async function hit(path) {
  const c0 = cpuMs(), t0 = Date.now();
  const r = await worker.fetch(new Request('https://cashloop.test' + path, { headers: { authorization: 'Bearer tok-owner' } }), env);
  const body = await r.text();
  return { cpu: cpuMs() - c0, wall: Date.now() - t0, status: r.status, len: body.length };
}

const ASK = '/api/live/search?q=' + encodeURIComponent('لبن جهينة');
const base = heapMB();
let warm;
try { warm = await hit('/api/live/warm'); } catch (e) { warm = { err: String(e).slice(0, 100) }; }
const afterWarm = heapMB();
const first = await hit(ASK);
const afterFirst = heapMB();
const many = [];
for (let i = 0; i < 10; i++) many.push(await hit(ASK));
const med = many.map((x) => x.cpu).sort((a, b) => a - b)[5];
console.log(JSON.stringify({ label,
  warm: warm && warm.status ? { status: warm.status, cpu: +warm.cpu.toFixed(1), wall: warm.wall, len: warm.len } : warm,
  firstAsk: { status: first.status, cpu: +first.cpu.toFixed(1), wall: first.wall, len: first.len },
  askCpuMedian: +med.toFixed(1), askWallMedian: many.map((x) => x.wall).sort((a, b) => a - b)[5],
  heapBase: +base.toFixed(1), heapAfterWarm: +afterWarm.toFixed(1), heapAfterFirst: +afterFirst.toFixed(1) }, null, 1));
