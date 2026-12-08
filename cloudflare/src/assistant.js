// The assistant on the Worker.
//
// Two halves, and the order matters: the catalogue answers first, the model second. A model call can
// be slow, rate-limited or missing entirely, and a customer who asks for milk must still get milk and
// a price. So the search runs on D1, and the model is only asked to put the answer into a sentence
// once there is something true to say. No price is ever invented: every number here is read from the
// products table in the same request.
//
// The model key is a Worker secret (GEMINI_API_KEY). With no key the assistant is a search that
// speaks; it never pretends to be a model.

const CONFIRM_LINE = 'راجع السلة وأكد';
const CONFIRM_WORDS = ['أكد', 'اكد', 'تأكيد', 'تم', 'اطلب', 'confirm'];
const STOP = new Set(['عايز', 'عاوز', 'محتاج', 'ممكن', 'لو', 'سمحت', 'من', 'في', 'على', 'عن', 'و', 'مع', 'يا', 'فندم',
  'حاجة', 'حاجات', 'عندك', 'عندكم', 'فيه', 'فيها', 'ايه', 'إيه', 'كام', 'بكام', 'دلوقتي', 'النهاردة', 'انا', 'أنا', 'هات']);

const norm = (s) => String(s || '')
  .replace(/[\u064B-\u065F\u0640]/g, '')
  .replace(/[أإآٱ]/g, 'ا')
  .replace(/ى/g, 'ي')
  .replace(/ة/g, 'ه')
  .toLowerCase()
  .trim();

// A conjunction is a prefix, so "وحاجة" is the same ask as "حاجة" and must be dropped like one, or it
// survives as a product word and the shelf filter finds nothing.
const bare = (w) => (w.length > 3 && w[0] === 'و' ? w.slice(1) : w);
const words = (s) => norm(s).split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 1 && !STOP.has(w) && !STOP.has(bare(w)));
const money = (cents) => {
  const v = (Number(cents) || 0) / 100;
  return Number.isInteger(v) ? String(v) : v.toFixed(2);
};
const ar = (n) => String(n);

// One query per token, then rank in the Worker: the shop is small enough that ranking here costs
// nothing, and it keeps the SQL simple enough to read.
// A token is searched in the spellings Arabic actually writes it in: hamza forms of alef at the
// start, and ta marbuta or ha at the end. Without this "عايز ارز" finds nothing while the shelf says
// "أرز", which looks to the customer like the shop is empty. A normalised name column would be the
// tidier answer; until that exists, the variants do the job without a migration.
// The same shoe is a جزمة at one shop and a حذاء at another, and كوتشي is how a Cairene says sneaker.
const SHOE_SYNONYMS = { جزمه: ['حذاء'], جزمة: ['حذاء'], كوتشي: ['حذاء'], حذاء: ['جزمه', 'كوتشي'] };
function variants(tok) {
  const out = new Set([tok]);
  for (const syn of SHOE_SYNONYMS[tok] || []) out.add(syn);
  // "لبن وبيض" arrives as one token, "وبيض". The conjunction is a prefix, not part of the name, so the
  // bare word is searched too - while a word that genuinely starts with و, like ورق, still matches itself.
  if (tok.length > 3 && tok[0] === 'و') out.add(tok.slice(1));
  const head = tok[0], tail = tok[tok.length - 1];
  const heads = { ا: ['ا', 'أ', 'إ', 'آ'], أ: ['أ', 'ا', 'إ', 'آ'], إ: ['إ', 'ا', 'أ', 'آ'], آ: ['آ', 'ا', 'أ', 'إ'] }[head] || [head];
  const tails = { ه: ['ه', 'ة'], ة: ['ة', 'ه'], ي: ['ي', 'ى'], ى: ['ى', 'ي'] }[tail] || [tail];
  for (const h of heads) for (const t of tails) out.add(h + tok.slice(1, -1) + t);
  for (const base of [...out]) {
    if (base === tok) continue;
    const bh = base[0], bt = base[base.length - 1];
    const hs = { ا: ['ا', 'أ', 'إ', 'آ'] }[bh] || [bh];
    const ts = { ه: ['ه', 'ة'], ة: ['ة', 'ه'], ي: ['ي', 'ى'], ى: ['ى', 'ي'] }[bt] || [bt];
    for (const h of hs) for (const t of ts) out.add(h + base.slice(1, -1) + t);
  }
  return [...out];
}

