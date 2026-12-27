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
import { init } from './search-core-43c82e31.mjs';
import { matchSymptom } from './symptom-index.mjs';
import { buildIndex, matchV2 } from './symptom-match-v2.mjs';
import { makeClassifier, NEED } from './classify.mjs';

const CACHE = { origin: '', fp: '', files: new Map(), inflight: new Map(), lru: new Map() };
// The manifest names the build, so caching it for the life of the isolate meant a deploy could never reach an
// isolate that had already served: it kept reading the old fingerprint and kept the old data with it. It is read
// fresh once a minute instead - the one file whose staleness would freeze the whole cache.
let MAN = null;
let MAN_AT = 0;
let MAN_INFLIGHT = null;
const MAN_TTL = 60000;
let CORE = null;      // wrapped serialized engine instance
let CORE_RAW = null;  // raw engine returned by init(loader)
let CORE_FP = '';
let CORE_LOCK = Promise.resolve();
const CORE_LRU_MAX = 320;

async function read(path) {
  const rel = String(path).replace(/^\/data\//, '').split('?')[0];
  if (rel === 'manifest.json') return manifest();
  if (CACHE.files.has(rel)) return CACHE.files.get(rel);
  if (CACHE.inflight.has(rel)) return CACHE.inflight.get(rel);
  if (!CACHE.origin) return null;
  const p = (async () => {
    try {
      const res = await fetch(CACHE.origin + '/data/' + rel);
      if (!res || !res.ok) return null;
      const v = await res.json().catch(() => null);
      if (v !== null) CACHE.files.set(rel, v);
      return v;
    } catch (e) {
      return null;
    } finally {
      CACHE.inflight.delete(rel);
    }
  })();
  CACHE.inflight.set(rel, p);
  return p;
}

async function manifest() {
  if (MAN && Date.now() - MAN_AT < MAN_TTL) return MAN;
  if (MAN_INFLIGHT) return MAN_INFLIGHT;
  if (!CACHE.origin) return null;
  MAN_INFLIGHT = (async () => {
    try {
      const res = await fetch(CACHE.origin + '/data/manifest.json');
      if (!res || !res.ok) return MAN;
      const v = await res.json().catch(() => null);
      if (v) { MAN = v; MAN_AT = Date.now(); }
      return MAN;
    } catch (e) {
      return MAN;
    } finally {
      MAN_INFLIGHT = null;
    }
  })();
  return MAN_INFLIGHT;
}

export async function getCore(env) {
  const origin = String((env && env.SITE_ORIGIN) || 'https://cashloop.pages.dev').replace(/\/$/, '');
  if (CACHE.origin !== origin) {
    CACHE.origin = origin;
    CACHE.files.clear();
    CACHE.inflight.clear();
    CACHE.lru.clear();
    CORE = null;
    CORE_RAW = null;
    CORE_FP = '';
    MAN = null;
    MAN_AT = 0;
  }
  const mf = await read('/data/manifest.json');
  const fp = String((mf && (mf.generated || mf.build || mf.version)) || '');
  if (!mf || !fp) return null;
  if (CORE && CORE_FP === fp) return CORE;
  if (CORE_FP && CORE_FP !== fp) {
    CACHE.files.clear();
    CACHE.inflight.clear();
    CACHE.lru.clear();
  }
  CORE_FP = fp;
  const loader = async (path) => read(path);
  loader.loadProds = (ids) => {
    const nb = Number((mf && mf.buckets) || 24);
    const out = {};
    for (const id of (ids || [])) {
      const b = Number(id) % nb;
      const rows = CACHE.files.get('p/' + b + '.json') || null;
      const k = String(id);
      if (rows && rows[k]) out[k] = rows[k];
    }
    return out;
  };
  if (!CORE_RAW) {
    CORE_RAW = init(loader);
  }
  const raw = await CORE_RAW;
  if (!raw) return null;
  if (CORE && CORE_FP === fp) return CORE;
  // search-core mutates module/closure-scoped variables across await boundaries (NUM_DROPPED, VAR_BRAND,
  // VAR_IDS, out_purpose). Serializing search() calls per isolate prevents cross-request result bleeding
  // and duplicate cold-shard parsing, while the bounded LRU answers repeat queries in ~0.01ms CPU.
  const runExclusive = (fn) => {
    const next = CORE_LOCK.then(fn, fn);
    CORE_LOCK = next.catch(() => {});
    return next;
  };
  CORE = {
    ...raw,
    search(q, ...rest) {
      const canCache = rest.length === 0;
      const key = canCache ? `${fp}\0${String(q || '').trim()}` : '';
      if (canCache && CACHE.lru.has(key)) {
        const hit = CACHE.lru.get(key);
        CACHE.lru.delete(key);
        CACHE.lru.set(key, hit);
        return Promise.resolve(hit);
      }
      return runExclusive(async () => {
        if (canCache && CACHE.lru.has(key)) return CACHE.lru.get(key);
        const res = await raw.search(q, ...rest);
        if (canCache && res) {
          if (CACHE.lru.size >= CORE_LRU_MAX) {
            const oldest = CACHE.lru.keys().next().value;
            if (oldest !== undefined) CACHE.lru.delete(oldest);
          }
          CACHE.lru.set(key, res);
        }
        return res;
      });
    },
  };
  return CORE;
}


// المصنّف: أربعة مسارات (search · search_weak · need · talk) وبيلفّ على نفس محرك المتجر. مساعداته من نفس
// البيانات المنشورة اللي المحرك بيقراها: الكلمة في الفهرس، البراندات، وكلمات الأقسام. كله متخزّن لكل isolate.
const IDX = new Map();
let CLS = null;
let CLS_FP = '';

// الحاجز الطبي: صياغة عَرَض خطرة فيها علامة شخص (عندي/حاسس/بقالي…) بترد «استشير دكتور» بصفر صفوف.
// المطابقة بالحرف أو بالـskel بعد شيل كلمات الشخص — مفيش مطابقة تقريبية، وكلمة عرض لوحدها من غير علامة
// شخص بتروح بحث عادي. الجدول ملف ثابت منشور (/data/escalate.json) متولّد من bank-ar-v1.
let ESC = null;
let ESC_AT = 0;
let ESC_FP = '';
let ESC_INFLIGHT = null;
async function escalateTable(env) {
  const origin = String((env && env.SITE_ORIGIN) || 'https://cashloop.pages.dev').replace(/\/$/, '');
  if (ESC && !ESC_FP && CORE_FP) ESC_FP = CORE_FP;
  const ttl = CORE_FP ? 600000 : 60000;
  if (ESC && (!CORE_FP || ESC_FP === CORE_FP) && Date.now() - ESC_AT < ttl) return ESC;
  if (ESC_INFLIGHT) return ESC_INFLIGHT;
  ESC_INFLIGHT = (async () => {
    try {
      const r = await fetch(origin + '/data/escalate.json');
      ESC = r && r.ok ? await r.json() : {};
      ESC_AT = Date.now();
      ESC_FP = CORE_FP;
    } catch (e) { ESC = null; } finally { ESC_INFLIGHT = null; }
    return ESC;
  })();
  return ESC_INFLIGHT;
}
const escFold = (s) => String(s || '')
  .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, '')
  .replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/[ىئ]/g, 'ي').replace(/ؤ/g, 'و')
  .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
  .replace(/\s+/g, ' ').trim();
