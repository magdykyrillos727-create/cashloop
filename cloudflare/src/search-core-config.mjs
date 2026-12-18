// The engine's data loader, installed before the engine is imported.
//
// The engine reads `/data/...` when its module is evaluated - it starts the manifest fetch at the top level - so
// the loader has to exist by then. An import in the adapter cannot do that: ES modules evaluate their imports
// before their own statements, so anything the adapter sets up runs after the engine has already asked for its
// first file. That is why this file exists separately, and why the adapter imports it first.
//
// Nothing here knows the site's address at import time. Both loaders read the cache, and the cache learns the
// address and the build from the first request that arrives.
// The site's own address, known before the first request: the engine starts its manifest fetch while this module
// is being evaluated, and a loader that does not know where to look yet answers null - which the engine takes as
// "no manifest" and never asks again.
const CACHE = { origin: 'https://cashloop.pages.dev', fp: '', files: new Map(), core: null, coreFp: '' };

async function get(url) {
  // No cf options: this runs while the module is being imported, before any request exists, and an option that
  // needs a request context throws there - the engine then believes there is no catalogue.
  const res = await fetch(CACHE.origin + url);
  if (!res || !res.ok) return null;
  try {
    return await res.json();
  } catch (e) {
    return null;
  }
}

export async function fetchJson(url) {
  const rel = String(url).replace(/^\/data\//, '').split('?')[0];
  if (CACHE.files.has(rel)) return CACHE.files.get(rel);
  if (!CACHE.origin) return null;
  const v = await get('/data/' + rel);
  CACHE.files.set(rel, v);
  return v;
}

export function loadProds(ids) {
  const manifest = CACHE.files.get('manifest.json') || null;
  const nb = Number((manifest && manifest.buckets) || 24);
  const out = {};
  for (const b of new Set((ids || []).map((i) => Number(i) % nb))) {
    const rows = CACHE.files.get('p/' + b + '.json') || null;
    if (rows) Object.assign(out, rows);
  }
  return out;
}

// Installed now, at import time, so the engine finds a loader when it evaluates.
globalThis.__CORE_CFG = { fetchJson, loadProds, data: {} };

export { CACHE };
