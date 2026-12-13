// The audit's number cases, measured on the real catalogue in the production shape.
//   node tmp_audit.mjs "5 مجم" "50 مجم" ...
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
const env = { DB: { prepare: stmt }, AI_SEARCH_INDEX: '1', ...(process.env.SITE_ORIGIN ? { SITE_ORIGIN: process.env.SITE_ORIGIN } : {}) };
const nums = (s) => (String(s || '').replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).match(/\d+(?:[.,]\d+)?/g) || []).map(Number);
const asked = process.argv[2] || '5 مجم';
const want = (String(asked).replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).match(/\d+(?:[.,]\d+)?/g) || []).map(Number);
const rs = (await searchProducts(env, asked, 6)) || [];
const bad = rs.filter((r) => want.length && !want.every((n) => nums(r.name_ar).includes(n)));
console.log(JSON.stringify({
  q: asked, rows: rs.length, wrongNumbers: bad.length,
  top: rs.slice(0, 3).map((r) => r.name_ar.slice(0, 44)),
  wrong: bad.slice(0, 3).map((r) => r.name_ar.slice(0, 44)),
}));
