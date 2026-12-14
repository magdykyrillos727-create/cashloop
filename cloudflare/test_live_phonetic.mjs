// A name the transcriber spelled by ear still finds its own medicine - as a question, never as an answer.
//
// «كيلر اي ار» is what «كلير اير» looked like in his trace. No word of it is on the shelf, so every exact rule missed
// and the model said «not available» for a medicine that is on the shelf. The consonants are compared instead, and the
// rows that come back are marked approximate: the page offers «تقصد ...؟» and the cart tools refuse them.
//
//   node test_live_phonetic.mjs
import { readdirSync, readFileSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
import worker from './src/index.js';

const here = dirname(fileURLToPath(import.meta.url));
const FILE = '/tmp/cashloop-live-phonetic.db';
rmSync(FILE, { force: true });
const db = new Database(FILE);
for (const f of readdirSync(join(here, 'migrations')).filter((x) => x.endsWith('.sql')).sort()) db.exec(readFileSync(join(here, 'migrations', f), 'utf8'));
const stmt = (sql) => {
  let a = [];
  const st = { bind(...x) { a = x; return st; }, async first() { return db.prepare(sql).get(...a) ?? null; }, async all() { return { results: db.prepare(sql).all(...a) }; }, async run() { return { success: true, meta: db.prepare(sql).run(...a) }; } };
  return st;
};
const DB = { prepare: stmt, async batch(l) { return Promise.all(l.map((x) => x.all())); } };

const now = new Date().toISOString();
db.prepare('INSERT INTO users(id,phone,name,created_at,active,token,token_issued_at) VALUES(?,?,?,?,1,?,?)').run('u-owner', '01000000001', 'owner', now, 'tok-owner', now);
db.prepare("INSERT INTO merchants(id,name,sector,sector_ar,cashback_bp,show_cashback,emoji) VALUES(3,'صيدلية الشفاء','pharmacy','صيدلية',200,1,'💊')").run();
const row = (id, name, en = '') => db.prepare("INSERT INTO products(id,merchant_id,sku,name_ar,name_en,category,price_cents,in_stock,hidden) VALUES(?,3,?,?,?,'أدوية',5000,1,0)").run(id, 'S' + id, name, en);
row(15539, 'كلير اير 10 مجم 7 أقراص (شريط)', 'Clear Air 10 mg');
row(16177, 'كلير اير 4 مجم 14 قرص', 'Clear Air 4 mg');
row(3548, 'كلير ميكس 10 مجم 20 قرص');
row(2201, 'كليراديرم كريم 30 جم');
row(9001, 'كلوروكس مزيل البقع 90');

const env = { DB, LIVE_TEST: '1', GEMINI_API_KEY: 'test-key' };
const ask = async (q) => {
  const r = await worker.fetch(new Request('https://cashloop.test/api/live/search?q=' + encodeURIComponent(q), { headers: { authorization: 'Bearer tok-owner' } }), env);
  return { s: r.status, b: await r.json().catch(() => ({})) };
};
const out = [];
let failed = 0;
const check = (name, ok, extra = '') => { if (!ok) failed++; out.push(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ' - ' + extra : ''}`); return ok; };
const ids = (r) => (r.b.items || []).map((i) => i.product_id);

// 1. the mis-spelled name finds its own medicine
{
  const r = await ask('كيلر اي ار');
  check('a name spelled by ear still finds the medicine', r.s === 200 && ids(r).includes(15539), `${r.b.count} rows: ${ids(r).join(',')}`);
  check('every row it finds is marked approximate', (r.b.items || []).every((i) => i.approximate === true), (r.b.items || []).map((i) => i.approximate).join(','));
  check('and it never names another family', !ids(r).includes(3548) && !ids(r).includes(2201) && !ids(r).includes(9001), ids(r).join(','));
}
// 2. a strength he did say narrows it
{
  const r = await ask('كيلر اي ار ١٠');
  check('the strength he said still narrows the suggestion', ids(r).includes(15539) && !ids(r).includes(16177), ids(r).join(','));
  check('and it stays a suggestion', (r.b.items || []).every((i) => i.approximate === true), (r.b.items || []).map((i) => i.approximate).join(','));
}
// 3. the correct name is answered exactly, not approximately
{
  const r = await ask('كلير اير');
  check('the name as the shelf writes it is an exact answer', ids(r).includes(15539) && (r.b.items || []).every((i) => !i.approximate), `${ids(r).join(',')} approx: ${(r.b.items || []).map((i) => i.approximate).join(',')}`);
}
// 4. a word that matches nothing gets nothing, not a guess
{
  const r = await ask('زغزغزغ');
  check('a word with no consonant match returns nothing', r.b.count === 0, `${r.b.count} rows`);
  const other = await ask('كلوروز');
  check('a different brand is not answered with the closest one', !ids(other).includes(15539), ids(other).join(',') || 'none');
}

console.log(out.join('\n'));
console.log(`\n${out.length - failed}/${out.length} checks passed`);
process.exit(failed ? 1 : 0);
