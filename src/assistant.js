// The shopping assistant: turns "عايز أعمل مكرونة بشاميل" (or a plain product question) into a
// ready basket from one store, priced from the live catalog, with a one-line answer in Egyptian
// Arabic. Prices always come from the catalog, never from the model.
const { norm, searchRanked } = require('./text');
const IMG = require('./images');
const C = require('./core');
const { MEALS, detectMeal, looksLikeCooking, detectSymptom, mentionsSick, mentionsChild } = require('./meals');

const FOOD_SECTORS = ['hyper', 'restaurant'];
// One short line of warmth, then straight to the answer. Never more than a line, never a delay.
const EMPATHY_SELF = ['ألف سلامة عليك', 'ألف سلامة، ربنا يشفيك', 'سلامتك، ألف سلامة'];
const EMPATHY_OTHER = ['ألف سلامة على اللي تعبان عندك', 'ألف سلامة له، ربنا يشفيه', 'ألف سلامة عليكم'];
const pick = (arr, seed) => arr[Math.abs(String(seed).length) % arr.length];
// Every basket suggestion ends with this ask. The assistant never orders; the customer confirms in the cart.
const CONFIRM_LINE = 'راجع السلة واضغط تأكيد';
const CONFIRM_WORDS = ['أكد', 'اكد', 'تأكيد', 'تاكيد', 'اتمم', 'أتمم', 'خلص', 'confirm', 'ok', 'تمام كده'];
const money = p => `${Math.round((p || 0) / 100).toLocaleString('ar-EG')} جنيه`;
const AR_NUM = n => Number(n || 0).toLocaleString('ar-EG');
// Egyptian Arabic counted noun: صنف واحد / صنفين / ٣ أصناف / ١١ صنف
const itemsWord = n => (n === 1 ? 'صنف واحد' : n === 2 ? 'صنفين' : n <= 10 ? `${AR_NUM(n)} أصناف` : `${AR_NUM(n)} صنف`);

function catalog(db, sectors) {
  const rows = db.prepare(`SELECT p.id product_id, p.sku, p.name, p.name_ar, p.name_en, p.category, p.subcategory, p.unit, p.emoji, p.image_url,
      COALESCE(sp.price,p.price) price, sp.merchant_id, m.name merchant_name, m.sector, m.show_cashback, m.cashback_bp
    FROM products p JOIN store_products sp ON sp.product_id=p.id JOIN merchants m ON m.id=sp.merchant_id
    WHERE m.active=1 AND p.active=1 AND p.controlled=0 AND COALESCE(sp.in_stock,1)=1`).all();
  return sectors ? rows.filter(r => sectors.includes(r.sector)) : rows;
}

// How well one catalog row answers one ingredient. A whole-name hit beats a word inside a name.
function ingredientScore(row, terms) {
  const name = norm([row.name_ar, row.name_en, row.name].filter(Boolean).join(' '));
  const hay = norm([row.name, row.name_ar, row.name_en, row.category, row.subcategory].join(' '));
  let best = 0;
  for (const t of terms) {
    const nt = norm(t);
    if (!nt || nt.length < 2) continue;
    if (!hay.includes(nt)) continue;
    let sc = nt.length * 2;
    if (name === nt) sc += 60; else if (name.startsWith(nt)) sc += 20; else if (name.includes(nt)) sc += 8;
    best = Math.max(best, sc);
  }
  return best;
}

// Best product for one ingredient among the rows of a single store (cheapest wins ties).
function bestIn(rows, spec, child = false) {
  let best = null, bestScore = 0;
  for (const r of rows) {
    let sc = ingredientScore(r, [...(spec.terms || []), ...(spec.en || [])]);
    if (sc && child && Array.isArray(spec.child)) {
      const childHit = ingredientScore(r, spec.child);
      sc += childHit ? 30 : -20;   // a child at home: the children's version wins, the adult one only as a last resort
    }
    if (!sc) continue;
    if (!best || sc > bestScore || (sc === bestScore && r.price < best.price)) { best = r; bestScore = sc; }
  }
  return best;
}

