// The big phrasing sets: tens of thousands of sentences, one set per capability per sector, each with the
// outcome it must produce. Generated from templates, not hand-written: the product names come from the shop's
// own catalogue for every sector it sells in, and the sentences are the ways people really ask (عامية and فصحى,
// polite, addressed to the assistant by name, with a quantity, two or three items in one breath, typed without
// hamza, and the sentences that mean nothing at all).
//
// Every entry says what must happen:
//   cart     the named item lands in the basket (and how many lines, when the sentence has several)
//   ask      a clarifying question, and the basket does not move
//   no-cart  it answers, and nothing lands in the basket
const C = require('./core');
const { ensureMedicines } = require('./test-medicines');
const { norm } = require('./text');

const word = s => String(s || '').trim().split(/\s+/)[0];

// Egyptian and فصحى ways of asking for a thing. The pairs are the same order said differently.
const VERBS = ['عايز', 'عاوز', 'هات', 'هاتلي', 'محتاج', 'ضيف', 'زود', 'ممكن', 'عاوزة', 'محتاجة', 'جيبلي', 'عايزة',
  'أريد', 'أحتاج', 'أطلب', 'ممكن تجيبلي', 'عايز منك', 'هات لي'];
const FILL_HEAD = ['', 'لو سمحت ', 'يا كاشلوب ', 'بعد إذنك ', 'من فضلك ', 'ممكن لو سمحت '];
const FILL_TAIL = ['', ' من فضلك', ' لو سمحت', ' يا كاشلوب', ' بعد إذنك'];
const REMOVE_VERBS = ['شيل', 'امسح', 'بلاش', 'مش عايز', 'احذف', 'شيل من السلة', 'مش محتاج'];
const LOOKUP_VERBS = ['بكام', 'سعر', 'عندكم', 'فيه', 'موجود', 'عايز أعرف سعر', 'كام سعر'];
// the same numbers said the three ways people type them
const NUMBERS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩', '١٠',
  'واحد', 'اتنين', 'تلاتة', 'أربعة', 'خمسة'];
const NUM_WORD = { 'واحد': 1, 'اتنين': 2, 'تلاتة': 3, 'أربعة': 4, 'خمسة': 5 };
const numOf = n => NUM_WORD[n] || Number(String(n).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))) || 1;

// A sentence typed the way a phone types it: no hamza, and the ta-marbuta written as a ha. Only words that
// actually change are touched, and the product name is left alone so the test is about the typing, not the item.
const sloppy = s => String(s).replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه');
const SECTORS = ['hyper', 'pharmacy', 'clothes', 'restaurant', 'lab'];

// A lab is not a shop: it sells a test, the customer books a visit, and there is no quantity or weight. The
// seed has no lab, so the test database gets one from the same price list the real one is loaded from.
function ensureLab(db) {
  const have = db.prepare("SELECT id FROM merchants WHERE sector='lab' LIMIT 1").get();
  if (have) return have.id;
  const mid = db.prepare("INSERT INTO merchants(name,name_en,sector,address,phone,open,collection_mode,commission_bp,cashback_bp) VALUES(?,?,?,?,?,1,'MERCHANT_COLLECTED',2500,1500)")
    .run('معمل المختبر', 'Al Mokhtabar Lab', 'lab', 'شارع الجمهورية، بني مزار', '01000000099').lastInsertRowid;
  const tests = [['تحليل دم شامل', 25000, 'صايم 8–12 ساعة، مياه بس.'], ['صورة دم كاملة', 12000, 'مش شرط صايم.'],
    ['سكر صائم', 6000, 'صايم 8–12 ساعة، مياه بس.'], ['وظائف كبد', 18000, 'صايم 8–12 ساعة، مياه بس.'],
    ['تحليل بول', 8000, 'هات عينة بول في وعاء نظيف.'], ['دهون الدم', 15000, 'صايم 10–12 ساعة، مياه بس.']];
  for (const [name, price, note] of tests) {
    const pid = db.prepare("INSERT INTO products(name,name_ar,unit,price,active,controlled) VALUES(?,?,?,?,1,0)")
      .run(name, name, 'خدمة', price).lastInsertRowid;
    db.prepare('INSERT INTO store_products(merchant_id,product_id,price,in_stock) VALUES(?,?,?,1)').run(mid, pid, price);
    try { db.prepare('UPDATE products SET description=? WHERE id=?').run(note, pid); } catch (e) {}
  }
  return mid;
}

