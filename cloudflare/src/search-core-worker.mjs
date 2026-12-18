// The storefront's search engine, running in the Worker.
//
// The assistant and the page must answer a question the same way. They did not: the assistant had an engine of its
// own, and «حاجة تنيمني» came back as shoes while the page answered with a sedative. This hands the assistant the
// page's own engine - src/search-core-<bundle sha>.mjs, generated from site/static-api.js by
// scripts/make_search_core.py, with the ranking untouched.
//
// The engine is created once per isolate by `init(loader)`, which reads every file through the loader below: the
// same /data files the page reads, fetched from the site and kept for the life of the isolate. The cache is keyed
// by the manifest's fingerprint - a new build changes it, and the old build's files are dropped rather than served
// against new data. Nothing is installed in a global and nothing depends on when a module was imported.
import { init } from './search-core-e01cec31.mjs';

const CACHE = { origin: '', fp: '', files: new Map() };
let CORE = null;      // the promise of the engine, so many requests wait on one creation
let CORE_FP = '';

async function read(path) {
  const rel = String(path).replace(/^\/data\//, '').split('?')[0];
  if (CACHE.files.has(rel)) return CACHE.files.get(rel);
  if (!CACHE.origin) return null;
  const res = await fetch(CACHE.origin + '/data/' + rel);
  if (!res || !res.ok) return null;
  let v = null;
  try {
    v = await res.json();
  } catch (e) {
    v = null;
  }
  CACHE.files.set(rel, v);
  return v;
}

export async function getCore(env) {
  const origin = String((env && env.SITE_ORIGIN) || 'https://cashloop.pages.dev').replace(/\/$/, '');
  if (CACHE.origin !== origin) {
    CACHE.origin = origin;
    CACHE.files.clear();
    CORE = null;
    CORE_FP = '';
  }
  const manifest = await read('/data/manifest.json');
  const fp = String((manifest && (manifest.generated || manifest.build || manifest.version)) || '');
  if (!manifest || !fp) return null;
  if (CORE && CORE_FP === fp) return CORE;
  if (CORE_FP && CORE_FP !== fp) CACHE.files.clear();
  CORE_FP = fp;
  const loader = async (path) => read(path);
  loader.loadProds = (ids) => {
    const nb = Number((manifest && manifest.buckets) || 24);
    const out = {};
    for (const b of new Set((ids || []).map((i) => Number(i) % nb))) {
      const rows = CACHE.files.get('p/' + b + '.json') || null;
      if (rows) Object.assign(out, rows);
    }
    return out;
  };
  CORE = init(loader);
  return CORE;
}

export function cacheState() {
  return { origin: CACHE.origin, fp: CORE_FP, files: CACHE.files.size, warm: !!CORE };
}
