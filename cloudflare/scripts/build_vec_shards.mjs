#!/usr/bin/env node
// Builds IVF-128 int8 vector shards (centroids.bin + c000.bin..c127.bin + manifest.json)
// from @cf/baai/bge-m3 JSON shards (bank/emb/emb-v1.tar.gz) and bank/emb/vec-v1-centroids.bin.
// Zero paid services; Worker reads only centroids.bin + nprobe=2 cluster shards (~1.2 ms CPU).
import fs from 'node:fs';
import path from 'node:path';

const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const EMB_DIR = arg('emb', '/tmp/hybrid/emb');
const CENTROIDS = arg('centroids', 'bank/emb/vec-v1-centroids.bin');
const OUT_DIR = arg('out', 'site/out/data/vec');

fs.mkdirSync(OUT_DIR, { recursive: true });
const cBuf = fs.readFileSync(CENTROIDS);
const DIMS = 1024;
const K = Math.floor(cBuf.length / DIMS);
const C = new Float32Array(K * DIMS);
const CqOut = new Int8Array(K * DIMS);
for (let k = 0; k < K; k++) {
  let sumSq = 0;
  const off = k * DIMS;
  for (let d = 0; d < DIMS; d++) {
    const v = (cBuf[off + d] << 24) >> 24;
    sumSq += v * v;
  }
  const inv = 1 / Math.max(Math.sqrt(sumSq), 1e-9);
  for (let d = 0; d < DIMS; d++) {
    const u = ((cBuf[off + d] << 24) >> 24) * inv;
    C[off + d] = u;
    CqOut[off + d] = Math.max(-127, Math.min(127, Math.round(u * 127)));
  }
}

let resolvedEmbDir = EMB_DIR;
let shardFiles = fs.existsSync(resolvedEmbDir)
  ? fs.readdirSync(resolvedEmbDir).filter((f) => /^shard-\d+\.json$/.test(f)).sort()
  : [];
if (!shardFiles.length && fs.existsSync(resolvedEmbDir)) {
  for (const sub of fs.readdirSync(resolvedEmbDir)) {
    const p = path.join(resolvedEmbDir, sub);
    if (fs.statSync(p).isDirectory()) {
      const inner = fs.readdirSync(p).filter((f) => /^shard-\d+\.json$/.test(f)).sort();
      if (inner.length) { resolvedEmbDir = p; shardFiles = inner; break; }
    }
  }
}
const buckets = Array.from({ length: K }, () => ({ ids: [], vecs: [] }));
let total = 0;

for (const fn of shardFiles) {
  const data = JSON.parse(fs.readFileSync(path.join(resolvedEmbDir, fn), 'utf8'));
  const ids = data.ids || [];
  const vs = data.v || [];
  for (let i = 0; i < ids.length; i++) {
    const raw = Buffer.from(vs[i], 'base64');
    if (raw.length !== DIMS) continue;
    const vec = new Int8Array(raw.buffer, raw.byteOffset, DIMS);
    let bestK = 0, bestDot = -Infinity;
    for (let k = 0; k < K; k++) {
      const cOff = k * DIMS;
      let dot = 0;
      for (let d = 0; d < DIMS; d += 4) {
        dot += vec[d] * C[cOff + d] + vec[d + 1] * C[cOff + d + 1] + vec[d + 2] * C[cOff + d + 2] + vec[d + 3] * C[cOff + d + 3];
      }
      if (dot > bestDot) { bestDot = dot; bestK = k; }
    }
    buckets[bestK].ids.push(Number(ids[i]));
    buckets[bestK].vecs.push(Buffer.from(raw));
    total++;
  }
}

fs.writeFileSync(path.join(OUT_DIR, 'centroids.bin'), Buffer.from(CqOut.buffer));
const filesMeta = [];
let maxBytes = 0;
for (let k = 0; k < K; k++) {
  const n = buckets[k].ids.length;
  const idBuf = Buffer.allocUnsafe(n * 4);
  for (let i = 0; i < n; i++) idBuf.writeInt32LE(buckets[k].ids[i], i * 4);
  const blob = Buffer.concat([idBuf, ...buckets[k].vecs]);
  const fn = `c${String(k).padStart(3, '0')}.bin`;
  fs.writeFileSync(path.join(OUT_DIR, fn), blob);
  if (blob.length > maxBytes) maxBytes = blob.length;
  filesMeta.push({ cluster: k, file: fn, n, bytes: blob.length });
}
const manifest = { v: 'vec-ivf-128', model: '@cf/baai/bge-m3', k: K, dims: DIMS, n: total, files: filesMeta };
fs.writeFileSync(path.join(OUT_DIR, 'manifest.json'), JSON.stringify(manifest, null, 2));
console.log(JSON.stringify({ out: OUT_DIR, k: K, dims: DIMS, vectors: total, maxShardKB: Math.round(maxBytes / 1024) }));
