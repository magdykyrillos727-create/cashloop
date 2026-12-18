// The shopping assistant: turns "عايز أعمل مكرونة بشاميل" (or a plain product question) into a
// ready basket from one store, priced from the live catalog, with a one-line answer in Egyptian
// Arabic. Prices always come from the catalog, never from the model.
const TXT = require('./text');
const { norm, canonWord, queryTokens, searchRanked } = TXT;
const IMG = require('./images');
const C = require('./core');
const { MEALS, SYMPTOMS, detectMeal, looksLikeCooking, detectSymptom, mentionsSick, mentionsChild, norm: mnorm } = require('./meals');

const FOOD_SECTORS = ['hyper', 'restaurant'];
// One short line of warmth, then straight to the answer. Never more than a line, never a delay.
const EMPATHY_SELF = ['ألف سلامة عليك', 'ألف سلامة، ربنا يشفيك', 'سلامتك، ألف سلامة'];
const EMPATHY_OTHER = ['ألف سلامة على اللي تعبان عندك', 'ألف سلامة له، ربنا يشفيه', 'ألف سلامة عليكم'];
// A stable seed per text, so the same question does not always get the same sentence, and two answers
// in a row never open the same way. The facts are fixed; only the wording moves.
const seedOf = s => { let h = 7; for (const ch of String(s || '')) h = (h * 31 + ch.codePointAt(0)) % 100003; return h; };
let said = 0;
const vary = (arr, seed = '') => arr[(seedOf(seed) + (said++)) % arr.length];
const pick = (arr, seed) => vary(arr, seed);
// Every basket suggestion ends with this ask. The assistant never orders; the customer confirms in the cart.
const CONFIRM_LINES = ['راجع السلة واضغط تأكيد', 'بص على السلة وأكد لو عاجبك', 'راجعها في السلة وبعدين أكد', 'شوف السلة الأول وأكد الطلب'];
const CONFIRM_LINE = CONFIRM_LINES[0];
// Said instead of a medicine basket when the pharmacy mode is off: no drug, no dose, no cart.
const PHARMACIST_LINE = 'الحاجات دي الصيدلي يساعدك فيها. اكتب اسم الدوا اللي بتاخده أو اللي الدكتور كتبه، وأنا أدوّر عليه في الصيدلية وأجيبه ببياناته وسعره.';
// A child request: the basket, then where to take it. The consultation is offered, never required, and
// the order goes through either way.
const DOSE_LINE = 'الأفضل ترجع للصيدلي أو لدكتور متخصص. الاستشارة مع دكتور متخصص متاحة في التطبيق وبتتحاسب من رصيد المحفظة أو كاش، وتقدر تكمل الطلب عادي من غير استشارة.';
const CONFIRM_WORDS = ['أكد', 'اكد', 'تأكيد', 'تاكيد', 'اتمم', 'أتمم', 'خلص', 'confirm', 'ok', 'تمام كده'];
// prices are piasters: a price that is not a whole pound keeps its piasters (4.50 must never read as 5)
const money = p => `${TXT.moneyNum(p)} جنيه`;
const AR_NUM = n => Number(n || 0).toLocaleString('en-US');
// Egyptian Arabic counted noun: صنف واحد / صنفين / ٣ أصناف / ١١ صنف
const itemsWord = n => (n === 1 ? 'صنف واحد' : n === 2 ? 'صنفين' : n <= 10 ? `${AR_NUM(n)} أصناف` : `${AR_NUM(n)} صنف`);

// The shelf is read whole for every question. It does not change between two questions in the same
// minute, so it is kept for one: the same rows, a copy of them, and a fresh read after that.
const CAT_CACHE = new Map();
const CAT_TTL_MS = 60000;
function catalog(db, sectors) {
  const key = sectors ? sectors.join(',') : '*';
  const hit = CAT_CACHE.get(key);
  if (hit && Date.now() - hit.at < CAT_TTL_MS) return hit.rows.slice();
  const rows = db.prepare(`SELECT p.id product_id, p.sku, p.name, p.name_ar, p.name_en, p.category, p.subcategory, p.unit, p.emoji, p.image_url,
      COALESCE(sp.price,p.price) price, sp.merchant_id, m.name merchant_name, m.sector, m.show_cashback, m.cashback_bp
    FROM products p JOIN store_products sp ON sp.product_id=p.id JOIN merchants m ON m.id=sp.merchant_id
    WHERE m.active=1 AND p.active=1 AND p.controlled=0 AND COALESCE(sp.in_stock,1)=1`).all();
  const out = sectors ? rows.filter(r => sectors.includes(r.sector)) : rows;
  CAT_CACHE.set(key, { at: Date.now(), rows: out });
  return out.slice();
}

