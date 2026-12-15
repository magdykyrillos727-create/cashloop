import Database from 'better-sqlite3';
import { readFileSync } from 'node:fs';
const mod = await import('./src/index.js');
const { skelOf, fuzzyNameHits } = mod;
const db = new Database('/tmp/cashloop-first-try.db');
const cases = JSON.parse(readFileSync('/tmp/first-try-cases.json', 'utf8')).slice(0, 400);
const q = db.prepare('SELECT rowid AS id, names FROM products_skel_tri WHERE products_skel_tri MATCH ? ORDER BY rank LIMIT ?');
function cands(ask, cap) {
  const toks = String(ask).toLowerCase().split(/[^\u0621-\u064A0-9a-z]+/u).map(skelOf).filter((t) => t.length >= 3);
  if (!toks.length) return [];
  const match = toks.map((t) => `"${t}"`).join(' OR ');
  let rows = [];
  try { rows = q.all(match, cap); } catch (e) { return []; }
  return rows.map((row) => {
    const all = String(row.names || '');
    const cut = all.indexOf('\t');
    const ar = cut >= 0 ? all.slice(0, cut) : all, en = cut >= 0 ? all.slice(cut + 1) : '';
    const brand = skelOf(String(ar).trim().split(/\s+/u)[0] || '');
    const brandEn = skelOf(String(en).trim().split(/\s+/u)[0] || '');
    const key = brand || brandEn;
    const words = `${ar} ${en}`.toLowerCase().split(/[^\u0621-\u064A0-9a-z]+/u).map(skelOf).filter(Boolean).join(' ');
    return [Number(row.id), brand, brandEn, words, key[0] || '', key[key.length - 1] || '', 0];
  });
}
let in400 = 0, in1000 = 0, scored400 = 0, n = 0, empty = 0;
for (const c of cases) {
  n++;
  const c4 = cands(c.q, 400);
  const c10 = cands(c.q, 1000);
  if (!c4.length) empty++;
  if (c4.some((x) => x[0] === Number(c.target))) in400++;
  if (c10.some((x) => x[0] === Number(c.target))) in1000++;
  const byName = fuzzyNameHits(c.q, 6, 0, c4);
  if (byName.includes(Number(c.target))) scored400++;
}
console.log(JSON.stringify({ n, emptyCandidates: empty, targetIn400: +(100*in400/n).toFixed(1), targetIn1000: +(100*in1000/n).toFixed(1), targetAfterScoring400: +(100*scored400/n).toFixed(1) }, null, 1));
