// (د) with one small table: an FTS5 trigram over the skeleton name of every product (18k rows, one write each).
// Does the target row come back in the top N for the damaged asks?
import Database from 'better-sqlite3';
import { readFileSync } from 'node:fs';
const mod = await import('./src/index.js');
const { skelOf } = mod;
const db = new Database('/tmp/cashloop-packed.db');
const has = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='products_skel_tri'").get();
if (!has) {
  db.exec("CREATE VIRTUAL TABLE products_skel_tri USING fts5(skel_text, tokenize='trigram');");
  const ins = db.prepare('INSERT INTO products_skel_tri(rowid, skel_text) VALUES (?,?)');
  const words = (n) => String(n || '').toLowerCase().split(/[^\u0621-\u064A0-9a-z]+/u).map(skelOf).filter(Boolean);
  db.exec('BEGIN');
  for (const r of db.prepare('SELECT id, name_ar, name_en FROM products').all()) {
    ins.run(r.id, [...new Set([...words(r.name_ar), ...words(r.name_en)])].join(' '));
  }
  db.exec('COMMIT');
}
const cases = JSON.parse(readFileSync('/tmp/first-try-cases.json', 'utf8'));
const q = db.prepare('SELECT rowid FROM products_skel_tri WHERE products_skel_tri MATCH ? ORDER BY rank LIMIT ?');
const hit = { 20: 0, 50: 0, 200: 0 }, bySector = {}, rows = [];
for (const c of cases) {
  const toks = String(c.q).toLowerCase().split(/[^\u0621-\u064A0-9a-z]+/u).map(skelOf).filter((t) => t.length >= 3);
  if (!toks.length) continue;
  // every word he said, as one AND query: FTS5 trigram wants quoted phrases
  const match = toks.map((t) => '"' + t + '"').join(' OR ');
  let res = [];
  try { res = q.all(match, 200).map((r) => r.rowid); } catch (e) { res = []; }
  rows.push(res.length);
  const idx = res.indexOf(Number(c.target));
  for (const n of [20, 50, 200]) if (idx >= 0 && idx < n) hit[n]++;
  const s = c.sector || '?';
  bySector[s] = bySector[s] || { n: 0, h: 0 };
  bySector[s].n++; if (idx >= 0 && idx < 50) bySector[s].h++;
}
const n = cases.length;
const pct = (a, b) => +(100 * a / b).toFixed(1);
console.log(JSON.stringify({ cases: n, top20: pct(hit[20], n), top50: pct(hit[50], n), top200: pct(hit[200], n),
  bySector: Object.fromEntries(Object.entries(bySector).map(([k, v]) => [k, pct(v.h, v.n)])),
  rowsReturnedMean: +(rows.reduce((a, b) => a + b, 0) / rows.length).toFixed(0),
  rowsReturnedP95: rows.slice().sort((a, b) => a - b)[Math.floor(rows.length * 0.95)] }, null, 1));