// How well one catalog row answers one ingredient. A whole-name hit beats a word inside a name,
// and a plain ingredient beats a prepared dish that happens to mention it: for a béchamel the
// customer wants flour, not tortilla bread, and milk, not a tea-flavoured milk drink.
const PREPARED = /(ستيكس|ستيك|محشي|محشى|جاهز|مجمد|مجمّد|مقلي|مقلى|شيبسي|كيك|بسكويت|حلو|كرواسون|دوناتس|ساندوتش|سندوتش|برجر|بيتزا|شوربه|شوربة|مشروب|عصير|نسكافيه|قهوه|قهوة|شاي|حليب شاي|راب|رايب|جيلي|ايس كريم|بوظه|بوظة|شوكولاته|شوكولاتة|مربى|عسل|صوص|مايونيز|كاتشب|فطير|معجنات|بانيه|كفته|كفتة|سجق|لانشون|بسطرمه|بسطرمة|مخلل|زيتون|مكسرات|تسالي|حلوى|مهلبيه|مهلبية|ام علي|أم علي|بسبوسه|بسبوسة|قطايف|كنافه|كنافة|رنجه|رنجة|مدخن|مدخنة|سردين|سناك|شيبس|دقه|دقة|توابل جاهزة)/;
// A pack the family cannot use for one dish: 2 kg and up is wholesale, not a cooking pack.
const BULK = /(\b[2-9]|\b[1-9][0-9])\s*(كجم|كيلو|كيلوجرام|لتر)/;
// The ingredient has to be what the product IS, not a flavour it mentions: "جبنة بالزبدة" is cheese,
// not butter, and "رنجة في زيت" is herring, not oil. So the word must sit in the head of the name.
function ingredientScore(row, terms, avoid, require, spec_max, ownLen) {
  const rawName = [row.name_ar, row.name].filter(Boolean).join(' ');
  const arName = norm(rawName);
  const enName = norm(row.name_en || '');
  const hay = norm([row.name, row.name_ar, row.name_en, row.category, row.subcategory].join(' '));
  const words = arName.split(' ').filter(Boolean);
  const arabic = /[\u0600-\u06FF]/.test(arName);
  // A ready dish is never the ingredient. The pharmacy is the exception: there شراب is a syrup and
  // جاهز is a pack, not a cooked meal.
  if (arabic && row.sector !== 'pharmacy' && PREPARED.test(arName)) return 0;
  const hit = re => re.test(arName) || re.test(rawName);      // the regexes are written the way the shop writes, with ة
  if (avoid && hit(avoid)) return 0;                          // the wrong form of the right thing: green fava for dried, date milk for milk
  if (require && !hit(require)) return 0;                     // cheese is not eggplant just because both can be رومي
  let best = 0;
  for (let ti = 0; ti < terms.length; ti++) {
    const t = terms[ti];
    const nt = norm(t);
    if (!nt || nt.length < 2 || !hay.includes(nt)) continue;
    // the term may be more than one word: "فلفل رومي" has to appear as those two words in a row
    const tw = nt.split(' ');
    let idx = -1;
    for (let i = 0; i + tw.length <= words.length; i++) {
      if (tw.every((w, k) => words[i + k] === w || words[i + k].replace(/^ال/, '') === w)) { idx = i; break; }
    }
    if (idx < 0) {
      // The English name is used only for a product that has no Arabic name to read.
      if (arabic) continue;
      const en = enName.split(' ').filter(Boolean);
      if (!en.includes(nt)) continue;
      idx = 0;
    }
    if (idx > 2) continue;                                   // the ingredient is not the subject of the name
    if (idx > 0 && (words[idx - 1] === 'في' || words[idx - 1] === 'مع')) continue;
    // terms are listed most specific first: "رومي" beats the generic "جبنة", "موزاريلا" beats both.
    // Only the ingredient's own words count; the English aliases are never more specific than they are.
    const rank = ownLen ? Math.max(0, ownLen - ti) : 0;
    let sc = nt.length * 2 + (idx === 0 ? 34 : 16) + rank * 12;
    if (arName === nt) sc += 60;
    // a cooking pack, not a wholesale sack: the size in the unit line decides
    const size = gramsOf(row);
    if (size > 1800) continue;
    if (spec_max && size > spec_max) continue;
    if (size >= 150 && size <= 1500) sc += 8;
    best = Math.max(best, sc);
  }
  return best;
}

// Best product for one ingredient among the rows of a single store. A normal cooking pack wins:
// among equally good matches the one closest to the middle of the price range is chosen, so the
// basket is neither a sachet nor a wholesale sack.
// Pack size in grams/millilitres from the unit line or the name; 0 when it cannot be read.
function gramsOf(row) {
  const unit = norm(String(row.unit || '')).trim();
  const t = norm(unit + ' ' + (row.name_ar || row.name || ''));
  const m = t.match(/(\d+(?:\.\d+)?)\s*(كجم|كيلو|كيلوجرام|جم|جرام|لتر|مل)/);
  // "لبن كامل الدسم | لتر" is a one-litre pack even though no number is written
  if (!m) return /^(كجم|كيلو|كيلوجرام|لتر|جم|جرام|مل)$/.test(unit) ? 1000 : 0;
  const n = parseFloat(m[1]);
  return /كجم|كيلو|كيلوجرام|لتر/.test(m[2]) ? n * 1000 : n;
}
const childForm = (row, terms) => {
  const n = mnorm([row.name_ar, row.name].filter(Boolean).join(' '));
  return (terms || []).some(t => n.includes(mnorm(t)));
};
function bestIn(rows, spec, child = false, childOnly = false) {
  const cands = [];
  for (const r of rows) {
    let sc = ingredientScore(r, [...(spec.terms || []), ...(spec.en || [])], spec.avoid, spec.require, spec.maxGrams, (spec.terms || []).length);
    if (sc && child && Array.isArray(spec.child)) {
      // The child form is a pack type, not the subject of the name: شراب and لبوس can sit anywhere
      // in "بارامول ١٢٠ مجم/٥ مل شراب", so this test reads the whole name.
      const childHit = childForm(r, spec.child);
      // child-only: a child never gets the adult pack, not even when nothing else matches
      if (childOnly && !childHit) continue;
      sc += childHit ? 30 : -20;   // a child at home: the children's version wins, the adult one only as a last resort
    }
    if (sc) cands.push({ r, sc });
  }
  if (!cands.length) return null;
  const top = Math.max(...cands.map(c => c.sc));
  const near = cands.filter(c => c.sc >= top - 6);
  if (near.length === 1) return near[0].r;
  // a cooking amount, not a wholesale sack: the pack closest to what one dish needs, then the cheaper one
  if (spec.targetGrams) {
    const t = spec.targetGrams;
    const dist = c => { const g = gramsOf(c.r); return g ? Math.abs(Math.log(g / t)) : 0.7; };
    near.sort((a, b) => dist(a) - dist(b) || a.r.price - b.r.price);
    return near[0].r;
  }
  // the plainest name wins: "أرز مصري" over "أرز بسمتي فاخر ٥ كيلو مع كيس"
  near.sort((a, b) => norm(a.r.name_ar || a.r.name || '').split(' ').length - norm(b.r.name_ar || b.r.name || '').split(' ').length);
  // a family buys the ordinary pack: among equally good matches, the plainest name that is not a
  // single sachet. Price only breaks a tie between two equally plain names.
  const prices = near.map(c => c.r.price).sort((a, b) => a - b);
  const median = prices[Math.floor(prices.length / 2)];
  const plainest = near[0];
  const sameLength = near.filter(c => norm(c.r.name_ar || c.r.name || '').split(' ').length === norm(plainest.r.name_ar || plainest.r.name || '').split(' ').length);
  const normal = sameLength.filter(c => c.r.price >= median * 0.45).sort((a, b) => a.r.price - b.r.price)[0];
  return (normal || plainest).r;
}

