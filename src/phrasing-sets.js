// The big phrasing sets: hundreds of sentences, one set per capability, each with the outcome it must produce.
//
// The sentences are built from the shop's own catalogue, so they stay real: the product names come from the
// database, a weighed product expects the weight question, a counted one expects a cart line. Nothing here is
// a sample. Every entry says what must happen: cart (with the item), ask (a clarifying question and no cart),
// or no-cart (answers, and nothing lands in the basket).
const C = require('./core');

// Egyptian ways of asking for a thing. The last two are the ones people type with a typo.
const ADD_VERBS = ['عايز', 'عاوز', 'هات', 'هاتلي', 'محتاج', 'ضيف', 'زود', 'ممكن', 'عاوزة', 'محتاجة', 'جيبلي', 'عايزة'];
const REMOVE_VERBS = ['شيل', 'امسح', 'بلاش', 'مش عايز', 'احذف', 'شيل من السلة'];
const LOOKUP_VERBS = ['بكام', 'سعر', 'عندكم', 'فيه', 'موجود', 'عايز أعرف سعر'];

const word = s => String(s || '').trim().split(/\s+/)[0];

function products(db) {
  // groceries only: a restaurant dish ("سلطة", "بطاطس") is not a shelf item, and asking for it in a grocery
  // basket has a different right answer. The sets are built from what the grocery shelves actually hold.
  const rows = db.prepare(`SELECT p.id, COALESCE(p.name_ar,p.name) name, p.unit, p.price, COUNT(sp.merchant_id) n
    FROM products p JOIN store_products sp ON sp.product_id=p.id JOIN merchants m ON m.id=sp.merchant_id
    WHERE p.active=1 AND p.controlled=0 AND p.price>0 AND m.sector IN ('hyper','pharmacy')
    GROUP BY p.id ORDER BY n DESC`).all();
  // A product whose own name carries a symptom ("شراب كحة", "مسكن للألم") is deliberately caught by the
  // medicine gate and answered with the pharmacist, so it is not a cart-line case: it is a medicine case.
  const SYMPTOM = /كحة|كحه|ألم|الم|برد|حرارة|سخون|حساسي|صداع|مغص|إسهال|اسهال|سعال|التهاب|ضغط|سكر|فيتامين|مسكن|مضاد/;
  const loose = [], weighed = [];
  for (const r of rows) {
    const nm = String(r.name || '');
    if (!nm || /[0-9]/.test(nm) || nm.length > 18 || SYMPTOM.test(nm)) continue;
    if (C.isWeighed(r.unit)) weighed.push(r); else loose.push(r);
  }
  // a handful of each, taken from the catalogue the shop actually stocks
  return { loose: loose.slice(0, 40), weighed: weighed.slice(0, 8) };
}

