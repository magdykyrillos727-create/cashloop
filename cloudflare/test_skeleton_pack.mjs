// The index as production carries it: one packed row, read once, kept in memory.
//
// 270,494 pairs are more than the free plan's 100,000 rows written per day (and an index counts again on write), so
// D1 carries the pairs gzipped and base64'd in one row and the Worker builds the map on the first search. This test
// takes a database with the packed row and NO rows in product_skel, and runs the same cases the page runs.
//
//   node test_skeleton_pack.mjs
import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync, rmSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
import worker from './src/index.js';
import { packSql } from './scripts/build_skeleton.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const SRC = '/tmp/cashloop-skeleton-real.db';
// The database this test reads is built by test_skeleton_real.mjs, and run_tests.mjs runs the files in name
// order - where "pack" comes before "real". So build it here when it is missing: a suite must not depend on the
// order of its own file names, and this file has to work when somebody runs it alone.
if (!existsSync(SRC)) {
  spawnSync(process.execPath, [join(here, 'test_skeleton_real.mjs')], { cwd: here, encoding: 'utf8' });
  if (!existsSync(SRC)) { console.error('run test_skeleton_real.mjs first: it builds ' + SRC); process.exit(2); }
}
const FILE = '/tmp/cashloop-skeleton-pack.db';
rmSync(FILE, { force: true });

const src = new Database(SRC, { readonly: true });
const pairs = src.prepare('SELECT skel, product_id FROM product_skel').all().map((r) => [r.skel, r.product_id]);
const db = new Database(FILE);
for (const f of readdirSync(join(here, 'migrations')).filter((x) => x.endsWith('.sql')).sort()) db.exec(readFileSync(join(here, 'migrations', f), 'utf8'));
// The catalogue and its shops, without a single skeleton row: the packed row is the only index in this database.
for (const t of ['merchants', 'products', 'users']) {
  const rows = src.prepare(`SELECT * FROM ${t}`).all();
  if (!rows.length) continue;
  const cols = Object.keys(rows[0]);
  const ins = db.prepare(`INSERT INTO ${t}(${cols.join(',')}) VALUES(${cols.map(() => '?').join(',')})`);
  db.exec('BEGIN');
  for (const r of rows) ins.run(...cols.map((c) => r[c]));
  db.exec('COMMIT');
}
src.close();
const t0 = Date.now();
const { sql, parts, bytes } = packSql(pairs);
db.exec(sql);
const packMs = Date.now() - t0;

const stmt = (s) => { let a = []; const st = { bind(...x) { a = x; return st; }, async first() { return db.prepare(s).get(...a) ?? null; }, async all() { return { results: db.prepare(s).all(...a) }; }, async run() { return { success: true, meta: db.prepare(s).run(...a) }; } }; return st; };
const DB = { prepare: stmt, async batch(l) { for (const s of l) await s.run(); return []; } };
const env = { DB, LIVE_TEST: '1', GEMINI_API_KEY: 'test-key' };
const out = [];
let failed = 0;
const check = (name, ok, extra = '') => { if (!ok) failed++; out.push(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ' - ' + extra : ''}`); return ok; };
const ask = async (q) => {
  const r = await worker.fetch(new Request('https://cashloop.test/api/live/search?q=' + encodeURIComponent(q), { headers: { authorization: 'Bearer tok-owner' } }), env);
  return await r.json().catch(() => ({}));
};
const ids = (b) => (b.items || []).map((i) => i.product_id);
const names = (b) => (b.items || []).map((i) => i.name);

const perRow = Math.max(...db.prepare('SELECT length(payload) n FROM product_skel_pack').all().map((r) => r.n));
check('the index is at most 4 packed rows, every row under the 2 MB limit', parts <= 4 && perRow < 2000000, `${parts} row(s), ${(bytes / 1048576).toFixed(2)} MB total, largest row ${(perRow / 1048576).toFixed(2)} MB`);
check('product_skel has no rows in this database', db.prepare('SELECT count(*) c FROM product_skel').get().c === 0, `${db.prepare('SELECT count(*) c FROM product_skel').get().c} rows`);

// ── first search builds the map; every number below is read from the packed row ─────────────────────────
const before = process.memoryUsage().heapUsed;
const tFirst = Date.now();
const first = await ask('نيزابكس');
const firstMs = Date.now() - tFirst;
const built = process.memoryUsage().heapUsed - before;
check('the first search answers from the packed index', ids(first).length > 0, names(first).slice(0, 2).join(' | ') || 'nothing');

// ── the same cases the page runs ────────────────────────────────────────────────────────────────────────
for (const said of ['نيزابكس', 'نيزابيكس', 'نزابكس', 'نيزا بكس']) {
  const b = await ask(said);
  check(`«${said}» reaches نيزابكس`, names(b).some((n) => /نيزابكس/.test(n)), names(b).slice(0, 2).join(' | ') || 'nothing');
}
{
  const tw = await ask('تويسونايد 0 05 كريم موضعي 20جم');
  check('«تويسونايد 0 05 كريم موضعي 20جم» is answered with nothing', (tw.items || []).length === 0, names(tw).slice(0, 2).join(' | ') || 'nothing');
  const ga = await ask('جاافيرونا 300مجم 30 كبسولة');
  check('«جاافيرونا 300مجم 30 كبسولة» is only ever a question', (ga.items || []).every((i) => !!i.approximate), (ga.items || []).map((i) => i.name + (i.approximate ? ' [q]' : ' [ANSWER]')).join(' | ') || 'nothing');
}
{
  const b = await ask('كلوروز');
  check('«كلوروز» is offered as كوليروز', names(b).some((n) => /كوليروز/.test(n)), names(b).slice(0, 2).join(' | ') || 'nothing');
  check('and every suggestion carries the whole name', (b.items || []).filter((i) => i.approximate).every((i) => i.approximate.to === i.name), JSON.stringify((b.items || [])[0] && (b.items || [])[0].approximate || null));
}
{
  const b = await ask('كلير اير 10 مجم');
  const other = (b.items || []).filter((i) => /كلير اير/u.test(i.name) && /4\s*مجم/u.test(i.name));
  check('a different strength of the same drug is not offered', other.length === 0, other.map((i) => i.name).join(' | ') || 'none');
}

// ── the cost: the map build once, then every search after it ────────────────────────────────────────────
const later = [];
for (const q of ['نيزابكس', 'بنادول', 'كلوروز', 'شيبسي', 'دلتارينو', 'كيلر اي ار', 'بنادل', 'زيكسار']) {
  const t = Date.now(); await ask(q); later.push(Date.now() - t);
}
later.sort((a, b) => a - b);
console.log(out.join('\n'));
console.log(`\npack: ${pairs.length} pairs -> ${parts} row(s), ${(bytes / 1048576).toFixed(2)} MB, written in ${packMs} ms`);
console.log(`first search (builds the map): ${firstMs} ms, heap +${(built / 1048576).toFixed(0)} MB`);
console.log(`after it: p50 ${later[Math.floor(later.length / 2)]} ms, max ${later.at(-1)} ms over ${later.length} searches`);
console.log(`\n${out.length - failed}/${out.length} checks passed`);
process.exit(failed ? 1 : 0);