function line(row, qty) {
  return {
    product_id: row.product_id, sku: row.sku, name: row.name, name_ar: row.name_ar, name_en: row.name_en,
    unit: row.unit || '', emoji: row.emoji || '📦', qty: qty || 1, in_stock: 1,
    image_url: IMG.withPhoto(row, row.sector).image_url, image_fallback: IMG.withPhoto(row, row.sector).image_fallback,
    price: row.price, price_on_request: row.price_on_request ? 1 : 0, line_total: row.price * (qty || 1),
    merchant_id: row.merchant_id, merchant_name: row.merchant_name,
  };
}

// One basket = one store, because an order in this app belongs to a single merchant.
// The store that covers the most ingredients wins; ties go to the cheaper basket.
function pickMerchant(rows, specs, opts = {}) {
  const byMerchant = new Map();
  for (const r of rows) {
    if (!byMerchant.has(r.merchant_id)) byMerchant.set(r.merchant_id, { id: r.merchant_id, name: r.merchant_name, rows: [] });
    byMerchant.get(r.merchant_id).rows.push(r);
  }
  let best = null;
  for (const m of byMerchant.values()) {
    const found = [];
    let total = 0;
    for (const spec of specs) {
      const p = bestIn(m.rows, spec, opts.child, opts.childOnly);
      if (!p) continue;
      found.push({ spec, product: p });
      total += p.price * (spec.qty || 1);
    }
    const cand = { ...m, found, total, covered: found.length };
    if (!best || cand.covered > best.covered || (cand.covered === best.covered && cand.total < best.total)) best = cand;
  }
  return best;
}

function basketFromSpecs(db, specs, sectors, opts = {}) {
  const rows = catalog(db, sectors);
  if (!rows.length) return { merchant_id: null, merchant_name: '', items: [], total: 0, missing: specs.map(s => s.ar) };
  const m = pickMerchant(rows, specs, opts);
  if (!m) return { merchant_id: null, merchant_name: '', items: [], total: 0, missing: specs.map(s => s.ar) };
  const items = m.found.map(f => line(f.product, f.spec.qty || 1));
  const missing = specs.filter(s => !m.found.some(f => f.spec === s)).map(s => s.ar);
  return { merchant_id: m.id, merchant_name: m.name, items, total: items.reduce((a, i) => a + i.line_total, 0), missing,
    show_cashback: m.rows[0].show_cashback, cashback_bp: m.rows[0].cashback_bp };
}

// Plain question -> the closest products, still grouped into one store's basket.
// A sentence can name several things at once ("بيض وجبنة"), and each one has to be found on its own:
// no single product is ever required to contain every word of the sentence.
const termsOf = q => {
  const parts = String(q || '').split(/\s+و(?=\S)|\s*[,،+]\s*|\s+مع\s+/).map(t => t.trim()).filter(t => t.length > 1);
  return parts.length > 1 ? parts : [String(q || '').trim()];
};

// The basket for a plain request. Three things decide it, in this order:
//  1. where the word belongs, so "سكر" is sugar in the hypermarket and not glucose in the pharmacy;
//  2. how well each row really answers the word, so a weak look-alike never rides along with a real hit;
//  3. which store can answer the most of what was asked, so one invoice comes from one shop.

