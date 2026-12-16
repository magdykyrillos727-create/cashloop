import Database from 'better-sqlite3';
import worker from './src/index.js';
const db = new Database('/tmp/cl/real.db', { readonly: true });
const stmt = (s) => { let a = []; const st = { bind(...x) { a = x; return st; }, async first() { return db.prepare(s).get(...a) ?? null; }, async all() { return { results: db.prepare(s).all(...a) }; }, async run() { return { success: true, meta: db.prepare(s).run(...a) }; } }; return st; };
const env = { DB: { prepare: stmt }, LIVE_TEST: '1', GEMINI_API_KEY: 'test-key', SITE_ORIGIN: 'https://cashloop.test' };
const TOKEN = db.prepare('SELECT token FROM users LIMIT 1').get().token;
const CASES = JSON.parse(process.env.CASES);
let hit = 0, first = 0;
const rowsOut = [];
for (const [id, q] of CASES) {
  const r = await worker.fetch(new Request('https://cashloop.test/api/live/search?q=' + encodeURIComponent(q), { headers: { authorization: 'Bearer ' + TOKEN, 'x-d1-debug': '1' } }), env);
  const body = await r.json().catch(() => ({}));
  const items = body.items || [];
  const ids = items.map((x) => Number(x.product_id ?? x.id));
  const pos = ids.indexOf(Number(id));
  const stmts = Number(r.headers.get('x-d1-statements') || 0), rows = Number(r.headers.get('x-d1-rows') || 0);
  if (pos >= 0) hit++;
  if (pos === 0) first++;
  rowsOut.push(`${String(id).padStart(6)} | ${pos >= 0 ? (pos === 0 ? 'أول صف' : 'صف ' + (pos + 1)) : 'غايب'} | ${stmts} استعلام | ${rows} صف | ${q.slice(0, 42)}`);
}
console.log(rowsOut.join('\n'));
console.log(`\n${hit}/20 موجود · ${first}/20 أول صف`);
