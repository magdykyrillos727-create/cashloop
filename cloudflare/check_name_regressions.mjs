// The names that once went wrong, held still: the pharmacy asks instead of answering a name it was not given, and a
// cheese that the binary index used to hand back as protein powders is its own row again.
//
//   node test_name_regressions.mjs
//
// These are the cases that changed behaviour between the text index and the binary one. A byte-identical index proved
// nothing - the same bytes produced a different answer - so each of them is a check here, on the real catalogue the
// deploy ships, not on a made-up shelf.
import { readdirSync, readFileSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
import worker from './src/index.js';
import { skeletonRows } from './scripts/build_skeleton.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const FILE = '/tmp/cashloop-name-regressions.db';
rmSync(FILE, { force: true });
const db = new Database(FILE);
for (const f of readdirSync(join(here, 'migrations')).filter((x) => x.endsWith('.sql')).sort()) db.exec(readFileSync(join(here, 'migrations', f), 'utf8'));
db.exec(readFileSync(join(here, 'seed.sql'), 'utf8'));
const now = new Date().toISOString();
db.prepare('INSERT INTO users(id,phone,name,created_at,active,token,token_issued_at) VALUES(?,?,?,?,1,?,?)').run('u-owner', '01000000001', 'owner', now, 'tok-owner', now);
db.exec('BEGIN');
const ins = db.prepare('INSERT OR REPLACE INTO product_skel(skel, product_id, word_no) VALUES (?,?,?)');
for (const r of db.prepare('SELECT id, name_ar, name_en FROM products').all()) {
  for (const name of [r.name_ar, r.name_en]) for (const [sk, i] of skeletonRows(name)) ins.run(sk, r.id, i);
}
db.exec('COMMIT');

const stmt = (s) => { let a = []; const st = { bind(...x) { a = x; return st; }, async first() { return db.prepare(s).get(...a) ?? null; }, async all() { return { results: db.prepare(s).all(...a) }; }, async run() { return { success: true, meta: db.prepare(s).run(...a) }; } }; return st; };
const env = { DB: { prepare: stmt }, LIVE_TEST: '1', GEMINI_API_KEY: 'test-key', ASK_FLOOR: '1', ASK_STRICT: '1', SITE_ORIGIN: 'https://cashloop.test' };

const out = [];
let failed = 0;
const check = (name, ok, extra = '') => { if (!ok) failed++; out.push(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ' - ' + extra : ''}`); };
const search = async (q, sector = '') => {
  const url = 'https://cashloop.test/api/live/search?q=' + encodeURIComponent(q) + (sector ? '&sector=' + encodeURIComponent(sector) : '');
  const r = await worker.fetch(new Request(url, { headers: { authorization: 'Bearer tok-owner' } }), env);
  return await r.json().catch(() => ({}));
};
const confident = (b) => (b.items || []).filter((i) => !i.approximate);

// The row that used to lose its own name: «جبة رومي» is cheese, and the answer must lead with cheese.
{
  const b = await search('جبة رومي', 'هايبر');
  const first = (b.items || [])[0];
  const cheese = /جبن/.test(String(first && first.name || ''));
  check('«جبة رومي» leads with a cheese row, not a protein powder', cheese, String(first && first.name || '(nothing)').slice(0, 70));
}

// A medicine is answered by the name he said. One letter off is the question, with the row it would have been.
{
  const exact = await search('بنادول جوينت للمفاصل مسكن للألم | 24 قرص', 'صيدلية');
  const sure = confident(exact);
  check('the exact pharmacy name is an answer, not a question', sure.length > 0, JSON.stringify((exact.items || []).map((i) => [i.product_id, !!i.approximate])).slice(0, 120));
  const off = await search('بنادل جوينت للمفاصل مسكن للألم | 24 قرص', 'صيدلية');
  const sureOff = confident(off);
  check('one letter off is never a confident answer', sureOff.length === 0, JSON.stringify(sureOff.map((i) => i.name)).slice(0, 120));
  check('and it still shows the closest row to ask about', (off.items || []).length > 0, JSON.stringify((off.items || []).slice(0, 1).map((i) => i.name)).slice(0, 90));
}

// A pack the shelf does not carry is not answered with a different pack as if it were the one he named.
{
  const b = await search('بنادول جوينت 48 قرص', 'صيدلية');
  check('a pack that is not on the shelf is not a confident answer', confident(b).length === 0, JSON.stringify(confident(b).map((i) => i.name)).slice(0, 120));
}

// A name the catalogue does not have at all comes back empty, never as the nearest thing.
{
  const b = await search('زغزغزغ 30 قرص', 'صيدلية');
  check('a name that is on no shelf comes back empty', (b.items || []).length === 0, JSON.stringify((b.items || []).map((i) => i.name)).slice(0, 100));
}

for (const l of out) if (l.startsWith('FAIL')) console.log(l);
console.log(`\n${out.length - failed}/${out.length} checks passed`);
process.exit(failed ? 1 : 0);