// One word is ranked once. The shelf does not change inside a few minutes, so the ranking of a word is
// the same for the next hundred questions: the answer is kept, by word and by shelf, and reused.
const RANK_CACHE = new Map();
const RANK_TTL_MS = 3600000;
function rankedCached(rows, term, sectors, byId) {
  const key = (sectors ? sectors.join(',') : '*') + '|' + term;
  const hit = RANK_CACHE.get(key);
  if (hit && Date.now() - hit.at < RANK_TTL_MS) return hit.ids.map(id => byId.get(id)).filter(Boolean);
  const ranked = searchRanked(rows, term);
  RANK_CACHE.set(key, { at: Date.now(), ids: ranked.map(r => r.product_id) });
  return ranked;
}
function basketFromQuery(db, q) {
  const grocery = TXT.groceryQuery(q), pharm = TXT.pharmacyQuery(q), meal = TXT.restaurantQuery(q);
  // A meal word wins: "عايز برجر" is a restaurant order, not a frozen patty on a hypermarket shelf.
  const routed = meal ? ['restaurant'] : grocery && !pharm ? ['hyper'] : pharm && !grocery ? ['pharmacy'] : null;
  const first = solveBasket(db, q, routed);
  // The shelf a word points at is a guess. When that shelf comes back empty the same words are searched on
  // every shelf before the customer is told the shop does not have it: "آكس بخاخ" reads like a pharmacy name
  // but it is on the hypermarket shelf, and "وصفة إيفا" is a shampoo, not a dish.
  if (!first.items.length && routed) {
    const wide = solveBasket(db, q, null);
    if (wide.items.length) return wide;
  }
  // A dose glued to the name ("ايلونفا 150مكجم/0") is not the product name: the longest plain word is.
  if (!first.items.length && /\d/.test(q)) {
    const words = String(q).split(/\s+/).filter(w => /[\u0600-\u06FF]/.test(w) && !/\d/.test(w) && w.length >= 3);
    const longest = words.sort((a, b) => b.length - a.length)[0];
    if (longest && longest !== q) {
      const w = solveBasket(db, longest, null);
      if (w.items.length) return w;
    }
  }
  return first;
}
function solveBasket(db, q, sectors) {
  const rows = catalog(db, sectors);
  const terms = termsOf(q);
  const byId = new Map(rows.map(r => [r.product_id, r]));
  const per = terms.map(t => {
    const ranked = rankedCached(rows, t, sectors, byId);
    if (!ranked.length) return [];
    const top = TXT.searchScore(ranked[0], t);
    // only rows that answer the word nearly as well as the best one: everything else is a different thing
    return ranked.filter(r => TXT.searchScore(r, t) >= top * 0.72).slice(0, 12);
  });
  if (!per.some(list => list.length)) return { merchant_id: null, merchant_name: '', items: [], total: 0, missing: terms };
  const byMerchant = new Map();
  per.forEach((list, i) => {
    for (const r of list) {
      if (!byMerchant.has(r.merchant_id)) byMerchant.set(r.merchant_id, { rows: [], score: 0, covered: new Set() });
      const m = byMerchant.get(r.merchant_id);
      if (!m.covered.has(i)) { m.covered.add(i); m.score += TXT.searchScore(r, terms[i]); }
      m.rows.push({ row: r, term: i });
    }
  });
  let best = null;
  for (const [id, m] of byMerchant) {
    const first = m.rows[0].row;
    const cand = { merchant_id: id, merchant_name: first.merchant_name, covered: m.covered.size, score: m.score,
      show_cashback: first.show_cashback, cashback_bp: first.cashback_bp, rows: m.rows };
    if (!best || cand.covered > best.covered || (cand.covered === best.covered && cand.score > best.score)) best = cand;
  }
  const items = [], seen = new Set();
  const add = r => {
    const key = mnorm(r.name_ar || r.name || '').replace(/\s+/g, ' ');
    if (seen.has(r.product_id) || (key && seen.has('n:' + key))) return;
    seen.add(r.product_id); if (key) seen.add('n:' + key);
    items.push(line(r, 1));
  };
  if (terms.length === 1) {
    // one thing asked for: a few real choices from that shelf, never the whole shelf
    for (const r of per[0].filter(r => r.merchant_id === best.merchant_id).slice(0, 4)) add(r);
  } else {
    // several things asked for: one line for each thing, in the order they were asked
    for (let i = 0; i < terms.length; i++) {
      const hit = best.rows.find(x => x.term === i);
      if (hit) add(hit.row);
    }
  }
  if (!items.length) return { merchant_id: null, merchant_name: '', items: [], total: 0, missing: terms };
  const total = items.reduce((a, i) => a + i.line_total, 0);
  const missing = terms.filter((t, i) => !best.rows.some(x => x.term === i));
  return { merchant_id: best.merchant_id, merchant_name: best.merchant_name, items, total, missing,
    show_cashback: best.show_cashback, cashback_bp: best.cashback_bp };
}

// A symptom request that also names a product ("عندي برد عايز بنادول") is a product lookup: the
// symptom words are taken out and what is left has to name a product, word for word.
const SYMPTOM_WORDS = new Set(SYMPTOMS.flatMap(s => s.triggers).map(mnorm));
// Words that describe who is ill or how, never which product: "عندي برد عايز بنادول" names بنادول.
const SYMPTOM_NOISE = new Set(['عندي', 'عندنا', 'عنده', 'عندها', 'معايا', 'محتاج', 'محتاجه', 'عايز', 'عايزه', 'حاجه', 'دوا', 'علاج',
  'من', 'غير', 'بدون', 'من غير', 'كمان', 'شويه', 'بسبب', 'بخصوص', 'مش', 'بلاش',
  'ابني', 'ابنى', 'بنتي', 'بنتى', 'ولدي', 'ولدى', 'طفل', 'طفله', 'طفلة', 'رضيع', 'بيبي', 'عيل', 'عيلي', 'انا', 'هو', 'هي', 'فيه', 'في']);
function namedProductBasket(db, query) {
  // The symptom word arrives with its own prefix ("للبرد", "للألم"): strip it before deciding whether a
  // product was actually named, or a symptom request turns into a search for a product called برد.
  const bare = w => mnorm(w).replace(/^(وال|بال|كال|فال|لل|ال)/, '');
  const rest = queryTokens(query).filter(t => !SYMPTOM_WORDS.has(mnorm(t)) && !SYMPTOM_WORDS.has(bare(t))
    && !SYMPTOM_NOISE.has(mnorm(t)) && !SYMPTOM_NOISE.has(bare(t))).join(' ');
  if (!rest) return null;
  const basket = basketFromQuery(db, rest);
  if (!basket || !basket.items.length) return null;
  // Only a real word can name a product: "من غير دوا" is not a product called غير.
  const words = rest.split(' ').filter(w => w.length >= 3);
  const top = basket.items[0];
  const name = mnorm([top.name_ar, top.name].filter(Boolean).join(' '));
  const nameWords = name.split(' ').map(canonWord);
  // A brand the catalogue spells differently still names the product: "بنادول" is باراسيتامول on the shelf.
  const named = words.every(w => {
    const c = canonWord(mnorm(w));
    return nameWords.includes(c) || name.includes(c) || name.includes(mnorm(w));
  });
  return named ? basket : null;
}

// What the customer will earn back on this basket. Regulated stores (the pharmacy) never say it.
function cashbackOf(basket) {
  if (!basket || !basket.show_cashback || !basket.cashback_bp || !basket.total) return 0;
  return C.pct(basket.total, basket.cashback_bp);
}

// What the customer actually gets, named the way a person would name it: "مكرونة، شعيرية، وكمان 2 غيرهم".
function nameList(items) {
  const names = items.map(i => (i.name_ar || i.name || '').trim()).filter(Boolean);
  if (!names.length) return '';
  if (names.length === 1) return names[0];
  if (names.length === 2) return `${names[0]} و${names[1]}`;
  const head = names.slice(0, 3).join('، ');
  const rest = names.length - 3;
  return rest > 0 ? `${head}، وكمان ${AR_NUM(rest)} غيرهم` : `${head.slice(0, head.lastIndexOf('،'))} و${names[2]}`;
}