// الحاجز الطبي v2 (جدول ١٠٠ عَرَض): hard = صفر صفوف · rx = روشتة · otc = بحث عادي بسطر refer.
// الملف منشور دايمًا (out/data/escalate-v2.json) بس مش بيتقرا غير لما MED_GATE=1 — لأن كل صفوفه
// reviewed:false ولسه مستنية توقيع الصيدلي. القلب = متغير بيئة واحد.
const MED = { table: null, at: 0, fp: '', inflight: null };
async function medTable(env) {
  if (MED.table && !MED.fp && CORE_FP) MED.fp = CORE_FP;
  const ttl = CORE_FP ? 600000 : 60000;
  if (MED.table && (!CORE_FP || MED.fp === CORE_FP) && Date.now() - MED.at < ttl) return MED.table;
  if (MED.inflight) return MED.inflight;
  MED.inflight = (async () => {
    try {
      const origin = String((env && env.SITE_ORIGIN) || 'https://cashloop.pages.dev').replace(/\/$/, '');
      const r = await fetch(origin + '/data/escalate-v2.json');
      MED.table = r && r.ok ? await r.json() : null;
      MED.at = Date.now();
      MED.fp = CORE_FP;
    } catch (e) { MED.table = null; } finally { MED.inflight = null; }
    return MED.table;
  })();
  return MED.inflight;
}
export async function medGateFor(env, q) {
  const t = await medTable(env);
  if (!t) return null;
  const folded = escFold(q);
  const markers = (t.markers || []).map(escFold);
  const hasMarker = markers.some((m) => new RegExp('(?:^|\\s)' + m + '(?:\\s|$)').test(folded));
  if (!hasMarker) return null;
  const filler = markers.concat(['من', 'في', 'علي', 'على', 'عن', 'مع', 'منذ']);
  // مفاتيح محتملة: الجملة من غير علامات الشخص، ثم الجملة زي ما هي، ثم كل كلمة لوحدها
  // («بترضع» علامة وبرضه مفتاح، و«حامل في الشهر» بيتطابق بكلمتين).
  // الكلمة الواحدة بتتحسب مفتاح بس لو هي نفسها علامة شخص («حامل» · «بترضع») — وإلا كل «حرقان» في جملة
  // كانت هتتحوّل لحالة، وده مش المطلوب.
  const keys = [folded.split(' ').filter((w) => w && !filler.includes(w)).join(' '), folded,
    folded.split(' ').filter((w) => w && !markers.includes(w)).join(' '),
    ...folded.split(' ').filter((w) => markers.includes(w))].filter(Boolean);
  const pick = (m) => (m ? keys.find((x) => m[x]) : null);
  // الترتيب بالأمان: hard (مفيش دوا) → otc (فيه دوا بدون روشتة، وسطر refer) → rx (معلومة عرض، مش منع).
  const hk = pick(t.hard); if (hk) return { kind: 'hard', ...t.hard[hk] };
  const ok = pick(t.otc); if (ok) return { kind: 'otc', ...t.otc[ok] };
  const rk = pick(t.rx); if (rk) return { kind: 'rx', ...t.rx[rk] };
  return null;
}
export async function escalationFor(env, q) {
  const t = await escalateTable(env);
  if (!t || !t.enforced) return null;
  const folded = escFold(q);
  const markers = (t.markers || []).map(escFold);
  // لازم علامة شخص بكلمة كاملة، وإلا ده بحث عادي («اسهال» لوحدها مش حالة).
  const hasMarker = markers.some((m) => new RegExp('(?:^|\\s)' + m + '(?:\\s|$)').test(folded));
  if (!hasMarker) return null;
  // نفس اللي بيتشال وقت بناء الجدول: علامات الشخص + حروف الجر اللي بتدخل في الصياغة («التهاب في العين»
  // و«التهاب العين» نفس الحاجة). القائمة واحدة في الاتنين، وإلا المفتاح مش هيتطابق.
  const filler = markers.concat(['من', 'في', 'علي', 'على', 'عن', 'مع', 'منذ']);
  // المفتاح بيتجرب بأكتر من شكل، لأن العميل بيقول «عندي صداع نصفي» والجدول مكتوب «الصداع النصفي»:
  // الجملة من غير علامات الشخص · نفسها من غير «ال» · الجملة زي ما هي · الكلمة اللي هي نفسها علامة.
  // المطابقة لسه بالحرف/الـskel — مفيش تقريب.
  const noMarker = folded.split(' ').filter((w) => w && !filler.includes(w)).join(' ') || folded;
  const bare = (x) => x.split(' ').map((w) => w.replace(/^ال/, '')).join(' ');
  const keys = [noMarker, bare(noMarker), folded, bare(folded),
    ...folded.split(' ').filter((w) => markers.includes(w))].filter(Boolean);
  const k = keys.find((x) => t.enforced[x]);
  const hit = k ? t.enforced[k] : null;
  if (!hit) return null;
  return { sid: hit.sid, symptom: hit.symptom, red_flag: hit.red_flag, targets: hit.targets || [], q: hit.q };
}


