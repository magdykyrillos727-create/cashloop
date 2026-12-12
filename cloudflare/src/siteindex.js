// The AI's candidate ids, read from the static search index the storefront already ships
// (/data/manifest.json + /data/idx/<merchant>/<first-char>.json), instead of asking D1's FTS table.
//
// Why: every AI product search reads rows out of D1 twice - the FTS lookup (up to 300 rowids) and then the
// products fetch that scores them (up to 500 rows) - and D1's free tier counts rows read per day. The index
// is the same one the typed search uses, it is built at deploy time, and Pages does not meter reads.
//
// It is a pre-filter, exactly like the FTS lookup it replaces: it answers "which ids carry these words",
// never "which product is this". When the index cannot be reached, or a word is not in it, it returns null
// and the caller keeps the existing D1 path, so a search can never go missing because of this.
const CHAR_ALIAS = [['أ', 'ا'], ['إ', 'ا'], ['آ', 'ا'], ['ٱ', 'ا'], ['ى', 'ي'], ['ة', 'ه'], ['ؤ', 'و'], ['ئ', 'ي'], ['ـ', ''],
  // The build writes every digit as a Western one, so a query typed in Arabic-Indic digits has to fold the same
  // way or it looks for a key the index never holds.
  ['٠', '0'], ['١', '1'], ['٢', '2'], ['٣', '3'], ['٤', '4'], ['٥', '5'], ['٦', '6'], ['٧', '7'], ['٨', '8'], ['٩', '9']];

function foldToken(t) {
  // The build folds names with the same replacements (build.py norm()), including the diacritics and the
  // tatweel, so a word typed with a shadda has to lose it here or the index has no such key.
  let x = String(t || '').replace(/[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, '');
  for (const [a, b] of CHAR_ALIAS) x = x.split(a).join(b);
  // The index carries each word without its article: a prefix lookup only matches from the start.
  if (/^(وال|بال|كال|فال|لل)/.test(x) && x.length > 3) x = x.slice(3);
  else if (/^ال/.test(x) && x.length > 3) x = x.slice(2);
  return x;
}

// One fetch per file per isolate. The buckets are a few KB each and never change inside a deployment.
function cache(env, key, loader) {
  const store = (env.__siteIndexCache = env.__siteIndexCache || new Map());
  if (!store.has(key)) store.set(key, loader().catch(() => null));
  return store.get(key);
}

async function getJson(env, path) {
  const origin = env.SITE_ORIGIN;
  if (!origin) return null;
  return cache(env, path, async () => {
    const r = await fetch(origin.replace(/\/$/, '') + path, { cf: { cacheTtl: 3600, cacheEverything: true } });
    if (!r.ok) return null;
    return r.json();
  });
}

// Returns a list of product ids, or null when the index cannot answer (caller falls back to D1).
export async function siteIndexIds(env, toks, cap = 300) {
  if (!env.SITE_ORIGIN || !Array.isArray(toks) || !toks.length) return null;
  const folded = [...new Set(toks.map(foldToken).filter((t) => t && t.length >= 2))].slice(0, 6);
  if (!folded.length) return null;
  const man = await getJson(env, '/data/manifest.json');
  if (!man || !Array.isArray(man.merchants)) return null;
  const byChar = new Map();
  for (const t of folded) {
    const c = t[0];
    if (!byChar.has(c)) byChar.set(c, []);
    byChar.get(c).push(t);
  }
  const ids = [];
  const seen = new Set();
  for (const m of man.merchants) {
    if (m.hidden) continue;
    for (const [c, list] of byChar) {
      const bucket = await getJson(env, `/data/idx/${m.id}/${c.codePointAt(0).toString(16)}.json`);
      if (!bucket) continue;
      for (const [word, rowIds] of Object.entries(bucket)) {
        // The index stores whole words, so a spoken word that is a prefix of a stored one ("شوكو" for
        // "شوكولاته") is matched here the way the FTS query matched it with its trailing star.
        if (!list.some((t) => word.startsWith(t))) continue;
        for (const id of rowIds) {
          if (seen.has(id)) continue;
          seen.add(id);
          ids.push(id);
          if (ids.length >= cap) return ids;
        }
      }
    }
  }
  return ids.length ? ids : null;
}

// Is this word a whole key in the index, not a prefix of one? The feminine cut has to land on a word the shelf
// really writes: «بخاخ» is a key, «حلق» is one only if the catalogue writes حلق as a word of its own.
// true / false when the index answers, null when it cannot be reached - the caller then asks D1 instead.
export async function wordInIndex(env, word) {
  const w = foldToken(word);
  if (!w || w.length < 3) return false;
  const man = await getJson(env, '/data/manifest.json');
  if (!man || !Array.isArray(man.merchants)) return null;
  const ch = w.codePointAt(0).toString(16);
  for (const m of man.merchants) {
    if (m.hidden) continue;
    const bucket = await getJson(env, `/data/idx/${m.id}/${ch}.json`);
    if (bucket && Object.prototype.hasOwnProperty.call(bucket, w)) return true;
  }
  return false;
}