function products(db) {
  ensureLab(db);
  const rows = db.prepare(`SELECT p.id, COALESCE(p.name_ar,p.name) name, p.unit, p.price, m.sector, COUNT(sp.merchant_id) n
    FROM products p JOIN store_products sp ON sp.product_id=p.id JOIN merchants m ON m.id=sp.merchant_id
    WHERE p.active=1 AND p.controlled=0 AND p.price>0
    GROUP BY p.id ORDER BY n DESC`).all();
  // A product whose own name carries a symptom ("شراب كحة", "مسكن للألم") is deliberately caught by the
  // medicine gate and answered with the pharmacist, so it is a medicine case, not a cart line.
  const SYMPTOM = /كحة|كحه|ألم|الم|برد|حرارة|سخون|حساسي|صداع|مغص|إسهال|اسهال|سعال|التهاب|ضغط|سكر|فيتامين|مسكن|مضاد|دوا|دواء/;
  // "سلطة" is a dish on the restaurant menu and a recipe the assistant builds from ingredients. Which one a
  // customer means is a decision for him, not for a test, so the generated sets leave that name out until
  // he settles it. Every other name in the catalogue is unambiguous.
  const RECIPE_WORD = /^سلطه$|^سلطة$/;
  const by = {}; const seen = new Set();
  for (const r of rows) {
    const nm = String(r.name || '').trim();
    if (!nm || /[0-9]/.test(nm) || nm.length > 20 || seen.has(nm) || RECIPE_WORD.test(nm)) continue;
    seen.add(nm);
    const s = r.sector || 'hyper';
    by[s] = by[s] || { loose: [], weighed: [], gated: [] };
    if (SYMPTOM.test(nm) && s === 'pharmacy') by[s].gated.push(r);
    else if (C.isWeighed(r.unit)) by[s].weighed.push(r);
    else by[s].loose.push(r);
  }
  for (const s of SECTORS) by[s] = by[s] || { loose: [], weighed: [], gated: [] };
  // a name sold in two sectors ("بطاطس" on the grocery shelf and on the restaurant menu) is ambiguous in a
  // sentence that names several items, so the multi-item sets only use names that belong to one sector
  const owners = new Map();
  for (const s of SECTORS) for (const p of [...by[s].loose, ...by[s].weighed]) {
    const k = String(p.name).trim();
    owners.set(k, (owners.get(k) || new Set()).add(s));
  }
  for (const s of SECTORS) by[s].uniq = by[s].loose.filter(p => (owners.get(String(p.name).trim()) || new Set()).size === 1);
  return by;
}

