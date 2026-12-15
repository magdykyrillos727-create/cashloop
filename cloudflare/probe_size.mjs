import Database from 'better-sqlite3';
import { searchProducts } from './src/assistant.js';
const db = new Database('/tmp/cl/real.db', { readonly: true });
const stmt = (sql) => { let a = []; const st = { bind(...x) { a = x; return st; },
  async first() { return db.prepare(sql).get(...a) ?? null; },
  async all() { return { results: db.prepare(sql).all(...a) }; },
  async run() { return { success: true, meta: { changes: 0 } }; } }; return st; };
const env = { DB: { prepare: stmt } };
for (const q of ['قطرة هاي فريش', 'قطرة هاي فريش 10 مل', 'هاي فريش 10 مل', 'قطرة هاي فريش 10مل', 'فولتارين']) {
  try { const rows = await searchProducts(env, q, 6, {});
    console.log(q, '->', (rows||[]).length, (rows||[]).slice(0,2).map(r=>r.product_id+':'+r.name).join(' | '));
  } catch (e) { console.log(q, 'ERR', e.message); }
}
const r = await searchProducts(env, 'قطرة هاي فريش 10 مل', 6, {});
console.log('keys', Object.keys(r[0]||{}).slice(0,12).join(','));
console.log('ids', r.map(x=>x.id ?? x.pid ?? x.PID ?? x.productId).join(','), '| 4006?', r.some(x=>JSON.stringify(x).includes('4006')));
