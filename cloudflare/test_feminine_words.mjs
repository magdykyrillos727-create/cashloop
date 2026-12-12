// The feminine ending: «بخاخة» is «بخاخ» with one letter more, and the shelf writes the masculine.
//
// The owner's design, 2026-12-12: variants() stays as it is - the letter is cut in a second step, only after the
// ordinary search has come back with nothing, and only onto a word the index holds as a whole word. Pharmacy is
// closed to it, a dose closes it, and what comes back is a question, never a line in the cart.
//
//   node cloudflare/test_feminine_words.mjs
import { readdirSync, readFileSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
import { searchProducts } from './src/assistant.js';

const here = dirname(fileURLToPath(import.meta.url));
const FILE = '/tmp/cashloop-feminine.db';
rmSync(FILE, { force: true });
const db = new Database(FILE);
for (const f of readdirSync(join(here, 'migrations')).filter((x) => x.endsWith('.sql')).sort()) {
  db.exec(readFileSync(join(here, 'migrations', f), 'utf8'));
}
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
const env = { DB: { prepare: stmt } };

let pass = 0, fail = 0;
const ok = (cond, msg) => { if (cond) { pass++; console.log('ok   ' + msg); } else { fail++; console.log('FAIL ' + msg); } };
const names = (rs) => (rs || []).map((r) => r.name_ar);
const add = (id, mid, name, cat, price) => db.prepare('INSERT INTO products(id,merchant_id,sku,name_ar,category,price_cents,in_stock,hidden) VALUES(?,?,?,?,?,?,1,0)').run(id, mid, 'S' + id, name, cat, price);

db.prepare("INSERT INTO merchants(id,name,sector,sector_ar,cashback_bp,show_cashback,emoji) VALUES(3,'صيدلية الشفاء','pharmacy','صيدلية',200,1,'💊')").run();
db.prepare("INSERT INTO merchants(id,name,sector,sector_ar,cashback_bp,show_cashback,emoji) VALUES(1,'هايبر بني مزار','hyper','هايبر',300,1,'🛒')").run();

// A shelf that writes «بخاخ» and never «بخاخة», and a shelf that writes both «شوكة» and «شوك».
add(15544, 1, 'بخاخ أنفي 50 مكجم 16 جم', 'أدوية', 7600);
add(16811, 1, 'بخاخ للانف للحساسية سبراي', 'أدوية', 7600);
add(7001, 1, 'شوكة بلاستيك للطعام', 'أدوات', 1500);
add(7002, 1, 'مستخلص شوك الحليب 1000 مجم 240 كبسولة', 'مكملات', 12000);
add(7003, 1, 'أرز أبيض مصري 1 كيلو', 'بقالة', 4000);

// 1. the case he hit: a shelf with «بخاخ» and no «بخاخة» answers with a row marked _approx, not with nothing.
{
  const rs = await searchProducts(env, 'بخاخة', 6);
  const n = names(rs);
  ok(n.length > 0 && n.some((x) => x.includes('بخاخ')), `«بخاخة» on a shelf that writes «بخاخ» answers a spray (${n.slice(0, 2).join(' / ') || 'nothing'})`);
  ok((rs || []).every((r) => r._approx && r._approx.norm === 'بخاخه' && r._approx.to === 'بخاخ'), `every row says it is approximate and why (${JSON.stringify((rs[0] || {})._approx || null)})`);
  ok((rs || []).every((r) => r._approx && r._approx.from === 'بخاخة'), `and it repeats the word as he said it (${(rs[0] || {})._approx ? rs[0]._approx.from : '-'})`);
}

// 2. the shelf really has «شوكة»: the ordinary search answers it, and the cut never runs.
{
  const rs = await searchProducts(env, 'شوكة', 6);
  const n = names(rs);
  ok(n.length === 1 && n[0] === 'شوكة بلاستيك للطعام', `«شوكة» answers «شوكة بلاستيك» only (${n.join(' / ') || 'nothing'})`);
  ok((rs || []).every((r) => !r._approx), `and no row is marked approximate (${(rs || []).filter((r) => r._approx).length} marked)`);
}

// 3. a cut that is not a word of the shelf is not a word: «حلقة» has nothing to land on.
{
  const rs = await searchProducts(env, 'حلقة', 6);
  ok((rs || []).length === 0, `«حلقة» answers nothing when «حلق» is on no shelf (${names(rs).join(' / ') || 'nothing'})`);
}

// 4. pharmacy is closed to the step: a symptom ask gets the exact name or «مش لاقي», never a cut word.
{
  const rs = await searchProducts(env, 'بخاخة للكحة', 6);
  ok((rs || []).length === 0, `a medicine ask never uses the cut («بخاخة للكحة» -> ${names(rs).join(' / ') || 'nothing'})`);
  const dose = await searchProducts(env, 'بخاخة 50 مجم', 6);
  ok((dose || []).length === 0, `and neither does an ask that names a dose («بخاخة 50 مجم» -> ${names(dose).join(' / ') || 'nothing'})`);
}

// 5. the older win is untouched: «رز» still reaches «أرز» through the ordinary path.
{
  const rs = await searchProducts(env, 'رز', 6);
  ok(names(rs).some((x) => x.includes('أرز')), `«رز» still reaches «أرز» (${names(rs).slice(0, 2).join(' / ')})`);
  ok((rs || []).every((r) => !r._approx), `and that is not an approximate answer (${(rs || []).filter((r) => r._approx).length} marked)`);
}

console.log(`\n${pass}/${pass + fail} checks passed`);
process.exit(fail ? 1 : 0);
