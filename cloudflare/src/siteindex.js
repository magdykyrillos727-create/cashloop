// The AI's candidate ids, read from the static search index the storefront already ships
// (/data/manifest.json + /data/idx/<merchant>/<first-char-hex>.json), instead of asking D1's FTS table.
//
// Why: every AI product search reads rows out of D1 twice - the FTS lookup (up to 300 rowids) and then the
// products fetch that scores them (up to 500 rows) - and D1's free tier counts rows read per day. The index
// is the same one the typed search uses, it is built at deploy time, and Pages does not meter reads.
//
// It is a pre-filter, exactly like the FTS lookup it replaces: it answers "which ids carry these words",
// never "which product is this". When the index cannot be reached, or a word is not in it, it returns null
// and the caller keeps the existing D1 path, so a search can never go missing because of this.
//
// v2 (this file) fixes four ways the first version lost the right product before the scorer ever saw it:
//   1. It stopped at the first 300 ids in merchant order, so the hypermarket (merchant 1, listed first) filled
//      the budget with prefix matches of «مل» or «100» and the pharmacy was never read. Candidates are now
//      ranked - an id that carries MORE of the asked words, and RARER ones, comes first - and only then cut.
//   2. It stripped «ال» from the word asked but the index keeps the article on the words it stores (الشمس,
//      الدسم, للشعر), so «شمس» could never reach «الشمس». Both sides are compared with and without it.
//   3. «لل» was cut with slice(3), which turned «للشعر» into «عر». The cut now uses the length that matched.
//   4. One candidate list served every part of a sentence, so «لبن وبيض وجبنة» searched all three asks in the
//      union of the three. The caller now asks once per part.
const CHAR_ALIAS = [['أ', 'ا'], ['إ', 'ا'], ['آ', 'ا'], ['ٱ', 'ا'], ['ى', 'ي'], ['ة', 'ه'], ['ؤ', 'و'], ['ئ', 'ي'], ['ـ', ''],
  // The build writes every digit as a Western one, so a query typed in Arabic-Indic digits has to fold the same
  // way or it looks for a key the index never holds.
  ['٠', '0'], ['١', '1'], ['٢', '2'], ['٣', '3'], ['٤', '4'], ['٥', '5'], ['٦', '6'], ['٧', '7'], ['٨', '8'], ['٩', '9']];
const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const toWestern = (s) => s.replace(/[٠-٩۰-۹]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d) >= 0 ? '٠١٢٣٤٥٦٧٨٩'.indexOf(d) : '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)));
const toArabicIndic = (s) => s.replace(/[0-9]/g, (d) => AR_DIGITS[Number(d)]);
const ARTICLE = /^(وال|بال|كال|فال|لل|ال)/;