// جدول الأعراض (٤٠٠ عَرَض · ١٧٩٦ صياغة) منشور على نفس أصل الموقع.
// إعادة بناء buildIndex كانت بتكلّف ~١٧٠ مللي CPU كل ٦٠ ثانية حتى لو البصمة ماتغيرتش!
// دلوقتي مرتبط بـ CORE_FP (أو ١٠ دقائق لو مفيش بصمة) مع دمج الطلبات المتزامنة.
const SYM = { table: null, at: 0, fp: '', index: null, inflight: null };
async function symptomTable(env) {
  if (SYM.table && !SYM.fp && CORE_FP) SYM.fp = CORE_FP;
  const ttl = CORE_FP ? 3600000 : 600000;
  if (SYM.table && (!CORE_FP || SYM.fp === CORE_FP) && Date.now() - SYM.at < ttl) return SYM.table;
  if (SYM.inflight) return SYM.inflight;
  SYM.inflight = (async () => {
    try {
      const origin = String((env && env.SITE_ORIGIN) || 'https://cashloop.pages.dev').replace(/\/$/, '');
      const r = await fetch(origin + '/data/symptoms.json');
      if (r && r.ok) {
        const tbl = await r.json();
        SYM.table = tbl;
        SYM.index = buildIndex(tbl);
        SYM.at = Date.now();
        SYM.fp = CORE_FP;
      } else if (!SYM.table) {
        SYM.table = null;
        SYM.at = 0;
      }
    } catch (e) { if (!SYM.table) SYM.table = null; } finally { SYM.inflight = null; }
    return SYM.table;
  })();
  return SYM.inflight;
}
export async function symptomFor(env, text) {
  const t = await symptomTable(env);
  if (!t) return null;
  try { return SYM.index ? matchV2(SYM.index, text) : matchSymptom(t, text); } catch (e) { return null; }
}