// A customer names a shelf, not a product. "حاجة ساقعة" is Egyptian for a cold drink; read word by
// word, ساقعة looks like the opposite of حار and a matcher answers it with noodles, spicy tuna and hot
// mustard. So a shelf phrase constrains the candidates to that shelf before any word ranking happens,
// and the ranking then happens inside the shelf.
const SHELVES = [
  {
    key: 'مشروبات',
    phrases: ['حاجه ساقعه', 'حاجه بارده', 'حاجه للعيال', 'حاجه للاولاد', 'ساقعه', 'ساقع', 'بارده', 'مشروب', 'مشروبات', 'عصير', 'عصائر'],
    categories: ['مشروبات'],
    names: ['مياه', 'ميه', 'عصير', 'بيبسي', 'كولا', 'شويبس', 'فانتا', 'سفن', 'صودا', 'مشروب', 'جالون', 'مياه غازيه'],
  },
];
const shelfWords = new Set(SHELVES.flatMap((s) => s.phrases.flatMap((p) => p.split(' '))));
function shelfOf(q) {
  const n = norm(q);
  return SHELVES.find((s) => s.phrases.some((p) => n.includes(p))) || null;
}

// A generic staple means the plain line. "لبن" is milk; almond milk, lactose-free and flavoured milk are
// different products and come back only when the customer says so. Same for rice, sugar, oil and cheese.
const STAPLES = ['لبن', 'حليب', 'ارز', 'سكر', 'زيت', 'جبنه', 'دقيق', 'مكرونه', 'صلصه', 'ملح', 'قهوه'];
const VARIETIES = ['لوز', 'صويا', 'جوز الهند', 'خالي اللاكتوز', 'لاكتوز', 'لايت', 'خفيف', 'قليل الدسم', 'منزوع', 'مكثف', 'مبخر', 'بودره', 'نباتي', 'فانيليا', 'شوكولاته', 'فراوله', 'مانجو', 'موز', 'عسل', 'دايت', 'بسمتي', 'اطفال', 'للاطفال', 'مراحل', 'بريبيو', 'ابتاميل', 'بيبي', 'بيبيلاك', 'نوتري', 'لاكتو', 'جونيور', 'رقم'];

