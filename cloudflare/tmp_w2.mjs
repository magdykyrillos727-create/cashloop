import Database from 'better-sqlite3';
import { searchProducts } from './src/assistant.js';

const db = new Database('/tmp/real-cat.db', { readonly: true });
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
for (const flag of ['0', '1']) {
  const env = { DB: { prepare: stmt }, AI_SEARCH_INDEX: flag, SITE_ORIGIN: 'http://127.0.0.1:8765' };
  for (const q of ['7.5 مجم', 'ادويستادين', 'ادويستادين 7.5']) {
    const rs = (await searchProducts(env, q, 6)) || [];
    console.log(`index=${flag} ${q} -> ${rs.length}`, JSON.stringify(rs.slice(0, 2).map((r) => r.name_ar.slice(0, 40))));
  }
}
