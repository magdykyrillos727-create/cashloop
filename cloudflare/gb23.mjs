import Database from 'better-sqlite3';
import { searchProducts } from './src/assistant.js';
const db = new Database('/tmp/cl/real.db', { readonly: true });
const stmt = (s) => { let a=[]; const st={ bind(...x){a=x;return st;}, async first(){return db.prepare(s).get(...a)??null;}, async all(){return{results:db.prepare(s).all(...a)};}, async run(){return{success:true,meta:db.prepare(s).run(...a)};} }; return st; };
const env = { DB:{prepare:stmt}, LIVE_TEST:'1', AI_SEARCH_INDEX:'1' };
for (const q of ['قطرة هاي فريش','هاي فريش','قطرة هاي فريش 10 مل','فولتارين','فولتارين جل','ايسكريم فولتارين']) {
  const rows = await searchProducts(env, q, 6, {});
  console.log(q.padEnd(22), '->', rows.length, rows.slice(0,3).map(r=>r.id+':'+String(r.name_ar).slice(0,22)).join(' | '));
}
