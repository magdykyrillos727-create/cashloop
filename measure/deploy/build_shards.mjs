// Builds the name index as ready-made shards, one file per leading letter(s) of the key, so a request only has to
// JSON.parse the shard it needs - no gunzip, no map building inside the request. Run it at deploy time:
//   node scripts/build_shards.mjs <sqlite-file> <out-dir> [letters]
// The Worker then fetches the shard for the first letter(s) of what he said from static assets.
import Database from 'better-sqlite3';
import { writeFileSync, mkdirSync, statSync, readFileSync, existsSync } from 'node:fs';
const DB = process.argv[2] || '/tmp/cashloop-first-try.db';
const OUT = process.argv[3] || '/tmp/shards';
const CHARS = Number(process.argv[4] || 1);
mkdirSync(OUT, { recursive: true });
const db = new Database(DB, { readonly: true });
const cpu = (fn) => { const c0 = process.cpuUsage(); const out = fn(); const c = process.cpuUsage(c0); return { out, cpuMs: (c.user + c.system) / 1000 }; };
const groups = new Map();
for (const r of db.prepare('SELECT skel, product_id FROM product_skel').iterate()) {
  const k = String(r.skel); const c = k.slice(0, CHARS) || '?';
  if (!groups.has(c)) groups.set(c, new Map());
  const m = groups.get(c); const a = m.get(k); if (a) a.push(r.product_id); else m.set(k, [r.product_id]);
}
let total = 0, biggest = { c: '', bytes: 0 };
for (const [c, m] of groups) {
  const body = JSON.stringify(Object.fromEntries(m));
  writeFileSync(`${OUT}/keys-${encodeURIComponent(c)}.json`, body);
  const bytes = Buffer.byteLength(body); total += bytes;
  if (bytes > biggest.bytes) biggest = { c, bytes };
}
console.log(`keys: ${groups.size} shards · ${(total / 1048576).toFixed(1)} MB · biggest «${biggest.c}» ${(biggest.bytes / 1024).toFixed(0)} KB`);
const byLetter = new Map();
const skel = (x) => String(x || '').normalize('NFKC').toLowerCase().replace(/[\u064B-\u0652\u0670\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/[اوي]/g, '').replace(/[^\u0621-\u064A0-9a-z]/g, '');
for (const r of db.prepare('SELECT id, name_ar, name_en, merchant_id FROM products WHERE in_stock=1 AND COALESCE(hidden,0)=0').iterate()) {
  const brand = skel(String(r.name_ar || '').trim().split(/\s+/u)[0] || '');
  const brandEn = skel(String(r.name_en || '').trim().split(/\s+/u)[0] || '');
  const full = skel(`${r.name_ar || ''} ${r.name_en || ''}`);
  const key = brand || brandEn; if (!key) continue;
  const c = key.slice(0, CHARS);
  if (!byLetter.has(c)) byLetter.set(c, []);
  byLetter.get(c).push([r.id, brand, brandEn, full, Number(r.merchant_id) || 0]);
}
let nTotal = 0, nBig = { c: '', bytes: 0 };
for (const [c, rows] of byLetter) {
  const body = JSON.stringify(rows);
  writeFileSync(`${OUT}/names-${encodeURIComponent(c)}.json`, body);
  const bytes = Buffer.byteLength(body); nTotal += bytes;
  if (bytes > nBig.bytes) nBig = { c, bytes };
}
console.log(`names: ${byLetter.size} shards · ${(nTotal / 1048576).toFixed(1)} MB · biggest «${nBig.c}» ${(nBig.bytes / 1024).toFixed(0)} KB`);
for (const [c, m] of [...groups].sort((a, b) => b[1].size - a[1].size).slice(0, 3)) {
  const text = JSON.stringify(Object.fromEntries(m));
  const p = cpu(() => JSON.parse(text));
  console.log(`worst shard «${c}»: ${(Buffer.byteLength(text) / 1024).toFixed(0)} KB → JSON.parse ${p.cpuMs.toFixed(2)} ms CPU · ${m.size} keys`);
}
