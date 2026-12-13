import Database from 'better-sqlite3';
import { searchProducts } from './src/assistant.js';

const db = new Database('/tmp/cashloop-catalog-numbers.db', {});
const stmt = (sql) => {
  let a = [];
  const st = {
    bind(...x) { a = x; return st; },
    async first() { return db.prepare(sql).get(...a) ?? null; },
    async all() { return { results: db.prepare(sql).all(...a) }; },
    async run() { return { success: true, meta: {} }; },
  };
  return st;
};
const env = { DB: { prepare: stmt } };
// the same expression the code builds
const DIGIT_REPLACE = [['٠','0'],['١','1'],['٢','2'],['٣','3'],['٤','4'],['٥','5'],['٦','6'],['٧','7'],['٨','8'],['٩','9']].map(([a,b]) => `REPLACE(%s,'${a}','${b}')`);
const NAMEX = DIGIT_REPLACE.reduce((e, r) => r.replace('%s', e), "REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(p.name_ar,'أ','ا'),'إ','ا'),'آ','ا'),'ة','ه'),'ى','ي'),'ٱ','ا')");
const r = db.prepare(`SELECT p.id, p.name_ar FROM products p WHERE ${NAMEX} LIKE '%30%'`).all();
console.log('NAMEX LIKE %30%:', r.length, JSON.stringify(r.map((x) => x.name_ar)));
for (const q of ['كريم', '30']) {
  const rs = (await searchProducts(env, q, 6)) || [];
  console.log(q, '->', rs.length, JSON.stringify(rs.map((x) => x.name_ar)));
}
