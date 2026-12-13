import Database from 'better-sqlite3';
import { searchProducts } from './src/assistant.js';

const db = new Database('/tmp/cashloop-catalog-numbers.db', { readonly: true });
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
for (const q of ['كريم طبي سعره عند الطلب', 'كريم طبي', '30', '٣٠']) {
  const rs = (await searchProducts(env, q, 6)) || [];
  console.log(q, '->', rs.length, JSON.stringify(rs.map((r) => r.name_ar)));
}
