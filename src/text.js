// Arabic-aware text helpers shared by search, the catalog and the assistant.
// One implementation so a query means the same thing everywhere in the app.

// Egyptian synonyms and spelling variants. The list is data (data/synonyms.json) and can be extended
// from the admin dashboard, so a word a customer used that we missed is a one-line fix, not a release.
// Groups that ship with the code, so a fix to how Egyptians spell a staple does not depend on the
// data folder travelling with a deploy (data/ is not in the repo).
const BUILTIN_SYNONYMS = [
  ['مرق', 'مرقة', 'مرقه', 'شوربة مرق'],
  ['بهارات', 'توابل', 'بهار'],
];
const SYNONYM_GROUPS = (() => { try { return require('../data/synonyms.json').concat(BUILTIN_SYNONYMS); } catch (e) { return BUILTIN_SYNONYMS; } })();
let SYN = null;
function buildSyn(extra) {
  const m = new Map();
  for (const g of SYNONYM_GROUPS) { if (!Array.isArray(g) || !g.length) continue; const canon = norm(g[0]); for (const t of g) m.set(norm(t), canon); }
  for (const [t, c] of extra || []) m.set(norm(t), norm(c));
  return m;
}
const setSynonyms = extra => { SYN = buildSyn(extra); };
const canonWord = w => (SYN || (SYN = buildSyn())).get(w) || w;