// A meal is not a shelf. In the hypermarket "برجر" is a frozen patty mix, so an ask that names food to
// eat has to be answered by a restaurant or not at all - never by the supermarket next door.
const MEALS = ['برجر', 'بيتزا', 'كشري', 'وجبه', 'ساندوتش', 'فطار', 'عشاء', 'غدا', 'مشويات', 'شاورما', 'كريب', 'فرايز', 'مطعم', 'دليفري', 'اكل'];
// Clothes are a shelf as well, and a wardrobe word is not a product name: "هدوم" and "لبس" say which shop
// the customer means, and "مقاس لارج" is a size the catalogue never records, so it cannot be answered by
// a product whose name happens to hold the word. A pack of tissues is not a "طقم للبنات" either.
const CLOTHES_SHELF = ['هدوم', 'ملابس', 'لبس', 'حوايج', 'اواعي', 'تيشيرت', 'تى شيرت', 'قميص', 'قمصان', 'بنطلون', 'بناطيل', 'جينز', 'شورت', 'فستان', 'فساتين', 'جاكيت', 'جاكت', 'بلوزه', 'تونيك', 'جيبه', 'جيبة', 'عبايه', 'عباية', 'طقم', 'بدله', 'بدلة', 'بيجامه', 'ترنج', 'سويت شيرت', 'هودي', 'كوتشي', 'جزمه', 'جزمة', 'حذاء', 'احذيه', 'شبشب', 'صندل', 'حزام', 'شنطه', 'كاب'];
const CLOTHES_GENERIC = new Set(['هدوم', 'ملابس', 'لبس', 'حوايج', 'اواعي', 'حاجه', 'حاجا']);
const AUDIENCE_WORDS = new Set(['رجالي', 'رجالى', 'رجال', 'للرجال', 'حريمي', 'نسائي', 'نساء', 'للنساء', 'ولادي', 'اولاد', 'للاولاد', 'بناتي', 'بنات', 'للبنات', 'اطفال', 'للاطفال', 'عيال', 'للعيال', 'شبابي', 'شباب', 'كبار', 'صغير', 'صغيره', 'ستاتي']);
function audienceOf(qn) {
  if (/(عيال|للعيال|اطفال|للاطفال|ولادي|بناتي|للبنات|للاولاد|اولاد|بنات|رضع|بيبي|صغير)/.test(qn)) return 'kids';
  if (/(حريمي|نسائي|للنساء|نساء|ستاتي)/.test(qn)) return 'women';
  if (/(رجالي|رجالى|للرجال|رجال|شبابي|شباب)/.test(qn)) return 'men';
  return null;
}
const SPORTY = ['رياضي', 'رياضيه', 'جري', 'كوتشي', 'سبورت', 'sport', 'running', 'walk', 'trainer'];
// A complaint is not a word search. "دواء للصداع" used to match the word دواء and hand over whatever
// carried it - a wrong medicine is worse than no answer, so a symptom ask may only be answered by a
// medicine that treats that symptom, and says "not available" when the catalogue has none.
// Words that carry no product meaning once the complaint is known.
const ASK_FILLER = new Set(['حاجه', 'حاجا', 'دوا', 'دواء', 'علاج', 'حبوب', 'اقراص', 'قرص', 'شراب', 'لبوس', 'عندك', 'عندكم']);
const SYMPTOMS = [
  { words: ['صداع', 'شقيقه', 'ميجرين'], terms: ['باراسيتامول', 'بنادول', 'بانادول', 'كتافلام', 'سيتامول', 'بروفين', 'نوفالجين', 'سولبادين', 'ميجرانيل'], avoid: ['كولد', 'برد', 'زكام', 'رشح', 'احتقان', 'سعال', 'كحه'] },
  { words: ['معده', 'معدل', 'حرقان', 'قولون', 'حموضه', 'انتفاخ'], terms: ['اوميبرازول', 'انتودين', 'مالوكس', 'دوجماتيل', 'موتيليوم', 'نيكسيوم', 'جاستروجارد'] },
  { words: ['برد', 'زكام', 'رشح', 'انفلونزا'], terms: ['كونجستال', 'فلوتاب', 'بانادول كولد', 'سيلدين'] },
  { words: ['سخونيه', 'حراره', 'حمي'], terms: ['باراسيتامول', 'بنادول', 'بانادول', 'سيتامول', 'بروفين'] },
  { words: ['كحه', 'سعال'], terms: ['توسيفين', 'برونشيكيور', 'كودافين', 'ايزونيل', 'سيلجون', 'ميكوفين'] },
  { words: ['حساسيه', 'حكه', 'هرش'], terms: ['كلاريتين', 'زيرتك', 'تلفاست', 'لوراتادين', 'سيتريزين', 'فينستيل'] },
  { words: ['اسهال'], terms: ['انتينال', 'سميكتا', 'فلاجيل', 'زنتاك'] },
  { words: ['الم', 'وجع', 'مغص'], terms: ['باراسيتامول', 'بنادول', 'بانادول', 'كتافلام', 'بروفين', 'ايبوبروفين'], avoid: ['كولد', 'برد', 'زكام', 'رشح', 'احتقان'] },
];
function symptomFor(seg) {
  const qn = norm(seg);
  return SYMPTOMS.find((sy) => sy.words.some((w) => qn.includes(w))) || null;
}
function sectorFor(seg) {
  const qn = norm(seg);
  if (MEALS.some((w) => qn.includes(w))) return 'restaurant';
  if (symptomFor(seg)) return 'pharmacy';
  if (CLOTHES_SHELF.some((w) => qn.includes(w))) return 'clothes';
  return null;
}

