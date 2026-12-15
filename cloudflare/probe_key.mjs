import Database from 'better-sqlite3';
import { searchProducts } from './src/assistant.js';
const db = new Database('/tmp/key.db', { readonly: true });
const stmt = (sql) => { let a = []; const st = { bind(...x) { a = x; return st; },
  async first() { return db.prepare(sql).get(...a) ?? null; },
  async all() { return { results: db.prepare(sql).all(...a) }; },
  async run() { return { success: true, meta: { changes: 0 } }; } }; return st; };
const env = { DB: { prepare: stmt }, AI_SEARCH_INDEX: '1' };
for (const q of ['قطرة هاي فريش','قطرة هاي فريش 10 مل','قطرة هاي فريش 10مل','هاي فريش 10 مل','PANADOL JOINT 24 TAB','PANADOL JOINT 24','فولتارين','شيبسي عبوة 12 كيس']) {
  const r = await searchProducts(env, q, 6, {});
  console.log(q, '->', (r||[]).length, (r||[]).slice(0,2).map(x=>x.id).join(','));
}