// strip diacritics/tatweel, unify alef/ya/ta-marbuta, Arabic-Indic digits to Latin
const normRaw = s => String(s || '').toLowerCase().replace(/[\u064B-\u065F\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
  .replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/\s+/g, ' ').trim();
// The scorer normalises the same product names on every search, and normalising is the expensive half of
// ranking: nine passes over the string, three of them regex. The answer for a given string never changes,
// so it is computed once and kept. The map is bounded: a catalogue's worth of names fits easily, and it is
// emptied rather than grown without limit.
const NORM_CACHE = new Map();
const norm = s => {
  const k = typeof s === 'string' ? s : String(s == null ? '' : s);
  const hit = NORM_CACHE.get(k);
  if (hit !== undefined) return hit;
  const v = normRaw(k);
  if (NORM_CACHE.size >= 120000) NORM_CACHE.clear();
  NORM_CACHE.set(k, v);
  return v;
};

// Filler words Egyptian customers type around the actual product ("عايز حليب", "عندكم باراسيتامول؟").
const FILLER = new Set(['عايز', 'عاوز', 'عايزه', 'عاوزه', 'ممكن', 'عندكم', 'عندك', 'فين', 'هل', 'يا', 'لو', 'سمحت', 'من', 'في', 'ايه', 'بكام', 'كام', 'بكم',
  'سعر', 'سعره', 'سعرها', 'سعرهم', 'سعرهو', 'اسعار', 'تكلفه', 'تكلفة', 'كامه', 'كامها', 'كامهو', 'انا', 'محتاج', 'محتاجه', 'اريد', 'و', 'علي', 'عن', 'بتاع', 'منك', 'دي', 'ده', 'هو', 'هي', 'معايا', 'اكون', 'اجيب', 'بتاعك', 'عندكو', 'فيه', 'ال']);

const queryTokens = q => norm(q).replace(/[^\p{L}\p{N}\s]/gu, ' ').split(' ').filter(t => t.length > 1 && !FILLER.has(t));

// Scored match: any real product word matches (filler ignored), full overlap ranks first.
// Edit distance, used only as a fallback so a near-miss Arabic spelling still finds the same item
// (a customer typing الباراسيتامول as باراسيتامول or بارستامول must not be told it is a different drug).
// Canonical haystack: the same words with every synonym replaced by its group's canonical form, so
// "بتنجان" finds "باذنجان" in either direction. Cached per row because the catalog is large.
const HAY_CACHE = new WeakMap();
const OWN_CACHE = new WeakMap();
const ownCanon = p => {
  if (OWN_CACHE.has(p)) return OWN_CACHE.get(p);
  const w = norm([p.name_ar, p.name, /[a-z]/i.test(p.name_en || '') ? p.name_en : ''].filter(Boolean).join(' ')).split(' ').filter(Boolean).map(canonWord).join(' ');
  OWN_CACHE.set(p, w); return w;
};
const hayCanon = p => {
  if (HAY_CACHE.has(p)) return HAY_CACHE.get(p);
  const words = norm([p.name, p.name_ar, p.name_en, p.category, p.subcategory, p.sku].filter(Boolean).join(' ')).split(' ').filter(Boolean);
  const h = words.map(canonWord).join(' ');
  HAY_CACHE.set(p, h); return h;
};
// The product's own name, normalized and split into words once per row: this fires on every keystroke,
// so the work is done at load, not per request.
const NAME_WORDS = new WeakMap();
const nameWords = p => {
  if (NAME_WORDS.has(p)) return NAME_WORDS.get(p);
  const enName = /[a-z]/i.test(p.name_en || '') ? p.name_en : '';
  const w = norm([p.name_ar, p.name, enName].filter(Boolean).join(' ')).split(' ').filter(Boolean).map(canonWord);
  NAME_WORDS.set(p, w); return w;
};
// One edit apart: insertion, deletion, substitution or a swapped pair. The catalogue's own vocabulary is the
// dictionary, so a near word is only ever offered when the shelf really carries it.
const oneEditApart = (a, b) => {
  if (a === b) return true;
  const la = a.length, lb = b.length;
  if (Math.abs(la - lb) > 1) return false;
  let i = 0;
  while (i < la && i < lb && a[i] === b[i]) i++;
  if (la === lb) {
    if (a.slice(i + 1) === b.slice(i + 1)) return true;
    return a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2);
  }
  return la > lb ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
};
// Every word the catalogue carries, with how often it appears, so a misspelling resolves to the word the
// shop actually uses: بنادل and بانادول both land on بنادول.
// Two edits apart, for the long words where a customer drops a letter and a vowel: بارستامول for
// باراسيتامول. Only used when nothing one edit away was found, so it never widens an easy match.
const withinTwo = (a, b) => {
  const la = a.length, lb = b.length;
  if (Math.abs(la - lb) > 2) return false;
  let prev = new Array(lb + 1), cur = new Array(lb + 1);
  for (let j = 0; j <= lb; j++) prev[j] = j;
  for (let i = 1; i <= la; i++) {
    cur[0] = i;
    let rowMin = cur[0];
    for (let j = 1; j <= lb; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (cur[j] < rowMin) rowMin = cur[j];
    }
    if (rowMin > 2) return false;
    const tmp = prev; prev = cur; cur = tmp;
  }
  return prev[lb] <= 2;
};
let WORD_FREQ = null;
const setWordIndex = words => { WORD_FREQ = words; NEAR_CACHE.clear(); };
const NEAR_CACHE = new Map();
const nearWords = t => {
  if (!WORD_FREQ || !t || t.length < 4) return [];
  const hit = NEAR_CACHE.get(t); if (hit) return hit;
  const out = [];
  for (const [w, f] of WORD_FREQ) {
    if (w === t || Math.abs(w.length - t.length) > 1) continue;
    if (w.length >= 6 && t.length >= 6 && w[0] !== t[0] && w[1] !== t[1] && w[w.length - 1] !== t[t.length - 1]) continue;
    if (oneEditApart(t, w)) out.push([w, f]);
  }
  if (!out.length && t.length >= 7) {
    for (const [w, f] of WORD_FREQ) {
      if (w === t || Math.abs(w.length - t.length) > 2) continue;
      if (withinTwo(t, w)) out.push([w, f]);
    }
  }
  out.sort((a, b) => b[1] - a[1]);
  const res = out.slice(0, 4).map(x => x[0]);
  if (NEAR_CACHE.size > 4000) NEAR_CACHE.clear();
  NEAR_CACHE.set(t, res);
  return res;
};
const stripAl = w => (w.length > 4 && w.startsWith('ال')) ? w.slice(2) : (w.length > 4 && w.startsWith('لل')) ? w.slice(2) : w;
// A Set per haystack, cached: the suggestion box fires on every keystroke, and building a RegExp per
// word per product was the whole cost of a search.
// A word test that allocates nothing per product. It used to keep a Set of words for every haystack
// it scored, which on the 128 MB box climbed past 80 MB over a few searches and got the whole process
// killed: the site answered 404 until it restarted, which a customer sees as "the search does nothing".
// One RegExp per distinct query word, kept in a small bounded map, tests the same thing with no
// per-row allocation at all.
const WHOLE_RE = new Map();
const WHOLE_RE_MAX = 300;
const wordRe = t => {
  let re = WHOLE_RE.get(t);
  if (re) return re;
  if (WHOLE_RE.size > WHOLE_RE_MAX) WHOLE_RE.clear();
  re = new RegExp('(?:^| )' + String(t).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?: |$)');
  WHOLE_RE.set(t, re);
  return re;
};
const wholeWord = (hay, t) => wordRe(t).test(String(hay));
// Words that turn a query word into a flavour when they open a product name.
const FLAVOUR_HOST = new Set(['جبنه', 'جبن', 'توست', 'كيك', 'بسكويت', 'بسكوت', 'شيبسي', 'شيبس', 'عصير', 'زبادي', 'صابون', 'صابونه',
  'شامبو', 'شوكولاته', 'مربي', 'حلاوه', 'ايس', 'ساندوتش', 'سندوتش', 'بيتزا', 'برجر', 'نودلز', 'فليكس', 'جيلي', 'مهلبيه', 'بسبوسه', 'طحينيه', 'لبن', 'حليب'].filter(w => w !== 'لبن' && w !== 'حليب'));