async function searchSegment(env, seg, limit, onlyMerchant, sector, sym) {
  const shelf = shelfOf(seg);
  // The shelf's own words carry no product meaning once the shelf is chosen: "ساقعة" and "للعيال" must
  // not then be searched as product names, or the shelf filter and the word filter cancel each other out.
  let toks = words(seg)
    .filter((t) => !(shelf && (shelfWords.has(t) || shelfWords.has(bare(t)))))
    .filter((t) => !CLOTHES_GENERIC.has(t) && !CLOTHES_GENERIC.has(bare(t)) && !AUDIENCE_WORDS.has(t) && !AUDIENCE_WORDS.has(bare(t)))
    .slice(0, 4);
  // Once the complaint names the medicine, the words around it are grammar: "عندك حاجه للكحه" must not
  // demand a product whose name contains حاجه.
  if (sym) {
    // The complaint decides the search: "دواء للصداع" is answered by the medicines that treat a headache,
    // not by a product whose name contains للصداع. Ordinary words here only get in the way.
    toks = [];
  }
  const qn = norm(seg);
  // A grown-up asking for a cough remedy is not asking for infant suppositories: the children's rows only
  // answer a sentence that says a child.
  const childAsk = /طفل|اطفال|أطفال|عيال|بيبي|رضع|صغير|مدرسه|مدرسة/.test(qn);
  const sporty = /رياض|جري|كوتشي|سبورت|sport/.test(qn);
  const askedVariety = VARIETIES.filter((v) => qn.includes(v));
  const staples = toks.filter((t) => STAPLES.includes(t));
  const dropAsVariant = (hay) => staples.length > 0 && VARIETIES.some((v) => !askedVariety.includes(v) && hay.includes(v));

  const groups = toks.map((t) => {
    const vs = variants(t);
    return '(' + vs.map(() => '(p.name_ar LIKE ? OR p.name_en LIKE ?)').join(' OR ') + ')';
  });
  const args = toks.flatMap((t) => variants(t).flatMap((v) => [`%${v}%`, `%${v}%`]));

  let shelfWhere = null;
  if (shelf) {
    // The name decides the shelf, not the category: this catalogue's categories are dirty - the
    // hypermarket's "مشروبات" shelf holds coffee capsules and cotton pads - so a shelf built from the
    // category alone answers a cold drink with a face cream. Word-start only, too: a bare substring
    // answers "كولا" with "والكولاجين".
    const pats = (n) => variants(n).flatMap((v) => [`${v}%`, `% ${v}%`]);
    const nameArgs = shelf.names.flatMap((n) => pats(n).flatMap((v) => [v, v]));
    const name = shelf.names.flatMap((n) => pats(n).map(() => '(p.name_ar LIKE ? OR p.name_en LIKE ?)')).join(' OR ');
    shelfWhere = `(${name})`;
    args.push(...nameArgs);
  }
  // The merchant value goes in once, next to the other values, because the query is built twice below.
  if (onlyMerchant) args.push(onlyMerchant);
  if (sector) args.push(sector);
  // Clothes are cut for a person: a men's shirt and a boy's shirt are different rows, and a plain ask
  // means a grown-up. The category column says which, and the Arabic name usually repeats it - the
  // English one cannot be trusted here, because every "Women's" holds the letters of "men's".
  let audienceWhere = null;
  if (sector === 'clothes') {
    const aud = audienceOf(qn);
    const kidStem = "(p.name_ar LIKE '%طفال%' OR p.name_ar LIKE '%ولاد%' OR p.name_ar LIKE '%بنات%' OR p.name_en LIKE '%kids%' OR COALESCE(p.category, '') = 'أطفال')";
    if (aud === 'kids') audienceWhere = kidStem;
    else if (aud === 'women') audienceWhere = "(p.name_ar LIKE '%نسائ%' OR p.name_ar LIKE '%حريم%' OR (COALESCE(p.category, '') = 'نسائي' AND p.name_ar NOT LIKE '%رجال%'))";
    else if (aud === 'men') audienceWhere = "(p.name_ar LIKE '%رجال%' OR (COALESCE(p.category, '') = 'رجالي' AND p.name_ar NOT LIKE '%نسائ%' AND p.name_ar NOT LIKE '%حريم%'))";
    else audienceWhere = `NOT ${kidStem}`;
  }

  // A medicine has to treat the complaint: these are the only names allowed to answer the ask.
  let mustWhere = null;
  if (sym && sym.terms && sym.terms.length) {
    mustWhere = '(' + sym.terms.map(() => '(p.name_ar LIKE ? OR p.name_en LIKE ?)').join(' OR ') + ')';
    args.push(...sym.terms.flatMap((m) => [`%${m}%`, `%${m}%`]));
  }

  // Every word of one ask has to match when a row does that: "جبنة رومي" is not cheese-flavoured
  // crisps. When nothing matches all of them, the ask falls back to any of them rather than nothing.
  const build = (join) => {
    let w = groups.length ? groups.join(join) : ((shelfWhere || mustWhere || audienceWhere) ? '1' : '0');
    if (shelfWhere) w = `(${w}) AND ${shelfWhere}`;
    if (onlyMerchant) w = `(${w}) AND p.merchant_id = ?`;
    if (sector) w = `(${w}) AND m.sector = ?`;
    if (audienceWhere) w = `(${w}) AND ${audienceWhere}`;
    if (mustWhere) w = `(${w}) AND ${mustWhere}`;
    return `SELECT p.id, p.name_ar, p.name_en, p.price_cents, p.unit, p.image_url, p.emoji, p.in_stock,
            p.category, p.price_on_request, p.merchant_id, m.name AS merchant_name, m.sector AS merchant_sector,
            m.cashback_bp, m.show_cashback, m.emoji AS merchant_emoji
       FROM products p JOIN merchants m ON m.id = p.merchant_id
      WHERE p.in_stock = 1 AND (${w})
      -- The scoring happens in the Worker, so the rows it scores have to include the good ones. At 60,
      -- a token like لبن was answered by whichever 60 rows SQLite happened to return - on this
      -- catalogue that was the pharmacy's infant formula, and the hypermarket's own milk never
      -- reached the ranking at all.
      LIMIT 500`;
  };
  let rows = await env.DB.prepare(build(' AND ')).bind(...args).all();
  if (!(rows.results || []).length && groups.length > 1) rows = await env.DB.prepare(build(' OR ')).bind(...args).all();
  // A word that starts a word in the name beats one buried inside another word: "بيض" must find eggs,
  // not "أرز أبيض". Substring hits are kept only when nothing better exists, so a shelf with no real
  // match still answers with its closest rows instead of nothing at all.
  // A cold medicine carries بروفين in its name and treats the wrong thing: names that name another
  // complaint are dropped before anything is scored.
  const avoid = (sym && sym.avoid) || [];
  // A dirty price and the wrong patient are both worse than an honest "not there": a complaint ask never
  // answers with a one-piastre row, and a grown-up's ask never gets the children's row (or the reverse).
  const kidRow = (r) => /(للاطفال|اطفال|أطفال|رضع|بيبي|حديثي|جونيور)/.test(norm(`${r.name_ar || ''} ${r.name_en || ''}`));
  // A price-on-request row has no price to quote, and the assistant never quotes one it does not have.
  const usable = (r) => !r.price_on_request && (!sym || ((r.price_cents || 0) >= 100 && kidRow(r) === childAsk));
  const clean = (rows.results || []).filter((r) => usable(r) && (!avoid.length || !avoid.some((a) => norm(`${r.name_ar || ''} ${r.name_en || ''}`).includes(a))));
  const scored = clean
    .filter((r) => !dropAsVariant(norm(`${r.name_ar || ''} ${r.name_en || ''}`)))
    .map((r) => {
      const hay = norm(`${r.name_ar || ''} ${r.name_en || ''}`);
      let score = 0;
      for (const t of toks) {
        let best = 0;
        for (const v of variants(t)) {
          const esc = v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          if (new RegExp(`(^|\\s)${esc}(\\s|$)`).test(hay)) best = Math.max(best, 3);
          else if (new RegExp(`(^|\\s)${esc}`).test(hay)) best = Math.max(best, 2);
          else if (hay.includes(v)) best = Math.max(best, 1);
        }
        score += best;
      }
      // A complaint is answered by the medicine that treats it, so with no product words to score, the
      // treatment's own name in the product name is what ranks: بنادول above a syrup that merely
      // mentions بروفين somewhere inside another word.
      if (sym && !toks.length) {
        for (const m of sym.terms) {
          const v = norm(m);
          const esc2 = v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          if (new RegExp(`(^|\\s)${esc2}`).test(hay)) { score = Math.max(score, 3); break; }
          if (hay.includes(v)) score = Math.max(score, 1);
        }
        // The form matters as much as the molecule: a customer with a headache wants tablets, not an
        // ampoule, and this catalogue prices a few rows at a hundredth of a pound.
        if (/(اقراص|قرص|كبسول|بليستر|شريط|فوار|اكياس|أكياس)/.test(hay)) score += 2;
        else if (/(لبوس|استحلاب)/.test(hay)) score += 1;
        if (/(امبول|أمبول|حقن|فيال|وريدي|تنقيط|محلول)/.test(hay)) score -= 3;
        if ((r.price_cents || 0) < 100) score -= 3;
        if (/صداع|مسكن/.test(hay)) score += 1;
      }
      // Infant formula lives at the pharmacy and its name still says لبن. For a plain staple the
      // pharmacy is the wrong shelf, so its rows rank below a grocery's, not above it.
      if ((staples.length || shelf) && r.merchant_sector === 'pharmacy') score -= 2;
      if (sector === 'clothes' && sporty && SPORTY.some((w) => hay.includes(w))) score += 2;
      if (sector === 'clothes' && !audienceOf(qn)) {
        // Only the Arabic name is read here: every English women's name holds the letters of "men's".
        const ar = norm(String(r.name_ar || ''));
        if (!/(رجالي|رجالى|نسائي|حريمي)/.test(ar)) score += 2;
        else if (/(رجالي|رجالى)/.test(ar)) score += 1;
      }
      // 360 catalogue rows carry a price of one piastre, which is an import default and not a price.
      // They must never win a tie-break on price until the data is repaired.
      if ((r.price_cents || 0) < 100) score -= 2;
      return { r, score };
    })
    .sort((a, b) => b.score - a.score || a.r.price_cents - b.r.price_cents);
  // Only the rows close to the best match answer the ask. Without this band, "جبنة رومي" also
  // brought cheese-flavoured crisps, because جبنة alone scores well on them; with it, the crisps stay
  // on their own shelf unless nothing better exists.
  const top = scored.length ? scored[0].score : 0;
  const band = (sym && !toks.length) ? Math.max(2, top - 2) : Math.max(2, top - 1);
  const strong = scored.filter((x) => x.score >= band);
  // A named product with no real match is answered with nothing - "not available" beats a look-alike.
  // A shelf is different: it is a kind of thing, so its closest rows are a fair answer.
  const pick = strong.length ? strong : ((shelf || (sector === 'clothes' && !toks.length)) ? scored : []);
  return pick.slice(0, limit).map((x) => (shelf ? { ...x.r, shelf: 1 } : x.r));
}

