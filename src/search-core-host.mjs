// The storefront's engine, hosted on the server: the same core file the browser bundle imports, with the index
// read from disk instead of the network. Nothing is reimplemented here - the core does the searching, this file
// only hands it the data and a row loader.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import createSearchCore from './search-core-full.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DATA = process.env.SEARCH_DATA_DIR || path.join(HERE, '..', 'public', 'data');

const cache = new Map();
function readJson(rel) {
  const hit = cache.get(rel);
  if (hit) return hit;
  let value = null;
  try { value = JSON.parse(fs.readFileSync(path.join(DATA, rel), 'utf8')); } catch (e) { value = null; }
  cache.set(rel, value);
  return value;
}

const manifest = readJson('manifest.json');
const NB = (manifest && manifest.buckets) || 24;

function loadProds(ids) {
  const buckets = [...new Set((ids || []).map(i => Number(i) % NB))];
  const out = {};
  for (const b of buckets) {
    const rows = readJson(`p/${b}.json`) || readJson(`p2/${b}.json`);
    if (rows) Object.assign(out, rows);
  }
  return out;
}

const fetchJson = async (url) => {
  const rel = String(url).replace(/^\/data\//, '');
  return readJson(rel);
};

const core = createSearchCore({ loadProds, fetchJson, data: { manifest } });

// The seven side files (intent, head_cat, synonyms, purpose, brands, head, exact) are read with promises inside
// the core, so the first question waits one turn for them; after that they are plain variables.
const ready = new Promise(r => setTimeout(r, 60));

export async function search(q) {
  await ready;
  const res = await core.search(q);
  return res || { products: [] };
}
export default { search };