// Everything the scorer needs about a row, computed once and kept on the row object. The server caches the
// catalogue rows, so these survive between keystrokes.
const OWN_N = new WeakMap(), NAME_N = new WeakMap(), HAY_N = new WeakMap();
const latin = p => (/[a-z]/i.test(p.name_en || '') ? p.name_en : '');
const ownNorm = p => { let v = OWN_N.get(p); if (v === undefined) { v = norm([p.name_ar, p.name, latin(p), p.category, p.subcategory].filter(Boolean).join(' ')); OWN_N.set(p, v); } return v; };
const nameNorm = p => { let v = NAME_N.get(p); if (v === undefined) { v = norm([p.name_ar, p.name, latin(p)].filter(Boolean).join(' ')); NAME_N.set(p, v); } return v; };
const hayNorm = p => { let v = HAY_N.get(p); if (v === undefined) { v = norm([p.name, p.name_ar, p.name_en, p.category, p.subcategory, p.sku].join(' ')); HAY_N.set(p, v); } return v; };
// The same query is tokenised once per product otherwise, which is 15,000 allocations for one search
// and most of the garbage the box was making. A bounded map keeps it to one per keystroke.
const QT_CACHE = new Map();
const QT_MAX = 200;
const qtOf = q => {
  let ts = QT_CACHE.get(q);
  if (ts) return ts;
  if (QT_CACHE.size > QT_MAX) QT_CACHE.clear();
  ts = queryTokens(q).map(canonWord);
  QT_CACHE.set(q, ts);
  return ts;
};
const searchScore = (p, q) => {
  const enName = /[a-z]/i.test(p.name_en || '') ? p.name_en : '';   // an Arabic name_en is an ingredient label, never a name the customer can order by
  const own = ownNorm(p);
  // The product's own name, without its category: "V Cola" sits in a category called مياه غازية, and a
  // word that only appears in the category must not outrank a bottle of water that says مياه in its name.
  const nameOwn = nameNorm(p);
  const n = hayNorm(p) + ' ' + hayCanon(p);
  const ts = qtOf(q); if (!ts.length) return 0;
  // The pack form (the unit: أقراص, شراب, حقن) is a word the product carries: "بيسوبرولول اقراص" finds the tablet.
  const unitN = /^(أقراص|اقراص|شراب|حقن|كبسولات|لبوس|مرهم|كريم|قطرة|نقط|بخاخ|فوار)$/.test(p.unit || '') ? norm(p.unit) : '';
  let hits = 0, whole = 0, missed = 0;
  for (const t0 of ts) {
    // a spoken "و" glued to the next word ("وكلافولانيك") is the conjunction unless the shelf carries that very word
    const t = (t0.length > 4 && t0[0] === 'و' && !n.includes(t0)) ? t0.slice(1) : t0;
    if (unitN && t === unitN && !wholeWord(nameOwn, t)) { hits++; continue; }
    // A whole word in the product's own name beats a fragment inside a long description, which is what
    // made "عيش" surface baking paper and "توم" surface garlic-flavoured snacks.
    // A synonym counts exactly like the customer's own word: "لبن" must treat a shelf labelled حليب as
    // a whole-word hit, not a fragment, or "توست حليب" outranks the milk itself.
    const t2 = stripAl(t);
    // a near spelling of a word the shelf really carries counts like the word itself: بنادل, بانادول and
    // بنادول are one product to the customer, and he should not have to spell it right to find it.
    const near = nearWords(t2);
    const inName = wholeWord(nameOwn, t) || (t2 !== t && wholeWord(nameOwn, t2)) || near.some(w => wholeWord(nameOwn, w));
    if (inName) { hits++; whole++; }
    else if (wholeWord(own, t) || wholeWord(ownCanon(p), t) || (t2 !== t && (wholeWord(own, t2) || wholeWord(ownCanon(p), t2))) || near.some(w => wholeWord(own, w) || wholeWord(ownCanon(p), w))) hits += 0.6;
    // A short word buried inside another word is usually a different thing: "شطة" (chili) is not
    // "قشطة" (cream), and "زيت" (oil) is not "زيتون" (olives). It still counts, but far below a real hit.
    // Strict: a word that is not on the shelf under its own name is not a hit. No fragment inside another word,
    // no near spelling, no nearest name: the product is there or it is not.
    else missed++;
  }
  if (!hits) {
    // Suggestion path. The customer is still typing: "بارا" must reach باراسيتامول and "بر" must reach
    // بروفين. Every query word has to be a prefix of a word in the product's own name - a fragment in
    // the middle of a word is still not a hit, so "شطة" never suggests قشطة.
    const words = nameWords(p);
    if (!words.length) return 0;
    let firstPos = 99, ok = true;
    for (const t0 of ts) {
      const t = stripAl(t0);
      let best = -1;
      if (nearWords(t).some(w => words.includes(w))) { if (firstPos > 0) firstPos = 0; continue; }
      for (let i = 0; i < words.length; i++) {
        const w = stripAl(words[i]);
        if (w.startsWith(t) || words[i].startsWith(t0)) { best = i; break; }
      }
      if (best < 0) { ok = false; break; }
      if (best < firstPos) firstPos = best;
    }
    if (!ok) return 0;
    const wordCount = words.length;
    return (0.55 + 0.45 / (1 + firstPos)) * (1 / (1 + Math.max(0, wordCount - 3) * 0.12));
  }
  // A two-word query needs most of its words: "خافض حرارة" must not surface a glass mug because it
  // happens to contain "حراري".
  // Strict: every word the customer said must be on the product. A medicine asked with two words is not the
  // one-word neighbour that happens to share one of them.
  if (ts.length > 1 && missed > 0) return 0;
  // The customer's own word, unmapped, still counts for more than its synonym: "لبن" prefers a shelf
  // that actually spells it لبن over one that says حليب الشوفان.
  const rawBonus = ts.some(t => wholeWord(own, t)) ? 0.35 : 0;
  // Concise names rank first: a five-word product name that happens to contain the word is weaker evidence.
  const brevity = 1 / (1 + Math.max(0, own.split(' ').length - 3) * 0.12);
  let score = (hits / ts.length + (whole >= ts.length ? 1 : 0) + whole * 0.25 + rawBonus) * brevity;
  // A product that opens with another product's name is using the query word as a flavour, not as
  // the thing itself: "جبنة شيدر بالكمون" is cheese, "توست بالكمون" is toast, "زبادي بالقرفة" is yoghurt.
  const host = own.split(' ').slice(0, 2).find(w => FLAVOUR_HOST.has(w));
  if (host && !ts.some(t => t === host || stripAl(t) === host)) score *= 0.3;
  return score;
};