// The letters the index was built with (same replacements as the build's norm()), tashkeel and tatweel gone.
export function foldWord(t) {
  let x = String(t || '').replace(/[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, '').toLowerCase();
  for (const [a, b] of CHAR_ALIAS) x = x.split(a).join(b);
  return x;
}
// A word without its article, by the length of the article that matched. Two letters must remain.
export function stemOf(w) {
  const m = ARTICLE.exec(w);
  return m && w.length - m[0].length >= 2 ? w.slice(m[0].length) : w;
}
// Kept for callers and tests that used the first version: the word folded, then without its article.
export function foldToken(t) { return stemOf(foldWord(t)); }

// One fetch per file per isolate, keyed by origin + manifest build so countingDb({ ...env, DB })
// never discards cached buckets between requests.
const ISOLATE_STORES = new Map();
const MAN_TS = new Map();

function storeFor(env) {
  if (env && env.__siteIndexCache) return env.__siteIndexCache;
  const origin = String((env && env.SITE_ORIGIN) || '').replace(/\/$/, '');
  if (!ISOLATE_STORES.has(origin)) ISOLATE_STORES.set(origin, new Map());
  return ISOLATE_STORES.get(origin);
}

function cache(env, key, loader) {
  const store = storeFor(env);
  if (!store.has(key)) store.set(key, loader().catch(() => null));
  return store.get(key);
}

const FETCH_BUDGET = 26;
const isCached = (env, key) => storeFor(env).has(key);

async function getJson(env, path) {
  const origin = env && env.SITE_ORIGIN;
  if (!origin) return null;
  const base = origin.replace(/\/$/, '');
  if (path === '/data/manifest.json' && !(env && env.__siteIndexCache)) {
    const store = storeFor(env);
    const prevTs = MAN_TS.get(base) || 0;
    if (store.has(path) && Date.now() - prevTs < 60000) return store.get(path);
    const p = (async () => {
      const r = await fetch(base + path, { cf: { cacheTtl: 60, cacheEverything: true } }).catch(() => null);
      if (!r || !r.ok) return store.has(path) ? store.get(path) : null;
      const m = await r.json().catch(() => null);
      if (m) {
        const fp = String(m.generated || m.build || m.version || '');
        const oldFp = store.get('__fp');
        if (oldFp && fp && oldFp !== fp) store.clear();
        if (fp) store.set('__fp', fp);
        MAN_TS.set(base, Date.now());
      }
      return m;
    })();
    store.set(path, p);
    return p;
  }
  return cache(env, path, async () => {
    const r = await fetch(base + path, { cf: { cacheTtl: 3600, cacheEverything: true } });
    if (!r.ok) return null;
    return r.json();
  });
}

// The forms one asked word is looked up in. A glued strength («20مجم») is also looked up as its number and its
// unit, because the shelf writes both «20مجم» and «20 مجم»; a number is looked up in both digit scripts.
function formsOf(token) {
  const raw = foldWord(token);
  const set = new Set();
  const add = (w) => { if (w && w.length >= 1) set.add(w); };
  add(raw);
  add(stemOf(raw));
  const western = toWestern(raw);
  if (western !== raw) { add(western); }
  if (/[0-9]/.test(western)) {
    add(toArabicIndic(western));
    const m = /^([0-9]+(?:\.[0-9]+)?)(.+)$/u.exec(western);
    if (m) { add(m[1]); add(toArabicIndic(m[1])); }
  }
  return [...set];
}

// Does a stored word answer an asked word? The stored word is tried as it is and without its article.
function matches(key, forms) {
  const stem = stemOf(key);
  for (const f of forms) {
    if (key === f || stem === f || key.startsWith(f) || (stem !== key && stem.startsWith(f))) return true;
  }
  return false;
}

const isNumeric = (w) => /^[0-9٠-٩.]+$/.test(w);

// Returns a ranked list of product ids, or null when the index cannot answer (caller falls back to D1).
export async function siteIndexIds(env, toks, cap = 300) {
  if (!env.SITE_ORIGIN || !Array.isArray(toks) || !toks.length) return null;
  const asked = toks.map((t) => (Array.isArray(t) ? t : [t]).map(foldWord).filter((w) => w && w.length >= 2)).filter((a) => a.length);
  const seenAsk = new Set();
  const all = asked.filter((a) => { const k = a.join('|'); if (seenAsk.has(k)) return false; seenAsk.add(k); return true; });
  if (!all.length) return null;
  const named = all.filter((a) => !isNumeric(a[0])).sort((a, b) => b[0].length - a[0].length);
  const wanted = (named.length ? named : all).slice(0, 4);
  const man = await getJson(env, '/data/manifest.json');
  if (!man || !Array.isArray(man.merchants)) return null;

  let budget = FETCH_BUDGET;
  const tokens = wanted.map((a) => ({ t: a[0], forms: [...new Set(a.flatMap(formsOf))], ids: new Set(), exact: new Set() }));
  const files = new Set();
  for (const tk of tokens) {
    for (const f of tk.forms) files.add(f.codePointAt(0).toString(16));
  }
  const hidden = tokens.filter((tk) => !isNumeric(tk.t)).slice(0, 2);
  if (hidden.length) { files.add('627'); files.add('644'); }

  const scanBucket = (bucket) => {
    if (!bucket) return;
    for (const word in bucket) {
      for (const tk of tokens) {
        if (!matches(word, tk.forms)) continue;
        const rows = bucket[word];
        const whole = tk.forms.includes(word);
        for (let i = 0; i < rows.length; i++) { tk.ids.add(rows[i]); if (whole) tk.exact.add(rows[i]); }
      }
    }
  };

  // Prefer merged /data/idx/<hex>.json (1 file across all stores instead of 6); fall back to per-merchant if absent.
  let usedMerged = false;
  if (!(env && env.__siteIndexCache)) {
    const mergedProbe = [...files];
    let anyMerged = false;
    for (const hex of mergedProbe) {
      const mpath = `/data/idx/${hex}.json`;
      if (!isCached(env, mpath)) { if (budget <= 0) continue; budget--; }
      const mb = await getJson(env, mpath);
      if (mb && Object.keys(mb).length) { anyMerged = true; scanBucket(mb); }
    }
    usedMerged = anyMerged;
  }

  if (!usedMerged) {
    for (const m of man.merchants) {
      if (m.hidden) continue;
      const have = new Set(Array.isArray(m.idxChars) ? m.idxChars : []);
      for (const hex of files) {
        if (have.size && !have.has(hex)) continue;
        const path = `/data/idx/${m.id}/${hex}.json`;
        if (!isCached(env, path)) { if (budget <= 0) continue; budget--; }
        const bucket = await getJson(env, path);
        scanBucket(bucket);
      }
    }
  }

  const pool = new Map();
  const total = Math.max(1, ...tokens.map((tk) => tk.ids.size)) * 4;
  for (const tk of tokens) {
    if (!tk.ids.size) continue;
    const weight = 1 + Math.log2(1 + total / (1 + tk.ids.size));
    for (const id of tk.ids) pool.set(id, (pool.get(id) || 0) + weight + (tk.exact.has(id) ? 0.5 : 0));
  }
  if (!pool.size) return null;
  return [...pool.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, cap).map(([id]) => id);
}

export async function wordInIndex(env, word) {
  const w = foldToken(word);
  if (!w || w.length < 3) return false;
  const man = await getJson(env, '/data/manifest.json');
  if (!man || !Array.isArray(man.merchants)) return null;
  const ch = w.codePointAt(0).toString(16);
  if (!(env && env.__siteIndexCache)) {
    const mb = await getJson(env, `/data/idx/${ch}.json`);
    if (mb && Object.keys(mb).length) return Object.prototype.hasOwnProperty.call(mb, w);
  }
  for (const m of man.merchants) {
    if (m.hidden) continue;
    const bucket = await getJson(env, `/data/idx/${m.id}/${ch}.json`);
    if (bucket && Object.prototype.hasOwnProperty.call(bucket, w)) return true;
  }
  return false;
}