// The one-line answer. Always carries the real total and the real store, and names what is missing.
// It is built from the items that were actually found, so two answers are never the same sentence with
// a different number in it, and it never reads out field names or a list of labels.
function answerFor({ meal, basket, intent, q = '' }) {
  const n = basket.items.length, miss = basket.missing || [];
  const store = basket.merchant_name || '';
  const names = nameList(basket.items);
  if (!n) {
    if (meal) return vary([
      `مكونات ${meal.name} مش كلها عندنا دلوقتي. قولي المكوّن اللي ناقصك وأنا أدوّر عليه.`,
      `${meal.name} محتاجة حاجات مش موجودة في الكتالوج دلوقتي. اكتب المكوّن وأنا أشوفه.`,
    ], q);
    return vary([
      'مفيش حاجة بالاسم ده عندنا. جرّب كلمة تانية، زي "لبن" أو "مكرونة".',
      'دورت ومفيش نتايج بالاسم ده. ممكن تقولي بشكل تاني؟',
      'مالقيتش حاجة بالاسم ده. اكتبه بشكل تاني وأنا أدوّر تاني.',
    ], q);
  }
  if (meal) {
    const total = meal.ingredients.length;
    if (!miss.length) return vary([
      `${meal.name} لـ${AR_NUM(meal.serves || 4)} أفراد: كل المكونات (${AR_NUM(total)}) موجودة في ${store}، والكل بـ${money(basket.total)}.`,
      `جبتلك ${meal.name} كاملة من ${store}: ${AR_NUM(total)} مكونات بـ${money(basket.total)}، تكفي ${AR_NUM(meal.serves || 4)}.`,
      `${store} فيه كل حاجة لـ${meal.name}، ${AR_NUM(total)} مكونات بإجمالي ${money(basket.total)}.`,
    ], q);
    return vary([
      `${meal.name}: لقيت ${AR_NUM(n)} من ${AR_NUM(total)} مكونات في ${store} بـ${money(basket.total)}، وناقص ${miss.join(' و')}.`,
      `مكونات ${meal.name} اللي عندنا في ${store} بـ${money(basket.total)}، وفاضل ${miss.join(' و')}.`,
    ], q);
  }
  const por = basket.items.filter(i => i.price_on_request).length;
  if (por) return vary([
    `لقيتلك ${names} في ${store}. ${por === 1 ? 'واحد منهم سعره عند الطلب' : `${AR_NUM(por)} منهم سعرهم عند الطلب`}، والصيدلي يأكده قبل الطلب.`,
    `${store} عنده ${names}، بس ${por === 1 ? 'فيه صنف سعره عند الطلب' : `فيه ${AR_NUM(por)} أصناف سعرهم عند الطلب`} والصيدلي هو اللي يأكده.`,
  ], q);
  if (intent === 'recommend') return n === 1 ? vary([
    `من ${store} أنصحك بـ${names}، بـ${money(basket.total)}.`,
    `اخترتلك من ${store}: ${names}، سعره ${money(basket.total)}.`,
  ], q) : vary([
    `من ${store} أنصحك بـ${names}، الكل بـ${money(basket.total)}.`,
    `اخترتلك من ${store}: ${names}، يطلعوا ${money(basket.total)} لو خدت الكل.`,
    `${store} فيه ${names}، وإجماليهم ${money(basket.total)}.`,
  ], q);
  if (n === 1) return vary([
    `لقيتلك ${names} في ${store} بـ${money(basket.total)}.`,
    `${store} عنده ${names} بـ${money(basket.total)}.`,
    `${names} موجود في ${store}، سعره ${money(basket.total)}.`,
    `أه، ${names} عند ${store} بـ${money(basket.total)}.`,
  ], q);
  return vary([
    `لقيتلك ${names} في ${store}، ${money(basket.total)} للكل.`,
    `${store} عنده ${names}، ويطلعوا ${money(basket.total)} مع بعض.`,
    `دورت في ${store} ولقيت ${names}، الحساب ${money(basket.total)}.`,
    `${names} موجودين في ${store}، ${money(basket.total)} لو خدت الكل.`,
    `أه، ${store} فيه ${names}، وإجماليهم ${money(basket.total)}.`,
  ], q);
}

function shape({ intent, meal, basket, answer, mode, note }) {
  const hasBasket = basket.items.length > 0;
  // Cashback per line so a card can show what that item brings back. Integer piasters only, and the
  // rounding difference sits on the largest line so the cards add up to the total exactly.
  const totalCb = cashbackOf(basket);
  if (totalCb && basket.items.length) {
    basket.items.forEach(i => { i.cashback = Math.floor((i.line_total * basket.cashback_bp) / 10000); });
    const diff = totalCb - basket.items.reduce((a, i) => a + i.cashback, 0);
    if (diff) { const big = basket.items.reduce((a, b) => (b.line_total >= a.line_total ? b : a), basket.items[0]); big.cashback += diff; }
  } else {
    basket.items.forEach(i => { i.cashback = 0; });
  }
  return {
    mode, intent,
    answer: hasBasket ? `${answer}${cashbackOf(basket) > 0 ? ' ' + vary([`وهيرجعلك ${money(cashbackOf(basket))} على المحفظة.`,
      `وكمان ${money(cashbackOf(basket))} كاش باك على المحفظة.`, `ويتحسبلك ${money(cashbackOf(basket))} كاش باك.`], answer) : ''} ${vary(CONFIRM_LINES, answer)}.` : answer,
    confirm_line: hasBasket ? CONFIRM_LINE : null,
    needs_confirm: hasBasket,
    meal: meal ? meal.name : null,
    serves: meal ? meal.serves || 4 : null,
    merchant: basket.merchant_id ? { id: basket.merchant_id, name: basket.merchant_name } : null,
    items: basket.items,
    total: basket.total,
    cashback: cashbackOf(basket),
    show_cashback: basket.show_cashback == null ? 1 : basket.show_cashback,
    missing: basket.missing || [],
    results: basket.items, // older clients read `results`
    ...(note ? { note } : {}),
  };
}