// Everyday grocery and household words. A query made only of these is a grocery query: it must land
// in the hypermarket before anything else, never on a pharmacy shelf that happens to share a word
// ("سكر" is sugar on the shelf and glucose in the hospital aisle).
// Everyday grocery and household words. A query made only of these is a grocery query: it must land
// in the hypermarket before anything else, never on a pharmacy shelf that happens to share a word
// ("سكر" is sugar on the shelf and glucose in the hospital aisle).
const GROCERY = new Set(('ارز رز مكرونه معكرونه شعيريه سباجيتي دقيق سميد سكر ملح زيت زيتون سمن زبده لبن حليب جبنه رومي بيضه بيض شاي نسكافيه قهوه شوكولاته بسكويت كيك مياه ميه عصير مشروب صابون مسحوق مناديل ورق تواليت منظف كلور مطهر سائل جلي اطباق خضار فاكهه طماطم بندوره خيار بطاطس بطاطا بصل توم كوسه باذنجان بتنجان فلفل جزر ليمون برتقان موز تفاح عنب فراوله مانجا فراخ دجاج لحوم لحمة بانيه سمك جمبري تونه سردين فول عدس لوبيا فاصوليا حمص رقاق عيش خبز توست حلاوه طحينيه مربي عسل خل صلصه كاتشب مايونيز مسترده بهارات كمون كزبره شطه قرفه زنجبيل').split(' ').map(norm));
const PHARMACY = new Set(('اقراص قرص كبسوله كبسولات شراب امبول حقن حقنه مرهم كريم لبوس قطره بخاخ فيتامين مضاد حيوي مسكن خافض حراره برشام لزقه شاش بلاستر سرنجه محلول سيروم مرطب').split(' ').map(norm));
const tokensOf = q => queryTokens(q).map(canonWord).map(w => (GROCERY.has(w) || PHARMACY.has(w)) ? w : stripAl(w));
const groceryQuery = q => { const t = tokensOf(q); return t.length > 0 && t.every(x => GROCERY.has(x)); };
const pharmacyQuery = q => tokensOf(q).some(x => PHARMACY.has(x));