// A sentence can ask for several things and only one of them may name a shelf. "لبن وبيض وجبنة رومي،
// وحاجة ساقعة للعيال" is four asks: the drinks shelf constrains the cold drink and must not hide the
// milk, the eggs or the cheese. So the sentence is split where the customer pauses, each part is
// searched on its own shelf, and the parts are joined back into one basket.
// An ask is a thing the customer wants, so a sentence is split where they pause and where they say
// "and": "لبن وبيض وجبنة رومي" is three asks, and only then can each one be answered or honestly
// reported as not there.
function asksOf(q) {
  return String(q || '')
    .split(/[،,؛;\n]+/)
    .flatMap((x) => x.split(/(?:^|\s)و(?=[\p{L}])/u))
    .map((x) => x.trim())
    .filter(Boolean);
}

async function searchProducts(env, q, limit = 6) {
  // An ask is a thing the customer wants, so the sentence is split where they pause and where they say
  // "and": "لبن وبيض وجبنة رومي" is three asks, and only then can each one be answered, or honestly
  // reported as not there.
  const segs = asksOf(q);
  const parts = segs.length ? segs : [String(q || '')];
  const cap = Math.max(limit, parts.length * 2);
  const out = [];
  const seen = new Set();
  for (let i = 0; i < parts.length; i++) {
    for (const r of await searchSegment(env, parts[i], limit, null, sectorFor(parts[i]), symptomFor(parts[i]))) {
      if (seen.has(r.id)) continue;
      seen.add(r.id);
      out.push({ ...r, ask: i });
    }
  }
  return out.slice(0, cap);
}

