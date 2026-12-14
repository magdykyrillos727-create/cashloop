// A strength is not a name. He said «كلير اير ١٠ م جرام» with a space between «م» and «جرام» and with Arabic-Indic
// digits, and the shelf writes «كلير اير 10 مجم». Both are the same ask, so the row has to come back.
//   node test_live_search_units.mjs
import { readdirSync, readFileSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
import worker from './src/index.js';

const here = dirname(fileURLToPath(import.meta.url));
const FILE = '/tmp/cashloop-live-search-units.db';
rmSync(FILE, { force: true });
const db = new Database(FILE);
for (const f of readdirSync(join(here, 'migrations')).filter((x) => x.endsWith('.sql')).sort()) db.exec(readFileSync(join(here, 'migrations', f), 'utf8'));
const stmt = (sql) => {
  let a = [];
  const st = {
    bind(...x) { a = x; return st; },
    async first() { return db.prepare(sql).get(...a) ?? null; },
    async all() { return { results: db.prepare(sql).all(...a) }; },
    async run() { return { success: true, meta: db.prepare(sql).run(...a) }; },
  };
  return st;
};
const DB = { prepare: stmt, async batch(l) { for (const s of l) await s.run(); return []; } };

const now = new Date().toISOString();
db.prepare('INSERT INTO users(id,phone,name,created_at,active,token,token_issued_at) VALUES(?,?,?,?,1,?,?)')
  .run('u-owner', '01000000001', 'owner', now, 'tok-owner', now);
db.prepare("INSERT INTO merchants(id,name,sector,sector_ar,cashback_bp,show_cashback,emoji) VALUES(3,'صيدلية الشفاء','pharmacy','صيدلية',200,1,'💊')").run();
const row = (id, name, price) => db.prepare("INSERT INTO products(id,merchant_id,sku,name_ar,category,price_cents,in_stock,hidden) VALUES(?,3,?,?,'أدوية',?,1,0)")
  .run(id, 'S' + id, name, price);
row(15539, 'كلير اير 10 مجم 20 قرص', 4500);
row(16177, 'كلير اير 5 مجم 20 قرص', 3900);
row(3548, 'كلير ميكس 10 مجم 20 قرص', 5200);
row(2201, 'كليراديرم كريم 30 جم', 6100);

const env = { DB, LIVE_TEST: '1', GEMINI_API_KEY: 'test-key' };
const ask = async (q) => {
  const res = await worker.fetch(new Request('https://cashloop.test/api/live/search?q=' + encodeURIComponent(q), { headers: { authorization: 'Bearer tok-owner' } }), env);
  return { status: res.status, body: await res.json().catch(() => ({})) };
};

const out = [];
const check = (name, ok, extra = '') => { out.push(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ' - ' + extra : ''}`); return ok; };
const ids = (r) => (r.body.items || []).map((i) => i.product_id);

for (const q of ['كلير اير ١٠ م جرام', 'كلير اير 10 مجم', 'كلير اير ١٠ مج', 'كلير اير ١٠ م جم', 'كلير اير ١٠مجم', 'كلير اير 10ملجم', 'كلير اير عشرة م جرام', 'كلير اير عشره مجم', 'كلير اير ١٠ جرام', 'كلير اير']) {
  const r = await ask(q);
  check(`«${q}» finds the 10 mg row`, r.status === 200 && ids(r).includes(15539), `${r.body.count} rows: ${ids(r).join(',')}`);
}
const ten = await ask('كلير اير ١٠ م جرام');
check('the 10 mg ask narrows to the 10 mg variant, not the 5 mg one', ids(ten).includes(15539) && !ids(ten).includes(16177), ids(ten).join(','));
check('a strength ask never answers a different name', !ids(ten).includes(2201) && !ids(ten).includes(3548), ids(ten).join(','));
const five = await ask('كلير اير خمسة مجم');
check('the 5 mg ask said as a word narrows to the 5 mg variant', five.status === 200 && ids(five).includes(16177) && !ids(five).includes(15539), ids(five).join(','));
// «ملي جرام» and «10 mg» are the same ask as «10 مجم»: one unit, folded before the shelf is matched.
{
  const a = await ask('كلير اير ١٠ ملي جرام');
  const b = await ask('كلير اير 10 mg');
  const c = await ask('كلير اير 10 مجم');
  const d = await ask('كلير اير عشرة ملي جرام');
  check('«١٠ ملي جرام» finds the 10 mg row', a.status === 200 && ids(a).includes(15539) && !ids(a).includes(16177), ids(a).join(','));
  check('«10 mg» finds the same row', b.status === 200 && ids(b).includes(15539) && !ids(b).includes(16177), ids(b).join(','));
  check('the three ways of saying it answer the same rows, in the same order', JSON.stringify(ids(a)) === JSON.stringify(ids(c)) && JSON.stringify(ids(b)) === JSON.stringify(ids(c)), `${ids(a).join(',')} | ${ids(b).join(',')} | ${ids(c).join(',')}`);
  check('and said as a word too', d.status === 200 && ids(d).includes(15539) && !ids(d).includes(16177), ids(d).join(','));
}

const spaced = await ask('كليراديرم كريم');
check('a name without a strength still matches its own row', spaced.status === 200 && ids(spaced).includes(2201), ids(spaced).join(','));

console.log(out.join('\n'));
const fails = out.filter((l) => l.startsWith('FAIL')).length;
console.log(`\n${out.length - fails}/${out.length} checks passed`);
process.exit(fails ? 1 : 0);