// What is asked for decides the shelf. A meal is cooked food from a restaurant; the same word on a
// grocery shelf ("فراخ" raw) is a different thing, so the intent word settles which shop answers.
const RESTAURANT = new Set(('عشاء عشا غدا غداء فطار افطار فطور وجبه وجبات ساندوتش سندوتش ساندوتشات برجر برجرز بيتزا كشري شاورما شاورمه '
  + 'فلافل طعميه طعمية كبده كبدة مشويات مشوي منيو دليفري بروست فرايد كوردن ستيك ريزوتو باستا نودلز تاكو شيش طاووق حمام فته فتة اكل سلطه سلطات').split(' ').map(norm));
const restaurantQuery = q => queryTokens(q).map(canonWord).some(w => RESTAURANT.has(w) || RESTAURANT.has(stripAl(w)));
// A symptom is not a product name. "عايز حاجة للصداع" has to come back with painkillers, not with a sentence
// telling the customer to ask the pharmacist. Each row is [how he says it, what the shelf calls it].
const SYMPTOM_TERMS = [
  [/صداع|صدع|شقيقه|وجع راس|الم في الراس|الراس|راسي/, ['مسكن', 'مسكنات', 'باراسيتامول', 'ايبوبروفين', 'صداع']],
  [/برد|زكام|زكمه|رشح|انفلونزا|نزله/, ['برد', 'زكام', 'رشح', 'فيتامين سي']],
  [/كحه|سعال|حلق|زور|بلع/, ['كحه', 'شراب كحه', 'استحلاب', 'حلق']],
  [/مغص|اسهال|قولون|امساك|بطن|معدة|معده|حموضه/, ['مغص', 'اسهال', 'قولون', 'امساك', 'حموضه']],
  [/حرقان|بول|مسالك/, ['حرقان', 'مسالك', 'بول']],
  [/حساسيه|هرش|حكه|طفح/, ['حساسيه', 'مضاد هيستامين', 'لوراتادين']],
  [/ضغط/, ['ضغط', 'ضغط الدم']],
  [/سكر|سكري/, ['سكر', 'سكري', 'جلوكوز']],
  [/فيتامين|مناعه|تعب|ارهاق|ضعف/, ['فيتامين', 'فيتامينات', 'مكملات']],
  [/ضرس|اسنان|سن|لثه|تسوس/, ['اسنان', 'ضرس', 'معجون اسنان', 'غسول فم']],
  [/ترمس/, ['ترمس']],
  [/حراره|سخونيه|سخونه/, ['خافض حراره', 'ترمومتر', 'كمامه']],
  [/عين|نظر/, ['قطرة عين', 'عدسات', 'محلول عدسات']],
];
const symptomTerms = q => { const s = norm(q); const out = []; for (const [re, terms] of SYMPTOM_TERMS) if (re.test(s)) for (const t of terms) if (!out.includes(t)) out.push(t); return out; };
const matches = (p, q) => searchScore(p, q) > 0;
// ---------------------------------------------------------------------------------------------------
// The inverted index. Built once, at boot, from the catalogue rows, and kept: a search is then a
// handful of Map lookups instead of scoring 15,000 (or 50,000) names. Nothing is rebuilt per request
// and nothing grows with the number of searches, which is what used to take the 128 MB box down.
//
// token -> row indices, as Int32Array. Each product's words are normalised exactly as the scorer
// normalises them (alef/ya/ta-marbuta unified, diacritics and tatweel stripped), and both the raw
// word and its synonym canonical form are stored, so "بتنجان" and "باذنجان" land on the same rows.
//
// The index only narrows the candidates. Ranking is still done by searchScore, so a search returns
// the same order it always did; the index just stops it looking at rows that cannot possibly match.
const INDEX = { rows: null, post: new Map(), unit: new Map(), tokens: null, builtAt: 0, tokensCount: 0 };
const idxWords = r => norm([r.name, r.name_ar, (/[a-z]/i.test(r.name_en || '') ? r.name_en : ''), r.category, r.subcategory, r.sku].filter(Boolean).join(' ')).split(' ').filter(Boolean);
function buildIndex(rows) {
  const post = new Map(), unit = new Map();
  const add = (m, k, i) => { const a = m.get(k); if (!a) m.set(k, [i]); else if (a[a.length - 1] !== i) a.push(i); };
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const seen = new Set();
    for (const w of idxWords(r)) {
      for (const t of [w, canonWord(w), stripAl(w), canonWord(stripAl(w))]) {
        if (t && !seen.has(t)) { seen.add(t); add(post, t, i); }
      }
    }
    if (r.unit) add(unit, norm(r.unit), i);
  }
  // plain arrays become typed arrays once they stop growing: a third of the memory for the same ids
  const frozen = new Map();
  for (const [k, a] of post) frozen.set(k, Int32Array.from(a));
  for (const [k, a] of unit) if (!frozen.has(k)) frozen.set(k, Int32Array.from(a));
  const tokens = [...frozen.keys()].sort();
  INDEX.rows = rows; INDEX.post = frozen; INDEX.unit = unit; INDEX.tokens = tokens;
  INDEX.tokensCount = tokens.length; INDEX.builtAt = Date.now();
  return INDEX;
}
const clearIndex = () => { INDEX.rows = null; INDEX.post = new Map(); INDEX.unit = new Map(); INDEX.tokens = null; INDEX.tokensCount = 0; };
const indexStats = () => ({ rows: INDEX.rows ? INDEX.rows.length : 0, tokens: INDEX.tokensCount, postings: INDEX.post.size });
// Every token that starts with p, so the suggestion path ("بارا" -> باراسيتامول) still works.
function idxPrefix(p, out, budget) {
  const toks = INDEX.tokens; if (!toks) return;
  let lo = 0, hi = toks.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (toks[m] < p) lo = m + 1; else hi = m; }
  for (let i = lo, n = 0; i < toks.length && toks[i].startsWith(p); i++, n++) {
    const a = INDEX.post.get(toks[i]); if (a) for (let j = 0; j < a.length; j++) out.add(a[j]);
    if (n > budget) break;
  }
}
// The rows that could possibly score above zero for this query. A superset: the scorer still decides.
// The candidate set can come from an index that lives on disk instead of this Map: FTS5 in the
// database. The scorer and the synonyms stay exactly as they are; only where the candidate rows come
// from changes, and a provider that throws or finds nothing falls back to the in-memory index.
let CAND_PROVIDER = null;
const setCandidateProvider = fn => { CAND_PROVIDER = fn; };
function candidates(rows, q) {
  if (CAND_PROVIDER) {
    try { const out = CAND_PROVIDER(rows, q); if (out) return out; } catch (e) { /* fall through to the Map */ }
  }
  if (!INDEX.rows || INDEX.rows !== rows) return null;
  const ts = qtOf(q); if (!ts.length) return null;
  const ids = new Set();
  for (const t0 of ts) {
    // the scorer drops a spoken "و" glued to the next word ("وكلافولانيك"), so the candidates must too
    const bare = (t0.length > 4 && t0[0] === 'و') ? t0.slice(1) : t0;
    const base = stripAl(t0), base2 = stripAl(bare);
    for (const v of [t0, base, canonWord(t0), canonWord(base), bare, base2, canonWord(bare), canonWord(base2)]) {
      const a = INDEX.post.get(v); if (a) for (let j = 0; j < a.length; j++) ids.add(a[j]);
      idxPrefix(v, ids, 300);
    }
    // near spellings of both the word as typed and the word after the ال/و prefixes come off: the
    // scorer tests the stripped form, so "والكريمة" has to reach the rows its near word "كريم" is on
    for (const w of [...nearWords(base), ...nearWords(base2)]) { const a = INDEX.post.get(w); if (a) for (let j = 0; j < a.length; j++) ids.add(a[j]); }
    const u = INDEX.unit.get(norm(t0)); if (u) for (let j = 0; j < u.length; j++) ids.add(u[j]);
  }
  // row order, not discovery order: equal scores must tie-break exactly as a full scan does, so a
  // search returns the same list in the same order whether it came from the index or from a scan.
  const idxs = Array.from(ids).sort((a, b) => a - b);
  const out = new Array(idxs.length);
  for (let k = 0; k < idxs.length; k++) out[k] = rows[idxs[k]];
  return out;
}
const rankOnce = (rows, q) => {
  const cand = candidates(rows, q);
  const list = cand || rows;
  return list.map(r => [searchScore(r, q), r]).filter(([sc]) => sc > 0).sort((a, b) => b[0] - a[0]).map(([, r]) => r);
};
// A customer who types a brand and one extra word must still get the brand. "كلير اير" found nothing
// because every word had to be on the product, and "اير" is on none of them. So when the whole query
// finds nothing, answer with the first word that does find something: people lead with the thing they
// want and trail the word that describes it.
const searchRanked = (rows, q) => {
  const full = rankOnce(rows, q);
  if (full.length) return full;
  const ts = qtOf(q);
  if (ts.length < 2) return full;
  for (const t of ts) { const r = rankOnce(rows, t); if (r.length) return r; }
  return full;
};

