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
const norm = s => String(s || '').toLowerCase().replace(/[\u064B-\u065F\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
  .replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/\s+/g, ' ').trim();

// Filler words Egyptian customers type around the actual product ("عايز حليب", "عندكم باراسيتامول؟").
const FILLER = new Set(['عايز', 'عاوز', 'عايزه', 'عاوزه', 'ممكن', 'عندكم', 'عندك', 'فين', 'هل', 'يا', 'لو', 'سمحت', 'من', 'في', 'ايه', 'بكام', 'كام', 'بكم',
  'سعر', 'اسعار', 'انا', 'محتاج', 'محتاجه', 'اريد', 'و', 'علي', 'عن', 'بتاع', 'منك', 'دي', 'ده', 'هو', 'هي', 'معايا', 'اكون', 'اجيب', 'بتاعك', 'عندكو', 'فيه', 'ال']);

const queryTokens = q => norm(q).replace(/[^\p{L}\p{N}\s]/gu, ' ').split(' ').filter(t => t.length > 1 && !FILLER.has(t));

// Scored match: any real product word matches (filler ignored), full overlap ranks first.
// Edit distance, used only as a fallback so a near-miss Arabic spelling still finds the same item
// (a customer typing الباراسيتامول as باراسيتامول or بارستامول must not be told it is a different drug).
const lev = (a, b) => {
  if (a === b) return 0; if (!a.length || !b.length) return Math.max(a.length, b.length);
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length];
};
const fuzzyHit = (hay, t) => {
  // Short words are never fuzzy: "حواء" and "حذاء" are one letter apart and mean different things.
  if (t.length < 5) return false;
  const budget = t.length >= 7 ? 2 : 1;
  for (const w of hay.split(' ')) { if (!w || Math.abs(w.length - t.length) > budget) continue; if (lev(w, t) <= budget) return true; }
  return false;
};
// Canonical haystack: the same words with every synonym replaced by its group's canonical form, so
// "بتنجان" finds "باذنجان" in either direction. Cached per row because the catalog is large.
const HAY_CACHE = new WeakMap();
const OWN_CACHE = new WeakMap();
const ownCanon = p => {
  if (OWN_CACHE.has(p)) return OWN_CACHE.get(p);
  const w = norm([p.name_ar, p.name, p.name_en].filter(Boolean).join(' ')).split(' ').filter(Boolean).map(canonWord).join(' ');
  OWN_CACHE.set(p, w); return w;
};
const hayCanon = p => {
  if (HAY_CACHE.has(p)) return HAY_CACHE.get(p);
  const words = norm([p.name, p.name_ar, p.name_en, p.category, p.subcategory, p.sku].filter(Boolean).join(' ')).split(' ').filter(Boolean);
  const h = words.map(canonWord).join(' ');
  HAY_CACHE.set(p, h); return h;
};
const stripAl = w => (w.length > 4 && w.startsWith('ال')) ? w.slice(2) : (w.length > 4 && w.startsWith('لل')) ? w.slice(2) : w;
const wholeWord = (hay, t) => new RegExp('(^|\\s)' + t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(\\s|$)').test(hay);
// Words that turn a query word into a flavour when they open a product name.
const FLAVOUR_HOST = new Set(['جبنه', 'جبن', 'توست', 'كيك', 'بسكويت', 'بسكوت', 'شيبسي', 'شيبس', 'عصير', 'زبادي', 'صابون', 'صابونه',
  'شامبو', 'شوكولاته', 'مربي', 'حلاوه', 'ايس', 'ساندوتش', 'سندوتش', 'بيتزا', 'برجر', 'نودلز', 'فليكس', 'جيلي', 'مهلبيه', 'بسبوسه', 'طحينيه', 'لبن', 'حليب'].filter(w => w !== 'لبن' && w !== 'حليب'));
const searchScore = (p, q) => {
  const own = norm([p.name_ar, p.name, p.name_en, p.category, p.subcategory].filter(Boolean).join(' '));
  // The product's own name, without its category: "V Cola" sits in a category called مياه غازية, and a
  // word that only appears in the category must not outrank a bottle of water that says مياه in its name.
  const nameOwn = norm([p.name_ar, p.name, p.name_en].filter(Boolean).join(' '));
  const n = norm([p.name, p.name_ar, p.name_en, p.category, p.subcategory, p.sku].join(' ')) + ' ' + hayCanon(p);
  const ts = queryTokens(q).map(canonWord); if (!ts.length) return 0;
  let hits = 0, fuzzy = 0, whole = 0;
  for (const t of ts) {
    // A whole word in the product's own name beats a fragment inside a long description, which is what
    // made "عيش" surface baking paper and "توم" surface garlic-flavoured snacks.
    // A synonym counts exactly like the customer's own word: "لبن" must treat a shelf labelled حليب as
    // a whole-word hit, not a fragment, or "توست حليب" outranks the milk itself.
    const t2 = stripAl(t);
    const inName = wholeWord(nameOwn, t) || (t2 !== t && wholeWord(nameOwn, t2));
    if (inName) { hits++; whole++; }
    else if (wholeWord(own, t) || wholeWord(ownCanon(p), t) || (t2 !== t && (wholeWord(own, t2) || wholeWord(ownCanon(p), t2)))) hits += 0.6;
    // A short word buried inside another word is usually a different thing: "شطة" (chili) is not
    // "قشطة" (cream), and "زيت" (oil) is not "زيتون" (olives). It still counts, but far below a real hit.
    else if (n.includes(t) || (t2 !== t && n.includes(t2))) hits += t.length <= 3 ? 0.2 : 0.8;
    else if (fuzzyHit(n, t)) { hits += 0.5; fuzzy++; }
  }
  if (!hits) return 0;
  // A two-word query needs most of its words: "خافض حرارة" must not surface a glass mug because it
  // happens to contain "حراري".
  if (ts.length > 1 && hits < Math.ceil(ts.length * 0.6)) return 0;
  // The customer's own word, unmapped, still counts for more than its synonym: "لبن" prefers a shelf
  // that actually spells it لبن over one that says حليب الشوفان.
  const rawBonus = queryTokens(q).some(t => wholeWord(own, t)) ? 0.35 : 0;
  // Concise names rank first: a five-word product name that happens to contain the word is weaker evidence.
  const brevity = 1 / (1 + Math.max(0, own.split(' ').length - 3) * 0.12);
  let score = (hits / ts.length + (whole >= ts.length ? 1 : 0) + whole * 0.25 + rawBonus - (fuzzy ? 0.3 : 0)) * brevity;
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
const matches = (p, q) => searchScore(p, q) > 0;
const searchRanked = (rows, q) => rows.map(r => [searchScore(r, q), r]).filter(([sc]) => sc > 0).sort((a, b) => b[0] - a[0]).map(([, r]) => r);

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

module.exports = { moneyNum, norm, FILLER, queryTokens, searchScore, matches, searchRanked, cleanEn, arabicOnly, setSynonyms, canonWord, SYNONYM_GROUPS, groceryQuery, pharmacyQuery, restaurantQuery, GROCERY, PHARMACY, RESTAURANT };