// One shop per answer. Splitting a basket across shops means two deliveries and two fees, and the
// customer asked one question; the shop with the most matches is the one that answers it.
function basketOf(hits) {
  // The shop that answers the most parts of the sentence wins, not the shop with the most rows: a
  // pharmacy can hold five kinds of baby formula and still be the wrong shop for milk, eggs and cheese.
  const byShop = new Map();
  for (const h of hits) {
    const cur = byShop.get(h.merchant_id) || { rows: 0, asks: new Set() };
    cur.rows += 1;
    cur.asks.add(h.ask == null ? 0 : h.ask);
    byShop.set(h.merchant_id, cur);
  }
  let best = null;
  for (const [mid, v] of byShop) {
    const cand = { mid, asks: v.asks.size, rows: v.rows };
    if (!best || cand.asks > best.asks || (cand.asks === best.asks && cand.rows > best.rows)) best = cand;
  }
  if (!best) return null;
  // One line per ask. The customer asked for milk, eggs, cheese and a cold drink: four things, not
  // every row in the shop that shares a word with one of them.
  // One line per ask, except for a shelf: "حاجة ساقعة" is not one bottle, so a shelf ask may show three.
  const seenAsk = new Map();
  const lines = hits.filter((h) => {
    if (h.merchant_id !== best.mid) return false;
    const a = h.ask == null ? 0 : h.ask;
    const cap = h.shelf ? 3 : 1;
    const n = seenAsk.get(a) || 0;
    if (n >= cap) return false;
    seenAsk.set(a, n + 1);
    return true;
  });
  const items = lines.map((h) => ({
    product_id: h.id, name: h.name_ar, name_en: h.name_en, qty: 1, unit: h.unit, ask: h.ask,
    price: h.price_cents, line_total: h.price_cents, image_url: h.image_url, emoji: h.emoji,
    price_on_request: h.price_on_request ? 1 : 0,
  }));
  const total = items.reduce((a, i) => a + i.line_total, 0);
  const first = lines[0];
  return {
    merchant_id: best.mid, merchant_name: first.merchant_name, merchant_emoji: first.merchant_emoji,
    cashback_bp: first.cashback_bp || 0, show_cashback: first.show_cashback == null ? 1 : first.show_cashback,
    items, total, _hits: lines,
  };
}