// Source files carry markers the shop should never show: "(N/A)", "(CANCELLED)", stray spacing.
const cleanEn = s => String(s || '')
  .replace(/\((?:n\/a|cancelled|canceled|discontinued|illegal import|out of stock|new)\)/ig, ' ')
  .replace(/\s{2,}/g, ' ').replace(/[\s.·,\-]+$/, '').trim();
// A card's secondary line stays Arabic: the raw English category is a source artefact, not copy.
const arabicOnly = list => list.filter(x => x && /[\u0600-\u06FF]/.test(String(x)));


// Money is piasters everywhere in the data. The app writes Latin digits, two decimals only when the amount
// really has a fraction, thousands separated - the spoken answer must read exactly like the invoice under it.
function moneyNum(piasters) {
  const v = Math.round((piasters || 0)) / 100;
  const s = Number.isInteger(v) ? String(v) : v.toFixed(2);
  const [i, f] = s.split('.');
  return i.replace(/\B(?=(\d{3})+$)/g, ',') + (f ? '.' + f : '');
}

module.exports = { moneyNum, norm, FILLER, queryTokens, searchScore, matches, searchRanked, cleanEn, arabicOnly, setSynonyms, canonWord, setWordIndex, nearWords, oneEditApart, withinTwo, stripAl, symptomTerms, SYMPTOM_TERMS, SYNONYM_GROUPS, groceryQuery, pharmacyQuery, restaurantQuery, GROCERY, PHARMACY, RESTAURANT, buildIndex, clearIndex, indexStats, setCandidateProvider };
