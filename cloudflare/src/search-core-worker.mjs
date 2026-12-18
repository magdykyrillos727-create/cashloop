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
// The loader is installed by search-core-config.mjs, which is imported first: the engine starts asking for files
// when its module is evaluated, which is before anything in this file runs.
import { CACHE, fetchJson } from './search-core-config.mjs';
import * as ENGINE from './search-core-e01cec31.mjs';

export async function getCore(env) {
  const origin = String((env && env.SITE_ORIGIN) || 'https://cashloop.pages.dev').replace(/\/$/, '');
  if (CACHE.origin !== origin) {
    CACHE.origin = origin;
    CACHE.files.clear();
    CACHE.core = null;
  }
  const manifest = await fetchJson('/data/manifest.json');
  const fp = String((manifest && (manifest.generated || manifest.build || manifest.version)) || '');
  if (!manifest || !fp) return null;
  if (CACHE.core && CACHE.coreFp === fp) return CACHE.core;
  // A new build: the old files are not this build's files, and serving them is how a week was lost before. Only a
  // build that actually changed clears the cache - the engine loaded its first files while this module was being
  // imported, and clearing them on the first request threw away the only copy it had.
  if (CACHE.fp && CACHE.fp !== fp) CACHE.files.clear();
  CACHE.fp = fp;
  CACHE.coreFp = fp;
  await fetchJson('/data/manifest.json');
  CACHE.core = ENGINE;
  return CACHE.core;
}

export function cacheState() {
  return { origin: CACHE.origin, fp: CACHE.fp, files: CACHE.files.size, warm: !!CACHE.core };
}
