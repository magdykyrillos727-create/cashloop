import Database from 'better-sqlite3';
import { searchProducts } from './src/assistant.js';
const db = new Database(process.env.DBF || '/tmp/key.db', { readonly: true });
const stmt = (s) => { let a = []; const st = { bind(...x) { a = x; return st; }, async first() { return db.prepare(s).get(...a) ?? null; }, async all() { return { results: db.prepare(s).all(...a) }; }, async run() { return { success: true, meta: { changes: 0 } }; } }; return st; };
const env = { DB: { prepare: stmt }, AI_SEARCH_INDEX: '1' };
for (const q of ['يوتراجايا نقط فم 10 مل','بيزا تونة','بيتزل تونة']) {
  const r = await searchProducts(env, q, 6, {});
  console.log(q, '->', (r||[]).length, (r||[]).slice(0,4).map(x=>x.id).join(','));
}