// Ask the model for the ingredient list of a dish the local table does not know.
// Strict JSON out; any failure just returns null and the caller falls back to plain search.
async function expandWithModel(q, { key, models }) {
  if (!key) return null;
  // A health question never leaves the phone: no symptom, no medicine and no consultation text goes into a
  // model request, free tier or otherwise. The rule path answers those without the model.
  if (detectSymptom(q) || /(الم|صداع|سخون|حرار|برد|كحه|كحة|زور|بطن|اسهال|إسهال|ترجيح|ترجيع|دوخ|ضغط|سكر|التهاب|حساسي|حمل|حامل|دورة|دوره|طفل|رضيع|ابني|بنتي)/.test(mnorm(q))) return null;
  const prompt = `انت مساعد مشتريات في Cash Loop، متجر مصري. اتكلم عامية مصرية دافية وبسيطة، زي صاحب بقالة بيساعد جاره، مش كول سنتر.
قواعد الكلام:
- لو العميل قال إنه تعبان أو مريض أو عنده حد مريض في البيت: ابدأ بسطر واحد دافي زي "ألف سلامة عليك" أو "ألف سلامة على اللي تعبان عندك"، وبعدين كمّل على طول. ممنوع تبالغ أو تطول.
- لو الحالة لطفل (ابني/بنتي/طفل/رضيع): اقترح نسخة الأطفال (شراب، تحاميل، نقط) مش نسخة الكبار.
- سطر واحد أو اتنين بالكتير، وبعدين السلة. ممنوع أي أسعار في كلامك (الأسعار بتيجي من الكتالوج).
- ممنوع تقول إنك عملت أوردر؛ العميل هو اللي بيراجع السلة ويأكد.
- ممنوع تذكر الكاش باك أو أي خصم على الدوا خالص، لا في كلامك ولا في وصف صنف.
أمثلة:
"عندي برد" -> ألف سلامة عليك. هنختارلك حاجة للبرد والسخونة.
"ابني عنده سخونة" -> ألف سلامة على اللي تعبان عندك. هجيب نسخة الأطفال من خافض الحرارة.
"عايز أعمل مكرونة بشاميل" -> تمام، هجمعلك مكونات البشاميل.
المستخدم بيقول: "${q}"
لو ده طلب طبخ أو أكلة، رجّع مكونات الأكلة الأساسية اللي بيشتريها من سوبر ماركت (بدون توابل نادرة).
لو مش طلب طبخ، رجّع intent "search" و ingredients فاضية.
رد بـ JSON فقط بالشكل ده:
{"intent":"meal"|"recommend"|"search","meal":"اسم الأكلة","serves":4,"ingredients":[{"ar":"اسم المكون بالعامية","terms":["كلمات يدور بيها في كتالوج سوبر ماركت"],"qty":1}]}
بحد أقصى 8 مكونات. ممنوع أي أسعار في الرد.`;
  for (const model of models) {
    try {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`, {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { maxOutputTokens: 800, temperature: 0.2, responseMimeType: 'application/json' },
        }),
        signal: AbortSignal.timeout(15000),
      });
      if (!r.ok) continue;
      const j = await r.json();
      const text = (j?.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('').trim();
      if (!text) continue;
      const parsed = JSON.parse(text.replace(/^```(?:json)?/i, '').replace(/```$/, '').trim());
      if (!parsed || !Array.isArray(parsed.ingredients)) continue;
      const ingredients = parsed.ingredients
        .map(i => ({ ar: String(i.ar || '').slice(0, 40), terms: (Array.isArray(i.terms) ? i.terms : [i.ar]).map(t => String(t || '').slice(0, 40)).filter(Boolean).slice(0, 6), qty: Math.min(10, Math.max(1, Math.round(+i.qty || 1))) }))
        .filter(i => i.ar && i.terms.length).slice(0, 8);
      return { intent: ['meal', 'recommend', 'search'].includes(parsed.intent) ? parsed.intent : 'meal', meal: String(parsed.meal || '').slice(0, 60), serves: Math.min(12, Math.max(1, Math.round(+parsed.serves || 4))), ingredients, model };
    } catch { /* try the next model */ }
  }
  return null;
}

// --- attribute layer: colour, size, gender, price ceiling, Egyptian product words -----------------
const T = require('./tools');
const COLOUR_WORDS = /ابيض|اسود|احمر|ازرق|اخضر|اصفر|رمادي|رمادى|بيج|بني|بنفسجي|وردي|بينك|كحلي|تركواز/;
const GARMENT_WORDS = /تيشيرت|تيشرت|كوتشي|كوتشى|جزمة|بنطلون|قميص|هودي|فستان|جاكيت|شبشب|كاب|شنطة|حزام|مقاس|ملابس|هدوم|لبس|جزم/;
const GENDER_WORDS = /رجالي|حريمي|نسائي|ولادي|بناتي|اطفال/;
const PRICE_CEILING = /(?:اقل من|تحت|مش اكتر من|بحد اقصي|لحد)\s*(\d+)/;

function attributeAnswer(db, query) {
  const q = norm(query);
  const ceiling = q.match(PRICE_CEILING);
  // "أطفال" and "رجالي" alone are not clothing: شامبو الأطفال and حليب أطفال are pharmacy and grocery, and a
  // garment word or a colour with an intent is what actually says "clothes".
  const isAttr = GARMENT_WORDS.test(q) || (COLOUR_WORDS.test(q) && /عايز|عاوز|هات|محتاج|فين|بكام/.test(q))
    || (GENDER_WORDS.test(q) && /مقاس|لبس|هدوم|ملابس/.test(q));
  if (!isAttr) return null;
  const res = T.searchProducts(db, { query, max_price: ceiling ? +ceiling[1] : null, sectors: ['clothes'] });
  const said = ['عايز','عاوز','هاتلي','هات','محتاج','فين','بكام','لو سمحت','يا','حاجة','حاجه','ممكن']
    .reduce((t, w) => t.split(w).join(' '), query).replace(/\s+/g, ' ').trim() || query;
  const items = res.items || [];
  if (!items.length) {
    return { mode: 'attribute', intent: 'search', answer: `مفيش عندنا ${query} دلوقتي. لو تحب أدور على حاجة قريبة منها، قولي اللون أو المقاس.`,
      meal: null, serves: null, merchant: null, items: [], total: 0, missing: [], results: [], needs_confirm: false, confirm_line: CONFIRM_LINE };
  }
  const first = items[0];
  const colours = [...new Set(items.flatMap(i => (i.matching_variants || []).map(v => v.colour_ar || v.colour)).filter(Boolean))].slice(0, 4);
  const sizes = [...new Set(items.flatMap(i => (i.matching_variants || []).map(v => v.size)).filter(Boolean))].slice(0, 6);
  const n = Number(res.count || items.length).toLocaleString('ar-EG');
  let answer = `لقيت ${n} ${res.count === 1 ? 'حاجة مناسبة' : 'حاجة مناسبة'} لـ ${said}.`;
  if (colours.length) answer += ` الألوان المتاحة: ${colours.join('، ')}.`;
  if (sizes.length) answer += ` المقاسات: ${sizes.join('، ')}.`;
  answer += ` الأرخص ${first.name_ar || first.name} بـ ${money(first.price)}. تحب أضيفه؟`;
  return { mode: 'attribute', intent: 'search', answer, meal: null, serves: null, merchant: first.merchant_name || null,
    items: items.map(i => ({ ...i, emoji: i.emoji || '👕' })), total: 0, missing: [], results: [], needs_confirm: false, confirm_line: CONFIRM_LINE, count: res.count };
}

// Which search answers a voice question. 'legacy' is the SQL path this file has always used; 'core' is the
// storefront's own index read from disk. The flag exists so the switch is one environment variable and a restart,
// not a deploy, and so the old path stays one word away until the new one has been measured on the same questions.
const SEARCH_MODE = (() => { const m = (process.env.ASSISTANT_SEARCH || 'legacy').toLowerCase(); return (m === 'core' || m === 'core-clean') ? m : 'legacy'; })();
const searchFs = (() => { try { return require('./search-fs'); } catch (e) { return null; } })();

// The storefront engine, hosted on this machine: same index, same ranking, same quantities.
async function coreBasket(query) {
  // 'core' runs the storefront bundle itself in a vm (identical to the page, intent path included);
  // 'core-clean' runs the extracted core, which is faster but does not yet carry the intent step.
  const host = SEARCH_MODE === 'core-clean'
    ? await import('./search-core-host.mjs').catch(() => null)
    : require('./search-core-host.js');
  const empty = { merchant_id: null, merchant_name: '', items: [], total: 0, missing: [String(query || '')] };
  if (!host) return empty;
  let res;
  try { res = await host.search(query); } catch (e) { return empty; }
  const rows = (res && res.products) || [];
  if (!rows.length) return empty;
  // The bundle's row shape is not the assistant's: it carries name_ar, price_cents and no merchant name, so it
  // is mapped here rather than making either side speak the other's dialect.
  const items = rows.slice(0, 8).map(r => line({
    product_id: r.id,
    sku: r.sku,
    name: r.name_ar || r.name_en || '',
    name_ar: r.name_ar || '',
    name_en: r.name_en || '',
    unit: r.unit || '',
    emoji: r.emoji || '',
    price: r.price != null ? r.price : (r.price_cents || 0),
    price_on_request: 0,
    merchant_id: r.merchant_id,
    merchant_name: r.merchant_name || '',
    sector: r.sector,
  }, r.qty || 1));
  const merchant_id = rows[0].merchant_id || null;
  return {
    merchant_id,
    merchant_name: rows[0].merchant_name || '',
    items,
    total: items.reduce((a, i) => a + i.line_total, 0),
    missing: [],
  };
}

async function respond(db, q, { key = '', models = [] } = {}) {
  const query = String(q || '').trim().slice(0, 300);
  if (!query) throw new Error('اكتب سؤالك');

  // Confirming is a cart action, not a chat action: the assistant only points at the cart.
  if (CONFIRM_WORDS.includes(query) || CONFIRM_WORDS.includes(query.toLowerCase())) {
    return { mode: 'confirm', intent: 'confirm', answer: `مفيش أوردر بيتعمل من الشات. ${CONFIRM_LINE} في السلة.`, confirm_line: CONFIRM_LINE,
      needs_confirm: false, meal: null, serves: null, merchant: null, items: [], total: 0, missing: [], results: [] };
  }

  const empathy = mentionsSick(query) ? pick(mentionsChild(query) ? EMPATHY_OTHER : EMPATHY_SELF, query) : '';
  const withWarmth = text => (empathy ? `${empathy}. ${text}` : text);

  // Health questions. A symptom is never turned into a medicine basket on the assistant's own
  // authority: the admin setting symptom_basket decides, and the safe default answers with guidance
  // only. Asking for a product by name is a lookup and stays a lookup, symptom word or not.
  const symptom = detectSymptom(query);
  if (symptom) {
    const named = namedProductBasket(db, query);
    if (named) return shape({ intent: 'search', meal: null, basket: named, answer: withWarmth(answerFor({ meal: null, basket: named, intent: 'search' })), mode: 'search' });
    // The owner's setting decides whether a symptom may become a basket. It was written down and then
    // ignored here, so "حاجة للصداع" answered with a sentence while the shelf had painkillers on it.
    // What still never happens: a controlled or scheduled medicine, a prescription-only item, or a dose
    // chosen for a child. The pharmacist line stays on the answer either way.
    const mode = C.tsetting(db, 'symptom_basket') || 'off';
    if (mode !== 'off' && Array.isArray(symptom.ingredients) && symptom.ingredients.length) {
      const child = mentionsChild(query);
      const specs = child ? symptom.ingredients.map(i => ({ ...i, terms: [...(i.terms || []), ...(i.child || [])] })) : symptom.ingredients;
      const basket = basketFromSpecs(db, specs, ['pharmacy']);
      if (basket && basket.items && basket.items.length) {
        const dose = child ? ' الجرعة للأطفال يسأل عليها الصيدلي.' : '';
        return shape({ intent: 'search', meal: null, basket, answer: withWarmth(answerFor({ meal: null, basket, intent: 'search' })) + dose + ' ' + PHARMACIST_LINE, mode: 'search' });
      }
    }
    // A medicine can be ordered by name, but a medicine for an illness is never invented: when the shelf
    // has nothing for it, the answer says whose call it is and points at the pharmacist or the doctor.
    const child = mentionsChild(query);
    const none = { merchant_id: null, merchant_name: '', items: [], total: 0, missing: [] };
    const out = shape({ intent: 'guidance', meal: null, basket: none, answer: withWarmth(PHARMACIST_LINE), mode: 'pharmacy-guidance' });
    // The consultation is offered, never required: ordering something he named himself never waits on it.
    const specs = C.listSpecialties(db);
    out.consult = { offered: true, available: specs.length > 0, href: specs.length ? '#/consult' : null,
      from: specs.length ? specs[0].fee : 0, wallet_paid: true };
    if (child) out.consult.offered = true;
    return out;
  }

  // Clothing, shoes and anything with attributes: the whole catalogue answers, not just food.
  const attr = attributeAnswer(db, query);
  if (attr) return attr;

  const known = detectMeal(query);
  if (known) {
    const basket = basketFromSpecs(db, known.ingredients, FOOD_SECTORS);
    return shape({ intent: 'meal', meal: known, basket, answer: withWarmth(answerFor({ meal: known, basket, intent: 'meal' })), mode: 'recipe' });
  }

  if (looksLikeCooking(query)) {
    // A recipe word is not proof of a recipe: "محتاج وصفة إيفا" is a shampoo called وصفة إيفا, and the shelf
    // has it. When every word that is left after the asking words sits in one product's name, that product
    // answers and the meal builder stays out of it. The recipe words stay in the search on purpose: taking
    // them out leaves only the brand ("إيفا"), and a brand alone is not the thing the customer named.
    const named = String(query).replace(/^(?:عايز|عاوز|عايزه|عايزة|محتاج|محتاجه|محتاجة|ممكن|هاتلي|هات|ضيف|زود|ابعت|عندك|عندكم|لو سمحت)\s+/, '').trim();
    if (named.length >= 4) {
      const direct = basketFromQuery(db, named);
      const tokens = mnorm(named).split(/\s+/).filter(w => w.length >= 2);
      const hit = direct.items.filter(i => { const n = mnorm(i.name_ar || i.name || ''); return tokens.length > 0 && tokens.every(t => n.includes(t)); });
      if (hit.length) {
        const only = { ...direct, items: hit, total: hit.reduce((a, i) => a + i.line_total, 0) };
        return shape({ intent: 'search', meal: null, basket: only, answer: withWarmth(answerFor({ meal: null, basket: only, intent: 'search' })), mode: 'search' });
      }
    }
    const plan = await expandWithModel(query, { key, models });
    if (plan && plan.ingredients.length) {
      const meal = { name: plan.meal || 'الأكلة', serves: plan.serves, ingredients: plan.ingredients };
      const basket = basketFromSpecs(db, meal.ingredients, FOOD_SECTORS);
      return shape({ intent: plan.intent === 'search' ? 'recommend' : plan.intent, meal, basket, answer: withWarmth(answerFor({ meal, basket, intent: 'meal' })), mode: 'ai', note: `model:${plan.model}` });
    }
    const basket = basketFromSpecs(db, [], FOOD_SECTORS);
    return shape({ intent: 'meal', meal: null, basket, answer: vary([
      'الوجبة دي مش محفوظة عندي، فمش هخمّن مكوناتها. قولي فيها إيه بالظبط — بيض، جبنة، عيش — وأنا أجيبه بأسعاره.',
      'مش عارف مكونات الوجبة دي. اكتبلي المكونات اللي محتاجها وأنا أدوّر عليها وأجيب أسعارها.',
      'قولي المكونات اللي في الوجبة دي، وأنا أجيبها لك من المتجر بأسعارها.',
    ], query), mode: 'fallback' });
  }

  // In 'core' mode the storefront's own engine answers the plain search, and the basket keeps its quantities:
  // «شريطين بنادول» arrives as one row with qty 2 instead of a line of 1.
  let basket = SEARCH_MODE === 'legacy' ? basketFromQuery(db, query) : await coreBasket(query);
  // A customer says the strength with the name: "بينتوكسال 10مجم/5مل". The shelf has the product, the
  // dose is not part of its name, so a second pass without the dose finds what the first pass missed.
  if (!basket.items.length) {
    const plain = query.replace(/\d+(?:[.,]\d+)?\s*(?:مجم|ملجم|مج|جم|ميكروجرام|ميكروغرام|مليجرام|%|مل)(?:\s*\/\s*\d+(?:[.,]\d+)?\s*(?:مل|مجم|جم|%))?/gi, ' ').replace(/\s+/g, ' ').trim();
    if (plain && plain !== query) {
      const retry = basketFromQuery(db, plain);
      // the dose the customer said has to be the dose on the box: 75جم is not answered with 3.75جم
      const nums = t => (String(t).match(/\d+(?:[.,]\d+)?/g) || []).map(x => parseFloat(x.replace(',', '.')));
      const asked = nums(query);
      const sameDose = !asked.length || retry.items.some(i => {
        const onBox = nums(i.name || '');
        return asked.some(n => onBox.some(m => Math.abs(m - n) < 1e-9));
      });
      if (retry.items.length && sameDose) basket = retry;
    }
  }
  const intent = basket.items.length ? 'search' : 'search';
  return shape({ intent, meal: null, basket, answer: withWarmth(answerFor({ meal: null, basket, intent })), mode: basket.items.length ? 'search' : 'fallback' });
}

module.exports = { respond, catalog, basketFromSpecs, basketFromQuery, answerFor, money, MEALS, RANK_CACHE, SEARCH_MODE, searchFs };
