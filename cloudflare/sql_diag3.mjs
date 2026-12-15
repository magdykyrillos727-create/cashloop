import Database from 'better-sqlite3';
import { readFileSync } from 'node:fs';
const mod = await import('./src/index.js');
const { skelOf, fuzzyNameHitsCand } = mod;
const db = new Database('/tmp/cashloop-first-try.db');
const cases = JSON.parse(readFileSync('/tmp/first-try-cases.json', 'utf8'));
const perTok = db.prepare('SELECT rowid AS id, names FROM products_skel_tri WHERE products_skel_tri MATCH ? ORDER BY rank LIMIT ?');
function rowToTuple(row) {
  const all = String(row.names || ''); const cut = all.indexOf('\t');
  const ar = cut >= 0 ? all.slice(0, cut) : all, en = cut >= 0 ? all.slice(cut + 1) : '';
  const brand = skelOf(String(ar).trim().split(/\s+/u)[0] || '');
  const brandEn = skelOf(String(en).trim().split(/\s+/u)[0] || '');
  const key = brand || brandEn;
  const words = `${ar} ${en}`.toLowerCase().split(/[^\u0621-\u064A0-9a-z]+/u).map(skelOf).filter(Boolean).join(' ');
  return [Number(row.id), brand, brandEn, words, key[0] || '', key[key.length - 1] || '', 0];
}
function candsPerTok(ask, cap) {
  const toks = String(ask).toLowerCase().split(/[^\u0621-\u064A0-9a-z]+/u).map(skelOf).filter((t) => t.length >= 3);
  const seen = new Map();
  for (const t of toks) {
    let rows = [];
    try { rows = perTok.all(`"${t}"`, cap); } catch (e) { rows = []; }
    for (const r of rows) if (!seen.has(r.id)) seen.set(r.id, rowToTuple(r));
  }
  return { toks, list: [...seen.values()] };
}
for (const cap of [80, 150, 250]) {
  let inCand = 0, inScore = 0, total = 0, size = 0;
  for (const c of cases) {
    const { list } = candsPerTok(c.q, cap);
    total++; size += list.length;
    if (list.some((n) => n[0] === Number(c.target))) inCand++;
    if (fuzzyNameHitsCand(c.q, 6, list).includes(Number(c.target))) inScore++;
  }
  console.log(JSON.stringify({ capPerToken: cap, avgCandidates: +(size/total).toFixed(0), inCand: +(100*inCand/total).toFixed(1), inScore: +(100*inScore/total).toFixed(1) }));
}