export async function classifyQuery(env, q) {
  const core = await getCore(env);
  if (!core) return { route: 'search', score: 0, why: 'no core' };
  const fold = core.pkFold;
  const toks = String(q || '').split(/[\s،,.!?؟]+/).filter(Boolean);
  // شرائح الفهرس اللي الحروف دي محتاجاها، قبل التصنيف: التصنيف بيقرا الفهرس بشكل متزامن.
  const hexes = new Set(toks.map((t) => { const f = fold(t); return f ? f.codePointAt(0).toString(16) : ''; }).filter(Boolean));
  const shards = {};
  for (const h of hexes) {
    if (!IDX.has(h)) IDX.set(h, (await read('/data/idx/' + h + '.json')) || {});
    shards[h] = IDX.get(h);
  }
  const known = (w) => { const f = fold(w); const sh = shards[f ? f.codePointAt(0).toString(16) : '']; return !!(sh && sh[f]); };
  if (!CLS || CLS_FP !== CORE_FP) {
    const [brands, cats, intent] = await Promise.all([read('/data/brands.json'), read('/data/head_cat.json'), read('/data/intent.json')]);
    const brandWords = new Set();
    for (const v of Object.values(brands || {})) for (const w of String(v || '').split(/\s+/)) { const f = fold(w); if (f) brandWords.add(f); }
    const catWords = new Set([...Object.keys(cats || {}), ...Object.keys(intent || {})].map((k) => fold(k)).filter(Boolean));
    CLS = makeClassifier({
      fold,
      inIndex: known,
      isBrand: (w) => brandWords.has(fold(w)),
      isNeed: (w) => NEED.has(w),
      isCategoryWord: (w) => catWords.has(fold(w)),
    });
    CLS_FP = CORE_FP;
  }
  try { return CLS(String(q || '')); } catch (e) { return { route: 'search', score: 0, why: 'classifier failed' }; }
}

export function cacheState() {
  return { origin: CACHE.origin, fp: CORE_FP, files: CACHE.files.size, warm: !!CORE };
}
