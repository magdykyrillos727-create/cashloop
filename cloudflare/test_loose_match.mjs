// Letters do not have to match exactly, in every sector, but a product never becomes another product.
// The owner's rule, 2026-12-11: «طبق القاعدة على الكتالوج كله في كل الأقسام».
//
//   * the words people actually say reach the row: فيليكس → فليكس, ميرندا → ميريندا, شيبسى → شيبسي;
//   * a near spelling still cannot reach a different drug: فيزرت must never answer سيلوميباتال;
//   * ranking is by how much of the name matched, not by whichever row SQLite returned first.
//
//   node cloudflare/test_loose_match.mjs
import { readdirSync, readFileSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
import { searchProducts, looseNorm } from './src/assistant.js';

const here = dirname(fileURLToPath(import.meta.url));
const FILE = '/tmp/cashloop-loose-match.db';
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

db.prepare("INSERT INTO merchants(id,name,sector,sector_ar,cashback_bp,show_cashback,emoji) VALUES(3,'صيدلية الشفاء','pharmacy','صيدلية',200,1,'💊')").run();
db.prepare("INSERT INTO merchants(id,name,sector,sector_ar,cashback_bp,show_cashback,emoji) VALUES(1,'هايبر بني مزار','hyper','هايبر',300,1,'🛒')").run();
const rows = [
  [15544, 3, 'فليكس بخاخ أنفي 50 مكجم', 'أدوية', 7600],
  [15390, 3, 'سيلوميباتال 100 مجم', 'أدوية', 12000],
  [15391, 3, 'فيزرت 50 مجم', 'أدوية', 9000],
  [9001, 1, 'ميريندا برتقال 330 مل', 'مشروبات', 1500],
  [9002, 1, 'شيبسي بالملح', 'وجبات خفيفة', 1000],
  [9003, 1, 'مياه معدنية نستله ١.٥ لتر', 'مشروبات', 700],
];
for (const [id, mid, name, cat, price] of rows) {
  db.prepare('INSERT INTO products(id,merchant_id,sku,name_ar,category,price_cents,in_stock,hidden) VALUES(?,?,?,?,?,?,1,0)')
    .run(id, mid, 'S' + id, name, cat, price);
}

const names = async (q) => (await searchProducts(env, q, 6)).map((r) => r.name_ar);

// the letters that move
ok(looseNorm('فيليكس') === looseNorm('فليكس'), 'loose form of فيليكس equals loose form of فليكس');
ok(looseNorm('ميرندا') === looseNorm('ميريندا'), 'loose form of ميرندا equals ميريندا');
ok(looseNorm('شيبسى') === looseNorm('شيبسي'), 'loose form of شيبسى equals شيبسي');

const fx = await names('فيليكس');
ok(fx.some((n) => n.includes('فليكس')), '«فيليكس» reaches the فليكس row: ' + JSON.stringify(fx.slice(0, 2)));
const mr = await names('ميرندا');
ok(mr.some((n) => n.includes('ميريندا')), '«ميرندا» reaches ميريندا: ' + JSON.stringify(mr.slice(0, 2)));
const ch = await names('شيبسى');
ok(ch.some((n) => n.includes('شيبسي')), '«شيبسى» reaches شيبسي: ' + JSON.stringify(ch.slice(0, 2)));

// the hard limit: letters, never products
const fz = await names('فيزرت 100 مجم');
ok(!fz.some((n) => n.includes('سيلوميباتال')), '«فيزرت 100 مجم» does not answer سيلوميباتال: ' + JSON.stringify(fz));
ok(fz.length === 0 || fz.every((n) => n.includes('فيزرت')), 'and every row it does answer carries فيزرت');

// an exact match still wins over a loose one
const exact = await names('شيبسي بالملح');
ok(exact[0] === 'شيبسي بالملح', 'the exact spelling is ranked first: ' + JSON.stringify(exact[0]));

console.log(`\n${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);
