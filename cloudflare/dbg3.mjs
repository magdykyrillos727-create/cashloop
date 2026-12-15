import Database from 'better-sqlite3';
import { searchProducts, keyOf } from './src/assistant.js';
const db = new Database('/tmp/key.db', { readonly: true });
const stmt = (sql) => { let a = []; const st = { bind(...x) { a = x; return st; },
  async first() { return db.prepare(sql).get(...a) ?? null; },
  async all() { return { results: db.prepare(sql).all(...a) }; },
  async run() { return { success: true, meta: { changes: 0 } }; } }; return st; };
const env = { DB: { prepare: stmt }, AI_SEARCH_INDEX: '1' };
for (const q of ['يوتراجايا نقط فم 10 مل','بيزا تونة','بيتزل تونة']) {
  const r = await searchProducts(env, q, 6, {});
  console.log(q, '| key:', JSON.stringify(keyOf(q)), '->', (r||[]).length, (r||[]).slice(0,3).map(x=>x.id+':'+(x.name_ar||'').slice(0,25)).join(' | '));
}
console.log('match key:', db.prepare('select rowid,name_key from products_name_key where products_name_key match ? limit 3').all(keyOf('يوتراجايا نقط فم 10 مل')));
console.log('rows named:', db.prepare("select id,name_ar from products where name_ar like '%يوتراجايا%' limit 3").all());
