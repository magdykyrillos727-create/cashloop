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

const CACHE = { origin: '', fp: '', files: new Map() };
// The manifest names the build, so caching it for the life of the isolate meant a deploy could never reach an
// isolate that had already served: it kept reading the old fingerprint and kept the old data with it. It is read
// fresh once a minute instead - the one file whose staleness would freeze the whole cache.
let MAN = null;
let MAN_AT = 0;
const MAN_TTL = 60000;
let CORE = null;      // the promise of the engine, so many requests wait on one creation
let CORE_FP = '';

async function read(path) {
  const rel = String(path).replace(/^\/data\//, '').split('?')[0];
  if (rel === 'manifest.json') return manifest();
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

async function manifest() {
  if (MAN && Date.now() - MAN_AT < MAN_TTL) return MAN;
  if (!CACHE.origin) return null;
  const res = await fetch(CACHE.origin + '/data/manifest.json');
  if (!res || !res.ok) return MAN;
  let v = null;
  try { v = await res.json(); } catch (e) { v = null; }
  if (v) { MAN = v; MAN_AT = Date.now(); }
  return MAN;
}

export async function getCore(env) {
  const origin = String((env && env.SITE_ORIGIN) || 'https://cashloop.pages.dev').replace(/\/$/, '');
  if (CACHE.origin !== origin) {
    CACHE.origin = origin;
    CACHE.files.clear();
    CORE = null;
    CORE_FP = '';
    MAN = null;
    MAN_AT = 0;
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
async function escalateTable(env) {
  if (ESC && Date.now() - ESC_AT < 60000) return ESC;
  try {
    const origin = String((env && env.SITE_ORIGIN) || 'https://cashloop.pages.dev').replace(/\/$/, '');
    const r = await fetch(origin + '/data/escalate.json');
    ESC = r && r.ok ? await r.json() : null;
    ESC_AT = Date.now();
  } catch (e) { ESC = null; }
  return ESC;
}
const escFold = (s) => String(s || '')
  .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, '')
  .replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/[ىئ]/g, 'ي').replace(/ؤ/g, 'و')
  .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
  .replace(/\s+/g, ' ').trim();
// الحاجز الطبي v2 — من الجدول الحي، مش من ملف ظل.
//
// كان بيقرا /data/escalate-v2.json: ملف ٤٠٤ على اللايف، مصدره (bank_ar_v2) مش في الشجرة، وبيتكتب في
// site/escalate-prebuild ومحدش بينسخه لـout/data. يعني الحاجز كله واقف: صفر قواعد شغالة.
// الجدول المنشور /data/symptoms.json (٣٨٦ عَرَض) فيه نفس الحقول بالحرف: escalate · otc_class · rx_class ·
// red_flags — وهو بيتقرا أصلاً في نفس الملف وبيتكاش ٦٠ ثانية. فالحاجز بقى قراءة من نفس الجدول:
// مفيش ملف جديد، مفيش خطوة build، ومفيش ٤٠٤ تاني.
//
// نفس دلالات build_escalate_v2.mjs: escalate && مفيش otc = hard (صفر صفوف + استشير دكتور) ·
// escalate && فيه otc = otc (بحث عادي + سطر refer) · rx_class = rx (معلومة، مش منع) · غير كده = مفيش حاجز.
// لازم علامة شخص بكلمة كاملة: «اسهال» لوحدها بحث عادي.
const MED_MARKERS = ['عندي','عندى','حاسس','حاسه','بقالي','بقالى','بقالها','بقاله','رجعلي','رجعلى','معايا',
  'فيني','فيا','بكح','بوجعني','بيوجعني','وجعني','بقى لي','بقى لى','انا','أنا','مراتي','زوجتي','بترضع','برضع'];
export async function medGateFor(env, q) {
  const folded = escFold(q);
  if (!folded) return null;
  const hasMarker = MED_MARKERS.some((m) => new RegExp('(?:^|\\s)' + escFold(m) + '(?:\\s|$)').test(folded));
  if (!hasMarker) return null;
  let sym = null;
  try { sym = await symptomFor(env, q); } catch (e) { return null; }
  // «تقصد كذا؟» مش حالة: مفيش حاجز على تخمين.
  if (!sym || !sym.sid || sym.clarify) return null;
  // **حارس الصياغة**: العَرَض لازم يكون **مقروء في السؤال كجملة**، مش توكن سايب جوه اسم صنف.
  // القياس: من غير الحارس، ١٣ جملة من ٤٠٠ اتقفلت غلط — «صوديوم كلوريد محلول وريدي» → «تجلط وريدي»،
  // «دي كساميثازون … ٥ امبولات» → «التهاب الجراب»، «نوكانديدا اقماع مهبلية» → «إفرازات مهبلية».
  // الحارس: صياغة من جدول العَرَض نفسه موجودة **متلاصقة** في السؤال المطوي.
  const row = ((SYM.table && SYM.table.items) || []).find((x) => x.sid === sym.sid) || null;
  const phrases = [sym.symptom, ...((row && (row.phrasings || row.folded)) || [])]
    .map((x) => escFold(x)).filter((x) => x && x.length >= 4);
  const said = phrases.some((x) => folded.indexOf(x) >= 0);
  if (!said) return null;
  const otc = Array.isArray(sym.otc_class) ? sym.otc_class.filter(Boolean) : [];
  const rx = Array.isArray(sym.rx_class) ? sym.rx_class.filter(Boolean) : [];
  const red = Array.isArray(sym.red_flags) ? sym.red_flags : [];
  if (sym.escalate && !otc.length) return { kind: 'hard', sid: sym.sid, symptom: sym.symptom, red_flags: red, targets: [] };
  if (sym.escalate && otc.length) return { kind: 'otc', sid: sym.sid, symptom: sym.symptom, otc_class: otc, refer: red.slice(0, 2), rx_class: rx };
  if (rx.length) return { kind: 'rx', sid: sym.sid, symptom: sym.symptom, rx_class: rx };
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


// جدول الأعراض (٤٠٠ عَرَض · ١٧٩٦ صياغة) منشور على نفس أصل الموقع، وبيتكاش ٦٠ ثانية زي جدول الحاجز.
const SYM = { table: null, at: 0, index: null };
async function symptomTable(env) {
  if (SYM.table && Date.now() - SYM.at < 60000) return SYM.table;
  try {
    const origin = String((env && env.SITE_ORIGIN) || 'https://cashloop.pages.dev').replace(/\/$/, '');
    const r = await fetch(origin + '/data/symptoms.json');
    // فشل التحميل مايتكاشش: أول نداء بعد النشر بياخد 404 والملف لسه بينتشر، ولو كاتشيناه
    // العَرَض بيغيب دقيقة كاملة («عندي صداع نصفي» رجعت لبن مبخر بعد النشر).
    if (r && r.ok) { SYM.table = await r.json(); SYM.index = buildIndex(SYM.table); SYM.at = Date.now(); }
    else { SYM.table = null; SYM.at = 0; }
  } catch (e) { SYM.table = null; }
  return SYM.table;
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
