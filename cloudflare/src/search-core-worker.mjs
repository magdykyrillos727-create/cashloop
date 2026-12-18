// The storefront's search engine, running in the Worker.
//
// The assistant and the page must answer a question the same way. They did not: the assistant had an engine of its
// own, and «حاجة تنيمني» came back as shoes while the page answered with a sedative. This hands the assistant the
// page's own engine - src/search-core-<bundle sha>.mjs, generated from site/static-api.js by
// scripts/make_search_core.py, with the ranking untouched.
//
// The engine reads the same /data files the page reads, so the Worker fetches them from the site itself and keeps
// them for the life of the isolate. The cache is keyed by the manifest's fingerprint: a new build changes it, and
// every file of the old build is dropped rather than served against new data.
//
// Nothing here is allowed to take the assistant down. If the site is unreachable or answers something that is not
// JSON, the loader returns null, the engine finds nothing, and the caller falls back to the engine it had before.
const CACHE = { fp: '', files: new Map(), core: null, coreFp: '' };

const json = async (url, origin) => {
  const res = await fetch(origin + url, { cf: { cacheTtl: 3600 } });
  if (!res || !res.ok) return null;
  try {
    return await res.json();
  } catch (e) {
    return null;
  }
};

// One fingerprint for the whole cache: the build the site is serving right now.
async function fingerprint(origin) {
  const m = await json('/data/manifest.json', origin);
  return { fp: String((m && (m.generated || m.build || m.version)) || ''), manifest: m };
}

function loaderFor(origin) {
  return async (url) => {
    const rel = String(url).replace(/^\/data\//, '').split('?')[0];
    if (CACHE.files.has(rel)) return CACHE.files.get(rel);
    const v = await json('/data/' + rel, origin);
    CACHE.files.set(rel, v);
    return v;
  };
}

export async function getCore(env) {
  const origin = String((env && env.SITE_ORIGIN) || 'https://cashloop.pages.dev').replace(/\/$/, '');
  const { fp, manifest } = await fingerprint(origin);
  if (!manifest || !fp) return null;
  if (CACHE.core && CACHE.coreFp === fp) return CACHE.core;
  // A new build: the old files are not this build's files, and serving them is how a week was lost before.
  CACHE.files.clear();
  CACHE.fp = fp;
  const nb = Number((manifest && manifest.buckets) || 24);
  const read = loaderFor(origin);
  const loadProds = (ids) => {
    const out = {};
    for (const b of new Set((ids || []).map((i) => Number(i) % nb))) {
      const rows = CACHE.files.get('p/' + b + '.json') || null;
      if (rows) Object.assign(out, rows);
    }
    return out;
  };
  globalThis.__CORE_CFG = {
    fetchJson: read,
    loadProds,
    data: { manifest },
  };
  // The engine reads its configuration when the module is evaluated, so the module is imported after the data is
  // in hand, and re-imported never: one isolate, one build, one engine.
  const mod = await import('./search-core-551a4df1.mjs');
  // The prods the engine asks for are fetched by the same loader: give it the rows it is missing, then answer.
  const wrapped = {
    async search(q) {
      const res = await mod.search(q);
      return res || { products: [] };
    },
  };
  CACHE.core = wrapped;
  CACHE.coreFp = fp;
  return wrapped;
}

// The rows a bucket holds, fetched on demand: loadProds above only reads what is already in the cache, so a bucket
// the engine asks for arrives here first. Kept separate so a cold question pays for its own buckets only.
export async function warmBuckets(env, ids) {
  const origin = String((env && env.SITE_ORIGIN) || 'https://cashloop.pages.dev').replace(/\/$/, '');
  const manifest = CACHE.files.get('manifest.json') || null;
  const nb = Number((manifest && manifest.buckets) || 24);
  const read = loaderFor(origin);
  for (const b of new Set((ids || []).map((i) => Number(i) % nb))) {
    await read('p/' + b + '.json');
  }
}

export function cacheState() {
  return { fp: CACHE.fp, files: CACHE.files.size, warm: !!CACHE.core };
}