function cashbackOf(basket) {
  if (!basket || !basket.show_cashback || !basket.cashback_bp) return 0;
  return Math.floor((basket.total * basket.cashback_bp) / 10000);
}

function answerFor(basket, hits, q) {
  if (!hits.length) {
    // Quote the thing he asked for, not the sentence he said it in.
    const what = words(q).slice(0, 3).join(' ') || String(q).slice(0, 40);
    return `مفيش ${what} على الرف دلوقتي. جرّب كلمة تانية، أو ابعتلي اسم المنتج زي ما هو مكتوب.`;
  }
  const cb = cashbackOf(basket);
  const lines = basket.items.slice(0, 3).map((i) => `${i.name} بـ${money(i.price)} جنيه`).join('، ');
  const head = `أه، ${lines} عند ${basket.merchant_name}.`;
  const more = basket.items.length > 3 ? ` وفي ${ar(basket.items.length - 3)} كمان في السلة.` : '';
  const cash = cb > 0 ? ` وهيرجعلك ${money(cb)} جنيه على المحفظة.` : '';
  return `${head}${more}${cash} ${CONFIRM_LINE} لو عاجبك.`;
}

// The model gets the catalogue rows as facts and is told to use nothing else. It is asked for one
// short Egyptian-Arabic sentence, because the app reads it aloud.
async function askModel(env, q, hits) {
  const key = env && env.GEMINI_API_KEY;
  if (!key) return null;
  const model = (env.GEMINI_MODEL || 'gemini-flash-latest').split(',')[0].trim();
  const facts = hits.slice(0, 6).map((h) => `- ${h.name_ar} | ${money(h.price_cents)} جنيه | ${h.merchant_name}`).join('\n') || '(لا يوجد شيء مطابق على الرف)';
  const body = {
    contents: [{ role: 'user', parts: [{ text: `سؤال العميل: ${q}\n\nالمنتجات المتاحة على الرف:\n${facts}` }] }],
    systemInstruction: { parts: [{ text: 'انت مساعد كاش لوب. رد بجملة أو جملتين بالمصري، من غير مقدمات. استخدم الأسعار والأسماء اللي في القائمة بس. لو مفيش منتج مطابق قول كده بصراحة وما تخترعش حاجة. ما تدّيش نصيحة طبية.' }] },
    generationConfig: { temperature: 0.4, maxOutputTokens: 220 },
  };
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 12000);
  try {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify(body),
      signal: ctl.signal,
    });
    if (!res.ok) return null;
    const data = await res.json();
    const text = data && data.candidates && data.candidates[0] && data.candidates[0].content
      && data.candidates[0].content.parts && data.candidates[0].content.parts.map((p) => p.text || '').join('').trim();
    return text ? { text, model } : null;
  } catch (e) {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function respond(env, q) {
  const query = String(q || '').trim().slice(0, 300);
  if (!query) return { error: 'اكتب سؤالك', code: 400 };

  // Confirming is a cart action, not a chat action: the assistant points at the cart and never
  // places an order from a sentence.
  if (CONFIRM_WORDS.includes(query) || CONFIRM_WORDS.includes(norm(query))) {
    return { mode: 'confirm', intent: 'confirm', answer: `مفيش أوردر بيتعمل من الشات. ${CONFIRM_LINE} في السلة.`,
      confirm_line: CONFIRM_LINE, needs_confirm: false, items: [], total: 0, cashback: 0, results: [] };
  }

  const hits = await searchProducts(env, query);
  let basket = basketOf(hits);
  // One shop answers the whole sentence. When the shop that covers the most parts of it has nothing for
  // one of the parts - the hypermarket has the milk, the eggs and the cheese, but its drinks ranked below
  // a pharmacy's - the missing part is looked up inside that same shop instead of being dropped.
  if (basket) {
    const parts = asksOf(query);
    const covered = new Set(basket.items.map((i) => i.ask));
    const extra = [];
    for (let i = 0; i < parts.length; i++) {
      if (covered.has(i)) continue;
      const found = await searchSegment(env, parts[i], 2, basket.merchant_id);
      if (found.length) extra.push({ ...found[0], ask: i });
    }
    if (extra.length) basket = basketOf([...basket._hits, ...extra]);
  }
  const base = {
    mode: 'search', intent: 'search',
    answer: basket ? answerFor(basket, hits, query) : answerFor(null, [], query),
    confirm_line: basket ? CONFIRM_LINE : null,
    needs_confirm: !!basket,
    merchant: basket ? { id: basket.merchant_id, name: basket.merchant_name } : null,
    items: basket ? basket.items : [],
    total: basket ? basket.total : 0,
    cashback: cashbackOf(basket),
    show_cashback: basket ? basket.show_cashback : 1,
    missing: [],
    results: basket ? basket.items : [],
  };

  // A size is not in this catalogue, so the app says who confirms it instead of pretending a shirt is
  // large because the word لارج was in the sentence.
  const sizeAsked = (norm(query).match(/لارج|ميديم|سمول|xl|xxl|اكس لارج|مقاس ?[0-9]+/) || [])[0];
  if (basket && sizeAsked && !basket.items.some((i) => norm(String(i.name || '')).includes(sizeAsked))) {
    base.answer = `المقاس مش مكتوب عندنا، فالمحل هو اللي يأكد المقاس. ${base.answer}`;
  }

  const model = await askModel(env, query, hits);
  if (model) {
    return { ...base, mode: 'model', answer: base.total ? `${model.text} ${CONFIRM_LINE} لو عاجبك.` : model.text, note: `model:${model.model}` };
  }
  return base;
}

export { respond, searchProducts, asksOf, basketOf, cashbackOf, answerFor, norm, words, bare, shelfOf, SHELVES, STAPLES, VARIETIES, CONFIRM_LINE };
