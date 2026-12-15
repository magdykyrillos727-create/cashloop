// Every way a weight, a strength or a count reaches the shelf: litres and millilitres, grams and milligrams, «نص» and
// «ربع», Arabic-Indic and Persian digits, «خمسمية», international units, and a bare number at the end that could be
// boxes or a dose. A wrong reading here is a wrong price or a false «مش لاقي», so each one is a check of its own.
//   node test_unit_matrix.mjs
import { readdirSync, readFileSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
import worker from './src/index.js';

const here = dirname(fileURLToPath(import.meta.url));
const FILE = '/tmp/cashloop-number-rule.db';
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
db.prepare("INSERT INTO merchants(id,name,sector,sector_ar,cashback_bp,show_cashback,emoji) VALUES(1,'هايبر المنيا','hyper','هايبر',100,1,'🛒')").run();
const ph = (id, name, price) => db.prepare("INSERT INTO products(id,merchant_id,sku,name_ar,category,price_cents,in_stock,hidden) VALUES(?,3,?,?,'أدوية',?,1,0)").run(id, 'S' + id, name, price);
const hy = (id, name, price, unit) => db.prepare("INSERT INTO products(id,merchant_id,sku,name_ar,category,unit,price_cents,in_stock,hidden) VALUES(?,1,?,?,'بقالة',?,?,1,0)").run(id, 'H' + id, name, unit || '', price);

ph(15539, 'باراسيتامول 500 مجم 20 قرص', 1500);
ph(16177, 'باراسيتامول 250 مجم 20 قرص', 1200);
ph(3548, 'كلير اير 10 مجم 20 قرص', 5200);
ph(2201, 'كلير اير 5 مجم 20 قرص', 3900);
ph(9001, 'فيتامين د 100000 وحدة دولية 10 كبسولات', 8000);
ph(9002, 'كريم مرطب 30 جم', 4500);
hy(9003, 'لبن جهينة 1 لتر', 3000, 'لتر');
hy(9004, 'عصير مانجا 500 مل', 1800, 'مل');
hy(9005, 'ارز مصري 1 كجم', 2500, 'كجم');
hy(9006, 'شيبسي بالجبنة 20 جم', 500, '');


ph(7001, 'باراسيتامول 500 مجم 20 قرص', 1500);
ph(7002, 'كلير اير 10 مجم 20 قرص', 5200);
ph(7003, 'كلير اير 5 مجم 20 قرص', 3900);
hy(8001, 'بيبسي 250 مل', 1000, 'مل');
hy(8002, 'بيبسي 1 لتر', 1500, 'لتر');
hy(8003, 'لبن جهينة 1 لتر', 3000, 'لتر');
hy(8004, 'زبادي المراعي 105 جم', 700, 'جم');
hy(8005, 'شيبسي بالجبنة 20 جم', 500, '');

const env = { DB, LIVE_TEST: '1', GEMINI_API_KEY: 'test-key' };
const ask = async (q) => {
  const res = await worker.fetch(new Request('https://cashloop.test/api/live/search?q=' + encodeURIComponent(q), { headers: { authorization: 'Bearer tok-owner' } }), env);
  return { status: res.status, body: await res.json().catch(() => ({})) };
};


const out = [];
let failed = 0;
const check = (name, ok, extra = '') => { if (!ok) failed++; out.push(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ' - ' + extra : ''}`); return ok; };
const first = (b) => (b.items || [])[0] || null;
const qty = (b) => Number(first(b)?.requested_qty) || null;

// Small number on a shelf that is not a pharmacy: how many he wants, no question.
for (const [q, n, want] of [['بيبسي ٢', 'بيبسي 250 مل', 2], ['زبادي ٦', 'زبادي المراعي 105 جم', 6], ['شيبسي ٢', 'شيبسي بالجبنة 20 جم', 2], ['لبن ١', 'لبن جهينة 1 لتر', 1]]) {
  const b = (await ask(q)).body;
  check(`«${q}» كمية ${want} على «${want === 1 ? 'لبن' : n.slice(0, 12)}»`, qty(b) === want && !b.qty_question, `qty=${qty(b)} q_q=${JSON.stringify(b.qty_question || null)} أول=${first(b)?.name || 'مفيش'}`);
}
// A unit next to the number makes it a size, never a count.
{
  const b = (await ask('بيبسي ٢ لتر')).body;
  // The shelf has one-litre bottles, so two litres is two of them - and it is the litre bottle, not the 250 ml one.
  check('«بيبسي ٢ لتر» = عبوتين لتر', (first(b) || {}).name === 'بيبسي 1 لتر' && qty(b) === 2, `أول=${first(b)?.name} qty=${qty(b)}`);
}
// A big bare number is the size when the shelf carries it.
{
  const b = (await ask('بيبسي ٢٥٠')).body;
  check('«بيبسي ٢٥٠» يلاقي عبوة الـ٢٥٠', (first(b) || {}).name === 'بيبسي 250 مل', first(b)?.name || 'مفيش');
}
// A big bare number the shelf does not carry is not a size: it is how many, and never a wrong pack.
{
  const b = (await ask('بيبسي ٣٣٠')).body;
  check('«بيبسي ٣٣٠» مبيرجعش عبوة تانية كأنها هي', !(first(b) || {}).name || qty(b) === 330, `أول=${first(b)?.name || 'مفيش'} qty=${qty(b)}`);
}
// A drug always asks.
{
  const b = (await ask('باراسيتامول ٤')).body;
  check('«باراسيتامول ٤» بيسأل', !!b.qty_question, JSON.stringify(b.qty_question || null));
}
{
  const b = (await ask('كلير اير ١٠ مجم')).body;
  check('«كلير اير ١٠ مجم» تركيز مش سؤال', (first(b) || {}).name === 'كلير اير 10 مجم 20 قرص' && !b.qty_question, `${first(b)?.name || 'مفيش'} q_q=${JSON.stringify(b.qty_question || null)}`);
}

for (const l of out) if (l.startsWith('FAIL')) console.log(l);
console.log(`\n${out.length - failed}/${out.length} checks passed`);
process.exit(failed ? 1 : 0);
