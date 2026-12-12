// The street says رز, the shelf says أرز. A customer's word reaches the product on the first look - through the
// index, not by walking every product - and a medicine whose name merely contains those letters does not answer.
// Counts SQLite full-scan plan steps (SCAN products) per search.
//   node test_colloquial_words.mjs
import { readdirSync, readFileSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
import { searchProducts, __resetScanState } from './src/assistant.js';

const here = dirname(fileURLToPath(import.meta.url));
const FILE = '/tmp/cashloop-scan-count.db';
rmSync(FILE, { force: true });
const db = new Database(FILE);
for (const f of readdirSync(join(here, 'migrations')).filter((x) => x.endsWith('.sql')).sort()) db.exec(readFileSync(join(here, 'migrations', f), 'utf8'));
let scans = 0, queries = 0;
const stmt = (sql) => {
  let a = [];
  const count = () => {
    if (!/^\s*SELECT/i.test(sql)) return;
    queries++;
    try { for (const r of db.prepare('EXPLAIN QUERY PLAN ' + sql).all(...a)) if (/\bSCAN (p|products)\b/.test(r.detail)) { scans++; if (process.env.WHERE) console.log('   scan at', (new Error().stack.split('\n').find((l) => /assistant\.js/.test(l) && !/count|first|all/.test(l)) || '').trim().slice(-60)); } } catch (e) {}
  };
  const st = {
    bind(...x) { a = x; return st; },
    async first() { count(); return db.prepare(sql).get(...a) ?? null; },
    async all() { count(); return { results: db.prepare(sql).all(...a) }; },
    async run() { return { success: true, meta: db.prepare(sql).run(...a) }; },
  };
  return st;
};
const env = { DB: { prepare: stmt } };
db.prepare("INSERT INTO merchants(id,name,sector,sector_ar,cashback_bp,show_cashback,emoji) VALUES(3,'صيدلية الشفاء','pharmacy','صيدلية',200,1,'💊')").run();
db.prepare("INSERT INTO merchants(id,name,sector,sector_ar,cashback_bp,show_cashback,emoji) VALUES(1,'هايبر بني مزار','hyper','هايبر',300,1,'🛒')").run();
const rows = [[101, 1, 'أرز أبيض مصري 1 كيلو', 'بقالة', 4000], [102, 1, 'أرز على الوليد 1 كغ', 'بقالة', 4200], [103, 1, 'لبن جهينة كامل الدسم', 'ألبان', 3500],
  [201, 3, 'دورزولاميد 2% قطرة 5 مل', 'أدوية', 9000], [202, 3, 'كونفارزيوتام 10مجم شراب', 'أدوية', 7000]];
for (const [id, mid, name, cat, price] of rows) db.prepare('INSERT INTO products(id,merchant_id,sku,name_ar,category,price_cents,in_stock,hidden) VALUES(?,?,?,?,?,?,1,0)').run(id, mid, 'S' + id, name, cat, price);



let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('ok   ' + m); } else { fail++; console.log('FAIL ' + m); } };
__resetScanState();
for (const q of ['رز', 'الرز', 'عايز رز', 'كيلو رز', 'ارز', 'أرز']) {
  scans = 0;
  const r = (await searchProducts(env, q, 6)).map((x) => x.name_ar);
  ok(r.length > 0 && r.every((n) => n.includes('أرز')), `«${q}» answers rice and only rice, ${scans} full scans: ` + JSON.stringify(r.slice(0, 2)));
  ok(scans === 0, `«${q}» does not read the whole catalogue`);
}
console.log(`\n${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);
