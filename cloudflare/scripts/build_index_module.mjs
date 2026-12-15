// The name index as a module the Worker imports, so it is built at deploy time instead of on a request.
//
//   node scripts/build_index_module.mjs --db /tmp/x.db --out src/skel_data.js
//
// The Worker's startup budget is a full second on the free plan, and the request budget is 10 ms. Building the index
// on a request cost ~1 s of CPU and could never fit; the same work done while the module is imported is startup, not
// a request. Two strings come out, and the Worker builds the same two structures it built before from them.
import Database from 'better-sqlite3';
import { readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const args = process.argv.slice(2);
const flag = (name, fallback = null) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);
const dbPath = flag('--db');
const jsonIn = flag('--from-json');
const outPath = flag('--out', 'src/skel_data.js');
if (!dbPath && !jsonIn) { console.error('usage: build_index_module.mjs --db FILE | --from-json rows.json  [--out FILE]'); process.exit(2); }
const { skel, wordsOf, skeletonRows } = await import('./build_skeleton.mjs');
// The deploy path: the live rows come out of D1 as JSON, and the same folding runs here.
// wrangler d1 execute --json answers [{results:[...], success:true}], and a plain array of rows is accepted too.
const liveRows = jsonIn ? (() => {
  const p = JSON.parse(readFileSync(jsonIn, 'utf8'));
  if (Array.isArray(p) && p.length && p[0] && Array.isArray(p[0].results)) return p[0].results;
  return Array.isArray(p) ? p : (p && p.results) || [];
})() : null;
const db = dbPath ? new Database(dbPath, { readonly: true }) : null;

// One line per key, its product ids after a tab: 198k lines instead of 858k pairs, and the same map comes out.
const byKey = new Map();
if (liveRows) {
  const seen = new Set();
  for (const r of liveRows) {
    for (const name of [r.name_ar, r.name_en]) {
      for (const [k2] of skeletonRows(name)) {
        const tag = k2 + '|' + r.id;
        if (seen.has(tag)) continue;
        seen.add(tag);
        const a = byKey.get(k2);
        if (a) a.push(Number(r.id)); else byKey.set(k2, [Number(r.id)]);
      }
    }
  }
  for (const a of byKey.values()) a.sort((x, y) => x - y);
} else {
  // A pair can sit in the table twice, once per word position; the map holds it once.
  for (const r of db.prepare('SELECT DISTINCT skel, product_id FROM product_skel ORDER BY skel, product_id').all()) {
    const k = String(r.skel || '');
    if (!k) continue;
    const a = byKey.get(k);
    if (a) a.push(r.product_id); else byKey.set(k, [r.product_id]);
  }
}
// Sorted, so the file the deploy builds is the same file a local build writes: the two can be compared.
let keys = '';
for (const k of [...byKey.keys()].sort()) keys += `${k}\t${byKey.get(k).join(',')}\n`;

// One line per product: id, brand skeleton, English brand skeleton, the whole name's skeleton words, the shop.
let names = '';
const nameRows = liveRows
  ? liveRows.filter((r) => r.in_stock === undefined || (Number(r.in_stock) === 1 && !Number(r.hidden))).sort((a, b) => a.id - b.id)
  : db.prepare('SELECT id, name_ar, name_en, merchant_id FROM products WHERE in_stock = 1 AND COALESCE(hidden,0) = 0 ORDER BY id').all();
for (const r of nameRows) {
  const brand = skel(wordsOf(r.name_ar)[0] || '');
  const brandEn = skel(wordsOf(r.name_en)[0] || '');
  const full = wordsOf(r.name_ar).map(skel).join(' ') + ' ' + wordsOf(r.name_en).map(skel).join(' ');
  names += `${r.id}\t${brand}\t${brandEn}\t${full}\t${Number(r.merchant_id) || 0}\n`;
}

// A binary layout of the same index: one base64 string in the module, and the Worker turns it into typed arrays with
// two views and no parsing at all. The keys stay UTF-8 bytes and a lookup compares bytes, so nothing is decoded until
// a row is actually shown.
const packBin = (keyLines, nameLines) => {
  const enc = new TextEncoder();
  const keys = [];
  const idOff = [0];
  const ids = [];
  for (const line of keyLines) {
    const t = line.indexOf('\t');
    keys.push(enc.encode(line.slice(0, t)));
    for (const id of line.slice(t + 1).split(',')) ids.push(Number(id));
    idOff.push(ids.length);
  }
  const keyOff = [0];
  const keyBlob = [];
  for (const k of keys) { keyBlob.push(k); keyOff.push(keyOff[keyOff.length - 1] + k.length); }
  const nameBlob = enc.encode(nameLines);
  const nameOff = [0];
  for (const line of nameLines.split('\n')) if (line) nameOff.push(nameOff[nameOff.length - 1] + enc.encode(line + '\n').length);
  const u32 = (arr) => { const a = new Uint32Array(arr); return new Uint8Array(a.buffer); };
  const parts = [
    enc.encode('CLK1'),
    u32([keyOff.length - 1]),
    new Uint8Array(Uint32Array.from(keyOff).buffer),
    new Uint8Array(Uint32Array.from(idOff).buffer),
    new Uint8Array(Uint32Array.from(ids).buffer),
    ...keyBlob,
    new Uint8Array(Uint32Array.from(nameOff).buffer),
    nameBlob,
  ];
  const total = parts.reduce((n, x) => n + x.length, 0);
  const out = new Uint8Array(total);
  let at = 0;
  for (const part of parts) { out.set(part, at); at += part.length; }
  return Buffer.from(out).toString('base64');
};
if (args.includes('--bin')) {
  const bin = packBin(keys.trim().split('\n'), names);
  const out2 = `// Generated by scripts/build_index_module.mjs at deploy time. Do not edit.
// The same index as one binary blob: no text to parse, only typed-array views.
export const INDEX_B64 = '${bin}';
`;
  writeFileSync(outPath, out2);
  console.log(`${byKey.size} keys, ${names.split('\n').length - 1} names -> ${outPath} (${(out2.length / 1048576).toFixed(2)} MB binary+base64)`);
  process.exit(0);
}
// Both strings gzipped: the module's own source is memory the isolate keeps for its whole life, and 7.5 MB of
// text is ~30 MB of heap once V8 has it as two-byte strings. Gzipped it is 2.9 MB of source, and the expansion
// happens once while the module is imported.
const gz = (t) => gzipSync(Buffer.from(t, 'utf8'), { level: 9 }).toString('base64');
const out = `// Generated by scripts/build_index_module.mjs at deploy time. Do not edit.
// The name index, gzipped, ready to be expanded while the module is imported: startup, not a request.
export const KEYS_GZ = '${gz(keys)}';
export const NAMES_GZ = '${gz(names)}';
`;
writeFileSync(outPath, out);
console.log(`${byKey.size} keys, ${names.split('\n').length - 1} names -> ${outPath} (${(out.length / 1048576).toFixed(2)} MB)`);
