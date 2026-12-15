// What one ask costs the database. The owner's budget: under 200 rows read per request, and the search should spend
// five statements or fewer. The numbers come from the worker itself - it counts every statement and every row D1
// reports - so this is the same figure the live headers show, not a guess from the code.
//
//   node check_row_budget.mjs
import { readdirSync, readFileSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
import worker from './src/index.js';
import { skeletonRows } from './scripts/build_skeleton.mjs';

const here = dirname(fileURLToPath(import.meta.url));
// A snapshot of the live database (all the auxiliary tables filled) measures what the deploy spends; a database built
// from seed.sql only has products and product_skel, so its numbers are a lower bound, not the live cost.
const SNAPSHOT = process.env.DB_PATH || '';
const FILE = SNAPSHOT || '/tmp/cashloop-row-budget.db';
const db = SNAPSHOT ? new Database(FILE, { readonly: true }) : (() => {
  rmSync(FILE, { force: true });
  const d = new Database(FILE);
  for (const f of readdirSync(join(here, 'migrations')).filter((x) => x.endsWith('.sql')).sort()) d.exec(readFileSync(join(here, 'migrations', f), 'utf8'));
  d.exec(readFileSync(join(here, 'seed.sql'), 'utf8'));
  const now = new Date().toISOString();
  d.prepare('INSERT INTO users(id,phone,name,created_at,active,token,token_issued_at) VALUES(?,?,?,?,1,?,?)').run('u-owner', '01000000001', 'owner', now, 'tok-owner', now);
  d.exec('BEGIN');
  const ins = d.prepare('INSERT OR REPLACE INTO product_skel(skel, product_id, word_no) VALUES (?,?,?)');
  for (const r of d.prepare('SELECT id, name_ar, name_en FROM products').all()) {
    for (const name of [r.name_ar, r.name_en]) for (const [sk, i] of skeletonRows(name)) ins.run(sk, r.id, i);
  }
  d.exec('COMMIT');
  return d;
})();

const stmt = (s) => { let a = []; const st = { bind(...x) { a = x; return st; }, async first() { return db.prepare(s).get(...a) ?? null; }, async all() { return { results: db.prepare(s).all(...a) }; }, async run() { return { success: true, meta: db.prepare(s).run(...a) }; } }; return st; };
const env = { DB: { prepare: stmt }, LIVE_TEST: '1', GEMINI_API_KEY: 'test-key', SITE_ORIGIN: 'https://cashloop.test' };

const ROW_BUDGET = 200, STMT_BUDGET = 5;
// The snapshot carries its own user row; the token is read from it so the check signs in the same way the app does.
const TOKEN = (() => { try { const r = db.prepare('SELECT token FROM users LIMIT 1').get(); return (r && r.token) || 'tok-owner'; } catch { return 'tok-owner'; } })();
const cases = [
  ['بنادول جوينت', 'صيدلية'], ['بنادول جوينت للمفاصل مسكن للألم | 24 قرص', 'صيدلية'],
  ['بنادل جوينت', 'صيدلية'], ['زغزغزغ 30 قرص', 'صيدلية'], ['PANADOL JOINT 24 TAB', 'صيدلية'],
  ['لبن جهينة', 'هايبر'], ['تيشيرت رجالي قطن - أسود', 'ملابس'], ['برجر', 'مطعم'],
];
let failed = 0;
console.log('query'.padEnd(46), 'rows', 'stmts');
for (const [q, sector] of cases) {
  const r = await worker.fetch(new Request('https://cashloop.test/api/live/search?q=' + encodeURIComponent(q) + '&sector=' + encodeURIComponent(sector), { headers: { authorization: 'Bearer ' + TOKEN } }), env);
  await r.text();
  const rows = Number(r.headers.get('x-d1-rows') || 0), st = Number(r.headers.get('x-d1-statements') || 0);
  const over = rows > ROW_BUDGET || st > STMT_BUDGET;
  if (over) failed++;
  console.log(q.slice(0, 45).padEnd(46), String(rows).padStart(6), String(st).padStart(4), over ? '  OVER' : '');
}
console.log(`\n${cases.length - failed}/${cases.length} asks inside the budget (${ROW_BUDGET} rows, ${STMT_BUDGET} statements)`);
process.exit(failed ? 1 : 0);
