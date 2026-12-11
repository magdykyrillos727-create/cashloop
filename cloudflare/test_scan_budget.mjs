// The whole-catalogue read is metered: a repeated miss is not read again, and an hour has a cap.
// Counts SQLite full-scan plan steps (SCAN products) per search.
//   node test_scan_budget.mjs
import { readdirSync, readFileSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
import { searchProducts, __resetScanState, fullScanAllowed, noteFullScanMiss } from './src/assistant.js';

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
const rows = [[15390, 3, 'سيلوميباتال 100 مجم', 'أدوية', 12000], [15391, 3, 'فيزرت 50 مجم', 'أدوية', 9000], [15544, 3, 'فليكس بخاخ أنفي 50 مكجم', 'أدوية', 7600],
  [9001, 1, 'ميريندا برتقال 330 مل', 'مشروبات', 1500], [9002, 1, 'شيبسي بالملح', 'وجبات خفيفة', 1000], [9004, 1, 'لبن جهينة كامل الدسم', 'ألبان', 3500], [9005, 1, 'رز مصري كيلو', 'بقالة', 4000]];
for (const [id, mid, name, cat, price] of rows) db.prepare('INSERT INTO products(id,merchant_id,sku,name_ar,category,price_cents,in_stock,hidden) VALUES(?,?,?,?,?,?,1,0)').run(id, mid, 'S' + id, name, cat, price);


let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('ok   ' + m); } else { fail++; console.log('FAIL ' + m); } };
const run = async (q, e = env) => { scans = 0; const r = await searchProducts(e, q, 6); return { scans, names: r.map((x) => x.name_ar) }; };

__resetScanState();
const first = await run('حاجة مش موجودة خالص');
ok(first.names.length === 0, 'a sentence that is not on the shelf answers nothing: ' + JSON.stringify(first.names));
const again = await run('حاجة مش موجودة خالص');
ok(again.scans === 0 && again.names.length === 0, `the same miss is not read again (first ${first.scans} scans, repeat ${again.scans})`);

__resetScanState();
const a1 = await run('بنادول 500');
const a2 = await run('بنادول 500');
ok(a1.names.length === 0 && a2.scans === 0, `a medicine that is not there: not found, and the repeat costs 0 scans (first ${a1.scans})`);

// the cache can be switched off
__resetScanState();
const envNoTtl = { ...env, SCAN_MISS_TTL_MS: 0 };
await run('حاجة مش موجودة خالص', envNoTtl);
const rr = await run('حاجة مش موجودة خالص', envNoTtl);
ok(rr.scans > 0, 'with SCAN_MISS_TTL_MS=0 the miss is read again');

// the hourly cap counts whole-catalogue statements
__resetScanState();
const capped = { ...env, FULL_SCAN_CAP_PER_HOUR: 2 };
let spent = 0;
for (const q of ['حاجة مش موجودة خالص', 'بنادول 500', 'كلام فاضي تماما', 'شي غريب جدا']) spent += (await run(q, capped)).scans;
ok(spent <= 2, `with a cap of 2 the four misses read the whole catalogue at most 2 times (read ${spent})`);

// the cap never turns a product that the index finds into "not found"
__resetScanState();
const zero = { ...env, FULL_SCAN_CAP_PER_HOUR: 0 };
const milk = await run('لبن جهينة', zero);
ok(milk.names.some((n) => n.includes('لبن جهينة')), 'with the cap spent, an ask the index answers is still answered: ' + JSON.stringify(milk.names[0]));
const fz = await run('فيزرت 50', zero);
ok(fz.names.some((n) => n.includes('فيزرت')), 'and so is a medicine named exactly: ' + JSON.stringify(fz.names[0]));
const fz100 = await run('الفيزرت 100', zero);
ok(!fz100.names.some((n) => n.includes('سيلوميباتال')), 'a dose never reaches another drug: ' + JSON.stringify(fz100.names));

// the helper the live search uses
__resetScanState();
ok(fullScanAllowed({}, 'k1') === true, 'a first read is allowed');
noteFullScanMiss('k1');
ok(fullScanAllowed({}, 'k1') === false, 'a noted miss is refused');
ok(fullScanAllowed({}, 'k2') === true, 'another key is not affected');

console.log(`\n${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);
