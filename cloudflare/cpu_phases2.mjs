import Database from 'better-sqlite3';
import zlib from 'node:zlib';
const db = new Database('/tmp/cashloop-packed.db');
const cpu = () => { const u = process.cpuUsage(); return (u.user + u.system) / 1000; };
let t = cpu(); const lap = () => { const d = cpu() - t; t = cpu(); return +d.toFixed(1); };
const rows = db.prepare('SELECT part, kind, payload FROM product_skel_pack ORDER BY part').all();
const sql = lap();
const keyRows = rows.filter((r) => (r.kind || 'skel') === 'skel');
const nameRows = rows.filter((r) => r.kind === 'names');
const keyB64 = keyRows.map((r) => r.payload).join('');
const nameB64 = nameRows.map((r) => r.payload).join('');
const atobMs = lap();
const text = zlib.gunzipSync(Buffer.from(keyB64, 'base64')).toString('utf8');
const namesText = zlib.gunzipSync(Buffer.from(nameB64, 'base64')).toString('utf8');
const gunzip = lap();
const lines = text.split('\n');
const splitK = lap();
const map = new Map();
for (const line of lines) {
  const i = line.indexOf('\t');
  if (i > 0) { const k = line.slice(0, i); const id = Number(line.slice(i + 1)); const a = map.get(k); if (a) { if (!a.includes(id)) a.push(id); } else map.set(k, [id]); }
}
const keyMap = lap();
const out = [];
for (const line of namesText.split('\n')) {
  if (!line) continue;
  const p = line.split('\t');
  if (p.length < 3) continue;
  const brand = p[1] || '', brandEn = p[2] || '', key = brand || brandEn;
  out.push([Number(p[0]), brand, brandEn, p[3] || '', key[0] || '', key[key.length - 1] || '', Number(p[4]) || 0]);
}
const namesParse = lap();
const tok = new Map(), byFirst = new Map(), byLast = new Map();
for (const n of out) {
  const seen = new Set(String(n[3] || '').split(' ').filter((x) => x.length >= 2));
  for (const x of seen) { const a = tok.get(x); if (a) a.push(n[0]); else tok.set(x, [n[0]]); }
}
for (const k of tok.keys()) { const a = byFirst.get(k[0]); if (a) a.push(k); else byFirst.set(k[0], [k]); const b = byLast.get(k[k.length - 1]); if (b) b.push(k); else byLast.set(k[k.length - 1], [k]); }
const tokBuild = lap();
console.log(JSON.stringify({ sql, atob: atobMs, gunzip, splitKeys: splitK, keyMap, namesParse, tokBuild,
  jsTotal: +(atobMs + gunzip + splitK + keyMap + namesParse + tokBuild).toFixed(1),
  keyLines: lines.length, keys: map.size, names: out.length, toks: tok.size,
  keyTextMB: +(text.length / 1048576).toFixed(1), namesTextMB: +(namesText.length / 1048576).toFixed(1) }, null, 1));