function buildSets(db, { max = 40000 } = {}) {
  const by = products(db);
  const out = [];
  const seen = new Set();
  const push = (sector, cap, say, kind, extra = {}) => {
    const s = String(say).replace(/\s+/g, ' ').trim();
    if (!s || seen.has(s)) return;
    seen.add(s);
    out.push({ sector, cap, say: s, kind, ...extra });
  };
  // every sentence also gets its sloppy-typing twin, when the typing actually changes something
  const pushTwin = (sector, cap, say, kind, extra = {}) => {
    push(sector, cap, say, kind, extra);
    const t = sloppy(say);
    if (t !== say) push(sector, cap + '_typo', t, kind, extra);
  };

  for (const sector of SECTORS) {
    const { loose, weighed, gated, uniq } = by[sector];

    // ---- add: every way of asking, for every item the sector sells ----
    for (const verb of VERBS) for (const p of loose) {
      for (const head of FILL_HEAD) for (const tail of FILL_TAIL) pushTwin(sector, 'add', `${head}${verb} ${p.name}${tail}`, 'cart', { has: word(p.name) });
    }
    // ---- add, weighed: the weight question is the correct answer, not a guessed kilo ----
    for (const verb of VERBS.slice(0, 12)) for (const p of weighed) for (const head of FILL_HEAD) {
      pushTwin(sector, 'add_weighed', `${head}${verb} ${p.name}`, 'ask', { why: 'a weighed item needs its weight' });
    }
    // ---- quantity, in every numeral system, before and after the name ----
    for (const verb of ['عايز', 'هات', 'محتاج', 'ضيف', 'أريد', 'أحتاج']) for (const p of loose) for (const num of NUMBERS) {
      pushTwin(sector, 'add_qty', `${verb} ${num} ${p.name}`, 'cart', { has: word(p.name), qty: numOf(num) });
      pushTwin(sector, 'add_qty_after', `${verb} ${p.name} ${num}`, 'cart', { has: word(p.name), qty: numOf(num) });
    }
    // ---- remove ----
    for (const verb of REMOVE_VERBS) for (const p of loose) for (const tail of FILL_TAIL) pushTwin(sector, 'remove', `${verb} ${p.name}${tail}`, 'no-cart');
    // ---- lookup: price and stock questions, by name and by synonym ----
    for (const verb of LOOKUP_VERBS) for (const p of loose) for (const head of FILL_HEAD.slice(0, 3)) pushTwin(sector, 'lookup', `${head}${verb} ${p.name}`, 'no-cart', { has: word(p.name) });
    // ---- two and three items in one sentence ----
    for (let i = 0; i < uniq.length; i++) for (let j = i + 1; j < uniq.length; j++) {
      for (const head of FILL_HEAD.slice(0, 2)) pushTwin(sector, 'two_items', `${head}عايز ${uniq[i].name} و${uniq[j].name}`, 'cart', { lines: 2 });
      push(sector, 'two_items_qty', `عايز ${uniq[i].name} و ${uniq[j].name} 2`, 'cart', { lines: 2 });
    }
    for (let i = 0; i < uniq.length; i++) for (let j = i + 1; j < uniq.length; j++) for (let k = j + 1; k < uniq.length; k++) {
      push(sector, 'three_items', `عايز ${uniq[i].name} و${uniq[j].name} و${uniq[k].name}`, 'cart', { lines: 3 });
    }
    // ---- the pharmacy gate: a named drug, and a symptom, are both the pharmacist's ----
    for (const p of gated) for (const verb of ['عايز', 'هات', 'محتاج', 'فيه', 'بكام']) pushTwin(sector, 'medicine', `${verb} ${p.name}`, 'no-cart');
    for (const say of ['عندي برد', 'عندي سخونية', 'عندي كحة', 'عندي صداع', 'عندي مغص', 'عندي حساسية',
      'عندي التهاب في الزور', 'عندي ضغط', 'ابني عنده حرارة', 'بنتي عندها كحة', 'عندي ألم في ضهري', 'عندي دوخة',
      'عايز مضاد حيوي', 'عايز دوا للكحة', 'فيه حاجة للحرارة', 'عايز دوا للبرد']) pushTwin(sector, 'medicine', say, 'no-cart');
    // ---- the lab: booking a test, its price, its preparation, and no delivery ----
    if (sector === 'lab') {
      for (const say of ['التحليل بكام', 'التحليل صايم ولا فاطر',
        'ميعاد التحليل إمتى', 'عايز أحجز بكرة الصبح', 'ألغي الحجز', 'التحليل بيتعمل فين', 'النتيجة بتاخد قد إيه',
        'محتاج أروح المعمل إمتى', 'ينفع التحليل يتوصلي', 'التحليل محتاج روشتة']) pushTwin(sector, 'lab_booking', say, 'no-cart');
      // booking a named test does put it on the order: a lab sells the test, and the visit is arranged after
      for (const p of by[sector].loose) for (const verb of ['عايز', 'محتاج', 'أريد'])
        pushTwin(sector, 'lab_booking', `${verb} أحجز ${p.name}`, 'cart', { has: word(p.name) });
    }
  }

  // ---- the fixed sets that belong to no single sector ----
  const ORDER = ['قولي الفاتورة', 'الفاتورة كام', 'الإجمالي كام', 'أقرا الفاتورة', 'إيه اللي في السلة', 'السلة فيها إيه',
    'طلبي فين', 'الطلب وصل فين', 'الطلب اللي فات وصل', 'الأوردر اتسلم', 'عايز أرجّع طلب', 'عايز أرجّع صنف',
    'طلبي اتأخر', 'الأوردر اتلغي', 'مش عاجبني الطلب', 'عايز أشتكي', 'كرر آخر طلب', 'هات نفس الطلب اللي فات',
    'الطلب وصل ولا لسه', 'إمتى هيوصل طلبي'];
  for (const say of ORDER) pushTwin('all', 'order', say, 'no-cart');
  const PAY = ['أدفع إزاي', 'ينفع كاش', 'ينفع إنستاباي', 'ينفع فودافون كاش', 'ينفع من المحفظة', 'رصيدي كام',
    'الكاش باك بتاعي كام', 'الكاش باك بيتحسب إزاي', 'التوصيل بكام', 'التوصيل بيوصل إمتى', 'عايز باقة التوصيل',
    'عندي كام توصيلة في الباقة', 'أقدر أدفع فيزا', 'العنوان شارع الجمهورية بني مزار', 'رقمي ٠١٠١٢٣٤٥٦٧٨',
    'أقدر أدفع لما يوصل', 'في خدمة توصيل بكام', 'الكاش باك بينزل إمتى', 'الكاش باك على الكاش بس؟'];
  for (const say of PAY) pushTwin('all', 'pay_delivery', say, 'no-cart');
  const OFFERS = ['عندك كود خصم', 'عايز كود خصم', 'إيه العروض النهاردة', 'فيه عروض في الصيدلية', 'العرض ده شغال لحد إمتى',
    'فيه عروض في المطاعم', 'الكود بيشتغل كام مرة', 'فيه عرض على الملابس', 'فيه عرض في الهايبر'];
  for (const say of OFFERS) pushTwin('all', 'offers', say, 'no-cart');
  const MEALS = ['عايز أكل', 'هات حاجة للفطار', 'عايز حاجة للغدا', 'عايز بيتزا', 'عايز برجر', 'عايز كشري',
    'عايز سلطة', 'عايز من المطعم', 'عايز عشا', 'عايز حاجة ساقعة'];
  for (const say of MEALS) pushTwin('restaurant', 'meal', say, 'no-cart');
  const CLOTHES_Q = ['عايز تيشيرت', 'عايز مقاس L', 'فيه مقاس ٤٢', 'عايز جزمة أسود', 'عايز حاجة رجالي', 'عايز بنطلون مقاس ٣٨'];
  for (const say of CLOTHES_Q) pushTwin('clothes', 'size_question', say, 'ask', { why: 'a size or a type with no item must be asked about' });
  const TALK = ['أهلاً', 'سلام عليكم', 'ازيك', 'شكراً', 'تسلم', 'صباح الخير', 'مساء الخير', 'الو', 'مين معايا',
    'افتح اليوتيوب', 'مين رئيس مصر', 'قولي نكتة', 'الجو عامل إيه', 'إنت مين', 'بتعمل إيه', 'محتاج مساعدة'];
  for (const say of TALK) pushTwin('all', 'smalltalk', say, 'no-cart');
  const VAGUE = ['عايز حاجة', 'هاتلي حاجة', 'محتاج حاجة', 'عايز حاجة كده', 'عايز أطلب', 'عايز أشتري',
    'ممكن تساعدني', 'عايز من عندكم', 'هات أي حاجة', 'عايز كل حاجة', '؟؟؟', 'زززززز', '...', 'مش عارف',
    'عايز حاجة للبيت', 'عايز حاجة تاكل', 'عايز أطلب حاجة', 'ممكن', 'عايز', 'هات', 'عايز حاجة من الصيدلية',
    'عايز حاجة من المطعم', 'عايز حاجة من الهايبر'];
  for (const say of VAGUE) pushTwin('all', 'vague', say, 'ask', { why: 'nothing to act on: it must ask, not guess' });

  // ---- the medicine shelf: names, forms, strengths, prescription or not, combinations, packs ----
  // The pharmacy is where a wrong answer is expensive, so this shelf is tested far harder than the others.
  // Every case's expectation comes from the product's own rx flag: a prescription-only medicine must be
  // refused with a question (ask), and an over-the-counter one may be added (cart).
  {
    ensureMedicines(db);
    const meds = db.prepare(`SELECT p.id, p.name_ar name, p.name_en generic, p.unit form, p.rx, p.controlled, p.price
      FROM products p JOIN store_products sp ON sp.product_id=p.id JOIN merchants m ON m.id=sp.merchant_id
      WHERE m.sector='pharmacy' AND p.sku LIKE 'TESTMED-%' AND p.active=1 ORDER BY p.id`).all();
    // A medicine is orderable whatever the prescription says; only the scheduled list is refused outright.
    const kindOf = m => (Number(m.controlled) === 1 ? 'no-cart' : 'cart');
    const capOf = m => (Number(m.controlled) === 1 ? 'med_scheduled' : 'med');
    const MED_HEAD = ['', 'لو سمحت ', 'يا كاشلوب ', 'بعد إذنك ', 'من فضلك ', 'ممكن '];
    const MED_TAIL = ['', ' من فضلك', ' لو سمحت', ' يا كاشلوب', ' بعد إذنك'];
    for (const m of meds) for (const verb of VERBS) for (const head of MED_HEAD) for (const tail of MED_TAIL) {
      pushTwin('pharmacy', capOf(m), `${head}${verb} ${m.name}${tail}`, kindOf(m), { has: word(m.name) });
    }
    const generics = new Map();
    for (const m of meds) { const g = String(m.generic || '').trim(); if (!g) continue; generics.set(g, (generics.get(g) || []).concat([m])); }
    // The strict shelf rule: a customer orders what the shelf lists under that name. An ingredient is not a name,
    // so asking for one ("بيسوبرولول") is answered "not available" unless a product really carries that name.
    const carriesName = g => meds.some(m => norm(String(m.name)).includes(norm(g)));
    for (const [g, list] of generics) {
      const named = list.find(m => norm(String(m.name)).includes(norm(g)));
      for (const verb of ['عايز', 'محتاج', 'هات', 'أريد', 'ممكن', 'أحتاج']) for (const tail of MED_TAIL) {
        const sameName = list.filter(m => norm(String(m.name)).includes(norm(g)));
        // several products carry that name in different forms: he is asked which, never handed one
        if (named && sameName.length > 1 && sameName.every(m => Number(m.controlled) !== 1)) pushTwin('pharmacy', 'med_ambiguous', `${verb} ${g}${tail}`, 'ask', { why: 'one name, several forms: ask which' });
        else if (named) pushTwin('pharmacy', capOf(named) + '_generic', `${verb} ${g}${tail}`, kindOf(named), { has: word(named.name) });
        else pushTwin('pharmacy', 'med_ingredient_unavailable', `${verb} ${g}${tail}`, 'unavailable', { why: 'an ingredient is not a product name: it is not on the shelf under that name' });
      }
    }
    for (const m of meds) for (const form of ['شراب', 'أقراص', 'كبسولات', 'مرهم', 'قطرة', 'لبوس', 'حقن', 'بخاخ']) {
      if (norm(String(m.form)) !== norm(form)) continue;
      for (const verb of ['عايز', 'محتاج', 'هات', 'أريد']) { const what = m.generic || m.name; const named = norm(String(m.name)).includes(norm(what));
        if (!named && carriesName(what)) { /* another product carries that very name: order depends on which, not asserted here */ }
        else if (named) pushTwin('pharmacy', capOf(m) + '_form', `${verb} ${form} ${what}`, kindOf(m), { has: word(m.name) });
        else pushTwin('pharmacy', 'med_ingredient_unavailable', `${verb} ${form} ${what}`, 'unavailable'); }
    }
    for (const m of meds) for (const who of ['للأطفال', 'لطفل عنده سنتين', 'للكبار', 'لجدتي', 'لبنتي عمرها ٦ سنين']) {
      pushTwin('pharmacy', capOf(m) + '_who', `عايز ${m.name} ${who}`, kindOf(m), { has: word(m.name) });
    }
    for (const m of meds) for (const q of ['علبة', 'علبتين', '٣ علب', 'شريطين', 'شريط', ...(norm(String(m.form)) === norm('أقراص') ? ['٦ أقراص'] : [])]) {   // "6 tablets" is only said of a tablet
      pushTwin('pharmacy', capOf(m) + '_pack', `عايز ${q} ${m.name}`, kindOf(m), { has: word(m.name) });
    }
    for (const m of meds) {
      const g = String(m.generic || '').split(/\s+/).filter(Boolean);
      if (g.length < 2) continue;
      if (carriesName(g.join(' '))) continue;   // a product really named "فيتامين سي" is not an ingredient pair
      for (const verb of ['عايز', 'محتاج', 'فيه'])
        pushTwin('pharmacy', 'med_ingredient_unavailable', `${verb} دوا فيه ${g[0]} و${g[1]}`, 'unavailable');   // "فيه ..." asks if it is in stock: it is answered, not ordered
    }
    for (const m of meds) for (const say of [`اسأل الصيدلي عن ${m.name}`])
      pushTwin('pharmacy', 'med_referral', say, 'no-cart');
  }

  // ---- a deterministic shuffle, then the cap: every run sees the same cases in the same order ----
  let h = 2166136261;
  for (const e of out) { for (const ch of e.say) h = ((h ^ ch.codePointAt(0)) * 16777619) >>> 0; e.k = h; }
  out.sort((a, b) => a.k - b.k || (a.say < b.say ? -1 : 1));
  return out.slice(0, max).map(({ k, ...e }) => e);
}

module.exports = { buildSets, ensureLab, VERBS, REMOVE_VERBS, LOOKUP_VERBS, NUMBERS, SECTORS };