function line(row, qty) {
  return {
    product_id: row.product_id, sku: row.sku, name: row.name, name_ar: row.name_ar, name_en: row.name_en,
    unit: row.unit || '', emoji: row.emoji || '📦', qty: qty || 1, in_stock: 1,
    image_url: IMG.imageFor(row, row.sector), image_fallback: IMG.imageFor(row, row.sector),
    price: row.price, line_total: row.price * (qty || 1),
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
      const p = bestIn(m.rows, spec, opts.child);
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
function basketFromQuery(db, q) {
  const rows = catalog(db, null);
  const ranked = searchRanked(rows, q).slice(0, 24);
  if (!ranked.length) return { merchant_id: null, merchant_name: '', items: [], total: 0, missing: [] };
  const specs = ranked.slice(0, 8).map(r => ({ ar: r.name_ar || r.name, terms: [r.name_ar || r.name], qty: 1, _row: r }));
  const byMerchant = new Map();
  for (const r of ranked) {
    if (!byMerchant.has(r.merchant_id)) byMerchant.set(r.merchant_id, { id: r.merchant_id, name: r.merchant_name, rows: [] });
    byMerchant.get(r.merchant_id).rows.push(r);
  }
  let best = null;
  for (const m of byMerchant.values()) {
    const items = ranked.filter(r => r.merchant_id === m.id).slice(0, 6).map(r => line(r, 1));
    const total = items.reduce((a, i) => a + i.line_total, 0);
    const cand = { merchant_id: m.id, merchant_name: m.name, items, total, missing: [], show_cashback: m.rows[0].show_cashback, cashback_bp: m.rows[0].cashback_bp };
    if (!best || cand.items.length > best.items.length || (cand.items.length === best.items.length && cand.total < best.total)) best = cand;
  }
  return best;
}

// What the customer will earn back on this basket. Regulated stores (the pharmacy) never say it.
function cashbackOf(basket) {
  if (!basket || !basket.show_cashback || !basket.cashback_bp || !basket.total) return 0;
  return C.pct(basket.total, basket.cashback_bp);
}

// The one-line answer. Always carries the real total, and names what the store does not have.
function answerFor({ meal, basket, intent }) {
  const n = basket.items.length, miss = basket.missing || [];
  if (!n) {
    if (meal) return `مفيش مكونات ${meal.name} متاحة في الكتالوج دلوقتي. اكتب اسم المكوّن اللي محتاجه وأنا أدوّر عليه.`;
    return 'مفيش نتائج مطابقة، جرّب كلمة تانية زي "لبن" أو "مكرونة".';
  }
  if (meal) {
    const total = meal.ingredients.length;
    if (!miss.length) return `${meal.name} تكفي ${AR_NUM(meal.serves || 4)} أفراد: لقيت كل المكونات (${AR_NUM(total)}) في ${basket.merchant_name} بإجمالي ${money(basket.total)}.`;
    return `${meal.name}: لقيت ${AR_NUM(n)} من ${AR_NUM(total)} مكونات في ${basket.merchant_name} بإجمالي ${money(basket.total)}، وناقص ${miss.join('، ')}.`;
  }
  if (intent === 'recommend') return `اخترتلك ${itemsWord(n)} من ${basket.merchant_name} بإجمالي ${money(basket.total)}، وتقدر تعدّل الكميات قبل الطلب.`;
  return `أقرب ${itemsWord(n)} من ${basket.merchant_name} بإجمالي ${money(basket.total)} لو خدت الكل.`;
}

function shape({ intent, meal, basket, answer, mode, note }) {
  const hasBasket = basket.items.length > 0;
  return {
    mode, intent,
    answer: hasBasket ? `${answer}${cashbackOf(basket) > 0 ? ` وهيرجعلك ${money(cashbackOf(basket))} على المحفظة.` : ''} ${CONFIRM_LINE}.` : answer,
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
const GARMENT_WORDS = /تيشيرت|تيشرت|كوتشي|كوتشى|جزمة|بنطلون|قميص|هودي|فستان|جاكيت|شبشب|شراب|كاب|شنطة|حزام|مقاس/;
const GENDER_WORDS = /رجالي|حريمي|نسائي|ولادي|بناتي|اطفال/;
const PRICE_CEILING = /(?:اقل من|تحت|مش اكتر من|بحد اقصي|لحد)\s*(\d+)/;

function attributeAnswer(db, query) {
  const q = norm(query);
  const ceiling = q.match(PRICE_CEILING);
  const isAttr = GARMENT_WORDS.test(q) || (COLOUR_WORDS.test(q) && /عايز|عاوز|هات|محتاج|فين|بكام/.test(q)) || GENDER_WORDS.test(q);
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

async function respond(db, q, { key = '', models = [] } = {}) {
  const query = String(q || '').trim().slice(0, 300);
  if (!query) throw new Error('اكتب سؤالك');

  // Confirming is a cart action, not a chat action: the assistant only points at the cart.
  if (CONFIRM_WORDS.includes(query) || CONFIRM_WORDS.includes(query.toLowerCase())) {
    return { mode: 'confirm', intent: 'confirm', answer: `مفيش أوردر بيتعمل من الشات. ${CONFIRM_LINE} في السلة.`, confirm_line: CONFIRM_LINE,
      needs_confirm: false, meal: null, serves: null, merchant: null, items: [], total: 0, missing: [], results: [] };
  }

  // Clothing, shoes and anything with attributes: the whole catalogue answers, not just food.
  const attr = attributeAnswer(db, query);
  if (attr) return attr;

  const empathy = mentionsSick(query) ? pick(mentionsChild(query) ? EMPATHY_OTHER : EMPATHY_SELF, query) : '';
  const withWarmth = text => (empathy ? `${empathy}. ${text}` : text);

  // Health questions: warm line first, then the items that fit (children's versions when a child is involved).
  const symptom = detectSymptom(query);
  if (symptom) {
    const basket = basketFromSpecs(db, symptom.ingredients, ['pharmacy'], { child: mentionsChild(query) });
    return shape({ intent: 'recommend', meal: null, basket, answer: withWarmth(answerFor({ meal: null, basket, intent: 'recommend' })), mode: 'recipe' });
  }

  const known = detectMeal(query);
  if (known) {
    const basket = basketFromSpecs(db, known.ingredients, FOOD_SECTORS);
    return shape({ intent: 'meal', meal: known, basket, answer: withWarmth(answerFor({ meal: known, basket, intent: 'meal' })), mode: 'recipe' });
  }

  if (looksLikeCooking(query)) {
    const plan = await expandWithModel(query, { key, models });
    if (plan && plan.ingredients.length) {
      const meal = { name: plan.meal || 'الأكلة', serves: plan.serves, ingredients: plan.ingredients };
      const basket = basketFromSpecs(db, meal.ingredients, FOOD_SECTORS);
      return shape({ intent: plan.intent === 'search' ? 'recommend' : plan.intent, meal, basket, answer: withWarmth(answerFor({ meal, basket, intent: 'meal' })), mode: 'ai', note: `model:${plan.model}` });
    }
    const basket = basketFromSpecs(db, [], FOOD_SECTORS);
    return shape({ intent: 'meal', meal: null, basket, answer: 'مش عارف مكونات الأكلة دي. اكتب المكونات اللي محتاجها وأنا أجيبها بأسعارها.', mode: 'fallback' });
  }

  const basket = basketFromQuery(db, query);
  const intent = basket.items.length ? 'search' : 'search';
  return shape({ intent, meal: null, basket, answer: withWarmth(answerFor({ meal: null, basket, intent })), mode: basket.items.length ? 'search' : 'fallback' });
}

module.exports = { respond, catalog, basketFromSpecs, basketFromQuery, answerFor, money, MEALS };
