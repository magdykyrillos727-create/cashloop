import Database from 'better-sqlite3';
import { readFileSync } from 'node:fs';
const worker = (await import('./src/index.js')).default;
const db = new Database('/tmp/cashloop-first-try.db');
const stmt = (s) => { let a = []; const st = { bind(...x) { a = x; return st; },
  async first() { return db.prepare(s).get(...a) ?? null; },
  async all() { return { results: db.prepare(s).all(...a) }; },
  async run() { return { success: true, meta: db.prepare(s).run(...a) }; } }; return st; };
const base = { DB: { prepare: stmt }, LIVE_TEST: '1', GEMINI_API_KEY: 'test-key', ASK_FLOOR: '', SKEL_DEBUG: '1', SITE_ORIGIN: 'https://cashloop.test' };
const envMem = { ...base }, envSql = { ...base, MATCH_SQL: '1' };
const lines = [];
const realErr = console.error;
console.error = (...a) => { const s = a.join(' '); if (s.startsWith('[skel]')) lines.push(s); else realErr(...a); };
const cases = JSON.parse(readFileSync('/tmp/first-try-cases.json', 'utf8'));
const ask = async (env, c) => {
  lines.length = 0;
  const url = 'https://cashloop.test/api/live/search?q=' + encodeURIComponent(c.q) + (c.sector ? '&sector=' + encodeURIComponent(c.sector) : '');
  const r = await worker.fetch(new Request(url, { headers: { authorization: 'Bearer tok-owner' } }), env);
  const b = await r.json().catch(() => ({}));
  const items = b.items || [];
  const lv = (lines.find((s) => s.includes('level=')) || '').match(/level=(\w+)/);
  return { hit: items.some((i) => Number(i.product_id) === Number(c.target)), level: lv ? lv[1] : 'none', first: items[0] && items[0].name };
};
const diff = [], byLevel = {};
let hm = 0, hs = 0;
for (const c of cases) {
  const m = await ask(envMem, c);
  const s = await ask(envSql, c);
  if (m.hit) hm++;
  if (s.hit) hs++;
  if (m.hit && !s.hit) { const k = 'memory-level:' + m.level; byLevel[k] = (byLevel[k] || 0) + 1; if (diff.length < 10) diff.push({ q: c.q, target: c.name, memLevel: m.level, sqlLevel: s.level, sqlFirst: s.first }); }
}
console.error = realErr;
console.log(JSON.stringify({ n: cases.length, memHits: hm, sqlHits: hs, lostByMemoryLevel: byLevel }, null, 1));
for (const d of diff) console.log('LOST', JSON.stringify(d, null, 0));
