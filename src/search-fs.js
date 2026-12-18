// The search index on the server's own disk.
//
// The storefront loads /data/*.json over the network. The voice assistant runs on the same machine as the files,
// so it reads them with fs instead: same files, same shapes, no HTTP, no D1 read per question. The cache is the
// one thing that differs - the files change only when a deploy writes them, so a short TTL is enough.
const fs = require('fs');
const path = require('path');

const ROOT = process.env.SEARCH_DATA_DIR || path.join(__dirname, '..', 'public', 'data');
const TTL_MS = Number(process.env.SEARCH_DATA_TTL_MS || 60000);

const cache = new Map();

function readJson(rel) {
  const hit = cache.get(rel);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.value;
  const file = path.join(ROOT, rel);
  let value = null;
  try { value = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { value = null; }
  cache.set(rel, { at: Date.now(), value });
  return value;
}

// The same contract the browser bundle uses: ids in, rows out. A missing bucket is not an error - the id simply
// has no row, exactly as a 404 is treated in the browser.
function loadProds(ids, bucketCount) {
  const n = bucketCount || 24;
  const buckets = [...new Set((ids || []).map(i => Number(i) % n))];
  const out = {};
  for (const b of buckets) {
    const rows = readJson(`p/${b}.json`);
    if (rows) Object.assign(out, rows);
  }
  return out;
}

module.exports = {
  ROOT,
  readJson,
  loadProds,
  manifest: () => readJson('manifest.json'),
  meta: () => readJson('meta.json'),
  headCat: () => readJson('head_cat.json'),
  intent: () => readJson('intent.json'),
  synonyms: () => readJson('synonyms.json'),
  pcat: () => readJson('pcat.json'),
  clear: () => cache.clear(),
};
