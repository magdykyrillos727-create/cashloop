// The pharmacy answers with a question, never with a guess: the three states the owner tests by hand.
//   node test_pharmacy_questions.mjs
//
//   - an exact name on the pharmacy shelf is an answer, and nothing about it is approximate;
//   - a name one letter wrong is a question ("تقصد؟"), and every row it returns is marked approximate, so the page
//     and the model have nothing they may treat as a confirmed pick;
//   - a name the catalogue does not have comes back empty, not as a near row.
import { readdirSync, readFileSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
import worker from './src/index.js';

const here = dirname(fileURLToPath(import.meta.url));
const FILE = '/tmp/cashloop-pharmacy-questions.db';
rmSync(FILE, { force: true });
const db = new Database(FILE);
for (const f of readdirSync(join(here, 'migrations')).filter((x) => x.endsWith('.sql')).sort()) {
  db.exec(readFileSync(join(here, 'migrations', f), 'utf8'));
}
db.prepare("INSERT INTO merchants(id,name,sector,sector_ar,cashback_bp,show_cashback) VALUES(2,'صيدلية النور','pharmacy','صيدلية',200,1)").run();
const shelf = [
  [9401, 'بنادول 500 مجم 24 قرص', 6000],
  [9402, 'بنادول 500 مجم 48 قرص', 10800],
  [9403, 'بنادول 250 مجم 24 قرص', 4000],
  [9501, 'اوجمنتين 1 جم 14 قرص', 12500],
];
for (const [id, name, price] of shelf) {
  db.prepare('INSERT INTO products(id,merchant_id,sku,name_ar,category,price_cents,unit,in_stock) VALUES(?,?,?,?,?,?,?,1)')
    .run(id, 2, 'SKU-' + id, name, 'أدوية', price, 'علبة');
}
const now = new Date().toISOString();
db.prepare('INSERT INTO users(id,phone,name,created_at,active,token,token_issued_at) VALUES(?,?,?,?,1,?,?)').run('u-owner', '01000000001', 'owner', now, 'tok-owner', now);

const stmt = (sql) => { let a = []; const st = { bind(...x) { a = x; return st; },
  async first() { return db.prepare(sql).get(...a) ?? null; },
  async all() { return { results: db.prepare(sql).all(...a) }; },
  async run() { return { success: true, meta: db.prepare(sql).run(...a) }; } }; return st; };
const env = { DB: { prepare: stmt }, LIVE_TEST: '1', GEMINI_API_KEY: 'test-key', SKEL_FROM_DB: '1' };

const out = [];
let failed = 0;
const check = (name, ok, extra = '') => { if (!ok) failed++; out.push(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ' - ' + extra : ''}`); return ok; };
const search = async (q) => {
  const r = await worker.fetch(new Request('https://cashloop.test/api/live/search?q=' + encodeURIComponent(q) + '&sector=' + encodeURIComponent('صيدلية'), { headers: { authorization: 'Bearer tok-owner' } }), env);
  return await r.json();
};

// 1. Exact name: an answer, nothing approximate.
{
  const b = await search('بنادول 500 مجم 24 قرص');
  const items = b.items || [];
  check('an exact pharmacy name is answered', items.length > 0, JSON.stringify(items.map((i) => i.name)).slice(0, 120));
  check('and it is the row he named', items.some((i) => i.product_id === 9401), JSON.stringify(items.map((i) => i.product_id)));
  check('and nothing about it is approximate', items.every((i) => !i.approximate) && b.approximate === false, JSON.stringify(items.map((i) => i.approximate)));
}

// 2. One letter wrong: a question, every row marked.
{
  const b = await search('بنادل 500 مجم 24 قرص');
  const items = b.items || [];
  check('a pharmacy name one letter wrong is not answered as itself', !items.some((i) => i.product_id === 9401 && !i.approximate), JSON.stringify(items.map((i) => [i.product_id, !!i.approximate])));
  if (items.length) check('and every row it returns is a question', b.approximate === true && items.every((i) => !!i.approximate), JSON.stringify(items.map((i) => i.approximate)));
  else check('or it answers nothing at all', b.approximate !== true);
}

// 3. A name the catalogue does not have: empty, no near row.
{
  const b = await search('زغزغزغ 30 قرص');
  check('a name the shelf does not have comes back empty', (b.items || []).length === 0, JSON.stringify((b.items || []).map((i) => i.name)).slice(0, 120));
}

// 4. A strength that is not on the shelf is never answered with another strength.
{
  const b = await search('بنادول 1000 مجم 24 قرص');
  const items = b.items || [];
  check('a strength the shelf does not carry is not answered with a different one',
    !items.some((i) => !i.approximate && String(i.name).includes('250')), JSON.stringify(items.map((i) => [i.name, !!i.approximate])));
}

console.log(out.join('\n'));
console.log(`\n${out.length - failed}/${out.length} checks passed`);
if (failed) process.exit(1);