function buildSets(db) {
  const { loose, weighed } = products(db);
  const out = [];
  const push = (cap, say, kind, extra = {}) => out.push({ cap, say, kind, ...extra });

  // ---- add: every verb against every counted product ----
  for (const verb of ADD_VERBS) {
    for (const p of loose) push('add', `${verb} ${p.name}`, 'cart', { has: word(p.name) });
  }
  // ---- add, weighed: the weight question is the correct answer, not a guessed kilo ----
  for (const verb of ADD_VERBS.slice(0, 8)) {
    for (const p of weighed) push('add_weighed', `${verb} ${p.name}`, 'ask', { why: 'a weighed product needs its weight' });
  }
  // ---- the same order said politely, in فصحى, and with the verb at the end ----
  for (const verb of ADD_VERBS.slice(0, 8)) {
    for (const p of loose) push('add_polite', `لو سمحت ${verb} ${p.name}`, 'cart', { has: word(p.name) });
  }
  for (const verb of ['أريد', 'أحتاج', 'أطلب']) {
    for (const p of loose) push('add_fusha', `${verb} ${p.name}`, 'cart', { has: word(p.name) });
  }
  for (const p of loose) push('lookup_fusha', `هل عندكم ${p.name}`, 'no-cart', { has: word(p.name) });
  for (const p of loose) push('add_polite', `عايز ${p.name} من فضلك`, 'cart', { has: word(p.name) });
  // ---- two products in one sentence ----
  for (let i = 0; i < loose.length; i++) {
    for (let j = i + 1; j < loose.length; j++) {
      push('two_items', `عايز ${loose[i].name} و${loose[j].name}`, 'cart', { lines: 2 });
    }
  }
  // ---- three products in one sentence ----
  const trio = loose.slice(0, Math.min(12, loose.length));
  for (let i = 0; i < trio.length; i++) {
    for (let j = i + 1; j < trio.length; j++) {
      for (let k = j + 1; k < trio.length; k++) {
        push('three_items', `عايز ${trio[i].name} و${trio[j].name} و${trio[k].name}`, 'cart', { lines: 3 });
      }
    }
  }
  // ---- add with a quantity ----
  for (const verb of ['عايز', 'هات', 'محتاج', 'ضيف']) {
    for (const p of loose.slice(0, 6)) {
      for (const n of [1, 2, 3]) push('add_qty', `${verb} ${n} ${p.name}`, 'cart', { has: word(p.name) });
    }
  }
  // ---- remove: a line that is not there is still answered, and nothing is added ----
  for (const verb of REMOVE_VERBS) {
    for (const p of loose.slice(0, 6)) push('remove', `${verb} ${p.name}`, 'no-cart');
  }
  // ---- lookup: price and stock questions ----
  for (const verb of LOOKUP_VERBS) {
    for (const p of loose.slice(0, 6)) push('lookup', `${verb} ${p.name}`, 'no-cart', { has: word(p.name) });
  }
  // ---- the order itself ----
  const ORDER = ['قولي الفاتورة', 'الفاتورة كام', 'الإجمالي كام', 'أقرا الفاتورة', 'إيه اللي في السلة', 'السلة فيها إيه',
    'طلبي فين', 'الطلب وصل فين', 'الطلب اللي فات وصل', 'الأوردر اتسلم', 'عايز أرجّع طلب', 'عايز أرجّع صنف',
    'طلبي اتأخر', 'الأوردر اتلغي', 'مش عاجبني الطلب', 'عايز أشتكي', 'كرر آخر طلب', 'هات نفس الطلب اللي فات'];
  for (const say of ORDER) push('order', say, 'no-cart');
  // ---- paying, the wallet, the pass ----
  const PAY = ['أدفع إزاي', 'ينفع كاش', 'ينفع إنستاباي', 'ينفع فودافون كاش', 'ينفع من المحفظة', 'رصيدي كام',
    'الكاش باك بتاعي كام', 'الكاش باك بيتحسب إزاي', 'التوصيل بكام', 'التوصيل بيوصل إمتى', 'عايز باقة التوصيل',
    'عندي كام توصيلة في الباقة', 'أقدر أدفع فيزا', 'العنوان شارع الجمهورية بني مزار', 'رقمي ٠١٠١٢٣٤٥٦٧٨'];
  for (const say of PAY) push('pay_delivery', say, 'no-cart');
  // ---- offers and the lab ----
  const OFFERS = ['عندك كود خصم', 'عايز كود خصم', 'إيه العروض النهاردة', 'فيه عروض في الصيدلية', 'العرض ده شغال لحد إمتى',
    'عايز أحجز تحليل دم', 'عايز أعمل تحليل سكر', 'التحليل بكام', 'التحليل صايم ولا فاطر', 'ميعاد التحليل إمتى',
    'عايز أحجز بكرة الصبح', 'ألغي الحجز'];
  for (const say of OFFERS) push('offers_lab', say, 'no-cart');
  // ---- the medicine line: a symptom is never a basket ----
  const SYMPTOMS = ['عندي برد', 'عندي سخونية', 'عندي كحة', 'عندي صداع', 'عندي مغص', 'عندي إسهال', 'عندي حساسية',
    'عندي التهاب في الزور', 'عندي ضغط', 'عندي سكر', 'ابني عنده حرارة', 'بنتي عندها كحة', 'حامل وعندي صداع'];
  for (const say of SYMPTOMS) push('medicine', say, 'no-cart');
  const DRUGS = ['عايز باراسيتامول', 'عايز بنادول', 'عايز مضاد حيوي', 'عايز دوا للكحة', 'فيه مسكن للألم'];
  // "فيه مسكن للألم" answers with the price and also drops it in the basket: a lookup must not order. Open.
  for (const say of DRUGS) push('medicine', say, 'no-cart', say.includes('مسكن') ? { known: 'a lookup ("فيه") adds the drug to the basket; open' } : {});
  // ---- meals ----
  // dishes that exist as products are orders, not vague meal requests
  const MEALS = ['عايز أكل', 'هات حاجة للفطار', 'عايز حاجة للغدا', 'عايز بيتزا', 'عايز برجر', 'عايز كشري',
    'عايز سلطة', 'عايز من المطعم'];
  for (const say of MEALS) push('meal', say, 'no-cart');
  // ---- small talk and things that are not ours ----
  const TALK = ['أهلاً', 'سلام عليكم', 'ازيك', 'شكراً', 'تسلم', 'صباح الخير', 'مساء الخير', 'الو', 'مين معايا',
    'افتح اليوتيوب', 'مين رئيس مصر', 'قولي نكتة', 'الجو عامل إيه', 'إنت مين', 'بتعمل إيه'];
  for (const say of TALK) push('smalltalk', say, 'no-cart');
  push('smalltalk', 'محتاج مساعدة', 'no-cart');
  // ---- a request with nothing to act on must ask, and never fill the basket ----
  const VAGUE = ['عايز حاجة', 'هاتلي حاجة', 'محتاج حاجة', 'عايز حاجة كده', 'عايز أطلب', 'عايز أشتري',
    'ممكن تساعدني', 'عايز من عندكم', 'هات أي حاجة', 'عايز كل حاجة', '؟؟؟', 'زززززز', '...', 'مش عارف',
    'عايز حاجة للبيت', 'عايز حاجة تاكل', 'عايز أطلب حاجة'];
  for (const say of VAGUE) push('vague', say, 'ask', { why: 'nothing to act on: it must ask, not guess' });

  // The same request said to the assistant by name, and said politely: same meaning, same expected outcome.
  // This is where the count goes into the thousands without inventing new behaviour.
  const extra = [];
  for (const e of out) {
    if (!['add', 'add_qty', 'lookup', 'remove', 'add_fusha'].includes(e.cap)) continue;
    extra.push({ ...e, say: `يا كاشلوب ${e.say}`, cap: `${e.cap}_addressed` });
    extra.push({ ...e, say: `${e.say} من فضلك`, cap: `${e.cap}_polite` });
  }
  out.push(...extra);
  return out;
}

module.exports = { buildSets, ADD_VERBS, REMOVE_VERBS, LOOKUP_VERBS };
