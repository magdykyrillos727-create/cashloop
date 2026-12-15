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
const FILE = '/tmp/cashloop-unit-matrix.db';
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

const env = { DB, LIVE_TEST: '1', GEMINI_API_KEY: 'test-key' };
const ask = async (q) => {
  const res = await worker.fetch(new Request('https://cashloop.test/api/live/search?q=' + encodeURIComponent(q), { headers: { authorization: 'Bearer tok-owner' } }), env);
  return { status: res.status, body: await res.json().catch(() => ({})) };
};

const out = [];
let failed = 0;
const check = (name, ok, extra = '') => { if (!ok) failed++; out.push(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ' - ' + extra : ''}`); return ok; };
const first = (b) => (b.items || [])[0] || null;
const grams = (b) => { const i = first(b); return i ? Number(i.requested_grams) || null : null; };

// ١) لتر ومل
{
  const b = (await ask('نص لتر لبن جهينة')).body;
  check('«نص لتر» يلاقي عبوة اللتر', (first(b) || {}).name === 'لبن جهينة 1 لتر', (first(b) || {}).name || 'مفيش');
  check('«نص لتر» بيتقري ٥٠٠ مل', grams(b) === 500, String(grams(b)));
}
{
  const b = (await ask('عصير مانجا 500 مل')).body;
  check('«500 مل» يلاقي عبوة الـ٥٠٠', (first(b) || {}).name === 'عصير مانجا 500 مل', (first(b) || {}).name || 'مفيش');
}
// ٢) الأرقام العربي والفارسي وكلمة «خمسمية»
for (const [label, q] of [['عربي ٥٠٠', 'عصير مانجا ٥٠٠ مل'], ['فارسي ۵۰۰', 'عصير مانجا ۵۰۰ مل'], ['«خمسمية»', 'عصير مانجا خمسمية مل']]) {
  const b = (await ask(q)).body;
  check(`${label}: يلاقي عبوة الـ٥٠٠ مل`, (first(b) || {}).name === 'عصير مانجا 500 مل', (first(b) || {}).name || 'مفيش');
}
// ٣) نص وربع ككمية
{
  const b = (await ask('ربع كيلو ارز')).body;
  check('«ربع كيلو» يلاقي عبوة الكيلو', (first(b) || {}).name === 'ارز مصري 1 كجم', (first(b) || {}).name || 'مفيش');
  check('«ربع كيلو» بيتقري ٢٥٠ جم', grams(b) === 250, String(grams(b)));
}
// ٤) جم ومجم في الصيدلية: الجرعة مش بتتخلط
{
  const b = (await ask('باراسيتامول 500 مجم')).body;
  check('«500 مجم» يلاقي الـ٥٠٠ مش الـ٢٥٠', (first(b) || {}).name === 'باراسيتامول 500 مجم 20 قرص', (first(b) || {}).name || 'مفيش');
  check('«500 مجم» مبيرجعش الـ٢٥٠', !(b.items || []).some((i) => i.name.includes('250')), (b.items || []).map((i) => i.name).join(' / ') || 'مفيش');
}
{
  const b = (await ask('باراسيتامول نص جم')).body;
  check('«نص جم» = ٥٠٠ مجم', (first(b) || {}).name === 'باراسيتامول 500 مجم 20 قرص', (first(b) || {}).name || 'مفيش');
}
{
  const b = (await ask('باراسيتامول 0.5 جم')).body;
  check('«0.5 جم» = ٥٠٠ مجم', (first(b) || {}).name === 'باراسيتامول 500 مجم 20 قرص', (first(b) || {}).name || 'مفيش');
}
{
  const b = (await ask('كلير اير 10 مجم')).body;
  check('«10 مجم» مش بيرجع الـ٥ مجم', (first(b) || {}).name === 'كلير اير 10 مجم 20 قرص', (first(b) || {}).name || 'مفيش');
}
// ٥) الوحدات الدولية
{
  const b = (await ask('فيتامين د 100000 وحدة دولية')).body;
  check('«وحدة دولية» يلاقي الصنف', (first(b) || {}).name === 'فيتامين د 100000 وحدة دولية 10 كبسولات', (first(b) || {}).name || 'مفيش');
}
// ٦) الرقم في آخر الجملة: عدد علب ولا تركيز
// A bare number at the end: no row carries a 4, so the name is asked without it, and what comes back is a question.
{
  const b = (await ask('باراسيتامول 4')).body;
  const asked = String(b.qty_question || '');
  check('«باراسيتامول 4» بيسأل: علب ولا مجم', asked.length > 0, asked || 'مفيش سؤال');
  check('السؤال بيقول الرقم', asked.includes('4'), asked);
}
// And on a shelf that is not a pharmacy the same number is how many he wants, not a question.
{
  const b = (await ask('شيبسي 2')).body;
  check('«شيبسي 2» بيبقى كمية مش سؤال', !b.qty_question && (b.items || []).some((i) => Number(i.requested_qty) === 2), `qty_q=${JSON.stringify(b.qty_question || null)} first=${(b.items || [])[0]?.requested_qty}`);
}
// ٧) الجرام مش بيتقري ملي
{
  const b = (await ask('كريم مرطب 30 جم')).body;
  check('«30 جم» يلاقي الكريم', (first(b) || {}).name === 'كريم مرطب 30 جم', (first(b) || {}).name || 'مفيش');
  check('«30 جم» مبيتحولش لـ30 مل', !(b.items || []).some((i) => i.name.includes('30 مل')), (b.items || []).map((i) => i.name).join(' / ') || 'مفيش');
}

for (const l of out) if (l.startsWith('FAIL')) console.log(l);
console.log(`\n${out.length - failed}/${out.length} checks passed`);
process.exit(failed ? 1 : 0);
