// ٥٠ سؤال قصير: الشرط إن الصنف الصح يبان في أول ٣.
//
//   node cloudflare/test_short_queries.mjs
//
// السؤال القصير هو اللي العميل بيقوله فعلًا: كلمة أو كلمتين من اسم الصنف («بنادول»، «جهينة لبن»، «كلير اير»).
// الفحص بياخد الاسم الحقيقي، ياخد منه أول كلمتين، ويسأل: لازم نفس الصنف يبقى في أول ٣ نتايج.
import { readdirSync, readFileSync, rmSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
import worker from './src/index.js';

const here = dirname(fileURLToPath(import.meta.url));
const OUT = join(here, 'site', 'out');
if (!existsSync(join(OUT, 'static-api.js'))) {
  console.log('needs a build — skipped: site/out is not here (run: python3 site/build.py && ./site/assemble.sh)');
  process.exit(0);
}
globalThis.fetch = async (url) => {
  const p = String(url).replace(/^https?:\/\/[^/]+/, '').split('?')[0];
  try { return new Response(readFileSync(join(OUT, p), 'utf8'), { status: 200, headers: { 'content-type': 'application/json' } }); }
  catch { return new Response('{}', { status: 404, headers: { 'content-type': 'application/json' } }); }
};

const FILE = '/tmp/cashloop-short.db';
rmSync(FILE, { force: true });
const db = new Database(FILE);
for (const f of readdirSync(join(here, 'migrations')).filter((x) => x.endsWith('.sql')).sort()) db.exec(readFileSync(join(here, 'migrations', f), 'utf8'));
const stmt = (sql) => { let a = []; const st = { bind(...x) { a = x; return st; }, async first() { return db.prepare(sql).get(...a) ?? null; }, async all() { return { results: db.prepare(sql).all(...a) }; }, async run() { return { success: true, meta: db.prepare(sql).run(...a) }; } }; return st; };
const env = { DB: { prepare: stmt }, SEARCH_CORE: '1', SITE_ORIGIN: 'https://cashloop.test', LIVE_TEST: '1' };
const call = async (method, path, body, headers = {}) => {
  const res = await worker.fetch(new Request('https://cashloop.test' + path, { method, headers: { 'content-type': 'application/json', ...headers }, body: body ? JSON.stringify(body) : undefined }), env);
  return { status: res.status, body: await res.json().catch(() => ({})) };
};
const reg = await call('POST', '/api/auth/register', { phone: '01000000003', name: 'اختبار', password: 'pass1234' });
const H = { authorization: 'Bearer ' + reg.body.token };
const ask = async (q) => (await call('GET', '/live/search?q=' + encodeURIComponent(q), null, H)).body;

const products = [];
for (const b of readdirSync(join(OUT, 'data', 'p')).filter((f) => f.endsWith('.json')).sort()) {
  const rows = JSON.parse(readFileSync(join(OUT, 'data', 'p', b), 'utf8'));
  for (const id of Object.keys(rows)) {
    const r = rows[id];
    const n = String(r.name_ar || '').trim();
    if (n.split(/\s+/).length >= 2 && !/\d/.test(n) && r.in_stock) products.push({ id: Number(r.id), name: n });
    if (products.length >= 600) break;
  }
  if (products.length >= 600) break;
}

let failed = 0;
let hits = 0;
let refused = 0;
const misses = [];
for (let i = 0; i < 50; i++) {
  const p = products[(i * 11) % products.length];
  const q = p.name.split(/\s+/).slice(0, 2).join(' ');
  const r = await ask(q);
  if (!r.items) refused++;
  const top = (r.items || []).slice(0, 3).map((x) => Number(x.product_id));
  const ok = top.includes(p.id);
  if (ok) hits++; else misses.push(`${q} → ${(r.items || []).slice(0, 2).map((x) => x.name).join(' | ') || '(صفر)'} (المطلوب ${p.id})`);
}
console.log(`\nأسئلة قصيرة: 50 · الصح في أول ٣: ${hits}/50 · رفض: ${refused}`);
if (misses.length) console.log('أمثلة فاتت:\n  ' + misses.slice(0, 6).join('\n  '));
if (hits < 45) failed++;
console.log(failed ? `${failed} checks failed` : 'all checks passed');
process.exit(failed ? 1 : 0);
