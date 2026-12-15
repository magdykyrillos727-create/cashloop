import Database from 'better-sqlite3';
import { readFileSync } from 'node:fs';
const mod = await import('./src/index.js');
const { skelOf, fuzzyNameHitsCand, fuzzyNameHits } = mod;
const db = new Database('/tmp/cashloop-first-try.db');
const cases = JSON.parse(readFileSync('/tmp/first-try-cases.json', 'utf8'));
const q = db.prepare('SELECT rowid AS id, names FROM products_skel_tri WHERE products_skel_tri MATCH ? ORDER BY rank LIMIT ?');
function cands(ask, cap = 400) {
  const toks = String(ask).toLowerCase().split(/[^\u0621-\u064A0-9a-z]+/u).map(skelOf).filter((t) => t.length >= 3);
  if (!toks.length) return { toks, list: [] };
  const match = toks.map((t) => `"${t}"`).join(' OR ');
  let rows = [];
  try { rows = q.all(match, cap); } catch (e) {}
  return { toks, list: rows.map((row) => {
    const all = String(row.names || ''); const cut = all.indexOf('\t');
    const ar = cut >= 0 ? all.slice(0, cut) : all, en = cut >= 0 ? all.slice(cut + 1) : '';
    const brand = skelOf(String(ar).trim().split(/\s+/u)[0] || '');
    const brandEn = skelOf(String(en).trim().split(/\s+/u)[0] || '');
    const key = brand || brandEn;
    const words = `${ar} ${en}`.toLowerCase().split(/[^\u0621-\u064A0-9a-z]+/u).map(skelOf).filter(Boolean).join(' ');
    return [Number(row.id), brand, brandEn, words, key[0] || '', key[key.length - 1] || '', 0];
  }) };
}
const misses = cases.filter((c) => !c.hit && !c.fault).slice(0, 8);
let inCand = 0, inScore = 0, total = 0;
for (const c of cases) {
  const { list } = cands(c.q);
  total++;
  if (list.some((n) => n[0] === Number(c.target))) inCand++;
  if (fuzzyNameHitsCand(c.q, 6, list).includes(Number(c.target))) inScore++;
}
for (const c of misses) {
  const { toks, list } = cands(c.q);
  const scored = fuzzyNameHitsCand(c.q, 6, list);
  console.log(`${c.q} | target ${c.target} ${c.name} | toks ${JSON.stringify(toks)} | cand ${list.length} | inCand ${list.some((n) => n[0] === Number(c.target))} | scored ${JSON.stringify(scored)} | inScore ${scored.includes(Number(c.target))}`);
}
console.log(JSON.stringify({ total, inCand: +(100*inCand/total).toFixed(1), inScore: +(100*inScore/total).toFixed(1) }, null, 1));
