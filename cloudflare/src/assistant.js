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

import { siteIndexIds, wordInIndex } from './siteindex.js';
// One stop list for the whole app, and this is the only copy of it. The bundle fetches the same file at
// /data/stopwords.json; before this, the assistant kept its own list and the two drifted apart in both
// directions - the bundle stripped 31 words the assistant kept (اللي, أحسن, ترشحلي, تنصحني, بيه), which is
// exactly what made «إيه اللي عندكم فيه» answer with a chicken wrap. `filler` and `nextQ` are the bundle's own
// lists word for word; `assistant_only` holds the words only this file used, so nothing it knew is lost.
import STOPWORDS from '../data/stopwords.mjs';
// **كلمة الكتالوج مش عطف (٢٤ ديسمبر).** «هات كيلو ونص ويفر» كانت بتتقسم «ويفر» → «يفر»،
// و«يفر» ما بتطابقش حاجة فالمطابقة الوسخة بترجّع «وابت صوص» و«فاير بيف باستا». الكلمة اللي
// موجودة في الكتالوج بشكلها الكامل («ويفر»، «وندر»، «وايت») اسم مش عطف.
import { CATALOG_TOKENS } from './catalog-tokens.js';
const CATSET = new Set(CATALOG_TOKENS.split('\n'));
import { lineCashbackCents } from './orders.js';
import { TOOL_DECLS, createCart, runToolLoop } from './tools.js';

import { memo } from './cache.js';
// **خطوة ١٤ (جيمناي ٢١ ديسمبر):** `matchItem` هو الحكم الوحيد على القبول. المسار ده كان بيسجّل
// تشابه حروف ويقبل من غير فحص جرعة/رقم/هوية — فكان بيقبل «… 1 لبن» لبند «… 2 لبن».
import { matchItem } from './segment.mjs';
import { unglueQuery, hybridAugment, rerankGroceryStaples } from './hybrid-search.mjs';

const CONFIRM_LINE = 'راجع السلة وأكد';
const CONFIRM_WORDS = ['أكد', 'اكد', 'تأكيد', 'تم', 'اطلب', 'confirm'];
// A number in a sentence is a quantity, not a word to search. "عايز ٢ سكر ستيفيا" is two of them and
// "نص كيلو منظف" is a half-kilo pack; read as words they matched a different product entirely.
// People say numbers, they do not type them. The recognizer returns "ثلاثه", never "3", so the counter
// reads the Egyptian forms: the ة/ه spellings, the hamza forms (norm() folds them), the teens and the tens
// a grocery order is spoken in. ميه is left out on purpose: in Egyptian it is water long before it is a
// hundred, and "عايز ميه" is the commonest drink in the catalogue.
const NUM_WORDS = {
  واحد: 1, واحده: 1, اتنين: 2, اثنين: 2, تنين: 2,
  تلاته: 3, تلات: 3, ثلاثه: 3, تلاتا: 3,
  اربعه: 4, اربع: 4, اربعا: 4,
  خمسه: 5, خمس: 5, خماسه: 5, خمستا: 5,
  سته: 6, ست: 6, ستا: 6, سبعه: 7, سبع: 7, سبعا: 7,
  // «تمن» is not eight here: in Egyptian it is what you pay - «كام تمن البيض» - and reading it as a count
  // invoiced eight trays. Someone who means eight says تمانية.
  تمانيه: 8, تمانيه: 8, ثمانيه: 8, تمانتا: 8,
  تسعه: 9, تسع: 9, تسعا: 9, عشره: 10, عشر: 10, عشرا: 10,
  // the teens
  حداشر: 11, اتناشر: 12, تلاتاشر: 13, اربعتاشر: 14, خمستاشر: 15,
  ستاشر: 16, سبعتاشر: 17, تمانتاشر: 18, تسعتاشر: 19,
  // the tens, and two hundred the way it is said after a product
  عشرين: 20, تلاتين: 30, اربعين: 40, خمسين: 50, ستين: 60, سبعين: 70, تمانين: 80, تسعين: 90,
  ميتين: 200,
};
const UNIT_GRAMS = { كيلو: 1000, كيلوجرام: 1000, كجم: 1000, كيلوغرام: 1000, جرام: 1, جم: 1, جرامات: 1, لتر: 1000 };
// Returns how many of the thing, or how much of it by weight. A weight is not a count: half a kilo of
// a cleaning liquid is a 500 ml pack, not two of anything.
function quantityOf(q) {
  // ٢ and 2 are the same number: the shelf is spoken about in Arabic, so the digits have to be read in it.
  let n = norm(q)
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)));
  // **العدد قبل الوزن المركّب (٢٤ ديسمبر).** «اتنين كيلو ونص ارز» كانت بتتقرا ١.٥ («كيلو ونص» بس)
  // و«اتنين» كلمة سايبة. القاعدة بقت تقرا العدد مع الوزن: اتنين كيلو ونص = ٢.٥، تلاتة كيلو وربع = ٣.٢٥.
  n = n.replace(/(^|\s)(\d+(?:[.,]\d+)?|اتنين|اثنين|تنين|تلاته|ثلاثه|تلات|تلاتة|اربعه|أربعه|اربعة|خمسه|خمسة|سته|ستة|سبعه|سبعة|تمانيه|تمانية|تسعه|تسعة|عشره|عشرة)?\s*(كيلو|كيلوجرام|كيلوغرام|كجم)\s*و\s*(نص|نصف|ربع|تلت)(?=\s|$)/gu,
    (m, pre, num, unit, fr) => {
      const W = { اتنين: 2, اثنين: 2, تنين: 2, تلاته: 3, ثلاثه: 3, تلات: 3, تلاتة: 3, اربعه: 4, أربعه: 4, اربعة: 4,
        خمسه: 5, خمسة: 5, سته: 6, ستة: 6, سبعه: 7, سبعة: 7, تمانيه: 8, تمانية: 8, تسعه: 9, تسعة: 9, عشره: 10, عشرة: 10 };
      const base = num ? (W[num] != null ? W[num] : Number(String(num).replace(',', '.'))) : 1;
      if (!Number.isFinite(base)) return m;
      const f = fr === 'ربع' ? 0.25 : fr === 'تلت' ? 0.33 : 0.5;
      return pre + String(Math.round((base + f) * 100) / 100) + ' ' + unit;
    });
  let count = null, grams = null;
  // "مقاس 32" is a size, not thirty-two of them. Read as a quantity it turned one pair of jeans into a
  // 32-piece order, cashback and all.
  n = n.replace(/(?:مقاس|مقاسات|size)\s*\d+(?:[.,]\d+)?/g, ' ');
  // A number with a size unit after it - "3 كجم", "500 مل", "12.5 مجم", "10%" - belongs to the product's
  // name or the pack asked for. It is a size, never how many to buy. Weights and volumes are kept as a
  // size to match against the shelf; doses and lengths are only removed.
  // **«كيلو ونص» قبل ما الوحدة تتاكل (٢٤ ديسمبر).** `SIZE` كان بيشيل «كيلو» الأول ويسيب «ونص» كلمة
  // في البحث («مفيش ونص فطائر عندنا»). الوزن المركّب بيتقرا قبل شيل الوحدات، والنتيجة كسر واحد.
  {
    const _mix = n.match(/(^|\s)(كيلو|كيلوجرام|كيلوغرام|كجم)\s*و\s*(نص|نصف|ربع|تلت)(?=\s|$)/);
    if (_mix) {
      const _f = _mix[3] === 'ربع' ? 0.25 : _mix[3] === 'تلت' ? 0.33 : 0.5;
      grams = Math.round((1 + _f) * 1000);
      n = n.replace(_mix[0], ' ');
    }
  }
  const SIZE = /(\d+(?:[.,]\d+)?)\s*(كيلوجرام|كيلوغرام|كيلو|كجم|كج|جرامات|جرام|جم|لتر|ملي|مل|مجم|ملجم|سم|ملم|مم|وحده|%|kg|mg|ml|g|l)(?![\u0621-\u064A])/g;
  const SIZE_G = { كيلوجرام: 1000, كيلوغرام: 1000, كيلو: 1000, كجم: 1000, كج: 1000, جرامات: 1, جرام: 1, جم: 1, لتر: 1000, ملي: 1, مل: 1, kg: 1000, g: 1, ml: 1, l: 1000 };
  n = n.replace(SIZE, (m, num, u) => {
    if (SIZE_G[u] != null && grams === null) grams = Math.round(Number(num.replace(',', '.')) * SIZE_G[u]);
    return ' ';
  });
  // A pack count in the drug's own name is what the box holds, not how many boxes he wants: "بيوريفامين
  // 200مجم 20 قرص شريط" read as twenty strips invoiced 1,260 instead of 63. Ten or more tablets, capsules,
  // ampoules or sachets after a number describe the pack; a small number next to a pill form - "2 اقراص" -
  // is still something a customer asks for, so it stays a quantity.
  n = n.replace(/(\d+(?:[.,]\d+)?)\s*(كبسولات|كبسوله|كبسولة|كبسول|اقراص|أقراص|قرص|امبولات|أمبولات|امبول|أمبول|فيال|تحاميل|لبوس|نقط|اكياس|أكياس|فوار)(?![\u0621-\u064A])/g,
    (m, num) => (Number(String(num).replace(',', '.')) >= 10 ? ' ' : m));
  // The dual: «طبقين» is two trays, «علبتين» two boxes, «كيلوين» two kilos. It is the commonest way an Egyptian says
  // two, and it carries no number word, so it used to be read as one of them.
  let dualWord = false;
  n = n.replace(/(^|\s)(كيلوين|كجمين)(?=\s|$)/g, () => { dualWord = true; return ' اتنين كيلو '; })
    .replace(/(^|\s)(طبقين|علبتين|كيسين|لترين|كرتونتين|كارتونتين|زجاجتين|ازازتين|قطعتين|حبتين|شريطين|باكتين|عبوتين|كوبايتين|رغيفين|برطمانين|دستتين)(?=\s|$)/g, () => { dualWord = true; return ' اتنين '; });
  // «كيلو ونص» is a kilo and a half and «اتنين كيلو وربع» two and a quarter: the fraction after the و is added to the
  // weight, not read as a half of one.
  let plusFrac = 0;
  const mixed = n.match(/(^|\s)(كيلو|كيلوجرام|كيلوغرام|كجم)\s*و\s*(نص|نصف|ربع|تلت)(?=\s|$)/);
  if (mixed) {
    plusFrac = mixed[3] === 'ربع' ? 0.25 : mixed[3] === 'تلت' ? 0.33 : 0.5;
    n = n.replace(mixed[0], ` ${mixed[2]} `);
  }
  const digits = n.match(/(?:^|\s)(\d+(?:[.,]\d+)?)(?=\s|$|[^\d])/);
  // A number with a counting unit next to it - "٢٠ علبة", "3 أكياس" - is how many.
  const countingUnit = /(^|\s)(علبه|علبة|علب|كيس|اكياس|أكياس|قطعه|قطعة|عدد|شوال|برطمان|برطمانات|كوب|كوبايه|ازاز|أزاز|ازازه|أزازه|زجاجه|زجاجة)(\s|$)/.test(n);
  // «علبتين لبن جهينة ١ لتر»: the litre is the pack he is buying, and the boxes are how many he wants. A count
  // said with a counting word outranks a size written in the product's own name.
  const countedByWord = dualWord || countingUnit;
  if (digits) count = Number(digits[1].replace(',', '.'));
  // In a sentence about clothes a bare number is a size - "تيشيرت 32" is a medium, never thirty-two
  // shirts. In a shop that sells by the piece a bare number is how many, which is what a customer says.
  if (count != null && !countingUnit && CLOTHES_WORD_RE.test(norm(q))) count = null;
  if (count === null) {
    // «تمن» is eight, and it is also what an Egyptian calls the price: «كام تمن البيض». In a sentence that asks how
    // much, it is the price, or a question about a tray of eggs became an invoice for eight of them.
    for (const [w, v] of Object.entries(NUM_WORDS)) {
      if (new RegExp(`(^|\\s)${w}(\\s|$)`).test(n)) { count = v; break; }
    }
    // «عايز تمن علب» is eight boxes; «كام تمن البيض» is what the eggs cost. The counting word after it is what
    // separates the two.
    if (count === null && /(^|\s)تمن\s+(علب|علبة|علبه|كيس|اكياس|أكياس|ازاز|أزاز|قطعة|قطعه|شوال|برطمان)(\s|$)/.test(n)) count = 8;
  }
  const frac = /(^|\s)(نص|نصف)(\s|$)/.test(n) ? 0.5 : /(^|\s)(ربع)(\s|$)/.test(n) ? 0.25 : /(^|\s)تلت(\s|$)/.test(n) ? 0.33 : null;
  const unit = Object.keys(UNIT_GRAMS).find((u) => new RegExp(`(^|\\s)${u}(\\s|$)`).test(n));
  if (unit && grams === null) {
    const mult = (frac != null ? frac : (count != null ? count : 1)) + plusFrac;
    grams = Math.round(mult * UNIT_GRAMS[unit]);
    count = null;
  } else if (grams !== null) {
    if (countedByWord && count != null) grams = null; else count = null;
  } else if (frac != null && count === null) {
    count = frac;
  }
  if (count != null && (!(count > 0) || count > 200)) count = null;
  return { count, grams };
}
// The weight a product carries in its own name, in grams: "500 جم" reads as 500, "1.5 لتر" as 1500.
function gramsInName(name) {
  const n = norm(name);
  // Arabic letters are not \w, so a \b after a unit never matches "200مل": the unit ends the token.
  const m = n.match(/(\d+(?:[.,]\d+)?)\s*(كيلوجرام|كيلوغرام|كيلو|كجم|جرامات|جرام|جم|ملي|مل|لتر|kg|ml|g)(?![\u0621-\u064A])/);
  if (m) {
    const v = Number(m[1].replace(',', '.'));
    const u = m[2];
    if (/(كجم|كيلو|كيلوجرام|لتر|kg)/.test(u)) return Math.round(v * 1000);
    return Math.round(v);
  }
  if (/نص كيلو|نصف كيلو/.test(n)) return 500;
  if (/ربع كيلو/.test(n)) return 250;
  return null;
}

// The assistant's own name and the words of politeness are how a person talks to a shop assistant, never
// what they are buying. Verbs of asking ("تجيبلي", "ابعتلي", "جيبلي") are dropped the same way.
const FILLER = ['النهارده', 'النهاردة', 'بسرعه', 'بسرعة', 'سريع', 'بص', 'بصي', 'موجود', 'موجوده', 'موجودة', 'متاح', 'متوفر', 'اشتري', 'اشتر', 'اشتريلي', 'عايزه', 'محتاجه', 'دلوقتي', 'حالا', 'الان', 'اول', 'ضروري', 'جدا', 'كمان', 'برضو', 'ايوه', 'اه', 'لا', 'معايا', 'عندي', 'عند', 'هل', 'فيه', 'يعني', 'بتاع', 'بتاعة', 'تاني', 'ده', 'دي', 'دا', 'كاشلوب', 'كاش', 'لوب', 'كلوب', 'كشلوب', 'قشوب', 'كلشوب', 'قلوب', 'فضلك', 'ياريت', 'يارب', 'بالله', 'عليك', 'حضرتك', 'تقدر', 'تقدرو', 'ممكن', 'لو', 'سمحت', 'من', 'اوي', 'بقى', 'بس', 'طيب', 'يلا', 'تجيب', 'تجيبلي', 'جيبلي', 'هاتلي', 'ابعتلي', 'تبعتلي', 'اطلبلي', 'عاوزه', 'نفسي', 'بدي', 'اريد', 'ابغى', 'ابغي', 'مرحبا', 'اهلا', 'صباح', 'مساء', 'الخير', 'السلام', 'عليكم', 'شكرا', 'ده', 'دي'];
const STOP_RAW = [...FILLER, 'عايز', 'عاوز', 'محتاج', 'ممكن', 'لو', 'سمحت', 'من', 'في', 'على', 'عن', 'و', 'مع', 'يا', 'فندم',
  'حاجة', 'حاجات', 'عندك', 'عندكم', 'فيه', 'فيها', 'ايه', 'إيه', 'كام', 'بكام', 'دلوقتي', 'النهاردة', 'انا', 'أنا', 'هات',
  'كيلو', 'كيلوجرام', 'كجم', 'جرام', 'جم', 'نص', 'نصف', 'ربع', 'تربع', 'علبة', 'علبه', 'كيس', 'اكياس', 'أكياس', 'شوال', 'برطمان',
  // Asking for a price or a suggestion is how the customer talks, never what he is buying. «ثمن اللبن» is the
  // price of milk, and «رشحلي» is a request: left in, each was searched as a product and answered «مفيش».
  'ثمن', 'سعر', 'اسعار', 'بكم', 'رشحلي', 'رشحيلي', 'رشح', 'ارشحلي', 'اقترح', 'اقترحلي', 'اقترحي', 'انصحني', 'نصحني', 'عرفني', 'قولي', 'قوللي'];

// Letters do not have to match exactly. The owner's rule, 2026-12-11: «طبق القاعدة على الكتالوج كله في كل
// الأقسام، الحروف مش لازم تتطابق بالظبط». People say فيليكس and the shelf says فليكس, ميرندا for ميريندا,
// شيبسى for شيبسي. So a second, looser form is used when the exact search finds nothing:
//   * hamza forms to ا, ى to ي, ة to ه (the same as norm, so the two never disagree);
//   * the long vowels ي and و are dropped, which is where most spoken spellings differ;
//   * a leading ال is dropped, because it is grammar, not part of the name;
//   * the look-alike letters are folded together: س ش ص become س, and ض ت ط become ط.
// This is matching on letters, never on products: it only proposes rows, and every product-level guard
// (a strength that contradicts, a drug that is a different drug) still runs over what it proposes.
const looseNorm = (s) => norm(s)
  .replace(/\u0640/g, '')
  .split(/\s+/)
  .map((w) => (w.length > 3 && w.startsWith('ال') ? w.slice(2) : w))
  .join(' ')
  .replace(/[يو]/g, '')
  .replace(/[شص]/g, 'س')
  .replace(/[ضت]/g, 'ط');

// The same folding, in SQL, so the comparison happens in the database and not over 18,000 rows in the Worker.
const looseSql = (col) => `REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(${col},'أ','ا'),'إ','ا'),'آ','ا'),'ٱ','ا'),'ى','ي'),'ة','ه'),'ي',''),'و',''),'ش','س'),'ص','س'),'ض','ط'),'ت','ط')`;

// One loose pass over the shelf. It returns the best few rows, ranked: the whole name matching beats a name
// that starts with the word, which beats a name that merely contains it; and more of the asked words
// matching beats fewer. Nothing here decides that two products are the same thing.
async function looseSearch(env, q, limit = 6) {
  // Only words long enough to identify something, and never a strength or a unit: «100 مجم» is not a name,
  // and letting مجم match turned «فيزرت 100 مجم» into another drug that also said 100 mg.
  const UNITISH = /^(مجم|ملجم|مجم|مليلتر|مل|جم|كجم|كج|جرام|قرص|اقراص|كبسوله|امبول|شريط|علبه|زجاجه|كيس)$/;
  const tokens = splitWords(looseNorm(q))
    .filter((w) => w.length >= 4 && !isNumberWord(w) && !UNITISH.test(w))
    .slice(0, 4);
  if (!tokens.length) return [];
  const COLS = `p.id, p.merchant_id, p.name_ar, p.name_en, p.price_cents, p.unit, p.image_url, p.emoji,
              p.in_stock, p.rx, p.price_on_request, p.category, p.cashback_kind, p.cashback_value,
              p.merchant_id AS pmerchant, m.name AS merchant_name, m.sector AS merchant_sector,
              m.cashback_bp, m.show_cashback, m.emoji AS merchant_emoji`;
  let rows = [];
  if (await looseTriAvailable(env)) {
    // The words as the shelf folds them, matched through the trigram index, then the rows themselves.
    try {
      const match = tokens.map((t) => `"${t.replace(/"/g, '')}"`).join(' OR ');
      const hit = await env.DB.prepare('SELECT rowid FROM products_loose_tri WHERE products_loose_tri MATCH ? LIMIT 120')
        .bind(match).all();
      const ids = (hit && hit.results || []).map((x) => Number(x.rowid)).filter(Boolean);
      if (ids.length) {
        const ph = ids.map(() => '?').join(',');
        const r = await env.DB.prepare(
          `SELECT ${COLS} FROM products p JOIN merchants m ON m.id = p.merchant_id
            WHERE p.id IN (${ph}) AND p.in_stock = 1 AND COALESCE(p.hidden,0)=0 LIMIT 40`
        ).bind(...ids).all();
        rows = (r && r.results) || [];
      }
    } catch (e) {
      rows = [];
    }
  } else {
    const where = tokens.map(() => `${looseSql('p.name_ar')} LIKE ?`).join(' OR ');
    try {
      const r = await env.DB.prepare(
        `SELECT ${COLS} FROM products p JOIN merchants m ON m.id = p.merchant_id
          WHERE p.in_stock = 1 AND COALESCE(p.hidden,0)=0 AND (${where})
          LIMIT 40`
      ).bind(...tokens.map((t) => '%' + t + '%')).all();
      rows = (r && r.results) || [];
    } catch (e) {
      return [];
    }
  }
  const isDrugRow = (r) => (r.merchant_sector === 'pharmacy' || r.category === 'أدوية');
  const scored = rows.map((r) => {
    const isDrug = isDrugRow(r);
    const name = looseNorm(r.name_ar);
    const strictName = norm(r.name_ar);
    let score = 0;
    for (const t of tokens) {
      // A name that begins with the word is the word; a name that merely contains it is a guess. For a
      // medicine only the first kind counts, so a near spelling can never reach a different drug.
      if (name === t) score += 100;
      else if (name.startsWith(t)) score += 50;
      else if (name.includes(t) && !isDrug) score += 10;
    }
    // Whatever the letters do, one of the words said must still be a word in the name, spelled normally.
    const shares = words(q).some((w) => w.length >= 3 && strictName.includes(w));
    return { r, score: shares ? score : 0 };
  // A price on request is not a price: the main search never returns such a row, and this fallback must not
  // either (it answered «بانسول فيال» with a row priced 0).
  }).filter((x) => x.score > 0 && !x.r.price_on_request);
  scored.sort((a, b) => b.score - a.score || Number(a.r.price_cents) - Number(b.r.price_cents));
  // **توحيد المسار:** الصف هنا **مرشح** مش حكم. لازم يعدّي `matchItem` (جرعة · رقم · هوية · كلمات)
  // قبل ما يرجع كأنه مطابقة. `ignoreExtra` عشان الزيادة الشكلية مش سبب رفض هنا.
  // **صف الاسم موجود والجرعة لأ لازم يعدّي.** البوابة كانت بترميه، فالكود كان بيسقط على
  // «مفيش حاجة بالاسم ده» بدل فرع «مش متوفر بالجرعة دي» + «مفيش بديل» — وده كسر
  // `test_medicine_rule` (٢٠/٢٢) وخالف قاعدة كيرلس: «مش متوفر» بوضوح مش ملاحظة عامة.
  const gated = scored.filter((x) => {
    try {
      const m = matchItem(q, x.r.name_ar, { ignoreExtra: true, nameEn: x.r.name_en || null });
      return m.match || m.reason === 'dose_mismatch' || m.reason === 'identity_word';
    } catch (e) { return false; }
  });
  return gated.slice(0, limit).map((x) => ({ ...x.r, loose: true }));
}

// ٣٠ and 30 are the same number: the phone keyboard, the recogniser and the shelf each write it one way or the
// other (194 catalogue rows say ٣٠), so every comparison reads digits in one script.
const foldDigits = (s) => String(s || '')
  .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
  .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06F0));
const norm = (s) => foldDigits(s)
  .replace(/[\u064B-\u065F\u0640]/g, '')
  .replace(/[أإآٱ]/g, 'ا')
  .replace(/ى/g, 'ي')
  .replace(/ة/g, 'ه')
  .toLowerCase()
  .trim();
// Every stop word is stored the way tokens are normalised (ة->ه, ى->ي, hamza), or it never matches.
const STOP = new Set(
  [...STOP_RAW, ...STOPWORDS.filler, ...STOPWORDS.nextQ, ...STOPWORDS.assistant_only]
    .flatMap((w) => [w, norm(w)]),
);

// A conjunction is a prefix, so "وحاجة" is the same ask as "حاجة" and must be dropped like one, or it
// survives as a product word and the shelf filter finds nothing.
const bare = (w) => (w.length > 3 && w[0] === 'و' ? w.slice(1) : w);
const askVerb = (w) => w.length >= 5 && /^[تانين].*لي$/.test(w);
// The article is grammar, not part of a name: «الارز» is the shelf's «أرز». A product name is matched by LIKE
// from the inside, so a token that kept its ال demanded a name that does not exist and the ask came back
// «مفيش». It is dropped only when three letters or more remain, so «البن» (coffee) and «الفا» stay as said.
const dropArticle = (w) => {
  if (/^(وال|بال|كال|فال)/.test(w) && w.length >= 6) return w.slice(3);
  if (w.startsWith('ال') && w.length >= 5) return w.slice(2);
  return w;
};
// How the street spells a word the shelf writes differently. The catalogue says أرز (folded: ارز) and the customer
// says رز: with nothing joining the two, «عايز رز» looked in the index under ر, found no ارز, read the whole
// catalogue (18,000 rows) and still answered "not available" - for the most ordinary thing on the shelf.
const COLLOQUIAL = { رز: 'ارز' };
// The words of a sentence, with a decimal number kept whole: «7.5» is one number and never 7 and 5, which is
// what let a search for «5 مجم» answer the 7.5 mg row. A dot that is not between two digits is still a break.
const splitWords = (s) => foldDigits(norm(s)).split(/[^\p{L}\p{N}.]+/u).map((w) => w.replace(/^\.+|\.+$/g, '')).filter(Boolean);
const westernDigits = (s) => foldDigits(s);
const arabicDigits = (s) => String(s || '').replace(/[0-9]/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]);
// keepArticle returns the words with the article still on them, as they were said: «كالسيديب» is a drug whose
// name begins with كال, and a prefix lookup of the stem «سيديب» can never reach it.
const words = (s, keepArticle = false) => splitWords(s).filter((w) => w.length > 1 && !STOP.has(w) && !STOP.has(bare(w)) && !askVerb(w) && !(w in NUM_WORDS) && !(bare(w) in NUM_WORDS)).map((w) => { const d = dropArticle(w); return keepArticle ? (COLLOQUIAL[w] || w) : (COLLOQUIAL[d] || COLLOQUIAL[w.replace(/^ال/, '')] || d); });
// A microphone that loses the rest of the sentence leaves a fragment, and a fragment is not a request.
// "32" alone reached the matcher as a product (a 32 mg medicine) and as a quantity (32 of them), and
// built an invoice of 3,840 جنيه out of one lost syllable. A number, a unit word or the word مقاس on its
// own says nothing about what to buy, so the assistant asks the customer to repeat instead of guessing.
const UNIT_WORDS = new Set(['مقاس', 'مقاسات', 'size', 'عدد', 'قطعه', 'قطعة', 'وحده', 'وحدة', 'ملي', 'مل', 'لتر', 'كيلو', 'كيلوجرام', 'كجم', 'كج', 'جرام', 'جم', 'علبه', 'علبة', 'كيس', 'اكياس', 'شوال', 'برطمان', 'نص', 'نصف', 'ربع', 'تلت', 'تربع', 'كوب', 'كوبايه']);
// ٣٢ is 32: the customer speaks Arabic, and the recognizer writes the number either way.
const isNumberWord = (w) => /^\p{Nd}+(?:[.,]\p{Nd}+)?$/u.test(w) || UNIT_WORDS.has(w) || UNIT_WORDS.has(bare(w)) || NUM_WORDS[w] != null || NUM_WORDS[bare(w)] != null;
// The content words that could name a product. A bare number or a unit word cannot name one.
const productWords = (s) => words(s).filter((w) => !isNumberWord(w));
const spokenTokens = (s) => norm(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
// «جبلي» = هاتلي بالمصري، وكانت مش في القايمة فبتتقري اسم منتج («جبلي» = جبلي/عسل جبلي)، والبند
// اللي بعدها بيضيع. القايمة دي بتفرّق بين فعل طلب واسم صنف في نفس المكان.
const REQUEST_VERB = /^(عايز|عاوز|عايزه|عاوزه|محتاج|محتاجه|هات|هاتلي|هاتلى|جيب|جيبلي|جبلي|جيبلى|تجيب|تجيبلي|ابعتلي|تبعتلي|اطلب|اريد|بدي|ابغي|نفسي|رشحلي|رشحيلي|رشح|ارشحلي|اقترح|اقترحلي|انصحني|نصحني)$/;
// Money is piasters and a weight is a thousandth of a unit: a quarter kilo is 0.25, a third is 0.333.
// The product is done on integers and rounded once, at the line, so a weight the customer typed can never
// lose or gain a piaster to binary-float noise (1010 × 0.35 is 354, not 353). A count multiplies exactly,
// so nothing changes for an ordinary order.
const lineCents = (priceCents, qty) => {
  const price = Number(priceCents) || 0;
  const thousandths = Math.round((Number(qty) || 0) * 1000);
  return Math.round((price * thousandths) / 1000);
};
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
// The numbers in a name, as numbers: «7.5» is 7.5, «500» is 500, «٣٠» is 30. A number the customer said has to be
// one of them exactly - 50 is not 500, and 5 is not the 5 inside 7.5.
const numbersIn = (text) => (foldDigits(norm(text)).match(/\d+(?:[.,]\d+)?/g) || []).map((x) => Number(x.replace(',', '.')));

function variants(tok) {
  const out = new Set([tok]);
  for (const syn of SHOE_SYNONYMS[tok] || []) out.add(syn);
  // The shelf may name it the other way round: this catalogue sells دجاج, and a customer says فراخ.
  for (const syn of { ميه: ['مياه'], مياه: ['ميه'], فراخ: ['دجاج'], دجاج: ['فراخ'], لحمه: ['لحم'], لحم: ['لحمه'], لحوم: ['لحم'],
    تيشرت: ['تيشيرت'], تيشيرت: ['تيشرت'], بنطال: ['بنطلون'], بنطلون: ['بنطال'], بناطيل: ['بنطلون'] }[tok] || []) out.add(syn);
  // "لبن وبيض" arrives as one token, "وبيض". The conjunction is a prefix, not part of the name, so the
  // bare word is searched too - while a word that genuinely starts with و, like ورق, still matches itself.
  if (tok.length > 3 && tok[0] === 'و') out.add(tok.slice(1));
  // The shelf writes 5,716 of its words only with the article: «زيت عباد الشمس» is indexed as «الشمس» and the
  // customer says «شمس». Both spellings are searched, so the two sides agree whichever way the word is written.
  if (tok.startsWith('ال') && tok.length > 4) out.add(tok.slice(2));
  else if (tok.length >= 3) out.add('ال' + tok);
  const head = tok[0], tail = tok[tok.length - 1];
  const heads = { ا: ['ا', 'أ', 'إ', 'آ'], أ: ['أ', 'ا', 'إ', 'آ'], إ: ['إ', 'ا', 'أ', 'آ'], آ: ['آ', 'ا', 'أ', 'إ'] }[head] || [head];
  const tails = { ه: ['ه', 'ة'], ة: ['ة', 'ه'], ي: ['ي', 'ى'], ى: ['ى', 'ي'] }[tail] || [tail];
  for (const h of heads) for (const t of tails) out.add(h + tok.slice(1, -1) + t);
  // The shelf may write the number in the other script: «30» is also «٣٠».
  if (/[0-9]/.test(tok)) for (const v of [...out]) out.add(arabicDigits(v));
  for (const base of [...out]) {
    if (base === tok) continue;
    const bh = base[0], bt = base[base.length - 1];
    const hs = { ا: ['ا', 'أ', 'إ', 'آ'] }[bh] || [bh];
    const ts = { ه: ['ه', 'ة'], ة: ['ة', 'ه'], ي: ['ي', 'ى'], ى: ['ى', 'ي'] }[bt] || [bt];
    for (const h of hs) for (const t of ts) out.add(h + base.slice(1, -1) + t);
  }
  return [...out];
}

// A size is part of the order, not a word in the dish's name. This catalogue sells a meal once and keeps
// each size as its own sellable unit on that same meal (product_variants), so "تيستي برجر دابل" is the
// burger's دابل unit at the دابل price - never the سنجل price with a size written next to it, and never
// another dish. The words are read here, and only ever matched against the units of the dish that was
// named; a size a dish does not have is not swapped for one it does.
const SIZE_ALIASES = new Map([
  ['سنجل', 'سنجل'], ['سينجل', 'سنجل'], ['سنقل', 'سنجل'], ['سينغل', 'سنجل'], ['single', 'سنجل'],
  ['دابل', 'دابل'], ['دوبل', 'دابل'], ['دبل', 'دابل'], ['دوبل', 'دابل'], ['دوبلة', 'دابل'], ['double', 'دابل'],
  ['تريبل', 'تريبل'], ['تربل', 'تريبل'], ['تريبول', 'تريبل'], ['تريپل', 'تريبل'], ['triple', 'تريبل'],
  // A pizza or a meal is sold in these, and the pizza shop's own rows say وسط and كبير. Without them the sizes
  // were not read at all and the row kept whichever size came first in its name - «بيتزا فاهيتا» answered at the
  // وسط price with the كبير nowhere in sight.
  ['وسط', 'وسط'], ['متوسط', 'وسط'], ['ميديم', 'وسط'], ['ميدي', 'وسط'], ['medium', 'وسط'],
  ['كبير', 'كبير'], ['كبيره', 'كبير'], ['لارج', 'كبير'], ['large', 'كبير'],
  ['صغير', 'صغير'], ['صغيره', 'صغير'], ['سمول', 'صغير'], ['small', 'صغير'],
]);
// A meal size and a shirt size are spelled the same and mean different things: S/M/L on a restaurant's dish is a
// size, on a shirt it is a fit the shop confirms. The sector decides, never the word alone.
const FOOD_SECTORS = new Set(['restaurant', 'restaurants', 'food', 'cafe', 'coffee', 'مطعم', 'مطاعم', 'كافيه']);
const MEAL_SIZE_LATIN = /^(?:s|m|l|xl|xxl|sm|md|lg)$/i;
const MEAL_SIZE_KEY = new Map([
  ['صغير', 's'], ['سمول', 's'], ['s', 's'], ['small', 's'],
  ['وسط', 'm'], ['متوسط', 'm'], ['ميديم', 'm'], ['ميدي', 'm'], ['m', 'm'], ['medium', 'm'],
  ['كبير', 'l'], ['لارج', 'l'], ['l', 'l'], ['large', 'l'],
  ['xl', 'xl'], ['xxl', 'xxl'],
]);
const sizeKeyOf = (v) => MEAL_SIZE_KEY.get(norm(String(v || ''))) || '';
const isFoodSector = (sector) => FOOD_SECTORS.has(String(sector || '').trim().toLowerCase());
// What counts as a size of the dish, for the dish in front of us.
const isMealSize = (size, sector) => {
  const n = norm(String(size || ''));
  if (!n) return false;
  if (SIZE_ALIASES.has(n) || unitOf(n)) return true;
  return isFoodSector(sector) && MEAL_SIZE_LATIN.test(n);
};
function sizeAskedIn(text) {
  for (const t of norm(text).split(/[^\p{L}\p{N}]+/u).filter(Boolean)) {
    const k = SIZE_ALIASES.get(t) || SIZE_ALIASES.get(bare(t)) || unitOf(t);
    if (k) return { size: k, word: t };
  }
  return null;
}
// A pharmacy row sells its units the way a meal sells its sizes: شريط and علبة, each with its own price and
// each its own product_variants row. They are read as a choice the customer makes, never guessed - the same
// machinery that asks "سنجل ولا دابل؟" asks "شريط ولا علبة؟", and only when the drug really has both.
// norm() folds ة to ه, so the keys are written in the folded form.
const UNIT_ALIASES = new Map([
  ['شريط', 'شريط'], ['شرايط', 'شريط'], ['شرايط', 'شريط'], ['استريب', 'شريط'], ['ستريب', 'شريط'],
  ['علبه', 'علبة'], ['علب', 'علبة'], ['علبهات', 'علبة'], ['باكيت', 'علبة'],
]);
const unitOf = (t) => UNIT_ALIASES.get(t) || UNIT_ALIASES.get(bare(t)) || null;
const sameSize = (a, b) => {
  const x = norm(String(a || '')), y = norm(String(b || ''));
  if (!x || !y) return false;
  if (x === y || x.includes(y) || y.includes(x)) return true;
  // «كبير» and «L» are the same size said two ways: the pizza shop writes L, he says كبير.
  const kx = sizeKeyOf(x), ky = sizeKeyOf(y);
  return !!kx && kx === ky;
};
// One query for the units of the rows the search already returned. Bounded to the candidates of this
// one ask, so a search does not pay for the whole variants table.
async function variantsFor(env, ids) {
  const list = [...new Set((ids || []).map(Number).filter(Boolean))].slice(0, 60);
  if (!list.length) return new Map();
  const rows = await env.DB.prepare(
    `SELECT id, product_id, size, price_cents, stock FROM product_variants
      WHERE product_id IN (${list.map(() => '?').join(',')}) ORDER BY product_id, id`
  ).bind(...list).all();
  const by = new Map();
  for (const v of rows.results || []) {
    if (!by.has(Number(v.product_id))) by.set(Number(v.product_id), []);
    by.get(Number(v.product_id)).push(v);
  }
  return by;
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
// Every way the same shelf word arrives: with the article, with the ل of «للعيال», and bare. «حاجة ساقعة للعيال»
// carried «للعيال» as a product word, so the drinks shelf and the word filter cancelled each other out and the
// answer was an empty page.
const shelfWordForms = (w) => { const b = bare(w); return [w, b, 'ال' + b, 'لل' + b, 'ل' + b, 'ب' + b]; };
const shelfWords = new Set(SHELVES.flatMap((s) => s.phrases.flatMap((p) => p.split(' ').flatMap(shelfWordForms))));
// A raw ingredient is not a dish. "فراخ" and "لحمة" mean the butcher's counter, and a shelf that has
// no fresh chicken or meat must say so instead of answering with شاورما or حواوشي. The words here are
// only read as raw when they are the whole ask: "شاورما فراخ" and "مكعبات مرقة دجاج" name products.
// فراخ and دجاج are one thing, and so are لحمة, لحم and لحوم: the shelf may name it either way.
const RAW_GROUPS = [['فراخ', 'دجاج'], ['لحمه', 'لحم', 'لحوم'], ['سمك'], ['مفروم'], ['كبد'], ['بانيه']];
const RAW = RAW_GROUPS.flat();
const FRESH = ['طازه', 'طازج', 'فريش', 'بلدي', 'مجمده', 'مثلج', 'طبيعي', 'طبيعيه'];
function shelfOf(q) {
  const n = norm(q);
  return SHELVES.find((s) => s.phrases.some((p) => n.includes(p))) || null;
}

// A generic staple means the plain line. "لبن" is milk; almond milk, lactose-free and flavoured milk are
// different products and come back only when the customer says so. Same for rice, sugar, oil and cheese.
const STAPLES = ['لبن', 'حليب', 'ارز', 'سكر', 'زيت', 'جبنه', 'دقيق', 'مكرونه', 'صلصه', 'ملح', 'قهوه'];
// **كلمات هوية (جيمناي ٢١ ديسمبر):** كلمة في البند ومش في اسم المنتج = منتج تاني.
// «برجر كلاسيك دابل» مش «برجر كلاسيك» — دوبل بقى سنجل. نفس عيلة فورت/اكسترا/جونيور.
const IDENTITY_WORDS = new Set(['دابل', 'دوبل', 'تريبل', 'سنجل', 'عائلي', 'جامبو', 'كبير', 'صغير',
  'اكسترا', 'فورت', 'جونيور']);
const VARIETIES = ['لوز', 'صويا', 'جوز الهند', 'خالي اللاكتوز', 'لاكتوز', 'لايت', 'خفيف', 'قليل الدسم', 'منزوع', 'مكثف', 'مبخر', 'بودره', 'نباتي', 'فانيليا', 'شوكولاته', 'فراوله', 'مانجو', 'موز', 'عسل', 'دايت', 'بسمتي', 'اطفال', 'للاطفال', 'مراحل', 'بريبيو', 'ابتاميل', 'بيبي', 'بيبيلاك', 'نوتري', 'لاكتو', 'جونيور', 'رقم'];

// A meal is not a shelf. In the hypermarket "برجر" is a frozen patty mix, so an ask that names food to
// eat has to be answered by a restaurant or not at all - never by the supermarket next door.
const MEALS = ['برجر', 'بيتزا', 'كشري', 'وجبه', 'ساندوتش', 'فطار', 'عشاء', 'غدا', 'مشويات', 'شاورما', 'كريب', 'فرايز', 'مطعم', 'دليفري', 'اكل'];
// Clothes are a shelf as well, and a wardrobe word is not a product name: "هدوم" and "لبس" say which shop
// the customer means, and "مقاس لارج" is a size the catalogue never records, so it cannot be answered by
// a product whose name happens to hold the word. A pack of tissues is not a "طقم للبنات" either.
const CLOTHES_SHELF = ['هدوم', 'ملابس', 'لبس', 'حوايج', 'اواعي', 'تيشيرت', 'تيشرت', 'تى شيرت', 'قميص', 'قمصان', 'بنطلون', 'بنطال', 'بناطيل', 'جينز', 'شورت', 'فستان', 'فساتين', 'جاكيت', 'جاكت', 'بلوزه', 'تونيك', 'جيبه', 'جيبة', 'عبايه', 'عباية', 'طقم', 'بدله', 'بدلة', 'بيجامه', 'ترنج', 'سويت شيرت', 'هودي', 'كوتشي', 'جزمه', 'جزمة', 'حذاء', 'احذيه', 'شبشب', 'صندل', 'حزام', 'شنطه', 'كاب'];
const CLOTHES_GENERIC = new Set(['هدوم', 'ملابس', 'لبس', 'حوايج', 'اواعي', 'حاجه', 'حاجا']);
// The same wardrobe words as a pattern, for the places that only need to know the sentence is about clothes
// and not which row it is: a number there is a size, and a number anywhere else is how many.
const CLOTHES_WORD_RE = /هدوم|ملابس|لبس|حوايج|تيشيرت|تيشرت|قميص|قمصان|بنطلون|بنطال|جينز|شورت|فستان|جاكيت|جاكت|بلوزه|تونيك|جيبه|عبايه|طقم|بدله|بيجامه|ترنج|سويت|هودي|كوتشي|جزمه|جزمة|حذاء|شبشب|صندل|حزام|شنطه|كاب/;
const AUDIENCE_WORDS = new Set(['رجالي', 'رجالى', 'رجال', 'للرجال', 'حريمي', 'نسائي', 'نساء', 'للنساء', 'ولادي', 'اولاد', 'للاولاد', 'بناتي', 'بنات', 'للبنات', 'اطفال', 'للاطفال', 'عيال', 'للعيال', 'شبابي', 'شباب', 'كبار', 'صغير', 'صغيره', 'ستاتي']);
// A recognizer writes the same word more than one way: "تيشيرت" comes back "تيشرت" with a ي missing, and
// "رجالي" comes back "رجاليا" with one added. Arabic itself writes the weak letters loosely, so two words
// are the same word once ى/ي are set aside, ة and ه are one letter, and the hamza forms are all alef.
const WEAK = /[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g;
function spellKey(w) {
  return norm(String(w || '').replace(WEAK, ''))
    .replace(/[\u0649\u064A]/g, '')
    .replace(/[\u0629\u0647]/g, '\u0647')
    .replace(/[\u0623\u0625\u0622\u0671]/g, '\u0627');
}
const PREFIXES = ['وال', 'بال', 'لل', 'ال', 'و', 'ب', 'ل'];
function bareToken(t) {
  for (const p of PREFIXES) {
    if (t.length > p.length + 2 && t.startsWith(p)) return t.slice(p.length);
  }
  return t;
}
// The same word, allowing one extra or one missing letter - which is exactly what the recognizer does.
function sameWord(token, word) {
  const t = spellKey(token), w = spellKey(word);
  if (!t || !w) return false;
  if (t === w) return true;
  if (t.length < 4 || w.length < 4) return false;
  return Math.abs(t.length - w.length) <= 1 && (t.startsWith(w) || w.startsWith(t));
}
function audienceOf(qn) {
  const toks = String(qn || '').split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  for (const raw of toks) {
    for (const t of [raw, bareToken(raw)]) {
      const k = spellKey(t);
      if (!k) continue;
      if (/(عيال|اطفال|ولاد|بنات|رضع|بيبي|صغير)/.test(k)) return 'kids';
      if (/(حريم|نساء|ستات|نسوان)/.test(k)) return 'women';
      if (/(رجال|شباب|كبار)/.test(k)) return 'men';
    }
  }
  return null;
}
const SPORTY = ['رياضي', 'رياضيه', 'جري', 'كوتشي', 'سبورت', 'sport', 'running', 'walk', 'trainer'];
// A colour, a size or a fabric narrows a product, it does not name one: "تيشيرت رجالي أبيض" is a shirt and
// "بنطلون جينز مقاس 32" is jeans. The matcher must never be stricter than the shop's own search, so when
// the whole sentence matches nothing these words are set aside, the product is matched on its own, and the
// answer says which one was picked instead.
const MODIFIER_WORDS = new Set(['ابيض', 'بيضا', 'اسود', 'سودا', 'احمر', 'حمرا', 'ازرق', 'زرقا', 'اخضر', 'خضرا',
  'اصفر', 'صفرا', 'بني', 'بيج', 'رمادي', 'رصاصي', 'وردي', 'بمبي', 'موف', 'بنفسجي', 'كحلي', 'برتقالي', 'تركواز',
  'ذهبي', 'فضي', 'سيلفر', 'ملكي', 'لارج', 'ميديم', 'سمول', 'اكس', 'مقاس', 'مقاسات', 'size', 'قطن', 'كتان',
  'جلد', 'صوف', 'حرير', 'بوليستر', 'ساتان', 'شيفون', 'دنيم', 'مطاطي', 'مخمل']);
const isModifier = (t) => {
  const n = norm(t);
  return MODIFIER_WORDS.has(n) || MODIFIER_WORDS.has(bare(n)) || /^\d+$/.test(n) || /^(x{1,3}[sl]|[xsml]{1,3})$/.test(n);
};
// The words that say how a customer asked, not what: "اطلب كشري من المطعم" is a koshary. Echoing the verb
// or the place back as if it were a product name is how the app answered "مفيش اطلب كشري المطعم على الرف".
const ORDER_WORDS = new Set(['اطلب', 'اطلبلي', 'هات', 'هاتلي', 'جيب', 'جيبلي', 'ابعت', 'ابعتلي', 'عايز', 'عاوز',
  'محتاج', 'محتاجه', 'عايزه', 'قولي', 'قوللي', 'وريني', 'شوف', 'عندك', 'عندكم', 'دليفري', 'دليفرى', 'توصيل',
  // **«هاته ٢ بنادول» (٢٤ ديسمبر):** «هاته» فعل طلب مش اسم صنف، وكان بيتحسب توكن مجهول فالبند يروح سؤال
  // والكمية تبقى صفر. نفس العيلة: هاتها/هاتهم/هاتيه/جيبه/جيبي/جيبها.
  'هاته', 'هاتها', 'هاتهم', 'هاتيه', 'هاتيها', 'جيبه', 'جيبها', 'جيبي', 'جبلي', 'جبلى', 'هاتى', 'هاتليها',
  'مطعم', 'مطاعم', 'المطعم', 'محل', 'المحل', 'محلات', 'المحلات', 'صيدليه', 'الصيدليه', 'سوبر', 'ماركت',
  'السوبر', 'هايبر', 'اوردر', 'طلب',
  // "قصدى فكس" and "فكس من الصيدليه" name the same product as "عايز فكس": the correction and the place say
  // how he asked, not what. Left in, they became part of the product name and the answer read "مفيش قصدى
  // فكس عندنا", which is the app repeating his own sentence back at him.
  'قصدى', 'قصدي', 'اقصد', 'أقصد', 'اعني', 'أعني', 'اقصدك', 'يعني']);
function itemWords(seg) {
  return words(seg).filter((t) => !ORDER_WORDS.has(t) && !ORDER_WORDS.has(bare(t)) && !AUDIENCE_WORDS.has(t) && !isModifier(t));
}
// A complaint is not a word search, and it is not a recommendation either. His rule, set on Dec 5: looking
// up a medicine he names is fine, picking one for a condition is not. So these lists do one job only - they
// recognise that a sentence is about a condition - and they carry no medicine names at all, because a list
// of drugs per symptom is exactly the recommender this rule forbids.
const ASK_FILLER = new Set(['حاجه', 'حاجا', 'دوا', 'دواء', 'علاج', 'حبوب', 'اقراص', 'قرص', 'شراب', 'لبوس', 'عندك', 'عندكم']);
const SYMPTOMS = [
  { words: ['صداع', 'شقيقه', 'ميجرين'] },
  { words: ['معده', 'معدل', 'حرقان', 'قولون', 'حموضه', 'انتفاخ'] },
  { words: ['برد', 'زكام', 'رشح', 'انفلونزا'] },
  { words: ['سخونيه', 'حراره', 'حمي'] },
  { words: ['كحه', 'سعال'] },
  { words: ['حساسيه', 'حكه', 'هرش'] },
  { words: ['اسهال'] },
  { words: ['الم', 'وجع', 'مغص'] },
  // Sleep was the one complaint the guard did not know, so «حاجة تنيمني» went to the model with the shelf in front
  // of it and the model answered «مفيش أدوية منومة» and named بروماسيد - a false claim and a drug recommendation in
  // one sentence. The words are here so the guard answers it the way it answers every other complaint.
  { words: ['نوم', 'منوم', 'تنيمني', 'ينيمني', 'انام', 'ارق', 'سهر', 'مهدي'] },
];
// The line a condition gets: it names no drug, sends him to the pharmacist, and offers the one thing the app
// may still do - look up a medicine he names himself.
const MEDICINE_SAFE = 'قوللي اسم المنتج أو العَرَض وأنا أرشحلك اللي عندنا.';
// What the assistant says about a condition. It used to say «مفيش أدوية منومة» - a claim about the catalogue that
// was simply false (the shelf holds بروماسيد and ميلاتونين), and the kind of sentence a customer checks and finds
// wrong. It recommends nothing and it denies nothing: it says the rule, and asks for a name.
const medicineTail = (w) => {
  const art = /^ال/.test(w) ? '' : 'ال';
  return `أما ${art}${w} فمحتاج أعرف اسم المنتج أو العَرَض عشان أرشحلك اللي عندنا.`;
};
const CONDITION_PREFIXES = ['ل', 'ال', 'ب', 'و', 'لل', 'بال', 'وال', 'ولل'];
// A complaint is a whole word, with at most a prefix ("للصداع", "بالمعده"): "المنعش" holds the letters
// of "الم" (pain) and "العالم" holds "الم" too, and neither is a complaint.
const isConditionToken = (t, w) => t === w || CONDITION_PREFIXES.some((pre) => t === pre + w);
function symptomFor(seg) {
  const toks = norm(seg).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  return SYMPTOMS.find((sy) => sy.words.some((w) => toks.some((t) => isConditionToken(t, w)))) || null;
}
// The condition is taken out of the sentence before anything else happens to it: what is left is either a
// product he named (a lookup, which stays exactly as it was) or nothing at all (the safe line).
function stripCondition(seg, sym) {
  const toks = norm(seg).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const keep = toks.filter((t) => !sym.words.some((w) => isConditionToken(t, w))
    && !ASK_FILLER.has(t) && !ASK_FILLER.has(bare(t)));
  return keep.join(' ');
}
// Applied to the whole sentence, before the search and before any model call. A part of the sentence that is
// about a condition and names no product becomes the safe line; the rest of the sentence is answered as it
// always was. The condition text itself never goes further than this function.
function medicineGuard(q) {
  const raw = String(q || '').trim();
  if (!raw) return null;
  const parts = asksOf(raw).length ? asksOf(raw) : [raw];
  const kept = [];
  let tail = '';
  let found = false;
  for (const pt of parts) {
    const sym = symptomFor(pt);
    if (!sym) { kept.push(pt); continue; }
    // A condition was said. Whether or not it names a medicine, the condition itself is dropped here: it is
    // not searched and it is never handed to the model.
    found = true;
    const stripped = stripCondition(pt, sym);
    if (itemWords(stripped).length) { kept.push(stripped); continue; }
    if (!tail) tail = medicineTail(sym.words[0]);
  }
  if (!found) return null;
  return { keep: kept.join('، '), tail };
}
// A shelf word is a whole word, with at most a prefix: "كاب" (a cap) is not "كابيكسي" (a shampoo brand).
function hasWord(qn, list) {
  const toks = String(qn || '').split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  return list.some((w) => toks.some((t) => sameWord(t, w) || sameWord(bareToken(t), w)));
}
function sectorFor(seg) {
  const qn = norm(seg);
  if (hasWord(qn, MEALS)) return 'restaurant';
  if (symptomFor(seg)) return 'pharmacy';
  if (hasWord(qn, CLOTHES_SHELF)) return 'clothes';
  return null;
}

// The name as the comparison reads it: hamza forms folded, ة to ه, ى to ي, and ٠-٩ to 0-9 so that a customer
// typing «30» finds «٣٠» and one typing «٣٠» finds «30», whichever way the shelf wrote it.
const DIGIT_REPLACE = [['٠', '0'], ['١', '1'], ['٢', '2'], ['٣', '3'], ['٤', '4'], ['٥', '5'], ['٦', '6'], ['٧', '7'], ['٨', '8'], ['٩', '9']]
  .map(([a, b]) => `REPLACE(%s,'${a}','${b}')`);
const NAMEX = DIGIT_REPLACE.reduce((expr, rep) => rep.replace('%s', expr),
  "REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(p.name_ar,'أ','ا'),'إ','ا'),'آ','ا'),'ة','ه'),'ى','ي'),'ٱ','ا')");
// Edit distance with swaps: a transposed or missing letter is one slip, not a different word.
function editDistance(a, b) {
  const al = [...a], bl = [...b];
  const d = Array.from({ length: al.length + 1 }, (_, i) => [i, ...Array(bl.length).fill(0)]);
  for (let j = 0; j <= bl.length; j++) d[0][j] = j;
  for (let i = 1; i <= al.length; i++) for (let j = 1; j <= bl.length; j++) {
    const c = al[i - 1] === bl[j - 1] ? 0 : 1;
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c);
    if (i > 1 && j > 1 && al[i - 1] === bl[j - 2] && al[i - 2] === bl[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
  }
  return d[al.length][bl.length];
}
// Shelf words that name a kind of thing and are matched by shelf, not by product name.
const CATEGORY_WORDS = new Set();

// The index stores names folded the way norm() folds them (أ إ آ -> ا, ى -> ي, ة -> ه, ؤ -> و, ئ -> ي), so
// every word looked up has to be folded the same way or «أرز» matches nothing at all.
function foldName(t) {
  let x = String(t).replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي').replace(/ـ/g, '');
  // The index carries each word without its article, because a prefix match only matches from the start of a
  // token: «الأرز» must be looked up as «ارز» or it finds nothing.
  if (/^(وال|بال|كال|فال|لل)/.test(x) && x.length > 3) x = x.slice(3);
  else if (/^ال/.test(x) && x.length > 3) x = x.slice(2);
  return x;
}

// Substring search through an index instead of a walk over every product. A LIKE on the folded name answers
// «برفان» from «شامبو برفانات» and cannot be limited to the start of a word, so the index that matches it is a
// trigram one (migration 0011): every three letters of a name are in it, so any word of three letters or more
// is found by lookup. Three letters is also its floor, and a database without the migration answers as it
// always did - the LIKE path stays as the fallback, so nothing disappears from the catalogue.
const triReady = new WeakMap();
// Which optional indexes this database has. One question for all three, asked once: the separate
// «SELECT rowid ... LIMIT 1» probes were two more statements on every search that used more than one index.
function indexTables(env) {
  if (!env.__idxTables) {
    env.__idxTables = Promise.resolve()
      .then(() => env.DB.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('products_tri','products_loose_tri','products_name_key')").all())
      .then((r) => new Set(((r && r.results) || []).map((x) => String(x.name))))
      .catch(() => new Set());
  }
  return env.__idxTables;
}
function triAvailable(env) {
  let p = triReady.get(env);
  if (!p) {
    p = indexTables(env).then((t) => t.has('products_tri'));
    triReady.set(env, p);
  }
  return p;
}
function triMatchOf(toks) {
  // The index holds the folded name, lower case and with each word's article dropped (0011), so a word is
  // folded the same way before it is looked up: «اللوز» is the index's «لوز», and «أرز» is its «ارز».
  const t = [...new Set((toks || []).map((x) => foldName(String(x || '')).toLowerCase()).filter((x) => x.length >= 3))];
  return t.length ? t.map((x) => `"${x.replace(/"/g, '')}"`).join(' OR ') : null;
}
// The ids of every product whose name carries one of these words, or null when the index cannot say.
// The name key with its units, sizes and pack counters already out (migration 0029). «قطرة هاي فريش 10 مل» and
// «قطرة هاي فريش» are the same question to it, and «PANADOL JOINT 24 TAB» is the same as «PANADOL JOINT 24». A dosage
// form is not a unit: «قطرة» and «جل» are what he asked for, so they stay in the key.
const NAME_KEY_WORD = new Set(['مل','ملي','مجم','ملجم','جم','جرام','كجم','كيلو','لتر','قرص','اقراص','كبسوله','كبسولات',
  'امبول','امبولات','اكياس','كيس','عبوه','عبوه','عبوات','علبه','علب','زجاجه','شريط','شرايط',
  'tab','tabs','tablet','tablets','cap','caps','capsule','capsules','ml','mg','gm','kg','supp','susp']);
// A size written glued («10مل») is a number and a unit, and the key has them apart.
const gluedWords = (q) => norm(String(q || ''))
  .replace(/([0-9\u0660-\u0669])([\p{L}])/gu, '$1 $2')
  .replace(/([\p{L}])([0-9\u0660-\u0669])/gu, '$1 $2')
  .split(/[^\p{L}\p{N}]+/u).filter(Boolean);
function keyOf(q) {
  return gluedWords(q).filter((w) => !NAME_KEY_WORD.has(w)).join(' ');
}
const keySaysSize = (q) => gluedWords(q).some((w) => NAME_KEY_WORD.has(w));
function nameKeyAvailable(env) {
  if (env.__nameKey !== undefined) return env.__nameKey;
  env.__nameKey = indexTables(env).then((t) => t.has('products_name_key'));
  return env.__nameKey;
}
// The ids whose key carries every word of the question with the unit taken out. A lookup, and only for a question
// that says a unit: a question without one is answered exactly as it was before.
async function nameKeyIds(env, part, cap = 300) {
  if (!keySaysSize(part)) return null;
  const k = keyOf(part);
  if (!k.trim()) return null;
  if (!(await nameKeyAvailable(env))) return null;
  try {
    const r = await env.DB.prepare('SELECT rowid FROM products_name_key WHERE products_name_key MATCH ? LIMIT ?').bind(k, cap).all();
    const ids = (r.results || []).map((x) => Number(x.rowid)).filter(Boolean);
    return ids.length ? ids : null;
  } catch (e) {
    return null;
  }
}

async function triIds(env, toks, cap = 500) {
  const m = triMatchOf(toks);
  if (!m) return null;
  if (!(await triAvailable(env))) return null;
  try {
    const r = await env.DB.prepare('SELECT rowid FROM products_tri WHERE products_tri MATCH ? ORDER BY rank LIMIT ?').bind(m, cap).all();
    const ids = (r.results || []).map((x) => Number(x.rowid)).filter(Boolean);
    return ids.length ? ids : null;
  } catch (e) {
    return null;
  }
}
// Does any product name carry one of these words? null means the index cannot answer.
// A word the shelf writes as a whole word of its own: the static index answers it exactly when it is in reach,
// and when it is not (tests, or a deployment without the index) the catalogue itself does, as a whole word and
// never as a prefix - «حلق» is not a word of «حلقة» unless some row writes حلق on its own.
async function wordInCatalogue(env, word) {
  const idx = await wordInIndex(env, word);
  if (idx !== null) return idx;
  try {
    if (!(await triAvailable(env))) return false;
    const m = triMatchOf([word]);
    if (!m) return false;
    const hit = await env.DB.prepare('SELECT rowid FROM products_tri WHERE products_tri MATCH ? LIMIT 20').bind(m).all();
    const ids = ((hit && hit.results) || []).map((x) => Number(x.rowid)).filter(Boolean);
    if (!ids.length) return false;
    const ph = ids.map(() => '?').join(',');
    const rows = await env.DB.prepare(`SELECT name_ar FROM products WHERE id IN (${ph})`).bind(...ids).all();
    return ((rows && rows.results) || []).some((x) => norm(x.name_ar).split(/[^\p{L}\p{N}]+/u).includes(word));
  } catch (e) {
    return false;
  }
}

async function triExists(env, toks) {
  const m = triMatchOf(toks);
  if (!m) return null;
  if (!(await triAvailable(env))) return null;
  try {
    const r = await env.DB.prepare('SELECT rowid FROM products_tri WHERE products_tri MATCH ? LIMIT 1').bind(m).first();
    return !!r;
  } catch (e) {
    return null;
  }
}

// The candidate ids for an ask, and whether the index that produced them answers the same question the LIKE
// does. `exact` is what lets a search that came back empty be believed instead of re-read as a full scan.
// The loose index is the same folding as looseNorm, built once by migration 0022. When it is there the loose
// pass is a lookup; when it is not, the LIKE below is still the answer, just an expensive one.
function looseTriAvailable(env) {
  if (env.__looseTri !== undefined) return env.__looseTri;
  env.__looseTri = indexTables(env).then((t) => t.has('products_loose_tri'));
  return env.__looseTri;
}

// **بلع صامت ممنوع (جيمناي ٢١ ديسمبر):** كل `catch` بيرجع null كان بيخفي عطل حقيقي.
// العدّاد ده بيسجّل أول مرة لكل موضع، من غير ما يغيّر السلوك ولا يرمي.
const SWALLOWED = new Set();
const noteSwallow = (tag, e) => {
  if (SWALLOWED.has(tag)) return;
  SWALLOWED.add(tag);
  try { console.error('SWALLOWED ' + tag + ' ' + String((e && e.message) || e || '')); } catch (_) {}
};
async function ftsIds(env, q, cap = 300) {
  // Every form the word is searched in, not just the word: the LIKE groups below match «ميه» and its synonym
  // «مياه», so a candidate set built from «ميه» alone would leave the water out and the index would be a gate.
  const toks = [...new Set(words(q).map((t) => foldName(bare(t))).filter((t) => t && t.length >= 2))].slice(0, 6);
  if (!toks.length) return { ids: null, exact: false };
  const forms = [...new Set(toks.flatMap((t) => variants(t).map((v) => foldName(v))))];
  // Every word long enough for the trigram index - or a bare number, which is a strength or a quantity and is
  // always said next to a name - makes its answer the LIKE answer: an empty result is then the truth rather
  // than a reason to walk the table again.
  const covered = toks.filter((t) => t.length >= 3);
  const numbers = toks.filter((t) => t.length < 3 && /^[0-9]+$/.test(t));
  if (covered.length && covered.length + numbers.length === toks.length && (await triAvailable(env))) {
    return { ids: await triIds(env, forms, Math.max(cap, 500)), exact: true };
  }
  try {
    const match = forms.map((t) => `"${t.replace(/"/g, '')}"*`).join(' OR ');
    const r = await env.DB.prepare('SELECT rowid FROM products_fts WHERE products_fts MATCH ? ORDER BY rank LIMIT ?').bind(match, cap).all();
    const ids = (r.results || []).map((x) => Number(x.rowid)).filter(Boolean);
    return { ids: ids.length ? ids : null, exact: false };
  } catch (e) {
    return { ids: null, exact: false }; // no index yet, or a query the tokenizer does not like
  }
}

// ── The whole-catalogue read is the expensive one ───────────────────────────────────────────────────────
// A search that has candidate ids reads a few hundred rows. A search with none (the word is not in the index,
// or the medicine is not on the shelf) walks every product: ~18,000 rows read, and a sentence that is not there
// does it two or three times over (one run on 2026-12-11 read 47,746 rows for «الفيزرت 100»). D1's free tier
// counts rows read per day, so that walk is metered here, per isolate:
//   - a sentence that already came back empty from a whole-catalogue read is answered "not found" for a few
//     minutes instead of being read again (people repeat themselves, and so does the model);
//   - the whole-catalogue reads in one hour are capped; past the cap a search answers from the index only, and
//     an ask the index cannot find is "not found" - the safe answer for a medicine - instead of the app
//     running out of reads for everyone.
// Both are soft: an isolate that restarts starts clean, and nothing here ever answers with a different product.
const SCAN = { misses: new Map(), stamps: [] };
const SCAN_MISS_TTL_MS = 5 * 60 * 1000;
const SCAN_HOUR_MS = 60 * 60 * 1000;
import { getCore, escalationFor, medGateFor } from './search-core-worker.mjs';

export function __resetScanState() { SCAN.misses.clear(); SCAN.stamps.length = 0; }
function scanKnownMiss(env, key) {
  const ttl = env && env.SCAN_MISS_TTL_MS !== undefined ? Number(env.SCAN_MISS_TTL_MS) : SCAN_MISS_TTL_MS;
  const at = SCAN.misses.get(key);
  return at !== undefined && ttl > 0 && Date.now() - at < ttl;
}
// May this statement read the whole catalogue now? A known miss, or a spent hour, says no. A yes spends one.
// The cap counts whole-catalogue statements (each is ~18,000 rows read), not sentences.
export function fullScanAllowed(env, key) {
  const now = Date.now();
  if (scanKnownMiss(env, key)) return false;
  const cap = env && env.FULL_SCAN_CAP_PER_HOUR !== undefined ? Number(env.FULL_SCAN_CAP_PER_HOUR) : 20;
  while (SCAN.stamps.length && now - SCAN.stamps[0] > SCAN_HOUR_MS) SCAN.stamps.shift();
  if (SCAN.stamps.length >= cap) return false;
  SCAN.stamps.push(now);
  return true;
}
// ── the account's own budget ─────────────────────────────────────────────────────────────────────────────
// The map above is per isolate, and Cloudflare runs several: 20 an hour in one of them is not 20 for the
// account. This is the account's count, in one row a day, and it is touched ONLY when a statement is about to
// read the whole catalogue. An indexed search, a shelf page, the cart and an order never reach it, so the
// counter costs those paths nothing at all - which is the whole condition the owner set.
//
// A reservation is one upsert that returns the new count: one row written, no read. If the database refuses
// (the allowance is spent, the table is missing, the write fails), the answer is "no scan" - fail closed. A
// missing scan costs a customer "not available" for a name that is not on the shelf; a runaway scan costs
// everybody the day.
// One full scan reads the whole shelf, so this is the catalogue's size, not a per-statement guess: the daily
// arithmetic is cap x this, and a number that lags the catalogue makes the budget read cheaper than it is.
// 48,700 rows was the shelf on 19 Dec 2026; `SELECT COUNT(*) FROM products` is the number to check it against.
export const SCAN_ROWS_PER_STATEMENT = 48700;
export function dailyScanCap(env) {
  // 20 scans x 48,700 = 974,000 rows a day, about a fifth of D1's 5,000,000 free daily reads. At 60 the same
  // arithmetic was 2,922,000 - 58% of the whole day's allowance spent on sixty questions.
  const v = env && env.FULL_SCAN_CAP_PER_DAY !== undefined ? Number(env.FULL_SCAN_CAP_PER_DAY) : 20;
  return Number.isFinite(v) && v >= 0 ? v : 20;
}
// Set while the voice route is searching: a whole-catalogue read costs seconds, and the voice has the consonant
// index to answer a miss instead. One request is one call stack, so a flag is enough to keep the read out of it.
// Was a module-level flag, and a Worker isolate serves many requests at once: a cheap call set it for every
// other request in the same isolate until it was reset, so the same question answered mode=search on one tap and
// mode=question on the next. It belongs to the request, so it lives on env.
export async function reserveFullScan(env, key, cheap = false) {
  if (cheap || (env && env.__cheap)) return false;
  if (!fullScanAllowed(env, key)) return false;
  const cap = dailyScanCap(env);
  if (cap === 0) return false;
  try {
    const day = new Date().toISOString().slice(0, 10);
    // The cap is in the WHERE of the upsert, so a refused reservation does not move the count: one statement,
    // and a day that has spent its budget stops counting instead of counting refusals.
    const r = await env.DB.prepare(
      `INSERT INTO scan_budget (day, scans, updated_at) VALUES (?, 1, ?)
       ON CONFLICT(day) DO UPDATE SET scans = scans + 1, updated_at = excluded.updated_at
       WHERE scan_budget.scans < ?
       RETURNING scans`
    ).bind(day, new Date().toISOString(), cap).first();
    return !!r;
  } catch (e) {
    return false;
  }
}

export function noteFullScanMiss(key) {
  if (SCAN.misses.size > 500) SCAN.misses.clear();
  SCAN.misses.set(key, Date.now());
}
async function searchSegment(env, seg, limit, onlyMerchant, sector, sym, want, pruned, relaxed, ids, exact, cheap = false) {
  if (ids === undefined) {
    const cand = await ftsIds(env, seg);
    ids = cand.ids;
    exact = cand.exact;
  }
  // A shelf on its own - «حاجة ساقعة للعيال», «عصير» - names no product word, so there is nothing for the index
  // to look up and the query would fall to a whole-catalogue read. The shelf's own names are the words to look
  // up: they are an index lookup, so a cold drink for the kids costs a lookup and never the daily scan budget.
  if ((!ids || !ids.length) && !onlyMerchant) {
    const sh = shelfOf(seg);
    if (sh) {
      const leftover = words(seg).filter((t) => !(shelfWords.has(t) || shelfWords.has(bare(t))));
      if (!leftover.length) {
        const cand = await ftsIds(env, sh.names.join(' '));
        if (cand && cand.ids && cand.ids.length) { ids = cand.ids; exact = cand.exact; }
      }
    }
  }
  // المكان اللي كان بيرجع «مش لاقي»: الجدول الدلالي بياخده. الاتنين (مسار الـids ومسار القاعدة)
  // بيعدّوا من هنا، عشان الحالة الغالبة — مرشحين موجودين وكلهم وقعوا في الفلاتر — تبقى مغطّاة.
  const withSem = async (r) => {
    if (r && (r.ambiguous || r._budget)) return r;
    const rows = (r && r.length) ? r : [];
    // **النية المعروفة بتغلب المنتج المُخمَّن (مقيس ٢١ ديسمبر).** «حاجة للعيش» رجّعت
    // «عندي أحذية لايت ريسر 4.0، تقصده؟» — تخمين من حرفين. الجدول عارف العبارة دي (خبز)،
    // فالصفوف اللي كلها `_approx` بتتحسب «مفيش»، والجدول بياخد مكانها.
    const guessed = rows.length > 0 && rows.every((x) => x._approx);
    if (rows.length && !guessed) return r;
    if (relaxed) return r;
    const sem = await semRescue(env, seg, limit, sector, onlyMerchant).catch(() => null);
    return sem && sem.length ? sem : r;
  };
  if (ids && ids.length) return withSem(await searchSegmentInner(env, seg, limit, onlyMerchant, sector, sym, want, pruned, relaxed, ids, exact, cheap));
  const key = ['seg', norm(seg), onlyMerchant || '', sector || '', sym && sym.terms ? sym.terms.join(',') : '', pruned ? 1 : 0, relaxed ? 1 : 0].join('|');
  if (scanKnownMiss(env, key)) return [];
  const res = await searchSegmentInner(env, seg, limit, onlyMerchant, sector, sym, want, pruned, relaxed, ids, exact, cheap);
  // **الفشل مش فشل لو إحنا ماجربناش:** رفض الميزانية مابيتسجّلش كـ«مفيش نتايج».
  if (res && res._budget) return res;
  if (!(res && res.length) && !(res && res.ambiguous)) noteFullScanMiss(key);
  return withSem(res);
}

async function searchSegmentInner(env, seg, limit, onlyMerchant, sector, sym, want, pruned, relaxed, ids, exact, cheap = false) {
  // The candidates for this ask, worked out once per call when the caller does not hold them: a rewritten
  // ask (a typo fixed, a colour set aside) is a different ask and needs its own.
  if (ids === undefined) {
    const cand = await ftsIds(env, seg);
    ids = cand.ids;
    exact = cand.exact;
  }
  const shelf = shelfOf(seg);
  // The shelf's own words carry no product meaning once the shelf is chosen: "ساقعة" and "للعيال" must
  // not then be searched as product names, or the shelf filter and the word filter cancel each other out.
  let toks = words(seg)
    .filter((t) => !(shelf && (shelfWords.has(t) || shelfWords.has(bare(t)))))
    .filter((t) => !CLOTHES_GENERIC.has(t) && !CLOTHES_GENERIC.has(bare(t)) && !AUDIENCE_WORDS.has(t) && !AUDIENCE_WORDS.has(bare(t)))
    .filter((t) => !(t in NUM_WORDS) && !(bare(t) in NUM_WORDS))
    .filter((t) => !FRESH.includes(t))
    // A size names a unit of the dish, not a word in its name: the catalogue holds "تيستي برجر" and sells
    // its دابل as a unit, so a size left in the search words would demand a product name that cannot exist.
    .filter((t) => !SIZE_ALIASES.has(t) && !SIZE_ALIASES.has(bare(t)) && !unitOf(t))
    .slice(0, 8);
  // Once the complaint names the medicine, the words around it are grammar: "عندك حاجه للكحه" must not
  // demand a product whose name contains حاجه.
  if (sym) {
    // The complaint decides the search: "دواء للصداع" is answered by the medicines that treat a headache,
    // not by a product whose name contains للصداع. Ordinary words here only get in the way.
    toks = [];
  }
  // A word that is in no product name anywhere in the catalogue is talk, not a product: \"بسرعة\",
  // \"موجود\". A word that is in some product name is never dropped, so a named product that is not on
  // the shelf still answers \"not available\". This is a lookup in the catalogue, not a guess.
  if (!pruned && !sym && toks.length >= 2) {
    // One pass over the catalogue answers every token at once. Asking per token was a full scan of the
    // products table per word: three words meant three scans, 48,000 rows read for one sentence.
    const probes = toks.filter((t) => !CATEGORY_WORDS.has(t));
    const unknown = [];
    if (probes.length) {
      // The question is only "does this word sit in any product name", and the trigram index answers it by
      // lookup. It used to be one walk over the whole catalogue - 18,000 rows read before the search began.
      const verdict = new Map();
      let indexed = await triAvailable(env);
      if (indexed) {
        const probeRes = await Promise.all(probes.map(async (t) => [t, await triExists(env, variants(t))]));
        for (const [t, v] of probeRes) {
          if (v === null) { indexed = false; break; }
          verdict.set(t, v);
        }
      }
      if (indexed) {
        probes.forEach((t) => { if (!verdict.get(t)) unknown.push(t); });
      } else if (await reserveFullScan(env, 'probe|' + probes.join(','), cheap)) {
        const cols = probes.map((t, i) => {
          const vs = variants(t);
          return `MAX(CASE WHEN ${vs.map(() => `(${NAMEX.replace(/p\.name_ar/g, 'name_ar')} LIKE ? OR name_en LIKE ?)`).join(' OR ')} THEN 1 ELSE 0 END) AS t${i}`;
        });
        const seen = await env.DB.prepare(`SELECT ${cols.join(', ')} FROM products`).bind(
          ...probes.flatMap((t) => variants(t).flatMap((v) => [`%${v}%`, `%${v}%`]))
        ).first();
        probes.forEach((t, i) => { if (!(seen && Number(seen['t' + i]))) unknown.push(t); });
      }
    }
    if (unknown.length && unknown.length < toks.length) {
      // **قرار كيرلس (٢٤ ديسمبر): توكن مالوش أي تطابق في الكتالوج = سؤال، مش إضافة.** الكلمة اللي
      // مش موجودة في اسم أي منتج في الكتالوج كلمة ناقصة في الجملة (اسم ماركة غلط، كلمة مش مفهومة)،
      // والصح نسأل «تقصد إيه؟» مش نضيف منتج تاني بالكلمة اللي فهمناها. قبل كده كانت بتتشال في صمت
      // و«عايز جبنه كذا» كانت تضيف جبنة أفانتي. الإرجاع الفاضي بيمشي على مسار «مفيش … عندنا» الموجود.
      // الاستثناء: كلمة **وصف أو تعبئة** مش اسم — «مياه معدنية» و«بطاطس مقلية» و«كرتونة مياه».
      // دي بتتشال زي الأول والبند بيتضاف. أي كلمة تانية (اسم ماركة غلط زي «جيهنه»، أو كلمة مش
      // مفهومة زي «كذا») بتوقف البند على سؤال.
      const TALK_PACK = new Set(['كرتونه', 'كرتونة', 'كرتون', 'كراتين', 'باكت', 'باكو', 'شوال', 'شوالات', 'دسته', 'دستة',
        // وحدات الوزن والعدد والمثنى: «كيلو ونص»، «علبتين»، «اكياس» — دي كمية مش اسم، ومش «توكن مجهول».
        'كيلو', 'كيلوجرام', 'كيلوغرام', 'كجم', 'كج', 'جرام', 'جرامات', 'جم', 'لتر', 'ليتر', 'مل', 'ملي', 'مجم', 'مليلتر',
        'ونص', 'نص', 'نصف', 'ربع', 'تلت', 'علبه', 'علب', 'علبتين', 'كيس', 'اكياس', 'كيسين', 'شريط', 'شرايط', 'شريطين',
        'قطعه', 'قطع', 'قطعتين', 'عدد', 'طبق', 'طبقين', 'كوب', 'اكواب', 'ازاز', 'ازازه', 'زجاجه', 'زجاجتين', 'برطمان',
        'برطمانين', 'كوبايه', 'كوبايتين', 'رغيف', 'رغيفين', 'دستتين', 'كرتونتين', 'كارتونتين', 'باكتين', 'عبوتين', 'حبتين']);
      // كلمات الكلام: «اعرف/اتأكد/كام/تمن/سعر» وأرقام الكمية — مش أسماء منتجات، ووجودها في الجملة
      // مش سبب لسؤال عن البند.
      const TALK_EXTRA = new Set(['اعرف', 'أعرف', 'اتأكد', 'اتاكد', 'اطمن', 'اشوف', 'أشوف', 'كام', 'بكام', 'سعر',
        'سعره', 'تمن', 'ثمن', 'كيلوين', 'كجمين', 'اتنين', 'اثنين', 'تنين', 'تلاته', 'ثلاثه', 'تلات', 'تلاتة', 'اربعه',
        'أربعه', 'اربعة', 'خمسه', 'خمسة', 'سته', 'ستة', 'سبعه', 'سبعة', 'تمانيه', 'تمانية', 'تسعه', 'تسعة', 'عشره', 'عشرة',
        // تعليق على السعر أو رأي، مش اسم صنف: «كلير اير غالي» جملة ذكر عابرة، مش طلب.
        'غالي', 'غالى', 'غاليه', 'غالية', 'رخيص', 'رخيصه', 'رخيصة', 'تمام', 'كويس', 'كويسه', 'كويسة', 'ممتاز',
        'وحش', 'وحشه', 'وحشة', 'سيء', 'سيئه', 'سيئة', 'حلو', 'حلوه', 'حلوة', 'برضه', 'بردو']);
      const talkish = (t) => {
        const n = norm(t);
        return isModifier(t) || TALK_PACK.has(n) || TALK_PACK.has(bare(n))
          || ORDER_WORDS.has(n) || ORDER_WORDS.has(bare(n)) || TALK_EXTRA.has(n) || /(يه|ية)$/u.test(n);
      };
      if (String((env && env.UNKNOWN_ASK) || '1') !== '0') {
        const hard = unknown.filter((t) => !talkish(t));
        // **الفهرس الثلاثي بيقول «مش موجودة» وهي موجودة (٢٤ ديسمبر).** «لبنه» اتقالت مجهولة والكتالوج
        // فيه ٣٩ صنف «لبنة»، فالبند كان بيروح سؤال بدل ما يتضاف. قبل ما نحوّل البند لسؤال، سؤال واحد
        // مباشر للجدول: الكلمة دي موجودة في اسم أي منتج؟ لو موجودة، البند بيكمل عادي.
        const stillUnknown = [];
        for (const t of hard) {
          if (UNKNOWN_HIT.has(t)) { if (!UNKNOWN_HIT.get(t)) stillUnknown.push(t); continue; }
          let hit = null;
          // سؤال واحد مباشر للجدول، وبأقل عدد أشكال: الكلمة زي ما هي وبديلها في ة/ه (تطبيع الكتالوج).
          // الفهرس الثلاثي قال «مجهولة» وهي موجودة، والـLIKE هنا هو الحكم النهائي.
          try {
            const vs = [...new Set([t, t.replace(/ه$/u, 'ة'), t.replace(/ة$/u, 'ه')])].filter((v) => v.length > 1);
            hit = await env.DB.prepare(`SELECT 1 AS x FROM products WHERE in_stock = 1 AND (${vs.map(() => 'name_ar LIKE ?').join(' OR ')}) LIMIT 1`)
              .bind(...vs.map((v) => `%${v}%`)).first();
          } catch (e) { hit = null; }
          if (UNKNOWN_HIT.size < UNKNOWN_MAX) UNKNOWN_HIT.set(t, !!hit);
          if (!hit) stillUnknown.push(t);
        }
        if (stillUnknown.length) return [];
        // الكلمة اللي الجدول أكّد وجودها بتفضل في الاستعلام (مش بتتشال)، والباقي (وصف/تعبئة/كمية)
        // بيتشال زي الأول.
        const confirmed = hard.filter((t) => !stillUnknown.includes(t));
        for (let i = unknown.length - 1; i >= 0; i--) if (confirmed.includes(unknown[i])) unknown.splice(i, 1);
        if (!unknown.length) { /* مفيش حاجة تتشال: البند بيكمل بكل كلماته */ }
      }
      const drop = new Set(unknown.flatMap((t) => [t, bare(t)]));
      const kept = norm(seg).split(/[^\p{L}\p{N}]+/u).filter((w) => w && !drop.has(w) && !drop.has(bare(w))).join(' ');
      // What is left has to still name a product. «فيزرت 100 مجم» had its only product word set aside as
      // "unknown" and was re-searched as «100 مجم», which is a dose and not a name - and it answered with a
      // different medicine that happened to be 100 mg. Nothing is returned rather than another drug.
      if (!nameWordsOf(kept).length) return [];
      // The words that were set aside are remembered when they narrow a product (a colour, a size), so
      // the answer can say which one it picked instead of pretending the ask was answered exactly.
      const again = await searchSegment(env, kept, limit, onlyMerchant, sector, sym, want, true, relaxed, undefined);
      if (again.ambiguous) return again;
      const narrowed = unknown.filter((t) => isModifier(t));
      if (again.length && narrowed.length) return again.map((r) => ({ ...r, _relaxed: r._relaxed || narrowed }));
      return again;
    }
  }
  const qn = norm(seg);
  // The numbers the customer said that belong to a product's name, as numbers. A number attached to a unit
  // («5 مجم», «1.8 جم») or written with a decimal is a strength or a size, and it has to be one of the numbers in
  // the name exactly. A bare count is how many he wants, not part of any name: «٢ بيض» must not ask for a product
  // with a 2 in it. A lone number on its own («50») is read as a name number, because that is all he said.
  const UNIT_AFTER = /^(مجم|ملجم|مليلتر|مل|جم|كجم|كج|جرام|لتر|%|٪)$/;
  const segWords = splitWords(seg);
  const named = segWords
    .map((w, i) => ({ w, next: segWords[i + 1] || '' }))
    .filter(({ w, next }) => /^\d+(?:[.,]\d+)?$/.test(w) && (UNIT_AFTER.test(next) || /[.,]/.test(w)))
    .map(({ w }) => Number(w.replace(',', '.')));
  const lone = segWords.length === 1 && /^\d+(?:[.,]\d+)?$/.test(segWords[0]) ? [Number(segWords[0].replace(',', '.'))] : [];
  const askNums = named.length ? named : lone;
  // The unit he said with the number («مجم») is part of what he named: a 5-piece set of washing tablets is not a
  // 5 mg tablet, and «مجموعة» only looks like «مجم» if you compare letters instead of words.
  // «فيتامين د» is not «فيتامين»: the letter is the product. A one-letter word is dropped by the word filter, so
  // every vitamin tied and the D rows came last. The letter is required as a word of its own, in Arabic or Latin,
  // because the shelf writes both («فيتامين د3», «VITAMIN D3»).
  const LETTER_LATIN = { 'د': ['d'], 'ا': ['a'], 'أ': ['a'], 'إ': ['a'], 'ب': ['b'], 'ج': ['c', 'g'], 'ه': ['e'], 'ك': ['k'], 'س': ['c'] };
  const letterAsk = (norm(seg).match(/فيتامين\s+([\u0621-\u064A])(?=\s|$)/) || [])[1] || '';
  const askUnits = segWords
    .map((w, i) => ({ w, next: segWords[i + 1] || '' }))
    .filter(({ w, next }) => /^\d+(?:[.,]\d+)?$/.test(w) && UNIT_AFTER.test(next))
    .map(({ next }) => next);
  // The raw ask, decided before anything is scored: every word of it is a raw ingredient (or a word
  // about how fresh it is), so no prepared dish can answer it.
  const rawToks = toks.filter((t) => !FRESH.includes(t));
  const rawAsk = rawToks.length > 0 && rawToks.every((t) => RAW.includes(t));
  const rawAsked = RAW_GROUPS.filter((g) => g.some((w) => rawToks.includes(w))).flat();

  // A grown-up asking for a cough remedy is not asking for infant suppositories: the children's rows only
  // answer a sentence that says a child.
  const childAsk = /طفل|اطفال|أطفال|عيال|بيبي|رضع|صغير|مدرسه|مدرسة/.test(qn);
  const sporty = /رياض|جري|كوتشي|سبورت|sport/.test(qn);
  const askedVariety = VARIETIES.filter((v) => qn.includes(v));
  const staples = toks.filter((t) => STAPLES.includes(t));
  // A plain staple ask is one whose product words are all staples. «زيت» is cooking oil; «مارشماللو زيت للشعر»
  // and «مستخلص شوك الحليب» merely contain the word, and the staple rules were removing exactly those rows.
  const plainStaple = staples.length > 0 && toks.filter((t) => !isNumberWord(t)).every((t) => STAPLES.includes(t));
  const dropAsVariant = (hay) => plainStaple && VARIETIES.some((v) => !askedVariety.includes(v) && hay.includes(v));

  // The catalogue writes names with hamza and ة in the middle of words (\"الأزرق\", \"الألوان\"), and a
  // LIKE on the raw column can only be forgiving at the ends. So the column is read the way the tokens
  // are normalised, and a long exact name finds its own row instead of falling to a looser search.
  const groups = toks.map((t) => {
    const vs = variants(t);
    return '(' + vs.map(() => `(${NAMEX} LIKE ? OR p.name_en LIKE ?)`).join(' OR ') + ')';
  });
  let args = toks.flatMap((t) => variants(t).flatMap((v) => [`%${v}%`, `%${v}%`]));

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
  let aud = null;
  if (sector === 'clothes') {
    aud = audienceOf(qn);
    const kidStem = "(p.name_ar LIKE '%طفال%' OR p.name_ar LIKE '%ولاد%' OR p.name_ar LIKE '%بنات%' OR p.name_en LIKE '%kids%' OR COALESCE(p.category, '') = 'أطفال')";
    if (aud === 'kids') audienceWhere = kidStem;
    else if (aud === 'women') audienceWhere = "(p.name_ar LIKE '%نسائ%' OR p.name_ar LIKE '%حريم%' OR (COALESCE(p.category, '') = 'نسائي' AND p.name_ar NOT LIKE '%رجال%'))";
    else if (aud === 'men') audienceWhere = "(p.name_ar LIKE '%رجال%' OR (COALESCE(p.category, '') = 'رجالي' AND p.name_ar NOT LIKE '%نسائ%' AND p.name_ar NOT LIKE '%حريم%'))";
    else audienceWhere = `NOT ${kidStem}`;
  }

  // A medicine has to treat the complaint: these are the only names allowed to answer the ask.
  let mustWhere = null;
  const mustTerms = (sym && sym.terms && sym.terms.length) ? sym.terms : null;
  if (mustTerms) {
    mustWhere = '(' + mustTerms.map(() => '(p.name_ar LIKE ? OR p.name_en LIKE ?)').join(' OR ') + ')';
    args.push(...mustTerms.flatMap((m) => [`%${m}%`, `%${m}%`]));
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
    // The candidate rows from the index, when there are any: the word logic still decides, it just reads
    // a few hundred rows instead of the whole catalogue.
    // One bound value, not three hundred: D1 caps the number of parameters in a statement, and the candidate
    // list is a JSON array that json_each turns back into rows.
    if (ids && ids.length) w = `(${w}) AND p.id IN (SELECT value FROM json_each(?))`;
    return `SELECT p.id, p.name_ar, p.name_en, p.price_cents, p.unit, p.image_url, p.emoji, p.in_stock,
            p.category, p.price_on_request, p.merchant_id, p.cashback_kind, p.cashback_value,
            cr.kind AS cat_cashback_kind, cr.value AS cat_cashback_value,
            m.name AS merchant_name, m.sector AS merchant_sector,
            m.cashback_bp, m.show_cashback, m.emoji AS merchant_emoji
       FROM products p JOIN merchants m ON m.id = p.merchant_id
       LEFT JOIN cashback_rules cr ON cr.merchant_id = p.merchant_id AND cr.category = COALESCE(p.category, '')
      WHERE p.in_stock = 1 AND COALESCE(p.hidden,0)=0 AND (${w})
      -- The scoring happens in the Worker, so the rows it scores have to include the good ones. At 60,
      -- a token like لبن was answered by whichever 60 rows SQLite happened to return - on this
      -- catalogue that was the pharmacy's infant formula, and the hypermarket's own milk never
      -- reached the ranking at all.
      LIMIT 500`;
  };
  const idArgs = ids && ids.length ? [JSON.stringify(ids)] : [];
  // Every read of the rows goes through here. With candidate ids it is a few hundred rows; without them it is
  // the whole catalogue, and that is the one that is metered.
  const readRows = async (sqlText) => {
    // **ميزانية الفحص مش «مفيش منتجات» (جيمناي ٢١ ديسمبر):** لما الرفض يحصل، النتيجة بترجع
    // فاضية بنفس شكل «مفيش صفوف» — فالمستدعي بيقول للعميل «مش موجود». العلامة `_budget` بتفرّق.
    if (!idArgs.length && !(await reserveFullScan(env, 'sql|' + sqlText.length + '|' + args.join('|'), cheap))) {
      const out = [];
      out._budget = true;
      return { results: out, _budget: true };
    }
    return env.DB.prepare(sqlText).bind(...args, ...idArgs).all();
  };
  let rows = await readRows(build(' AND '));
  if (rows && rows._budget) { const o = []; o._budget = true; return o; }
  // The customer said رجالي and the only row that is that product carries no gender in its name
  // ("بنطلون جينز"). Asking again or saying "not available" would both be wrong: the shop's own search
  // finds it. So the gender filter is set aside rather than the product, and the rows remember which
  // gender was asked for, so the answer can say which one it picked.
  let genderRelaxed = null;
  if (audienceWhere && !(rows.results || []).length) {
    const saved = audienceWhere;
    audienceWhere = null;
    const loose = await readRows(build(' AND '));
    if (loose && loose._budget) { const o = []; o._budget = true; return o; }
    audienceWhere = saved;
    if ((loose.results || []).length) {
      genderRelaxed = aud === 'men' ? 'رجالي' : aud === 'women' ? 'نسائي' : 'أطفال';
      rows = { results: loose.results.map((r) => ({ ...r, _gender: genderRelaxed })) };
    }
  }
  if (!(rows.results || []).length && groups.length > 1) { rows = await readRows(build(' OR '));
    if (rows && rows._budget) { const o = []; o._budget = true; return o; } }
  // The molecule list is a guess about the brands a shelf carries, and this catalogue writes many
  // medicines as the complaint itself - "سيكيم للكحة", "شراب السعال". When none of the brands is there,
  // the complaint's own word answers the ask, and only from a pharmacy shelf.
  if (sym && !toks.length) {
    const kidName = /(للاطفال|اطفال|أطفال|رضع|بيبي|حديثي|جونيور)/;
    const asksChild = /طفل|اطفال|أطفال|عيال|بيبي|رضع|صغير|مدرسه|مدرسة/.test(qn);
    // A row that cannot answer anyway - no price, or the wrong patient - is not an answer, so the
    // complaint's own word gets its turn even when the molecule list did return such rows.
    const looksUsable = (r) => !r.price_on_request && (r.price_cents || 0) >= 100
      && kidName.test(norm(`${r.name_ar || ''} ${r.name_en || ''}`)) === asksChild;
    if (!(rows.results || []).some(looksUsable)) {
      const pats = [];
      for (const w of sym.words) {
        const n = norm(w);
        pats.push(n);
        if (n.endsWith('ه')) pats.push(`${n.slice(0, -1)}ة`);
      }
      if (mustTerms) args = args.slice(0, args.length - mustTerms.length * 2);
      mustWhere = '(' + pats.map(() => '(p.name_ar LIKE ? OR p.name_en LIKE ?)').join(' OR ') + ')';
      args.push(...pats.flatMap((v) => [`%${v}%`, `%${v}%`]));
      // build() still puts the candidate list in the SQL whenever there are ids, so this second query has
      // to carry the same bound value. Without it the statement had one placeholder more than values and
      // the whole reply failed - a complaint word asked about a medicine answered with an error.
      const alt = await readRows(build(' AND '));
      if (alt && alt._budget) { const o = []; o._budget = true; return o; }
      rows = { results: [...(rows.results || []), ...(alt.results || [])] };
    }
  }
  // A word that starts a word in the name beats one buried inside another word: "بيض" must find eggs,
  // not "أرز أبيض". Substring hits are kept only when nothing better exists, so a shelf with no real
  // match still answers with its closest rows instead of nothing at all.
  // A cold medicine carries بروفين in its name and treats the wrong thing: names that name another
  // complaint are dropped before anything is scored.
  const avoid = [...((sym && sym.avoid) || [])];
  // Water is water. "عايز ميه" answered sparkling water, and the catalogue's water rows include wet wipes
  // and washing gel, so a plain water ask keeps the plain water and leaves the rest on the shelf.
  const askedFor = norm(seg);
  if (/مياه|ميه/.test(askedFor)) {
    if (!/غازيه|فواره/.test(askedFor)) avoid.push('غازيه', 'فواره');
    avoid.push('منديل', 'مناديل', 'جل ', 'ورق', 'شامبو');
  }
  // A dirty price and the wrong patient are both worse than an honest "not there": a complaint ask never
  // answers with a one-piastre row, and a grown-up's ask never gets the children's row (or the reverse).
  const kidRow = (r) => /(للاطفال|اطفال|أطفال|رضع|بيبي|حديثي|جونيور)/.test(norm(`${r.name_ar || ''} ${r.name_en || ''}`));
  // A price-on-request row has no price to quote, and the assistant never quotes one it does not have. That is not
  // a reason to hide the product: it is found, said to be on request, and never billed. The flag decides, never a
  // zero in the price column. A complaint ask still never answers with a row that has no price to quote.
  // A price on request is not a price and a row priced under a pound is not a shelf row: neither is ever a search
  // result, whatever else the ask says. The symptom rule is the only part that depends on the ask.
  const usable = (r) => !r.price_on_request && (r.price_cents || 0) >= 100 && (!sym || kidRow(r) === childAsk);
  // A raw ingredient is answered only by a row that is that ingredient - never by a restaurant dish,
  // a flavour, or a pack that mentions it.
  const rawOk = (r) => {
    if (!rawAsk) return true;
    if (r.merchant_sector === 'restaurant') return false;
    // The ingredient has to be what the row is, not a word buried in it: "لحم مفروم بلدي" is meat,
    // "أكوا بريميوم لحم تونا" is canned tuna, and neither is a dish.
    const head = norm(String(r.name_ar || '')).split(/[^\p{L}\p{N}]+/u).slice(0, 2);
    // The ingredient leads the name, or the name is two raw words ("لحم مفروم"): "مرقة دجاج ماجي" and
    // "بهارات لحم" only mention it, and they are not chicken or meat.
    return rawAsked.includes(head[0]) || (RAW.includes(head[0]) && rawAsked.some((w) => head.includes(w)));
  };
  // Milk at the pharmacy is infant or medical formula. A plain staple ask is never answered by it, unless
  // the customer says it is for a baby or a diet.
  const wantsFormula = askedVariety.length > 0 || /(بيبي|رضع|اطفال|مراحل|فورمولا|صيدليه|رجيم|ريجيم|انشور|بدياشور)/.test(qn);
  const notFormula = (r) => !(plainStaple && r.merchant_sector === 'pharmacy' && !wantsFormula);
  const strengthWant = strengthAsk(seg, rows.results || []);
  const packWant = packIn(seg);
  // A medicine's name can begin with what looks like an article plus a word: «فالتريكس» (فال + تريكس),
  // «كالسيديب» (كال + سيديب). The word is searched without that prefix so «بالعسل» still finds honey, but for a
  // medicine the prefix is part of the name: «فالتريكس» is not «تريكسام». A pharmacy row has to carry it as said.
  const saidWithPrefix = spokenTokens(seg).filter((st) => st.length >= 5 && /^(بال|كال|فال)/.test(st) && !STOP.has(st));
  const drugRowOf = (r) => r.merchant_sector === 'pharmacy' || r.category === 'أدوية';
  const drugWordOk = (r) => !saidWithPrefix.length || !drugRowOf(r)
    || saidWithPrefix.every((st) => norm(`${r.name_ar || ''} ${r.name_en || ''}`).includes(st));
  // صف الدوا لازم يعدّي فاحص الصيدلية الحي كمان (نفس اللي المتجر بيستخدمه)، لما يكون موصّل.
  const pharmOk = (r) => !PHARM_MATCH || PHARM_MATCH(r, seg);
  const clean = (rows.results || []).filter((r) => usable(r) && notFormula(r) && rawOk(r) && drugWordOk(r) && strengthOk(strengthWant, r) && extraStrengthsOk(seg, r) && packOk(packWant, r) && pharmOk(r) && (!avoid.length || !avoid.some((a) => norm(`${r.name_ar || ''} ${r.name_en || ''}`).includes(a))));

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
        // This catalogue labels many medicines by the complaint itself ("سيكيم للكحة", "شراب السعال")
        // and those brands are in no molecule list. The complaint's own word still names a treatment
        // when the row sits on a pharmacy shelf - and only then.
        if (!score && r.merchant_sector === 'pharmacy' && sym.words.some((w) => hay.includes(norm(w)))) score = 2;
        if (/(امبول|أمبول|حقن|فيال|وريدي|تنقيط|محلول)/.test(hay)) score -= 3;
        if ((r.price_cents || 0) < 100) score -= 3;
        if (/صداع|مسكن/.test(hay)) score += 1;
      }
      // Infant formula lives at the pharmacy and its name still says لبن. For a plain staple the
      // pharmacy is the wrong shelf, so its rows rank below a grocery's, not above it.
      if ((staples.length || shelf) && r.merchant_sector === 'pharmacy') score -= 2;
      // A staple is the plain thing. Rice is not rice pasta and sugar is not a soft drink that says
      // zero sugar on it, so another staple or a drink in the name sends the row down the list.
      if (staples.length) {
        if (/(مشروب|غازي|عصير|رايب|زبادي|نكتار)/.test(hay)) score -= 4;
        if (/(شيبسي|رقائق|بسكويت|مقرمش|شوكولات|كيك|حلوى|بونبون|لبان|مكرونه|معكرونه|شعيريه|نودلز|اندومي)/.test(hay)) score -= 4;
        if (STAPLES.some((st) => !staples.includes(st) && hay.includes(st))) score -= 3;
      }
      // A staple is the raw thing on a grocery shelf, not a plate of it. «ارز» at زينجر is a side of rice, and it
      // outranked every kilo of rice at the hypermarket because its name is exactly the word asked for.
      if (plainStaple) {
        if (r.merchant_sector && !/^(hyper|grocery|supermarket)$/.test(r.merchant_sector)) score -= 8;
        else score += 2;
      }
      // The name asked for whole is the product, and a word as it was SPOKEN beats the same word with a prefix cut
      // off it: «كالسيديب» begins with «كال», which is not an article here.
      if (norm(r.name_ar).trim() === qn.trim()) score += 6;
      else if (spokenTokens(seg).some((st) => st.length >= 4 && !STOP.has(st) && hay.includes(st))) score += 2;
      // The name that starts with the word asked for is the thing itself: "أرز مصري" is rice, and
      // "معكرونة أرز" is pasta that mentions rice.
      if (toks.length && hay.startsWith(toks[0])) score += 2;
      // Whole chicken beats breaded fillets for "فراخ": the row that leads with the ingredient is the
      // plain thing, and a cut of it is a different product.
      if (rawAsk && rawAsked.includes(hay.split(/[^\p{L}\p{N}]+/u)[0] || '')) score += 2;
      if (sector === 'clothes' && sporty && SPORTY.some((w) => hay.includes(w))) score += 2;
      if (sector === 'clothes' && !audienceOf(qn)) {
        // Only the Arabic name is read here: every English women's name holds the letters of "men's".
        const ar = norm(String(r.name_ar || ''));
        if (!/(رجالي|رجالى|نسائي|حريمي)/.test(ar)) score += 2;
        else if (/(رجالي|رجالى)/.test(ar)) score += 1;
      }
      // A weight in the ask is part of the product: half a kilo of a cleaner is the 500 ml pack, not
      // whichever size happened to rank first.
      if (want && want.grams) {
        const g = gramsInName(`${r.name_ar || ''} ${r.name_en || ''}`);
        if (g != null && Math.abs(g - want.grams) <= Math.max(25, want.grams * 0.06)) score += 4;
        else if (g != null) score -= 1;
      }
      // The row that states the strength he said is the row he means: 50 مجم is not the 150.
      if (packWant != null && packIn(hay) === packWant) score += 6;
      if (strengthWant) {
        const srow = strengthOf(hay);
        if (srow && srow.value === strengthWant.value) score += 6;
      }
      // A long ask is a product name, and a name that appears whole in a row beats a row that shares
      // a few of its words. This is what stops a full name answering with a different product.
      const phrase = toks.join(' ');
      if (phrase.length > 8 && hay.includes(phrase)) score += 8;
      // Where he said it is from is a ranking signal, never a deletion: a row from another shelf is ranked
      // lower, not removed. The hard cases are already filtered before this point.
      if (sector && r.merchant_sector && r.merchant_sector !== sector) score -= 6;
      const hayFolded = foldDigits(hay);
      const matched = toks.filter((t) => variants(t).some((v) => hay.includes(v) || hayFolded.includes(foldDigits(v)))).length;
      // **البراند لازم يطابق (جيمناي ٢١ ديسمبر):** أول توكن محتوى في البند (مش رقم ومش وحدة/عبوة)
      // لازم يكون جوه اسم المنتج. «سينسوقات غسول للفم» سقط منها البراند وراح لـ«جم-سي».
      const brandTok = toks.find((t) => !NAME_KEY_WORD.has(t) && !/^\d+([.,]\d+)?$/.test(t)) || '';
      const brandOk = !brandTok || variants(brandTok).some((v) => hay.includes(v) || hayFolded.includes(foldDigits(v)));
      // **كلمة هوية ناقصة = رفض:** «دابل» في البند ومش في الاسم.
      const identOk = toks.filter((t) => IDENTITY_WORDS.has(t)).every((t) => hay.includes(t) || hayFolded.includes(t));
      // A number he said is matched as a number, never as letters inside a bigger one: «50» is not 500 or 5000,
      // and «5 مجم» is not the 7.5 mg row. Every number in the ask has to be one of the numbers in the name.
      const numsOk = askNums.every((n) => numbersIn(hayFolded).includes(n));
      // The unit is matched as a word ending, so a strength glued to its number («7.5مجم») still counts and
      // «مجموعة» does not.
      const hayToks = askUnits.length || letterAsk ? splitWords(hayFolded) : [];
      const unitsOk = askUnits.every((u) => hayToks.some((t) => t === u || t.endsWith(u)));
      const letterOk = !letterAsk || hayToks.some((t) => t === letterAsk || (t.length <= 3 && t.startsWith(letterAsk))
        || (LETTER_LATIN[letterAsk] || []).some((l) => t === l || (t.length <= 3 && t.startsWith(l))));
      // 360 catalogue rows carry a price of one piastre, which is an import default and not a price.
      // They must never win a tie-break on price until the data is repaired. A row whose price is on request is
      // not one of them: its zero is a flag, not a number, so it is neither penalised nor read as free.
      if (!r.price_on_request && (r.price_cents || 0) < 100) score -= 2;
      return { r, score, matched, numsOk, unitsOk, letterOk, brandOk, identOk };
    })
    // Every word of a short name is part of the name: "شوكولاتة جالاكسي" is not answered by a chocolate
    // milk, and a name with a letter missing is not answered by a different product.
    .filter((x) => x.numsOk && x.unitsOk && x.letterOk && x.brandOk && x.identOk
      && x.matched >= (toks.length >= 3 ? Math.ceil(toks.length * 0.7) : toks.length))
    // **خطوة (أ) — جيمناي ٢١ ديسمبر: الترتيب بعدد كلمات العميل المطابقة، مش بالسكور وحده.**
    // `matched` كان بيتحسب وبيستخدم كفلتر بس؛ صف فيه كلمة نادرة واحدة كان بيسبق صف فيه ٤ كلمات
    // من اللي العميل قالها. الفلترة (numsOk/unitsOk/letterOk/matched) زي ما هي بالحرف.
    .sort((a, b) => b.matched - a.matched || b.score - a.score || a.r.price_cents - b.r.price_cents);
  // Only the rows close to the best match answer the ask. Without this band, "جبنة رومي" also
  // brought cheese-flavoured crisps, because جبنة alone scores well on them; with it, the crisps stay
  // on their own shelf unless nothing better exists.
  const top = scored.length ? scored[0].score : 0;
  const band = (sym && !toks.length) ? Math.max(2, top - 2) : Math.max(2, top - 1);
  const strong = scored.filter((x) => x.score >= band);
  // A named product with no real match is answered with nothing - "not available" beats a look-alike.
  // A shelf is different: it is a kind of thing, so its closest rows are a fair answer.
  const pick = strong.length ? strong : ((shelf || (sector === 'clothes' && !toks.length)) ? scored : []);
  // «بخاخة» is «بخاخ» with the feminine ending on it, and the shelf writes the masculine. The letter is cut here
  // and only here: after the ordinary search has come back with nothing, never in the first look, so «شوك» never
  // competes with «شوكة» in the same round. Pharmacy is closed to this step and so is any ask that names a dose -
  // a medicine is answered by its exact name or with «مش لاقي». What comes back carries _approx, so it is offered
  // as a question and never added to a cart on its own.
  if (!pick.length && !pruned && !sym && sector !== 'pharmacy' && !bareStrengthIn(qn) && !STRENGTH_RE.test(qn)) {
    // A one-word ask whose word the shelf really writes is answered by that word, and is not turned into the
    // masculine before the loose pass has had its look: «لحمة» is on the shelf as لحمة. The cut is for a word
    // the shelf does not write at all («شوكة»), or for a sentence whose other words already rule the shelf's
    // rows out («بخاخة فليكس»).
    const single = toks.length === 1;
    if (!single || !(await wordInCatalogue(env, toks[0]))) {
      for (const t of toks) {
        const cut = /[ةه]$/.test(t) && t.length >= 4 ? t.slice(0, -1) : null;
        if (!cut || cut.length < 3 || !(await wordInCatalogue(env, cut))) continue;
        const asked = String(seg).split(/([^\p{L}\p{N}]+)/u).map((w) => (norm(w) === t ? cut : w)).join('');
        const again = await searchSegment(env, asked, Math.max(limit * 6, 24), onlyMerchant, sector, sym, want, true, relaxed, undefined);
        // Only rows that carry the cut word as a word of their own: «شوك» must never be answered by شوكولاتة.
        const near = again.filter((r) => norm(r.name_ar).split(/[^\p{L}\p{N}]+/u).includes(cut));
        // The word as he said it, not as the normaliser writes it: the question has to read «ملقتش شوكة».
        const said = String(seg).split(/[^\p{L}\p{N}]+/u).find((w) => norm(w) === t) || t;
        if (near.length) return Object.assign(near.slice(0, limit).map((r) => ({ ...r, _approx: { from: said, to: cut, norm: t } })), {});
      }
    }
  }
  // One product word that matches nothing may be a slip of the tongue or the keyboard: "جبنه رومى" is
  // spoken and typed a dozen ways. The nearest real word in a product name answers it only when exactly
  // one word is clearly closest; when two are as close, the customer is asked which one, never guessed.
  // The nearest-word probe answers one question: is exactly one word clearly closest, or are there several?
  // It used to read up to 1,500 names to answer it, which was 1,247 of the 1,374 rows «فيليكس» cost. 120 is
  // far more than the question needs - it counts the distinct nearest words, and a shelf with more than a
  // handful of them is answered with "which one did you mean" either way. Measured on the live catalogue:
  // «فيليكس» 1,374 rows -> 247, the same six products back.
  if (!pick.length && !pruned && toks.length === 1 && !sym && !shelf && !rawAsk && toks[0].length >= 4) {
    const t = toks[0];
    const probes = [...new Set([t.slice(0, 3), t.slice(-3), t.slice(1, 4)].map((x) => foldName(x)))];
    // Three letters is exactly what the trigram index needs, so the nearest-word search is a lookup too: the
    // rows come back from the index instead of the whole catalogue being read to find them.
    const triQ = triMatchOf(probes);
    const near = (triQ && (await triAvailable(env)))
      ? await env.DB.prepare(
          `SELECT p.name_ar FROM products p WHERE p.in_stock = 1 AND COALESCE(p.hidden,0)=0 AND p.id IN (SELECT rowid FROM products_tri WHERE products_tri MATCH ?)${onlyMerchant ? ' AND p.merchant_id = ?' : ''} LIMIT ${NEAR_LIMIT}`
        ).bind(triQ, ...(onlyMerchant ? [onlyMerchant] : [])).all()
      : await env.DB.prepare(
          `SELECT p.name_ar FROM products p WHERE p.in_stock = 1 AND COALESCE(p.hidden,0)=0 AND (${probes.map(() => `${NAMEX} LIKE ?`).join(' OR ')})${onlyMerchant ? ' AND p.merchant_id = ?' : ''} LIMIT ${NEAR_LIMIT}`
        ).bind(...probes.map((x) => `%${x}%`), ...(onlyMerchant ? [onlyMerchant] : [])).all();
    const limitD = t.length <= 6 ? 1 : 2;
    const found = new Map();
    for (const r of near.results || []) {
      for (const w of norm(String(r.name_ar || '')).split(/[^\p{L}\p{N}]+/u)) {
        if (w.length < 3 || w === t) continue;
        const d = editDistance(t, w);
        if (d <= limitD) {
          const cur = found.get(w) || { d, n: 0 };
          cur.n += 1;
          found.set(w, cur);
        }
      }
    }
    // A word that appears once is more likely a typo in the catalogue than a word people say.
    const usual = [...found].filter(([, v]) => v.n >= 2);
    const pool = usual.length ? usual : [...found];
    if (pool.length) {
      const best = Math.min(...pool.map(([, v]) => v.d));
      let words = pool.filter(([, v]) => v.d === best).sort((a, b) => b[1].n - a[1].n);
      // One word far more common than the other is the word meant.
      if (words.length > 1 && words[0][1].n >= words[1][1].n * 4) words = [words[0]];
      words = words.map(([w]) => w);
      if (words.length === 1) {
        const again = await searchSegment(env, withStrength(words[0], seg), limit, onlyMerchant, sector, sym, want, true, relaxed, undefined);
        return Object.assign(again.map((r) => ({ ...r, _fix: { from: t, to: words[0] } })), {});
      }
      if (words.length > 1) return Object.assign([], { ambiguous: words.slice(0, 2) });
    }
  }
  // Nothing matched with the colour, the size or the fabric still in the sentence. Those words are a
  // narrowing, not the product, so they are set aside and the product is matched on its own - the shop's
  // own search finds that shirt, and a matcher stricter than the shop is a bug. The rows carry what was
  // dropped so the answer can say which one it picked.
  if (!pick.length && !relaxed) {
    const kept = toks.filter((t) => !isModifier(t));
    if (kept.length && kept.length < toks.length) {
      // The gender is not a modifier here: it picks which shelf row answers, so it goes back into the ask.
      const aud = audienceOf(qn);
      const audWord = aud === 'men' ? ' رجالي' : aud === 'women' ? ' نسائي' : aud === 'kids' ? ' اطفال' : '';
      const again = await searchSegment(env, withStrength(kept.join(' ') + audWord, seg), limit, onlyMerchant, sector, sym, want, pruned, true, undefined);
      if (again.ambiguous) return again;
      if (again.length) {
        const dropped = toks.filter((t) => !kept.includes(t));
        return again.map((r) => ({ ...r, _relaxed: dropped }));
      }
    }
  }
  // Last gate, over every path above: unless the ask names a shelf, a complaint or a raw ingredient (which are
  // answered by their own words), a row has to share a name word with the ask. «فيزرت 100 مجم» and «سيلوميباتال
  // 100 مجم» share nothing but the dose, and the dose is not a name.
  // The gate is for the ask that carries a dose: that is the shape where a row could answer on its strength
  // alone. An ask with no number in it is already matched by its words (a row that shares none of them never
  // scored), and a shelf, a complaint or a raw ingredient is answered by its own words.
  const hasDose = !!(strengthIn(seg) || bareStrengthIn(seg) || packIn(seg) != null);
  const namedAsk = hasDose && !sym && !shelf && !rawAsk && !staples.length && !askedVariety.length;
  const shared = namedAsk ? pick.filter((x) => sharesName(seg, x.r)) : pick;
  return shared.slice(0, limit).map((x) => (shelf ? { ...x.r, shelf: 1, _score: x.score } : { ...x.r, _score: x.score }));
}

// A sentence can ask for several things and only one of them may name a shelf. "لبن وبيض وجبنة رومي،
// وحاجة ساقعة للعيال" is four asks: the drinks shelf constrains the cold drink and must not hide the
// milk, the eggs or the cheese. So the sentence is split where the customer pauses, each part is
// searched on its own shelf, and the parts are joined back into one basket.
// An ask is a thing the customer wants, so a sentence is split where they pause and where they say
// "and": "لبن وبيض وجبنة رومي" is three asks, and only then can each one be answered or honestly
// reported as not there.
function asksOf(q) {
  const chunks = String(q || '')
    .split(/[،,؛;\n]+/)
    .flatMap((x) => x.split(/\s+(?:و|و?(?:معاه|معاهم|معاها|معايا)|مع|ثم|بعد\s+كده|وبعدين|و?(?:كمان|برضه|برضو)|و(?:هات|هاتلي|هاتلى|جبلي|جيبلي|اديني|ضيف|زود))\s+/u))
    // **الواو الملزوقة: مش كل «و» عطف (٢٤ ديسمبر).** «هاتلي كيلو ونص وودجج» كانت بتتقسم
    // «كيلو» + «نص» + «ودجج»، فـ«كيلو» لوحده يطابق «ارز» والكمية تتوه. حارسان:
    // (١) الواو المضعّفة «وو…» مش عطف أبدًا («وودجج» ماركة)، (٢) «ونص/ونصف/وربع/وتلت»
    // بعد وحدة وزن هي كسر في نفس الكمية مش بند جديد.
    .flatMap((x) => {
      const WUNIT = /^(كيلو|كيلوجرام|كيلوغرام|كجم|كج|لتر|ليتر)$/u;
      const FRAC = /^(ونص|ونصف|وربع|وتلت)$/u;
      const w = x.split(/\s+/u).filter(Boolean);
      const out = [];
      let cur = [];
      for (let i = 0; i < w.length; i++) {
        const t = w[i], prev = w[i - 1] || '';
        const nt = norm(t).replace(/ئ/g, 'ي').replace(/ؤ/g, 'و');
        const nr = norm(t.slice(1)).replace(/ئ/g, 'ي').replace(/ؤ/g, 'و');
        const isConj = i > 0 && /^و(?=[\p{L}\p{Nd}])/u.test(t) && !/^وو/u.test(t)
          && !(CATSET.has(nt) && !CATSET.has(nr))
          && !(FRAC.test(norm(t)) && WUNIT.test(norm(prev)));
        if (isConj) { if (cur.length) out.push(cur.join(' ')); cur = [t.slice(1)]; }
        else cur.push(t);
      }
      if (cur.length) out.push(cur.join(' '));
      return out;
    })
    .map((x) => x.trim())
    .filter(Boolean);
  // A word can begin with و: "ورق عنب" must not become "رق عنب". When the piece before it is only the request
  // itself ("عايز"), the و belongs to the word and the two pieces are one ask again.
  const out = [];
  for (const chunk of chunks) {
    const prev = out[out.length - 1];
    if (prev && itemWords(prev).length === 0) out[out.length - 1] = `${prev} و${chunk}`;
    else out.push(chunk);
  }
  return out;
}

// The consonant index lives in the Worker (index.js), and it is the same one the page searches with. It is handed
// in here instead of imported, so the two files keep one direction: a name the transcriber spelled by ear reaches
// the model as a question, with the shelf's whole name and its size, and never as an answer.
let SUGGEST = null;
function setSuggester(fn) { SUGGEST = typeof fn === 'function' ? fn : null; }
// **فاحص الصيدلية الحي (كيرلس، ٢١ ديسمبر).** `livePharmacyMatch` في index.js بيفلتر صف الدوا اللي
// اسمه مايطابقش اللي اتقال (جرعة · حجم · شركة). هو مش مصدر مرشحين — ده بوابة على المرشحين، وبتتوصّل
// هنا بالجسر نفسه اللي بيوصّل `skeletonSuggest`، عشان `assistant.js` مايستوردش `index.js` (دورة).
let PHARM_MATCH = null;
function setPharmacyMatch(fn) { PHARM_MATCH = typeof fn === 'function' ? fn : null; }
// The three bands the live page answers by (src/index.js, behind the same ASK_FLOOR flag): a row that is not the name
// he said, or that does not clear the runner-up, is the question «تقصد …؟», never an answer. The assistant builds its
// own rows instead of reading the page's, so without the band here the phone answers what the page would have asked
// about: «بنادل جوينت» came back as a confident بنادول with a price. Same letters, same folding, same numbers.
const FLOOR_SKEL = (x) => String(x || '').normalize('NFKC').toLowerCase()
  .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
  .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
  .replace(/[اوي]/g, '')
  .replace(/[^\u0621-\u064A0-9a-z]/g, '');
function floorDistance(a, b) {
  const s1 = String(a || ''), s2 = String(b || '');
  if (!s1.length || !s2.length) return Math.max(s1.length, s2.length);
  let prev = Array.from({ length: s2.length + 1 }, (_, i) => i);
  for (let i = 1; i <= s1.length; i++) {
    const cur = [i];
    for (let j = 1; j <= s2.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (s1[i - 1] === s2[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[s2.length];
}
function applyAskFloor(q, rows) {
  if (!rows || !rows.length) return rows;
  const said = FLOOR_SKEL(String(q || '').replace(/\s+/g, ''));
  if (!said.length) return rows;
  // **خطوة ١٣ (جيمناي ٢١ ديسمبر):** الرقم في اسم المنتج **هوية مش إملاء**. `floorDistance` بيقيس
  // حروف، فـ«… 1 لبن» و«… 2 لبن» مسافتهم حرف واحد = تشابه ٠.٩٨، فالمسار ده كان بيقبل **مرحلة غلط**
  // (لبن أطفال). لو البند فيه أرقام، لازم أرقام الاسم تبقى **نفسها بالحرف** وإلا المنتج مرفوض هنا.
  const digitsOf = (x) => (String(x || '').match(/\d+/g) || []).sort().join(',');
  const saidDigits = digitsOf(q);
  const sim = (r) => {
    if (saidDigits && digitsOf(r.name_ar) !== saidDigits && digitsOf(r.name_en) !== saidDigits) return 0;
    let top = 0;
    for (const raw of [r.name_ar, r.name_en]) {
      const name = FLOOR_SKEL(String(raw || '').replace(/\s+/g, ''));
      if (!name) continue;
      top = Math.max(top, 1 - floorDistance(said, name) / Math.max(said.length, name.length, 1));
    }
    return top;
  };
  const scored = rows.map((r) => [r, sim(r)]).sort((a, b) => b[1] - a[1]);
  const best = scored[0][1];
  const second = scored[1] ? scored[1][1] : 0;
  const clear = best >= 1 || second <= best - 0.04;
  if (best < 0.3) return [];
  for (const [r, sc] of scored) {
    if (r._approx || r._askEn) continue;
    if (sc < 0.85 || !clear) r._approx = { from: String(q || '').slice(0, 60), to: String(r.name_ar || ''), unit: r.unit || '' };
  }
  return rows;
}
// ── The last resort: the one word in the sentence the shelf actually knows ──────────────────────────────
// «وايتون كريم» came back empty while «وايتون» alone found the row, and «كيسين ويلي» while «ويلي» found three:
// the candidate lookup ORs the words and caps the list at 500, so a common word («كريم», 3,805 names) fills the
// cap and the name he said is not in it, and a word no name carries («كيسين») is ANDed back in further down and
// empties the answer. The words of a sentence are not equally important: the rare one is the product, the common
// one is what kind of thing it is, and the absent one is how he said it.
//
// So when every pass above found nothing, this asks the index about each word on its own and keeps the rarest
// answer. A Latin word is asked as it is written - the trigram index holds the English name beside the Arabic
// one (migration 0011), so «Juhayna Greek Yogurt» is a lookup, not a guess. It runs only after everything else
// came back empty, so a search that answers today is never touched, and every row it returns is tagged _approx:
// a suggestion, never a substitute for a named medicine that is not on the shelf.
const LAST_RESORT_SKIP = new Set([...NAME_KEY_WORD, 'كريم', 'مرهم', 'شراب', 'قطره', 'قطرة', 'جل', 'سائل', 'لبوس',
  'نقط', 'بخاخ', 'سبراي', 'فوار', 'اكياس', 'امبول', 'فيال', 'سرنجات', 'حقن']);
async function lastResortByName(env, q, limit = 6) {
  if (!(await triAvailable(env))) return null;
  // A dose is the drug, not a pack. «فيزرت 100 مجم» must answer "the 100 mg is not here", never the 50 mg row
  // that shares the name: a substitute for a strength he named is the one answer the owner forbids. The same
  // guard the name-key fallback above carries, for the same reason.
  if (/[0-9\u0660-\u0669]\s*(?:مجم|ملجم|مليجرام|ملىجرام|mg)/iu.test(String(q || ''))) return null;
  // A sentence about a condition is a medicine ask: «بخاخة للكحة» is answered by a cough spray or by nothing,
  // never by the nasal spray that shares the word بخاخ. The condition decides, so this pass stays out of it.
  if (symptomFor(String(q || ''))) return null;
  const all = splitWords(norm(String(q || '')));
  const latin = all.filter((w) => /^[a-z][a-z0-9]{2,}$/i.test(w));
  const arabic = all.filter((w) => !/[a-z]/i.test(w) && w.length >= 4
    && !LAST_RESORT_SKIP.has(w) && !LAST_RESORT_SKIP.has(bare(w)) && !(w in NUM_WORDS) && !isNumberWord(w));
  const probes = [...new Set([...latin.map((w) => w.toLowerCase()), ...arabic.map((w) => foldName(bare(w)))])]
    .filter((w) => w.length >= 3).slice(0, 5);
  if (!probes.length) return null;
  // The rarest word is the product: a word with a few names is a name, a word with hundreds is a kind.
  const seen = [];
  for (const w of probes) {
    const m = triMatchOf([w]);
    if (!m) continue;
    const r = await env.DB.prepare('SELECT rowid FROM products_tri WHERE products_tri MATCH ? LIMIT 200')
      .bind(m).all().catch((e) => { noteSwallow('s1', e); return null; });
    const ids = ((r && r.results) || []).map((x) => Number(x.rowid)).filter(Boolean);
    if (ids.length) seen.push({ w, ids, n: ids.length });
  }
  // A word the transcriber spelled a letter or two away from the shelf's spelling has no postings at all, and a
  // posting count cannot find it: «باتتولوك» is «باتولوك» on the shelf, «لنيزو» is «لينزو». The same distance rule
  // the speller above uses, applied to the one word that came back with nothing rather than to the sentence.
  const lev = (a, b) => {
    if (a === b) return 0;
    if (Math.abs(a.length - b.length) > 3) return 99;
    let prev = []; for (let j = 0; j <= b.length; j++) prev[j] = j;
    for (let i = 1; i <= a.length; i++) {
      const cur = [i];
      for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = cur;
    }
    return prev[b.length];
  };
  // The consonant index first: «لنيزو» and the shelf's «لينزو» are both «لنز» once the long vowels are out, and
  // that is a lookup in products_loose_tri, not a distance over the catalogue. It is the same folding the loose
  // pass uses, applied to the one word that came back empty.
  for (const w of probes.filter((x) => !seen.some((s2) => s2.w === x))) {
    const lw = looseNorm(w).replace(/\s+/g, '');
    if (lw.length < 3) continue;
    const r0 = await env.DB.prepare('SELECT rowid FROM products_loose_tri WHERE products_loose_tri MATCH ? LIMIT 200')
      .bind(`"${lw.replace(/"/g, '')}"`).all().catch((e) => { noteSwallow('s2', e); return null; });
    const ids0 = ((r0 && r0.results) || []).map((x) => Number(x.rowid)).filter(Boolean);
    if (ids0.length) seen.push({ w: lw, ids: ids0, n: ids0.length });
  }
  for (const w of probes.filter((x) => !seen.some((s2) => s2.w === x) && x.length >= 5)) {
    // The letters he got right are not always the first three: «لنيزو» is «لينزو» on the shelf, and its first
    // three letters are wrong. Four windows - the head, two shifts and the tail - find the name from whichever
    // end the transcriber got right.
    const wins = [...new Set([w.slice(0, 3), w.slice(1, 4), w.slice(2, 5), w.slice(-3)])].filter((x) => x.length === 3);
    const r = await env.DB.prepare('SELECT rowid FROM products_tri WHERE products_tri MATCH ? LIMIT 200')
      .bind(wins.map((x) => `"${x}"`).join(' OR ')).all().catch((e) => { noteSwallow('s3', e); return null; });
    const ids = ((r && r.results) || []).map((x) => Number(x.rowid)).filter(Boolean);
    if (!ids.length) continue;
    const ph2 = ids.map(() => '?').join(',');
    const near = await env.DB.prepare(`SELECT id, name_ar, name_en FROM products WHERE id IN (${ph2})`).bind(...ids).all().catch((e) => { noteSwallow('s4', e); return null; });
    let pick = null, pickD = 99;
    for (const row of (near && near.results) || []) {
      const words2 = splitWords(looseNorm(String(row.name_ar || '') + ' ' + String(row.name_en || '')));
      for (const cw of words2) {
        if (cw.length < 4) continue;
        const d = lev(w, foldName(bare(cw)));
        if (d && d < pickD) { pickD = d; pick = { id: Number(row.id), w: foldName(bare(cw)) }; }
      }
    }
    const allow = w.length >= 8 ? 3 : (w.length >= 6 ? 2 : 1);
    if (pick && pickD <= allow) seen.push({ w: pick.w, ids: [pick.id], n: 1 });
  }
  if (!seen.length) return null;
  seen.sort((a, b) => a.n - b.n || b.w.length - a.w.length);
  const best = seen[0];
  const list = best.ids.slice(0, 60);
  const ph = list.map(() => '?').join(',');
  const got = await env.DB.prepare(
    `SELECT p.id, p.merchant_id, p.name_ar, p.name_en, p.price_cents, p.unit, p.image_url, p.emoji,
            p.in_stock, p.rx, p.price_on_request, p.category, p.cashback_kind, p.cashback_value,
            m.name AS merchant_name, m.sector AS merchant_sector, m.cashback_bp, m.show_cashback,
            m.emoji AS merchant_emoji
       FROM products p JOIN merchants m ON m.id = p.merchant_id WHERE p.id IN (${ph})`).bind(...list).all();
  const rows = (got && got.results) || [];
  if (!rows.length) return null;
  // Of the names that carry that word, the ones that also carry the other words of the sentence come first.
  const want = [...latin.map((w) => w.toLowerCase()), ...arabic.map((w) => bare(w))];
  const hits = (r) => {
    const hay = (String(r.name_ar || '') + ' ' + String(r.name_en || '')).toLowerCase();
    return want.filter((w) => hay.includes(w)).length;
  };
  rows.sort((a, b) => hits(b) - hits(a) || Number(b.in_stock || 0) - Number(a.in_stock || 0) || a.id - b.id);
  return rows.slice(0, Math.max(limit, 3)).map((r) => ({
    ...r, _approx: { from: String(q || '').slice(0, 60), to: String(r.name_ar || ''), unit: r.unit || '', by: best.w },
  }));
}

// جدول النية (`/data/sem/<hex>.json`): «مشروب ساقع» و«حاجة للعيش» مش أسماء أصناف، والقسم اللي بيرد
// عليها معروف. القسم بيظهر كسطر زيادة في الرد، وصفوفه بتتضاف بعد صفوف البحث — في غير الصيدلية بس:
// المساعد مبيوصّفش دوا لحالة، ومفيش صف دوا بيتضاف من الجدول. القراءة واحدة لكل حرف ومتخزّنة في الـisolate.
// **جدول الصيغ (`/data/aliases2.json`) — كيرلس ٣:٠٦م.** الكلمة اللي العميل قالها ليها صيغة على
// الرف («صاونه» → «صابونه» · «اتوفيلس» → «اتوفيلوس»). المتجر بيستخدمه في مساره؛ المساعد ماكانش
// بيوصله. بيتحمّل من نفس أصل الموقع مرة لكل isolate، وبيستخدم **مرشحين بس**: الصفوف اللي بتيجي
// منه بترجع بعلامة `_fix` — بتتعرض كسؤال، ومابتتضافش لسلة من غير «أيوه».
const ALIAS_CACHE = { at: 0, map: null, missAt: 0 };
// **كاش على مستوى الـisolate للكلمات المجهولة (٢٤ ديسمبر).** فحص «الكلمة دي موجودة في الكتالوج؟»
// كان استعلام على كل بند فيه كلمة غريبة؛ النتيجة ثابتة للكلمة، فبتتخزن. الحد ٨٠٠ كلمة = ذاكرة صغيرة.
const UNKNOWN_HIT = new Map();
const UNKNOWN_MAX = 800;
// **قاموس أخطاء السماع (٢٤ ديسمبر).** المتعرّف بيكتب اسم الدوا أو الماركة غلط بنفس الشكل كل مرة، والغلطة
// بتتكرر مع كل عميل. الجدول ده بيتطبّق قبل جدول الأسماء المستعارة، وبيشتغل حتى لو ملف الأسماء مش متاح.
// كل سطر هنا متأكد من الكتالوج: الشكل الغلط مالقاش ولا صنف، والشكل الصح مالاقي أصناف. مفيش تخمين:
// الزوج اللي مش متأكد منه مكانش بيتحط.
const VOICE_CONFUSIONS = (() => {
  const raw = [
    ['كليرار', 'كلير اير'], ['فيلكس', 'فليكس'], ['بندول', 'بنادول'],
    ['كتافلم', 'كتافلام'], ['كونجستل', 'كونجستال'], ['اوجمنتن', 'اوجمنتين'],
    ['نكسيوم', 'نيكسيوم'], ['جاستريج', 'جاست ريج'], ['بانتولك', 'بانتولوك'],
    // **«بخاخ فليكس» اتسمعت «بخاخ استال» في جلسة Live (٢٤ ديسمبر).** السماع الغلط بيتبدّل هنا قبل
    // أي بحث، في نفس المسارين (الحي و/assistant/voice) بدل ما كل مسار يصلّح لوحده.
    ['استال', 'فليكس'], ['ستال', 'فليكس'],
  ];
  const out = {};
  for (const [wrong, right] of raw) out[norm(wrong)] = right;
  return out;
})();
// نفس الجدول، بيتطبّق على الجملة قبل أي تحليل: كلمة كلمة، والمسافات زي ما هي.
function fixConfusions(text) {
  const s = String(text || '');
  if (!s) return s;
  return s.split(/(\s+)/).map((w) => {
    if (!w || !w.trim()) return w;
    const k = norm(w);
    const v = VOICE_CONFUSIONS[k];
    return v && v !== k ? v : w;
  }).join('');
}
async function aliasMap(env) {
  const now = Date.now();
  if (ALIAS_CACHE.map && now - ALIAS_CACHE.at < 600000) return ALIAS_CACHE.map;
  // **الفشل بيتخزن كمان (٢٤ ديسمبر).** لو الملف مش متاح (هارنس من غير /data، أو الشبكة وقعت) كان
  // كل استعلام بيحاول يجيبه من جديد — نداء شبكة في كل سؤال. دلوقتي محاولة واحدة كل ١٠ دقايق.
  if (!ALIAS_CACHE.map && ALIAS_CACHE.missAt && now - ALIAS_CACHE.missAt < 600000) return null;
  try {
    const origin = String((env && env.SITE_ORIGIN) || 'https://cashloop.pages.dev').replace(/\/$/, '');
    const r = await fetch(origin + '/data/aliases2.json');
    if (!r || !r.ok) { ALIAS_CACHE.missAt = now; return null; }
    const m = await r.json();
    if (!m || typeof m !== 'object') { ALIAS_CACHE.missAt = now; return null; }
    ALIAS_CACHE.map = m; ALIAS_CACHE.at = now; ALIAS_CACHE.missAt = 0;
    return m;
  } catch (e) { ALIAS_CACHE.missAt = now; return null; }
}
async function aliasRewrite(env, q) {
  // **فهرس الصيغ بقى مقروء (٢٤ ديسمبر).** الملف كان متوقف لأن أول توصيل كسر ٥ جمل من ١٠٠. السبب
  // اتشخّص: الملف فيه مدخلات بتصلّح كلمة **صح** لكلمة **مش موجودة في الكتالوج خالص**:
  //   مسحوق→مسحوك · حفاضات→حفازات · بيضاء→بيزاء · برتقال→برتكال · جيهنه→جينه
  // (كل كلمة من دول موجودة في أسماء ١٢٤/١٢٠/١٤١/١٩٢ صنف، والبديل صفر أصناف.) يعني الغلط في الملف
  // مش في الجمل. فبقى فيه حارسان قبل أي استبدال، والملف نفسه بيتقرأ زي ما هو:
  //   (١) الكلمة اللي الكتالوج بيكتبها بنفسه مش غلطة إملائية → ماتتلمسش.
  //   (٢) التصحيح لازم يوصل لكلمة موجودة في الكتالوج، وإلا الاستبدال بيودّي على «مفيش».
  const map = (await aliasMap(env).catch(() => null)) || {};
  const words = String(q || '').split(/\s+/).filter(Boolean);
  let changed = false;
  // **`normName` مش موجودة في الملف خالص** — الدالة كانت بترمي ReferenceError و`catch` حوالين النداء
  // كانت بتبلعه، يعني جدول الأسماء المستعارة عمره ما اشتغل. اتصلحت لـ`norm` (نفس التطبيع المستخدم في
  // كل الملف)، والقاموس بقى بيشتغل.
  const out = words.map((w) => {
    const k = norm(w);
    const v = VOICE_CONFUSIONS[k] || map[k] || map[w];
    if (!v || String(v) === k) return w;
    // قاموس أخطاء السماع متأكد منه (٩ أزواج مقاسة) ومابيتحاجش حراسة؛ فهرس الصيغ بيتحرّس.
    if (!VOICE_CONFUSIONS[k]) {
      if (CATSET.has(k)) return w;              // (١) كلمة الكتالوج مش غلطة
      if (!CATSET.has(norm(String(v)))) return w; // (٢) التصحيح لازم يكون كلمة في الكتالوج
    }
    changed = true; return String(v);
  });
  return changed ? out.join(' ') : null;
}

const SEM_CACHE = new Map();
// **حروف الجدول بتتكتب مرة واحدة.** `semBase` بيسطّح الكلمة وبس، و`semFold` بيشيل السابقة كمان.
const semBase = (w) => String(w || '')
  .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, '')
  .replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/[ىئ]/g, 'ي').replace(/ؤ/g, 'و')
  .replace(/[چگ]/g, 'ج').replace(/ق/g, 'ك').replace(/ط/g, 'ت').replace(/ث/g, 'س').replace(/[ذظض]/g, 'ز')
  .replace(/\s+/g, '');
// «للعيش» و«العيش» و«بالعيش» نفس الكلمة: السابقة بتتشال قبل البحث في الجدول.
const semFold = (w) => semBase(w).replace(/^(?:وبال|وال|بال|كال|فال|لل|ال|و|ب|ل|ف)/, '');
function semShard(env, ch) {
  if (SEM_CACHE.has(ch)) return SEM_CACHE.get(ch);
  const p = (async () => {
    try {
      const origin = String((env && env.SITE_ORIGIN) || 'https://cashloop.pages.dev').replace(/\/$/, '');
      const r = await fetch(origin + '/data/sem/' + ch + '.json');
      return r && r.ok ? await r.json() : null;
    } catch (e) { return null; }
  })();
  SEM_CACHE.set(ch, p);
  return p;
}
async function semLookup(env, q, opts = {}) {
  const toks = String(q || '').trim().split(/\s+/).filter(Boolean);
  if (!toks.length) return null;
  const folded = toks.map(semFold);
  const seen = new Set();
  const maps = {};
  for (const f of folded) {
    const ch = f ? f.codePointAt(0).toString(16) : '';
    if (!ch || seen.has(ch)) continue;
    seen.add(ch);
    const sh = await semShard(env, ch);
    if (sh && sh.v) maps[ch] = sh;
  }
  for (let n = Math.min(3, folded.length); n >= 1; n--) {
    for (let i = 0; i + n <= folded.length; i++) {
      const key = folded.slice(i, i + n).join('');
      if (!key) continue;
      // **الجدول مكتوب بالسابقة على الكلمة اللي بعد الأولى (جيمناي ٢١ ديسمبر).** المفاتيح المنشورة
      // «حاجهللصداع» و«حاجهللمناعه» و«حاجهللنوم»، و`semFold` بيشيل «لل» من كل توكن — فالمفتاح اللي
      // كان بيتحسب («حاجهصداع») مش موجود في الجدول، والجدول كان ميت عند البحث. بنجرب الاتنين: المسطّح
      // والمحفوظ بالسابقته. المفتاح اللي في الجدول هو اللي بيفوز، واللي بيتحسب مش بيتغيّر.
      const keyRaw = toks.slice(i, i + n).map(semBase).join('');
      const sh = maps[key.codePointAt(0).toString(16)];
      // **اختياري (opts.both):** سطر القسم الحالي بيفضل على مفتاحه القديم بالحرف — تعديله كان
      // بيخلّي القسم يتقال في ردود ماكانش بيتقال فيها. البحث الجديد (semRescue) هو اللي بيطلب
      // المفتاحين، لأن الجدول مكتوب بالسابقة على الكلمة التانية.
      const keys = (opts && opts.both && keyRaw && keyRaw !== key) ? [key, keyRaw] : [key];
      for (const k of keys) {
        const ids = sh && sh.v ? sh.v[k] : null;
        if (Array.isArray(ids) && ids.length) {
          return { phrase: toks.slice(i, i + n).join(' '), section: (sh.m && sh.m[k]) || null, ids: ids.map(String) };
        }
      }
    }
  }
  return null;
}
// صفوف القسم بالـids بتاعته من البيانات المنشورة (نفس الملفات اللي المحرك بيقراها). ٦ صفوف بالكتير،
// والقراءة متخزّنة دقيقة واحدة لكل isolate.
let SEM_SITE = null;
let SEM_SITE_AT = 0;
async function semSite(env) {
  if (SEM_SITE && Date.now() - SEM_SITE_AT < 60000) return SEM_SITE;
  const origin = String((env && env.SITE_ORIGIN) || 'https://cashloop.pages.dev').replace(/\/$/, '');
  const man = await (await fetch(origin + '/data/manifest.json')).json();
  const names = new Map(((man && man.merchants) || []).map((m) => [String(m.id), String(m.name || '')]));
  SEM_SITE = { origin, names, buckets: Number((man && man.buckets) || 24) };
  SEM_SITE_AT = Date.now();
  return SEM_SITE;
}
async function semRows(env, ids, limit = 3) {
  try {
    const site = await semSite(env);
    const out = [];
    for (const id of (ids || []).slice(0, limit)) {
      const rows = await (await fetch(site.origin + '/data/p/' + (Number(id) % site.buckets) + '.json')).json();
      const r = rows && rows[String(id)];
      if (!r || !r.in_stock) continue;
      out.push({ id: Number(r.id), name_ar: r.name_ar, name: r.name_ar, name_en: r.name_en || '', price_cents: Number(r.price_cents),
        merchant_id: r.merchant_id, merchant_name: site.names.get(String(r.merchant_id)) || '', unit: r.unit || '', in_stock: 1, _sem: 1,
        // سطر لكل صف من صفوف القسم: الرف اللي بيرد على الجملة بيدّي سطر واحد للطلب، والقسم بيدّي ٣ كحد أقصى.
        ask: 900 + out.length, shelf: 1 });
    }
    return out;
  } catch (e) { return []; }
}

// القسم ده صيدلية؟ الأول من الرف نفسه (D1)، ولو الصفوف مش في القاعدة (بيئة اختبار أو كتالوج لسه
// بيتحمّل) من البيانات المنشورة. ولو مش عارفين: بنعامله صيدلية — يعني مفيش سطر ومفيش صفوف.
async function semSector(env, ids) {
  const list = (ids || []).slice(0, 20).map(Number).filter(Boolean);
  if (!list.length) return '';
  try {
    const ph = list.map(() => '?').join(',');
    const r = await env.DB.prepare(`SELECT DISTINCT m.sector AS sector FROM products p JOIN merchants m ON m.id = p.merchant_id WHERE p.id IN (${ph})`).bind(...list).all();
    const sectors = ((r && r.results) || []).map((x) => String(x.sector)).filter(Boolean);
    if (sectors.length) return sectors.every((x) => x === 'pharmacy') ? 'pharmacy' : sectors[0];
  } catch (e) { /* the published files answer next */ }
  try {
    const origin = String((env && env.SITE_ORIGIN) || 'https://cashloop.pages.dev').replace(/\/$/, '');
    const man = await (await fetch(origin + '/data/manifest.json')).json();
    const merchants = new Map(((man && man.merchants) || []).map((m) => [String(m.id), String(m.sector || '')]));
    const buckets = Number((man && man.buckets) || 24);
    const seen = new Set();
    for (const id of list.slice(0, 4)) {
      const b = Number(id) % buckets;
      const rows = await (await fetch(origin + '/data/p/' + b + '.json')).json();
      const row = rows && rows[String(id)];
      if (row && row.merchant_id != null) seen.add(merchants.get(String(row.merchant_id)) || '');
    }
    const got = [...seen].filter(Boolean);
    if (got.length) return got.every((x) => x === 'pharmacy') ? 'pharmacy' : got[0];
  } catch (e) { /* nothing known */ }
  return 'pharmacy';
}

// **الجدول الدلالي بياخد مكان السؤال، مش مكان البحث (كيرلس، ٢١ ديسمبر).**
// بيتنادى بعد ما البحث العادي يرجّع فاضي — يعني في نفس اللحظة اللي المساعد كان هيقول فيها «مش لاقي».
// العبارة اللي في الجدول («حاجة للسفر»، «حاجة للعيش») مش اسم صنف، وبوابات الكلام (البراند وعدد الكلمات
// المطابقة) هي اللي وقّعت المرشحين كلهم — فمفيش معنى نطبّقها على صفوف الجدول: كده المسار ميت من الأول،
// وده نفس عطل «قاعدة في مكان مابتنفّذش». اللي بيفضل شغّال هو البوابات الصارمة: رقم/وحدة اتقالوا لازم
// يكونوا في الاسم، والجرعة بـmatchItem، وصف من غير سعر حقيقي مابيتعرضش. الصيدلية مقفولة: عبارة عن
// حالة عمرها ما بترجع صف دوا. الصفوف بترجع بـ_approx زي أي اقتراح، فبتتسأل ومابتتضافش لسلة.
const SEM_UNIT_AFTER = /^(مجم|ملجم|مليلتر|مل|جم|كجم|كج|جرام|لتر|%|٪)$/;
// **الأقسام الدوائية (كيرلس، ٢١ ديسمبر): «الفيتامينات مش دوا».** السطر الدوائي ومنع الصفوف بيخصّ
// الأقسام دي بس. الاسم بيتقري من قسم الكتالوج نفسه، والقايمة دي هي الأقسام اللي فيها علاج لحالة.
const DRUG_SECTION_RE = /مسكن|كحة|برد|حساسي|معدة|حموضة|أعصاب|مضاد|أدوية|ضغط|سكري|قلب|شرايين|كوليسترول|أورام|عظام|مفاصل|جنسي|تنفس|مسالك|فطريات|كورتيزون|هرمون|مناعة|أمصال|كبد|كلى|مدرات|أنيميا|دم و|جلدية|غدة|نقط عين|نقط أذن|نساء|توليد|محاليل|فيروسات/;
const isDrugSection = (sec) => DRUG_SECTION_RE.test(String(sec || ''));
async function semRescue(env, seg, limit = 6, sector = '', onlyMerchant = null) {
  if (!seg || sector === 'pharmacy') return null;
  const sem = await semLookup(env, seg, { both: 1 }).catch(() => null);
  if (!sem || !sem.ids || !sem.ids.length) return null;
  // **العبارة لازم تكون هي الطلب، مش كلمة جواه (مقيس ٢١ ديسمبر).** الجدول فيه مفاتيح اسم صنف
  // عادية كمان («لبن»، «مناديل»، «ملح»)، ولما كلمة زي دي تفضل جوه طلب أطول مالقاش صف، الجدول
  // رجّع صفوف رف تاني: «لبن اطفال جهاز ناموس» طلّع قهوة. فالبوابة: العبارة **جملة** (٢ توكن
  // محتوى على الأقل) وموجودة في الطلب. «حاجة للصداع» بتعدّي، و«لبن» لوحدها لأ — دي الرف بيدور عليها.
  const phraseToks = String(sem.phrase || '').split(/\s+/).filter(Boolean);
  if (phraseToks.length < 2 || !norm(seg).includes(norm(sem.phrase))) return null;
  // القسم الدوائي بس هو اللي بيتقفل. «فيتامينات ومكملات» قسم صيدلية بس مش دوا، فصفوفه بتتعرض.
  if (isDrugSection(sem.section)) return null;
  if (!sem.section && (await semSector(env, sem.ids).catch(() => 'pharmacy')) === 'pharmacy') return null;
  const list = sem.ids.map(Number).filter(Boolean).slice(0, 12);
  if (!list.length) return null;
  // الأرقام والوحدات اللي اتقالت، بنفس قراءة البحث: رقم بوحدة وراه هو جرعة أو حجم، ولازم يكون في الاسم.
  const sw = splitWords(seg);
  const wantNums = sw.map((w, i) => ({ w, next: sw[i + 1] || '' }))
    .filter(({ w, next }) => /^\d+(?:[.,]\d+)?$/.test(w) && (SEM_UNIT_AFTER.test(next) || /[.,]/.test(w)))
    .map(({ w }) => Number(w.replace(',', '.')));
  const wantUnits = sw.map((w, i) => ({ w, next: sw[i + 1] || '' }))
    .filter(({ w, next }) => /^\d+(?:[.,]\d+)?$/.test(w) && SEM_UNIT_AFTER.test(next))
    .map(({ next }) => next);
  const got = await env.DB.prepare(
    `SELECT p.id, p.name_ar, p.name_en, p.price_cents, p.unit, p.image_url, p.emoji, p.in_stock,
            p.category, p.price_on_request, p.merchant_id,
            m.name AS merchant_name, m.sector AS merchant_sector
       FROM products p JOIN merchants m ON m.id = p.merchant_id
      WHERE p.in_stock = 1 AND COALESCE(p.hidden,0)=0
        AND p.id IN (${list.map(() => '?').join(',')})${onlyMerchant ? ' AND p.merchant_id = ?' : ''}`
  ).bind(...list, ...(onlyMerchant ? [onlyMerchant] : [])).all().catch(() => null);
  const ord = new Map(list.map((v, i) => [String(v), i]));
  const rows = ((got && got.results) || []).filter((r) => {
    // نفس فلتر الرف: صف من غير سعر حقيقي مش صف رف (٣٦٠ صف بسعر قرش واحد، رقم استيراد مش سعر).
    if (r.price_on_request || (r.price_cents || 0) < 100) return false;
    const hay = foldDigits(norm(`${r.name_ar || ''} ${r.name_en || ''}`));
    const hayToks = wantUnits.length ? splitWords(hay) : [];
    if (!wantNums.every((n) => numbersIn(hay).includes(n))) return false;
    if (!wantUnits.every((u) => hayToks.some((t) => t === u || t.endsWith(u)))) return false;
    // الجرعة هي الدوا: عبارة فيها رقم دوا لازم تعدّي matchItem، مش بس الرقم موجود في الاسم.
    if (wantNums.length) {
      try { if (!matchItem(seg, r.name_ar, { ignoreExtra: true, nameEn: r.name_en || null }).match) return false; } catch (e) { return false; }
    }
    return true;
  }).sort((a, b) => (ord.get(String(a.id)) ?? 99) - (ord.get(String(b.id)) ?? 99));
  if (!rows.length) return null;
  return rows.slice(0, limit).map((r) => ({ ...r, _sem: 1,
    _approx: { from: String(seg || '').slice(0, 60), to: String(r.name_ar || ''), unit: r.unit || '', by: 'sem' } }));
}

const DUAL_QTY_SET = new Set([
  'طبقين', 'علبتين', 'كيسين', 'لترين', 'كرتونتين', 'كارتونتين', 'زجاجتين', 'ازازتين',
  'قطعتين', 'حبتين', 'شريطين', 'باكتين', 'عبوتين', 'كوبايتين', 'رغيفين', 'برطمانين',
  'دستتين', 'كيلوين', 'كجمين',
]);

const SPOKEN_IGNORE_SET = new Set([
  'عايز', 'عاوز', 'عايزه', 'محتاج', 'محتاجه', 'هات', 'هاتي', 'هاتلي', 'هاتلى', 'جبلي', 'جيبلي',
  'اديني', 'ديني', 'ابعت', 'ابعتلي', 'اضف', 'ضيف', 'ضيفي', 'اطلب', 'ياريت', 'ممكن', 'سمحت', 'فضلك',
  'كيلو', 'كجم', 'جرام', 'جم', 'لتر', 'ليتر', 'مل', 'ملي', 'مجم', 'ملجم', 'مج', 'ونص', 'ونصف', 'وربع', 'وتلت',
  'نص', 'نصف', 'ربع', 'تلت', 'علبه', 'علب', 'كيس', 'اكياس', 'شريط', 'شرايط', 'زجاجه', 'ازازه', 'برطمان', 'كرتونه',
]);

async function searchProducts(env, q, limit = 6, opts = {}) {
  const rawSpokenQ = String(q || '');
  const ungluedQ = unglueQuery(rawSpokenQ);
  const useHybrid = !!(env && String(env.HYBRID_SEARCH || '0') === '1' && !opts.cheap && !opts.__fromHybrid);
  // **الصيغة قبل البحث (كيرلس ٣:٠٦م):** لو كلمة في الطلب ليها صيغة في الجدول، البحث بيتعمل
  // بالصيغة الأول. اللي يرجع منها صفوف بيتعرض كسؤال (`_fix`) ومابيتضافش لوحده.
  // يتطبّق قبل SEARCH_CORE كمان عشان «بنادوول»→«بنادول» ترجع بعلامة `_alias` وتتسأل بدل الإضافة الصامتة.
  const isKnownCatWord = (nw) => {
    const f = nw.replace(/ئ/g, 'ي').replace(/ؤ/g, 'و');
    if (CATSET.has(nw) || CATSET.has(f)) return true;
    if (nw.startsWith('ال') && nw.length > 3 && (CATSET.has(nw.slice(2)) || CATSET.has(f.slice(2)))) return true;
    return false;
  };
  const _hasUnknownWord = (() => {
    try {
      return words(ungluedQ).some((w) => {
        const nw = norm(w);
        return w.length > 1 && !/^\d+$/.test(nw) && !/[a-z]/i.test(nw)
          && !DUAL_QTY_SET.has(nw) && !SPOKEN_IGNORE_SET.has(nw) && !(nw in NUM_WORDS)
          && !isKnownCatWord(nw);
      });
    } catch (e) { return true; }
  })();
  let _aliasNote = null;
  if (!opts.__aliasPass && _hasUnknownWord) {
    const alt = await aliasRewrite(env, q).catch(() => null);
    if (alt && alt !== q) { _aliasNote = { from: String(q || '').slice(0, 60), to: alt }; q = alt; }
  }
  const withAlias = (rs) => {
    if (!_aliasNote || !rs || !rs.length) return rs;
    return Object.assign(rs.map((r) => ({ ...r, _fix: r._fix || _aliasNote, _alias: _aliasNote })), {});
  };
  // One engine. The storefront's own search answers the assistant when SEARCH_CORE is on: the same file the page
  // runs, generated from the same bundle, so a question cannot be answered two ways. If the engine cannot start -
  // the site is unreachable, the data is not JSON, the build is mid-deploy - the code below is unchanged and
  // answers exactly as it did before. Nothing here can take the assistant down.
  if (env && env.SEARCH_CORE === '1' && !opts.__fromCore && !opts.noCore) {
    try {
      const core = await getCore(env);
      if (core) {
        const singleAsk = asksOf(q).length <= 1;
        const want = singleAsk ? quantityOf(rawSpokenQ) : { count: null, grams: null };
        // Strip leading spoken order verbs & count/weight prefixes before search-core so words like
        // «كيلو ونص» or «خمسه علب» neither scan thousands of unit rows (CPU 1102) nor hijack «ميه» as 100.
        let coreQ = String(q || '').trim();
        if (singleAsk) {
          let cleaned = coreQ
            .replace(/^(?:(?:لو\s+سمحت|من\s+فضلك|بص\s+يا\s+\S+|يا\s+\S+|ممكن|ياريت)\s+)+/u, '')
            .replace(/^(?:عايز|عاوز|عايزة|محتاج|محتاجة|هاتلي|هاتلى|جبلي|جيبلي|اديني|ديني|عاوزلي|ابعتلي|هات|هاتي|أضف|اضف|ضيف|ضيفي|اطلب|ابعت)\s+/u, '')
            .replace(/^(?:(?:اتنين|اثنين|تنين|تلاته|تلاتة|ثلاثه|تلات|اربعه|اربعة|أربعة|خمسه|خمسة|سته|ستة|سبعه|سبعة|تمانيه|تمانية|تسعه|تسعة|عشره|عشرة|\d+(?:[.,]\d+)?|[٠-٩]+)\s+)?(?:كيلو\s*و\s*(?:نص|نصف|ربع|تلت)|(?:نص|نصف|ربع|تلت)\s*كيلو|علبتين|كيسين|شريطين|زجاجتين|ازازتين|كيلوين|طبقين|برطمانين|كرتونتين|علبة|علبه|علب|كيس|اكياس|أكياس|شريط|شرايط|زجاجة|زجاجه|ازازة|ازازه|برطمان|كرتونة|كرتونه|كيلو|كجم)\s+/u, '')
            .replace(/^(?:واحد|واحدة|واحده|اتنين|اثنين|تنين|تلاته|تلاتة|ثلاثه|تلات|اربعه|اربعة|أربعة|خمسه|خمسة|سته|ستة|سبعه|سبعة|تمانيه|تمانية|تسعه|تسعة|عشره|عشرة|\d+|[٠-٩]+)\s+(?=[\u0621-\u064A]{2})/u, '')
            .trim();
          if (/^ميه$/u.test(norm(cleaned))) cleaned = 'مياه';
          if (cleaned && cleaned.length >= 2) coreQ = cleaned;
        }
        let res = await core.search(coreQ);
        const ugCore = unglueQuery(coreQ);
        if (ugCore && ugCore !== coreQ && (!(res && res.products && res.products.length) || res.products.length < limit)) {
          const res2 = await core.search(ugCore);
          if (res2 && res2.products && res2.products.length) {
            if (!(res && res.products && res.products.length)) {
              coreQ = ugCore;
              res = res2;
            } else {
              const seenIds = new Set(res.products.map((p) => String(p.id)));
              res = { ...res, products: [...res.products, ...res2.products.filter((p) => !seenIds.has(String(p.id)))] };
            }
          }
        }
        if ((!(res && res.products && res.products.length)) && coreQ !== String(q || '').trim()) {
          res = await core.search(q);
        }
        const dym = (res && res.did_you_mean && res.did_you_mean.brand) ? res.did_you_mean : null;
        // كلمة دواء مش في القاموس ومالهاش تصحيح معتمد في did_you_mean («بنادوول»→«بنادول» بطيّ الحروف المكررة):
        // تفضل في نتايج البحث بنفس الترتيب، بس تاخد `_approx` عشان السلة تسأل «تقصده؟» بدل الإضافة الصامتة.
        const unkWords = (singleAsk && !dym && !_aliasNote)
          ? words(unglueQuery(coreQ)).map(norm).filter((w) => w.length > 2 && !/^\d+$/.test(w) && !/[a-z]/i.test(w)
            && !DUAL_QTY_SET.has(w) && !SPOKEN_IGNORE_SET.has(w) && !(w in NUM_WORDS)
            && !isKnownCatWord(w))
          : [];
        let rows = ((res && res.products) || []).map((r) => {
          const isSpellingGuess = typeof r.loosened === 'string' && r.loosened.startsWith('spelling:');
          const isPharm = Number(r.merchant_id) === 3 || r.merchant_sector === 'pharmacy';
          const rHay = unkWords.length && isPharm ? norm(`${r.name_ar || ''} ${r.name_en || ''}`) : '';
          const missedUnk = unkWords.length && isPharm ? unkWords.find((uw) => !rHay.includes(uw)) : null;
          return {
            ...r,
            ...(singleAsk ? { ask: 0, want_qty: want.count || 1, want_grams: want.grams || null } : {}),
            ...((isSpellingGuess || missedUnk) && !r._approx
              ? { _approx: { from: String(missedUnk || coreQ || q || '').slice(0, 60), to: String(r.name_ar || ''), unit: r.unit || '' } }
              : {}),
          };
        });
        // The spelling list answers a word the shelf does not carry: «كليرار» is «كلير اير». Those rows are the
        // answer to the word he already said, so they go first: the assistant shows the card and names the brand,
        // and never asks him what he meant. The page keeps its «هل تقصد؟» chip - that is the written path.
        if (dym) {
          const ids = new Set((((res.variant_brand || {}).ids) || []).map(String));
          const named = rows.filter((r) => ids.has(String(r.id)));
          if (named.length) rows = [...named, ...rows.filter((r) => !ids.has(String(r.id)))];
        }
        if (opts && opts.brandOut) opts.brandOut.brand = dym;
        // جدول النية بيرجع مع نفس المحرك: العبارة اللي مش اسم صنف («حاجة للصداع») والقسم اللي بيرد عليها.
        // المساعد بيوصّلها زي ما هي، وبيسيب الصفوف للمتجر: مفيش دوا بيتوصّف لحالة.
        if (opts && opts.semOut) { opts.semOut.ids = (res && res.semantic_ids) || null; opts.semOut.section = (res && res.semantic && res.semantic.category) || null; }
        if (useHybrid && (!rows.length || rows.every((r) => r._approx) || (_hasUnknownWord && rows.length < limit) || env.HYBRID_MODE === 'always')) {
          rows = await hybridAugment(env, unglueQuery(coreQ || q), rows, Math.max(limit, 20), { want: singleAsk ? want : null }).catch(() => rows);
        }
        if (rows.length) return withAlias(rerankGroceryStaples(coreQ || q, rows).slice(0, limit));
      }
    } catch (e) { /* the engine is a shortcut, never a dependency */ }
  }
  q = ungluedQ;
  try {
    let rows = await searchProductsInner(env, q, limit, opts);
    // The retry that re-worded the question is gone. What is left is one fallback on the name key, where the units and
    // pack counters are already out (migration 0029): «قطرة هاي فريش 10 مل» is answered there when the passes above
    // came back empty, and nothing that already found a row is touched.
    // A strength ask never takes this fallback: the key drops the unit, and «فيزرت 100 مجم» minus its dose word found
    // the 50 mg row - a substitute for a dose he named. A dose is the drug, not a pack.
    const asksStrength = /[0-9\u0660-\u0669]\s*(?:مجم|ملجم|مليجرام|ملىجرام)/u.test(String(q || ''));
    if (!(rows && rows.length) && !opts.__keyRetry && !asksStrength && keySaysSize(q)) {
      const k = await nameKeyIds(env, q, 300);
      if (k) {
        const again = await searchProductsInner(env, q, limit, { ...opts, __keyIds: k, __keyRetry: 1 });
        if (again && again.length) return withAlias(again);
      }
      // The key is a whole-word index, so it cannot answer a name the transcriber spelled differently: «يوتراجايا نقط
      // فم 10 مل» is on the shelf as «نيوتراجايا نقط فم 10 مل». The words he said, without the pack, go through the
      // loose pass last, which is the one that tolerates the spelling.
      const bare = keyOf(q);
      if (bare && bare !== norm(String(q || '')).trim()) {
        const again = await searchProductsInner(env, bare, limit, { ...opts, __keyRetry: 1 });
        if (again && again.length) return withAlias(again);
      }
    }
    // The last thing tried before «مفيش»: a name the transcriber spelled a letter or two wrong. «كلافتوسين فيال» is
    // «كلافيوسين 600مجم فيال وريدي» on the shelf, and every pass above - exact, name key, loose letters, consonant
    // index - came back empty, because none of them counts letters. The trigram table holds the candidates and the
    // distance picks the row. It only runs when everything else found nothing, and only for a long word: a short one
    // is too close to too many names for a distance to mean anything.
    if (!(rows && rows.length) && !opts.__spellRetry && !opts.cheap) {
      try {
        const cand = splitWords(looseNorm(q)).filter((w) => w.length >= 6 && !isNumberWord(w)).slice(0, 2);
        if (cand.length) {
          const ids = new Set();
          for (const w of cand) {
            const m = w.slice(0, 3);
            const r = await env.DB.prepare('SELECT rowid FROM products_tri WHERE products_tri MATCH ? LIMIT 400').bind(m).all().catch((e) => { noteSwallow('s5', e); return null; });
            for (const x of (r && r.results) || []) ids.add(Number(x.rowid));
          }
          if (ids.size) {
            const list = [...ids].slice(0, 400);
            const ph = list.map(() => '?').join(',');
            const got = await env.DB.prepare(`SELECT id, name_ar FROM products WHERE id IN (${ph})`).bind(...list).all();
            const dist = (a, b) => {
              if (a === b) return 0;
              if (Math.abs(a.length - b.length) > 2) return 99;
              let prev = []; for (let j = 0; j <= b.length; j++) prev[j] = j;
              for (let i = 1; i <= a.length; i++) {
                const cur = [i];
                for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
                prev = cur;
              }
              return prev[b.length];
            };
            let best = null, bestD = 99;
            for (const row of (got && got.results) || []) {
              for (const w of splitWords(looseNorm(String(row.name_ar || '')))) {
                if (w.length < 5) continue;
                const d = dist(cand[0], w);
                if (d < bestD) { bestD = d; best = row.id; }
              }
            }
            const allow = cand[0].length >= 8 ? 3 : (cand[0].length >= 6 ? 2 : 1);
            if (best && bestD <= allow) {
              const again = await searchProductsInner(env, q, limit, { ...opts, __spellRetry: 1, __keyIds: [Number(best)] });
              if (again && again.length) return withAlias(again);
              const one = await env.DB.prepare(
                `SELECT p.id, p.merchant_id, p.name_ar, p.name_en, p.price_cents, p.unit, p.image_url, p.emoji,
                        p.in_stock, p.rx, p.price_on_request, p.category, p.cashback_kind, p.cashback_value,
                        m.name AS merchant_name, m.sector AS merchant_sector, m.cashback_bp, m.show_cashback,
                        m.emoji AS merchant_emoji
                   FROM products p JOIN merchants m ON m.id = p.merchant_id WHERE p.id = ?`).bind(Number(best)).all();
              const l2 = (one && one.results) || [];
              if (l2.length) return withAlias(l2.map((r) => ({ ...r, _approx: { from: String(q || '').slice(0, 60), to: String(r.name_ar || ''), unit: r.unit || '' } })));
            }
          }
        }
      } catch (e) { /* the speller never breaks an answer */ }
    }
    // Everything above found nothing. The rarest word of the sentence is still worth one lookup: see
    // lastResortByName. It never runs on a search that answered, so no row found today is touched.
    if (!(rows && rows.length) && !opts.__lastResort) {
      try {
        const near = await lastResortByName(env, q, limit);
        if (near && near.length) rows = near;
      } catch (e) { /* the last resort never breaks an answer */ }
    }
    if (useHybrid && (!(rows && rows.length) || _hasUnknownWord || rows.every((r) => r._approx) || env.HYBRID_MODE === 'always')) {
      rows = await hybridAugment(env, q, rows || [], Math.max(limit, 12)).catch(() => rows);
      if (rows && rows.length > limit) rows = rows.slice(0, limit);
    }
    // One exit point, so no search path escapes the band: the exact pass, the loose letters and the consonant index
    // all come back through here. A sentence that asks for several things is left alone - one name's margin cannot
    // judge another's row.
    if (rows && rows.length && String((env && env.ASK_FLOOR) || '') === '1' && asksOf(q).length <= 1) {
      return withAlias(applyAskFloor(q, rerankGroceryStaples(q, rows)));
    }
    // **آخر باب قبل «مش لاقي» (كيرلس، ٢١ ديسمبر).** الجدول الدلالي بيتنادى هنا كمان، مش في
    // `searchSegment` بس: فيه طلبات بترجع صفر قبل ما `searchSegment` يتنادى أصلاً (مفيش ids من
    // الفهرس: «عايز حاجة للعيش» مالقاش ولا id، فالمسار رجع من فوق). القياس: «حاجة للشاي» ولّع،
    // و«حاجة للعيش» مالقاش الباب. الباب هنا بيغطي الاتنين، وبيفضل صفر تكلفة على أي رد فيه صفوف.
    // نفس القاعدة هنا: صفوف كلها تخمين مش إجابة، فالجدول بياخد مكانها.
    const guessedOnly = !(rows && rows.length) || rows.every((r) => r._approx);
    if (guessedOnly && !opts.__fromCore) {
      const sem = await semRescue(env, q, limit, sectorFor(q), null).catch(() => null);
      if (sem && sem.length) return withAlias(sem);
    }
    return withAlias(rerankGroceryStaples(q, rows));
  } catch (err) {
    throw err;
  }
}
async function searchProductsInner(env, q, limit = 6, opts = {}) {
  // «10مل» is a number and a unit written together, and every pass below reads words: the split happens once, here,
  // so the row matcher sees «10 مل» the same way the key does.
  q = String(q || '').replace(/([0-9\u0660-\u0669])(ملجم|مليجرام|مجم|مليلتر|كيلو|كجم|جرام|مل|جم|لتر|اقراص|كبسولات|كبسوله|امبولات|امبول|اكياس|عبوه|علبه|زجاجه|شرايط|شريط|قرص|كيس|ml|mg|gm|kg|tab|tabs|cap|caps)/giu, '$1 $2');
  // An ask is a thing the customer wants, so the sentence is split where they pause and where they say
  // "and": "لبن وبيض وجبنة رومي" is three asks, and only then can each one be answered, or honestly
  // reported as not there.
  const segs = asksOf(q);
  const parts = segs.length ? segs : [String(q || '')];
  const cap = Math.max(limit, parts.length * 2);
  const out = [];
  let ambiguous = null;
  const seen = new Set();
  // The candidate ids come from the static search index the storefront ships, when it is switched on and
  // reachable. It is the same pre-filter the FTS lookup below is: a lookup, never a decision. With the flag
  // off, or the index missing, the D1 path answers exactly as it does today.
  // The static index stores whole words, and a decimal dose is not one of them: «7.5» is indexed as «7» and «5»,
  // so asking the index about it narrows the search to rows that cannot carry it. An ask with a decimal goes
  // straight to the rows instead, where the number is compared as a number.
  // A strength is written glued in most names («5مجم»), and the index stores it as one word: asking it about
  // «مجم» on its own can only offer the rows that begin with those letters («مجموعة»), never the 5 mg tablets.
  // One candidate list per ask: a sentence's words must not narrow another sentence's shelf, and one list for
  // «لبن وبيض وجبنة» ranked all three asks together and cut it at the first 300 ids. Each asked word is looked
  // up as the stem the SQL searches (article cut) AND as it was said.
  const siteIdsFor = async (part) => {
    if (env.AI_SEARCH_INDEX !== '1' || /\d+[.,]\d+/.test(part)) return null;
    const glueToks = [];
    const ws = splitWords(part);
    for (let i = 0; i + 1 < ws.length; i++) {
      if (/^\d+(?:[.,]\d+)?$/.test(ws[i]) && /^(مجم|ملجم|مليلتر|مل|جم|كجم|كج|جرام|لتر|%|٪)$/.test(ws[i + 1])) glueToks.push(ws[i] + ws[i + 1]);
    }
    // The glued form is asked first and kept first: «مجم» on its own is a prefix of «مجموعة», and a cap filled
    // with household sets would hide every 5 mg tablet the index holds.
    const stems = words(part).map(bare), said = words(part, true).map(bare);
    // One lookup, not two: the glued form goes first in the same ask, so its rows still come back first and the
    // second round trip - a statement on every search - is gone.
    const toks = [...glueToks, ...stems.map((t, i) => (said[i] && said[i] !== t ? [t, said[i]] : t))];
    const merged = [...new Set((await siteIndexIds(env, toks, 300)) || [])];
    return merged.length ? merged : null;
  };
  const cheap = !!opts.cheap;
  const partResults = await Promise.all(parts.map(async (part) => {
    // A question that names a unit asks the name key first, where the unit is already out, so the row he named is
    // found by the words he used and not by the pack size the shelf writes it with. It is a first pass, not a gate:
    // when it finds nothing the search falls through to the same index and the same full read as before.
    const keyIds = opts.__keyIds || null;
    const siteIds = keyIds ? null : await siteIdsFor(part);
    // The candidate ids belong to the ask they came from: one sentence's words must not narrow another
    // sentence's shelf. «وحاجة ساقعة للعيال» is answered by the drinks shelf, and the milk and the eggs it
    // was said with are in no drink's name.
    const found = keyIds ? { ids: keyIds, exact: false } : siteIds ? { ids: siteIds, exact: false } : await ftsIds(env, part);
    const ids = found.ids;
    const want = quantityOf(part);
    let res = await searchSegment(env, part, limit, null, sectorFor(part), null, want, false, false, ids, found.exact, cheap);
    // The index is a shortcut, never a gate: if it narrowed the search to nothing, the full scan answers.
    // That is only true of an index that can miss a word - the trigram one answers the same question the
    // LIKE does, so an empty result from it is the answer, not a reason to read the catalogue again.
    // The two whole-catalogue fallbacks below are the same call; it runs once per ask, not once per reason.
    let fullRes = null;
    // A whole-catalogue read costs a second and a half on a miss. The voice route asks for a cheap search instead and
    // answers a miss from the consonant index, which is a lookup; the assistant's own path keeps the full read.
    const fullRead = async () => (cheap ? [] : (fullRes = fullRes || await searchSegment(env, part, limit, null, sectorFor(part), null, want, false, false, null, false, cheap)));
    if (!res.length && ids && !found.exact) res = await fullRead();
    // A strength said without its unit is decided by the rows, and the index can narrow the search to another
    // strength before the rows are seen: "ارموويك 50" came back as the 150 mg row that way. When no row in
    // hand carries the number he said, the part is searched again without the index, so the strength he named
    // is looked for instead of a different one being accepted in its place.
    const bareWant = bareStrengthIn(part);
    if (ids && !found.exact && bareWant && !res.some((r) => strengthIsTheName(r, bareWant.value))) {
      const full = await fullRead();
      if (full.length) res = full;
    }
    return { res, want };
  }));
  for (let i = 0; i < partResults.length; i++) {
    const { res, want } = partResults[i];
    if (res.ambiguous) { ambiguous = ambiguous || res.ambiguous; }
    for (const r of res) {
      if (seen.has(r.id)) continue;
      seen.add(r.id);
      out.push({ ...r, ask: i, want_qty: want.count || 1, want_grams: want.grams || null });
    }
  }
  // The cut is shared out per ask. A plain slice(0, cap) kept the first ask's rows and dropped every later ask:
  // «لبن وبيض وجبنة» came back as six kinds of milk. Each ask keeps its best rows first, and what is left of
  // the cap is filled in the order the rows were found.
  const askCount = new Set(out.map((r) => r.ask)).size || 1;
  const quota = Math.max(2, Math.floor(cap / askCount));
  const perAsk = new Map();
  const firstRows = [], restRows = [];
  for (const r of out) {
    const n = perAsk.get(r.ask) || 0;
    if (n < quota) { firstRows.push(r); perAsk.set(r.ask, n + 1); } else restRows.push(r);
  }
  const capped = [...firstRows, ...restRows].slice(0, Math.max(cap, firstRows.length)).sort((a, b) => a.ask - b.ask);
  // The strength he named is the medicine's identity, and it is enforced once more here, over every row that
  // any search path contributed. Inside one path was not enough: the index handed back the 150 mg row for
  // "ارموويك 50" and the filter never saw the 50 mg row to keep it. A row that states another strength is
  // removed, never substituted.
  const want = strengthAsk(q, capped);
  let kept = want ? capped.filter((r) => strengthOk(want, r) && extraStrengthsOk(q, r)) : capped;
  // A name that is on the shelf more than once is several products: the shirt is listed once per colour, and the
  // Arabic name can be identical while the price and the English colour differ. The candidate list is capped (500
  // ids), so the twins can be outside it and never reach the rows at all - which is why a rule applied after the
  // search could not see them. One indexed read by the name itself brings them all in, and only when the customer
  // said a name that exists: no name match, no extra query.
  if (kept.length && String((env && env.ASK_FLOOR) || '') === '1' && asksOf(q).length <= 1) {
    const saidName = norm(String(q || ''));
    // The column is compared with its own text, not with the folded key: the fold is for matching, the read is by value.
    const twins = new Map();
    for (const r of kept) {
      const k = norm(String(r.name_ar || ''));
      if (k) twins.set(k, String(r.name_ar || ''));
    }
    const named = [...twins.entries()].filter(([k]) => k === saidName || saidName.includes(k) || k.includes(saidName)).map(([, raw]) => raw);
    if (named.length) {
      try {
        const place = named.map(() => '?').join(',');
        const more = await env.DB.prepare(
          `SELECT p.id, p.name_ar, p.name_en, p.price_cents, p.unit, p.image_url, p.emoji, p.in_stock,
                  p.category, p.price_on_request, p.merchant_id, p.cashback_kind, p.cashback_value,
                  m.name AS merchant_name, m.sector AS merchant_sector, m.cashback_bp, m.show_cashback
             FROM products p JOIN merchants m ON m.id = p.merchant_id
            WHERE p.in_stock = 1 AND COALESCE(p.hidden,0) = 0 AND p.name_ar IN (${place})
            LIMIT 24`).bind(...named).all();
        const have = new Set(kept.map((r) => Number(r.id)));
        for (const r of (more.results || [])) if (!have.has(Number(r.id))) { kept.push(r); have.add(Number(r.id)); }
      } catch (e) { /* a database that cannot answer leaves the answer as it was */ }
    }
  }
  // The sizes a dish is sold in, read here so every caller gets them - the assistant's own reply and the live
  // page's card. One query for the rows in hand, and a size he named settles the price on the row itself; a dish
  // with several sizes and no size named keeps its own price and carries the list for the card to offer.
  if (kept.length) {
    const vmap = await variantsFor(env, kept.map((r) => r.id));
    const sizeWant = sizeAskedIn(q);
    for (const r of kept) {
      const vs = (vmap.get(Number(r.id)) || []).filter((v) => Number(v.price_cents) > 0);
      if (!vs.length) continue;
      r._variants = vs;
      if (sizeWant) {
        const v = vs.find((x) => sameSize(x.size, sizeWant.size));
        if (v) { r.price_cents = Number(v.price_cents); r.variant_id = v.id; r.size = v.size; }
      }
    }
  }
  if (ambiguous) kept.ambiguous = ambiguous;
  // Nothing exact: look again with the loose letters. The strength guard runs over these rows too, so a
  // near-miss spelling can never hand back a different strength of the same drug - and every strength the ask
  // named is enforced here as well, not only in the exact pass.
  if (!kept.length && !opts.cheap) {
    // The loose pass is a LIKE over the folded name of every row, which is a second and a half on a long ask. The
    // voice route skips it: a miss there is answered from the consonant index, which is a lookup.
    const loose = await looseSearch(env, q, limit);
    const keptLoose = want ? loose.filter((r) => strengthOk(want, r) && extraStrengthsOk(q, r)) : loose;
    if (keptLoose.length) {
      if (ambiguous) keptLoose.ambiguous = ambiguous;
      return keptLoose;
    }
  }
  // Nothing on the shelf matches a word he said. The consonants are looked up before the model is told it is not
  // there: what comes back is marked _approx, so the tool view hands the model a question with the whole name and
  // the size, and the cart tools refuse the row.
  if (!kept.length && SUGGEST) {
    try {
      const heard = await SUGGEST(env, q, Math.min(6, limit));
      if (heard && heard.length) {
        return heard.map((r) => ({ ...r, _approx: { from: String(q || '').slice(0, 60), to: String(r.name_ar || ''), unit: r.unit || '' } }));
      }
    } catch (e) { /* no index in this database: the miss stands */ }
  }
  return kept;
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
  // A row whose price is on request has no price to charge, and a zero in the price column is not a price of
  // zero: the flag decides, never the number. It is said to the customer, not put on an invoice.
  const onRequest = lines.filter((h) => h.price_on_request);
  const priced = lines.filter((h) => !h.price_on_request);
  // A weighed product is sold by the kilo, so half a kilo is a quantity of 0.5, not a pack. Anything
  // else is counted: "٢ سكر ستيفيا" is two lines, and the total is the price times two.
  const items = priced.map((h) => {
    const weighed = /كجم|كيلو/.test(norm(String(h.unit || '')));
    // A row sold "by the kilo" that also carries its own size in the name (\"أرز 5 كجم\") is a pack: five
    // kilos asked for is one such pack, not five of them.
    // The size can also sit in the unit column: this catalogue prices cheese per "ربع كيلو".
    const own = gramsInName(`${h.name_ar || ''} ${h.name_en || ''}`) ?? gramsInName(String(h.unit || ''));
    let qty;
    if (h.want_grams && weighed && own == null) qty = h.want_grams / 1000;
    else if (h.want_grams && own != null) {
      // Half a kilo of something priced per quarter-kilo is two of them, and a quarter kilo of a 1 kg pack is
      // 0.25 of it at that row's price (his decision, 13 Dec): the weight he asked for is the quantity, as long
      // as it lands on a number the cart can hold. Anything else is a size to match, not a number to buy.
      const ratio = Math.round((h.want_grams / own) * 1000) / 1000;
      qty = ratio >= 0.05 && ratio <= 4 ? ratio : 1;
    } else qty = h.want_qty || 1;
    // The number a customer said is a count, unless it is written on the product itself: "32" of a 32 mg
    // medicine is its strength, not thirty-two boxes, and that is the shape of the 3,840 جنيه invoice a
    // lost syllable made. Read from the row's own name, so an ordinary twenty bottles still counts.
    if (qty > 1) {
      const own = norm(`${h.name_ar || ''} ${h.name_en || ''}`);
      const asWritten = new RegExp(`(^|[^\\p{Nd}])${String(qty).replace('.', '\\.')}([^\\p{Nd}]|$)`, 'u');
      // A count above a dozen that turns one line past 5,000 جنيه is not an order anyone spoke: twenty
      // packs of water is a real order and counts, a hundred of anything expensive does not.
      if (asWritten.test(own) || (qty > 12 && lineCents(h.price_cents, qty) > 500000)) qty = 1;
    }
    return {
      product_id: h.id, name: h.name_ar, name_en: h.name_en, qty, unit: h.unit, ask: h.ask,
      variant_id: h.variant_id || null, size: h.size || null,
      price: h.price_cents, line_total: lineCents(h.price_cents, qty), image_url: h.image_url, emoji: h.emoji,
      price_on_request: h.price_on_request ? 1 : 0, fixed_from: h._fix ? h._fix.from : null,
      cashback_kind: h.cashback_kind || null, cashback_value: h.cashback_value == null ? null : Number(h.cashback_value),
      cat_cashback_kind: h.cat_cashback_kind || null, cat_cashback_value: h.cat_cashback_value == null ? null : Number(h.cat_cashback_value),
    };
  });
  const total = items.reduce((a, i) => a + i.line_total, 0);
  const first = lines[0];
  return {
    merchant_id: best.mid, merchant_name: first.merchant_name, merchant_emoji: first.merchant_emoji,
    cashback_bp: first.cashback_bp || 0, show_cashback: first.show_cashback == null ? 1 : first.show_cashback,
    items, total, _hits: lines,
    on_request: onRequest.map((h) => h.name_ar),
  };
}

// The number the assistant says out loud is the number the order credits: the product's own setting when it
// has one, the shop's rate otherwise, on the goods only. It used to use one global rate here, so the promise
// and the order could differ by the whole rate.
function cashbackOf(basket) {
  if (!basket || !basket.show_cashback) return 0;
  let plain = 0, own = 0;
  for (const i of (basket.items || [])) {
    if (i.cashback_kind || i.cat_cashback_kind) own += lineCashbackCents({ ...i, line_total_cents: i.line_total }, basket.cashback_bp);
    else plain += Number(i.line_total) || 0;
  }
  return Math.floor((plain * (basket.cashback_bp || 0)) / 10000) + own;
}

const SECTOR_AR = { restaurant: 'مطاعم', pharmacy: 'صيدليات', clothes: 'محلات هدوم', hyper: 'سوبر ماركت' };
// What the shop does have, for the times the thing asked for is not on the shelf. "جرّب كلمة تانية" tells a
// customer nothing; the name of a restaurant that does exist tells them where to eat tonight.
async function alternativesFor(env, query) {
  const sector = sectorFor(query);
  if (sector) {
    const rows = await env.DB.prepare(
      `SELECT m.name FROM merchants m
        WHERE m.sector = ?
          AND EXISTS (SELECT 1 FROM products p WHERE p.merchant_id = m.id AND p.in_stock = 1 AND COALESCE(p.hidden,0)=0)
        ORDER BY m.name LIMIT 4`
    ).bind(sector).all();
    const merchants = (rows.results || []).map((r) => r.name);
    if (merchants.length) return { sector, merchants };
  }
  // No shelf named: a word from the ask that the catalogue does answer is still something to offer.
  const seen = new Set();
  for (const t of itemWords(query).slice(0, 3)) {
    const found = await searchSegment(env, t, 2, null, null, null, null, true);
    const items = found
      .filter((r) => !r.price_on_request && (r.price_cents || 0) >= 100 && !seen.has(r.id))
      .map((r) => ({ id: r.id, name: r.name_ar, price: r.price_cents, merchant: r.merchant_name }));
    items.forEach((i) => seen.add(i.id));
    if (items.length) return { items: items.slice(0, 2) };
  }
  return null;
}

// A product the shelf carries but cannot quote: its price is "on request" (the pharmacist confirms it). The search
// never returns such a row - the assistant must not say a price it does not have - so a customer who named one was
// told «مفيش على الرف», which is false. This finds those rows so an answer can say «موجود وسعره عند الطلب».
// It reads only through the static index's candidate ids and never walks the catalogue: with no candidates it
// answers nothing rather than spend a whole-catalogue read.
async function priceOnRequestMatches(env, q, limit = 3) {
  const toks = words(q).filter((t) => !isNumberWord(t)).slice(0, 6);
  if (!toks.length) return [];
  const stems = toks.map(bare), said = words(q, true).filter((t) => !isNumberWord(t)).slice(0, 6).map(bare);
  // The static index narrows the read when it is switched on. Without it the query is still bounded: only the
  // rows priced on request are looked at, and only when a search has already found nothing.
  const ids = env.AI_SEARCH_INDEX === '1'
    ? await siteIndexIds(env, stems.map((t, i) => (said[i] && said[i] !== t ? [t, said[i]] : t)))
    : null;
  if (ids && !ids.length) return [];
  // The column is read the way the words were folded (hamza, ة and ى), or a name that says «معبأة» never matches
  // the «معباه» the customer's sentence folds to.
  const normSql = (col) => `REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(${col},'أ','ا'),'إ','ا'),'آ','ا'),'ٱ','ا'),'ى','ي'),'ة','ه')`;
  const groups = toks.map((t) => '(' + variants(t).map(() => `(${normSql('p.name_ar')} LIKE ? OR ${normSql('p.name_en')} LIKE ?)`).join(' OR ') + ')');
  const args = toks.flatMap((t) => variants(t).flatMap((v) => [`%${v}%`, `%${v}%`]));
  try {
    const r = await env.DB.prepare(
      `SELECT p.id, p.name_ar, p.name_en, p.merchant_id, m.name AS merchant_name, m.sector AS merchant_sector
         FROM products p JOIN merchants m ON m.id = p.merchant_id
        WHERE p.price_on_request = 1 AND p.in_stock = 1 AND COALESCE(p.hidden,0)=0
          AND ${groups.join(' AND ')}${ids ? ' AND p.id IN (SELECT value FROM json_each(?))' : ''} LIMIT 20`
    ).bind(...args, ...(ids ? [JSON.stringify(ids)] : [])).all();
    const want = strengthAsk(q, r.results || []);
    return (r.results || []).filter((x) => strengthOk(want, x)).slice(0, limit);
  } catch (e) {
    return [];
  }
}

// One question at a time. A customer on a phone cannot answer two things at once, so a turn that ends up
// carrying two questions keeps the first and states the rest as fact. This is a net under every path, not a
// replacement for writing one question where the answer is built.
function oneQuestion(text) {
  const t = String(text || '');
  const marks = [...t.matchAll(/؟/g)];
  if (marks.length <= 1) return t;
  const first = t.slice(0, marks[0].index + 1);
  let rest = t.slice(marks[marks.length - 1].index + 1);
  // The sentences between the two questions are dropped with their question marks, and what follows the last
  // one is kept only if it says something rather than asking again.
  rest = rest.replace(/^[\s.،]+/, '');
  return `${first}${rest ? ' ' + rest : ''}`.trim();
}

function answerFor(basket, hits, q, missing, alt, pay) {
  // A result and «وملقتش» in one answer is the worst sentence the app can say: the customer reads that we did not
  // find the thing while the thing is on the screen. A miss is only worth saying when nothing was found, or when
  // the item was found at another store and cannot join this basket.
  const lost = (missing || []).filter((m) => m && m.ask && (!hits.length || m.found_at));
  const lostText = lost.length
    ? ' ' + lost.map((m) => (m.found_at
        ? `${m.ask} موجود عند ${m.found_at} بس الطلب من محل واحد، فمش في السلة`
        : `وملقتش ${m.ask}`)).join('، ') + '.'
    : '';
  if (!hits.length) {
    // Quote the thing he asked for, not the sentence he said it in and not the verb he said it with.
    const what = itemWords(q).slice(0, 3).join(' ') || String(q).slice(0, 40);
    const tail = alt && alt.merchants && alt.merchants.length
      ? ` بس فيه ${SECTOR_AR[alt.sector] || 'محلات'}: ${alt.merchants.slice(0, 3).join('، ')}.`
      : alt && alt.items && alt.items.length
        ? ` بس فيه ${alt.items.map((i) => `${i.name} بـ${money(i.price)} جنيه عند ${i.merchant}`).join('، ')}.`
        : ' ابعتلي اسم المنتج زي ما هو مكتوب وأنا أدور عليه.';
    return `مفيش ${what} على الرف دلوقتي.${tail}`;
  }
  const cb = cashbackOf(basket);
  // **صفر مش سعر (جيمناي ٢٢ ديسمبر):** ٣٤٥ صنف في صيدلية الشفاء سعرهم «عند الطلب» (الفلاج، مش الرقم).
  // كان الرد يقول «بـ0 جنيه» — عرض غلط لصنف حسابه صح. الرقم مش سعر، والفلاج هو اللي بيقرر.
  const priceTxt = (i) => (Number(i.price) > 0 && !i.price_on_request)
    ? `بـ${money(i.price)} جنيه` : 'السعر عند الطلب';
  const lines = basket.items.slice(0, 3).map((i) => `${i.name} ${priceTxt(i)}`).join('، ');
  // **اسم التاجر من صف الصنف نفسه (جيمناي ٢٢ ديسمبر):** الصنف ٣٠٧ تاجره صيدلية الشفاء والرد كان
  // بيقول «هايبر بني مزار» — الاسم كان بيتقرا من السلة مش من الصفوف. الصف هو المصدر.
  const merchantsOf = [...new Set(basket.items.map((i) => String(i.merchant || '').trim()).filter(Boolean))];
  const mName = merchantsOf.length === 1 ? merchantsOf[0]
    : (merchantsOf.length > 1 ? `${merchantsOf[0]} و${merchantsOf[1]}` : (basket.merchant_name || ''));
  // «السعر عند الطلب عند صيدلية الشفاء» بتتقري غلط — «من» لما كل الأسعار عند الطلب.
  const allOnRequest = basket.items.slice(0, 3).every((i) => !(Number(i.price) > 0 && !i.price_on_request));
  const head = `أه، ${lines} ${allOnRequest ? 'من' : 'عند'} ${mName}.`;
  const more = basket.items.length > 3 ? ` وفي ${ar(basket.items.length - 3)} كمان في السلة.` : '';
  const cash = cb > 0 ? ` وهيرجعلك ${money(cb)} جنيه على المحفظة.` : '';
  // The order is read back with the total the invoice itself computed, then it waits for him. A total the
  // sentence does not carry is a customer adding up prices in his head while the shop already knows the answer.
  const goods = basket.items.reduce((a, i) => a + Number(i.price || 0) * Number(i.qty || 1), 0);
  // What he pays, not just what the goods cost: the delivery is on the button too, and a wallet that covers
  // part of it changes the number that leaves his hand. Without this the sentence said 63 while the cart
  // said 83, which is the mismatch that made the readback untrustworthy.
  const delivery = pay && goods ? (pay.pass ? 0 : Number(pay.delivery_fee) || 0) : 0;
  const due = goods + delivery;
  const wallet = pay ? Math.min(Math.max(0, Number(pay.wallet_cents) || 0), due) : 0;
  const totalLine = goods > 0
    ? ` المنتجات ${money(goods)} جنيه${delivery ? `، التوصيل ${money(delivery)} جنيه` : ''}، الإجمالي ${money(due)} جنيه`
      + (wallet ? `، والمحفظة بتغطي ${money(wallet)}، تدفع ${money(due - wallet)} جنيه` : '') + '.'
    : '';
  return `${head}${more}${cash}${lostText}${totalLine} ${CONFIRM_LINE} لو عاجبك.`;
}

// The model gets the catalogue rows as facts and is told to use nothing else. It is asked for one
// short Egyptian-Arabic sentence, because the app reads it aloud.
// Every price the model says out loud has to be a price on this invoice (a line, the total, or the cashback).
// One invented number and the sentence is dropped for the deterministic one, which is built from the rows.
function pricesAreReal(text, basket) {
  const said = [...String(text || '').matchAll(/(\d+(?:[.,]\d+)?)\s*(?:جنيه|ج(?:\s|$|[.)،]))/g)]
    .map((m) => Number(m[1].replace(',', '.')))
    .filter((n) => Number.isFinite(n));
  if (!said.length) return true;
  const real = new Set();
  for (const i of (basket ? basket.items : [])) { real.add(Number(i.price)); real.add(Number(i.line_total)); }
  if (basket) { real.add(Number(basket.total)); real.add(Number(cashbackOf(basket))); }
  const inEgp = new Set([...real].filter((n) => Number.isFinite(n)).map((n) => Math.round(n) / 100));
  return said.every((n) => [...inEgp].some((r) => Math.abs(r - n) < 0.5));
}


// ---------------------------------------------------------------------------------------------------------
// The order path he asked for: the catalogue is searched first, the matched rows go to the model, and the
// model answers with JSON that names product_id and qty only. Every piaster - line total, goods total,
// delivery fee, wallet, cash to pay, cashback - is computed here from the database rows, never read from the
// model. A product_id the catalogue did not send is dropped, so a made-up id cannot become an invoice line.
// ---------------------------------------------------------------------------------------------------------

// A number in the admin settings is the number the app uses: changing it there changes it here at once.
// The settings table is small and a turn asks for six of its numbers, so it is read once per request instead
// of once per key: six statements became one, and the answer is the same number the admin screen holds.
// The settings row, kept for a minute: it is read on every assistant request and changes when the owner edits the
// admin screen. The TTL means a change lands on its own within the minute, and POST /api/admin/cache/flush lands
// it immediately. Nothing that can be charged is kept here.
const SETTINGS_TTL_MS = 60 * 1000;
function allSettings(env) {
  return memo(env, 'settings:all', SETTINGS_TTL_MS, () => Promise.resolve()
    .then(() => env.DB.prepare('SELECT key, value FROM settings').all())
    .then((r) => {
      const m = new Map();
      for (const row of (r && r.results) || []) m.set(row.key, row.value);
      return m;
    })
    .catch(() => new Map()));
}
async function settingNumber(env, key, fallback) {
  try {
    const v = (await allSettings(env)).get(key);
    const n = v == null ? NaN : Number(v);
    return Number.isFinite(n) ? n : fallback;
  } catch (e) {
    return fallback;
  }
}

// What one request cost in tokens, so the price of a thousand orders can be worked out instead of guessed.
async function logTokens(env, model, usage, kind = 'all') {
  if (!usage || !usage.total) return;
  const day = new Date().toISOString().slice(0, 10);
  try {
    await env.DB.prepare(
      `INSERT INTO model_usage (day, model, kind, calls, prompt_tokens, output_tokens, total_tokens) VALUES (?, ?, ?, 1, ?, ?, ?)
       ON CONFLICT(day, model, kind) DO UPDATE SET calls = calls + 1, prompt_tokens = prompt_tokens + excluded.prompt_tokens,
         output_tokens = output_tokens + excluded.output_tokens, total_tokens = total_tokens + excluded.total_tokens`
    ).bind(day, model, kind, usage.prompt || 0, usage.output || 0, usage.total || 0).run();
  } catch (e) {
    // The answer is already right; a counter that cannot be written is not a reason to lose it.
  }
}

// One counter per model per day, so the app itself knows when it has spent the day. The free tier gives 20
// requests a day on each flash model and the whole app shares them; past the limit the model is not called
// and the answer is built without it instead of every request paying for a 429.
async function modelBudget(env, model, kind) {
  const day = new Date().toISOString().slice(0, 10);
  // Production is a billed account, not the free tier: with model_paid_tier = 1 the daily ceiling is off and
  // only the counter is kept, so the price of a thousand orders can still be read out of model_usage. Left at
  // 0 the free-tier ceiling applies, which is what a project without billing actually has.
  const paid = (await settingNumber(env, 'model_paid_tier', 0)) === 1;
  // A runaway guard, not a quota model: the provider's 429 is what says the day's quota is spent, and it is
  // handled as a quota (see withModelChain). A number of ours must never be what silences the app, so the
  // ceiling is off unless someone sets one on purpose (model_daily_limit_<kind>).
  const limit = paid ? Infinity : await settingNumber(env, `model_daily_limit_${kind}`, Infinity);
  try {
    const row = await env.DB.prepare('SELECT calls FROM model_usage WHERE day = ? AND model = ? AND kind = ?').bind(day, model, kind).first();
    // Only an answer counts. A refusal spends none of Google's allowance, so counting it here only taught
    // the app to stop using a model that had answered nothing at all.
    return paid || !(row && Number(row.calls) >= limit);
  } catch (e) {
    return true; // a counter that cannot be written must not stop an answer
  }
}

// One JSON call, no prose. responseMimeType makes the reply valid JSON with no fences, and thinking is off
// because a flash model that thinks spends the whole budget and answers nothing.
// A call that ran out of time is the model being unavailable, not the customer's sentence being wrong. It used to
// come back as an ordinary failure, so the chain moved on without cooling anything: every request then paid the
// same eight seconds on the same slow model, again and again, and the answer arrived from the code path after
// sixteen seconds. A timeout is now the same signal as a 5xx - cool this model for the usual window and let the
// next one answer.
const timedOut = (e) => !!(e && (e.name === 'AbortError' || /abort|timed? ?out/i.test(String((e && e.message) || e))));

async function geminiJson(env, model, system, user, maxTokens = 700) {
  const key = env && env.GEMINI_API_KEY;
  if (!key) return { error: 'no key' };
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), await modelTimeout(env));
  try {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: 'user', parts: [{ text: user }] }],
        generationConfig: { temperature: 0.2, maxOutputTokens: maxTokens, responseMimeType: 'application/json', ...thinkingCfgFor(model) },
      }),
      signal: ctl.signal,
    });
    if (!res.ok) return { error: `http ${res.status}`, body: (await res.text().catch(() => '')).slice(0, 400) };
    const data = await res.json();
    const um = (data && data.usageMetadata) || null;
    const usage = um ? { prompt: um.promptTokenCount || 0, output: um.candidatesTokenCount || 0, total: um.totalTokenCount || 0 } : null;
    const text = (((data.candidates || [])[0] || {}).content || {}).parts?.map((p) => p.text || '').join('') || '';
    const clean = String(text).replace(/^```json\s*|```\s*$/g, '').trim();
    try {
      return { json: JSON.parse(clean), text: clean, usage };
    } catch (e) {
      // A reply cut off at the last token still carries the reply and the items: read them out instead of
      // throwing the whole order away.
      const reply = (clean.match(/"(?:r|reply)"\s*:\s*"((?:[^"\\]|\\.)*)"/) || [])[1] || '';
      const ids = [...clean.matchAll(/"(?:product_id|id)"\s*:\s*"?(\d+)"?/g)].map((m) => Number(m[1]));
      const qtys = [...clean.matchAll(/"qty"\s*:\s*(\d+)/g)].map((m) => Number(m[1]));
      if (!reply && !ids.length) return { error: 'unparseable', body: clean.slice(0, 200) };
      return { json: { reply: reply.replace(/\\"/g, '"').replace(/\\n/g, ' '), items: ids.map((id, i) => ({ product_id: id, qty: qtys[i] || 1 })), recommendations: [] }, text: clean, usage };
    }
  } catch (e) {
    return { error: timedOut(e) ? 'timeout' : String(e && e.message || e).slice(0, 160) };
  } finally {
    clearTimeout(timer);
  }
}

const ORDER_SYSTEM = `مساعد طلبات Cash Loop - بني مزار. رد بالمصري، جملة أو جملتين، من غير مقدمات.
ترجع JSON بس بالشكل: {"r":"الرد","i":[{"id":1,"qty":1}],"rec":[{"id":2,"reason":"سبب قصير"}]}
- i: الأصناف اللي العميل طلبها من الكتالوج اللي اتبعتلك بس. id من الكتالوج، وqty بالوحدة بتاعة الصنف (u): ربع كيلو + نص كيلو = qty 2، تلات تربع كيلو = 3، ٧٥٠ جرام = 3. لو الوحدة عدد يبقى رقم صحيح 1-20.
- rec: 1 لـ3 بدايل من نفس الكتالوج، بسبب قصير.
- ممنوع أسعار أو أرقام جنيه في r: الكود بيحسب السعر والإجمالي والتوصيل والكاش باك.
- ممنوع تأليف صنف. لو مش موجود قول كده في r ورشّح من الكتالوج.
- لو مش طلب منتج (شكوى/سؤال عن التطبيق/كلام مش مفهوم) سيب i فاضية واسأل سؤال قصير واحد.
- متقولش "طلبت" ولا "ضفت" ولا "جهزت" قبل ما العميل يأكد: لسه مفيش حاجة اتضافت. قول "لقيت" واسأله يحب تضيفه.`;

// The models, in the order they are tried, and this list is the only place the order lives: GEMINI_MODEL is
// comma separated, first is the primary and the rest are the fallbacks in order. Nothing else in the
// assistant names a model, so changing the order is changing one value.
const DEFAULT_CHAIN = ['gemini-3.5-flash-lite', 'gemini-helium', 'gemini-3.6-flash', 'gemini-3.1-flash-lite'];
const withThink = (b, m) => ({ ...b, generationConfig: { ...(b.generationConfig || {}), ...thinkingCfgFor(m) } });
const thinkingCfgFor = (m) => (/^(?:gemini-4|gemini-helium)/i.test(String(m || '')) ? {} : { thinkingConfig: { thinkingBudget: 0 } });
function modelChain(env, kind) {
  // A kind may name its own list: GEMINI_STT_MODEL for hearing, GEMINI_VOICE_MODEL for the spoken reply.
  // Unset, every kind walks the same list, which is what a flash model that accepts audio can do.
  const own = kind === 'stt' ? env.GEMINI_STT_MODEL : kind === 'voice' ? env.GEMINI_VOICE_MODEL : '';
  const named = String(own || '').split(',').map((x) => x.trim()).filter(Boolean);
  if (named.length) return [...new Set(named)];
  const listed = String(env.GEMINI_MODEL || '').split(',').map((x) => x.trim()).filter(Boolean);
  return listed.length ? [...new Set(listed)] : DEFAULT_CHAIN;
}

// Walking the list, in one place, so every path fails over the same way: a refusal, an unavailable model, a
// spent quota or an answer slower than the limit moves to the next model, and the customer only ever sees a
// slightly later answer, never an error. attempt returns {ok, value} or {ok:false, down}.
async function withModelChain(env, kind, attempt) {
  const budgetMs = await settingNumber(env, 'model_total_budget_ms', 12000);
  const started = Date.now();
  for (const model of modelChain(env, kind)) {
    if (Date.now() - started > budgetMs) break;
    if (await modelDown(env, model)) continue;
    if (!(await modelBudget(env, model, kind))) continue;
    const r = await attempt(model);
    if (r && r.ok) return r.value;
    // A 429 is the provider saying the quota is spent: that model is out for the day. A 5xx or a timeout is a
    // bad minute, not a bad day - it cools down for a few minutes and comes back, instead of silencing the
    // model until midnight and taking the voice path down with it.
    if (r && r.quota) await markModelDown(env, model);
    else if (r && r.down) await coolDown(env, model);
  }
  return null;
}

// How long one model call may take before it counts as a failure and the next model is tried.
async function modelTimeout(env) {
  const ms = await settingNumber(env, 'model_timeout_ms', 4500);
  return Number.isFinite(ms) && ms >= 1000 ? ms : 4500;
}

// A model that answered "unavailable" or "quota spent" today is marked in settings and skipped until
// tomorrow, instead of being tried again on every request and failing the same way.
function downKey(model) { return 'model_down_' + model; }
async function modelDown(env, model) {
  try {
    const r = await env.DB.prepare('SELECT value FROM settings WHERE key = ?').bind(downKey(model)).first();
    if (r && String(r.value) === new Date().toISOString().slice(0, 10)) return true;
    // still cooling down from a temporary fault?
    const cool = await env.DB.prepare('SELECT value FROM settings WHERE key = ?').bind('model_cool_' + model).first();
    return !!(cool && String(cool.value) > new Date().toISOString());
  } catch (e) { return false; }
}
// A temporary fault is a cooldown, not a verdict on the whole day.
const COOL_MINUTES = 10;
async function coolDown(env, model) {
  try {
    await env.DB.prepare("INSERT INTO settings (key, value, note) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
      .bind('model_cool_' + model, new Date(Date.now() + COOL_MINUTES * 60000).toISOString(),
        'الموديل رد بخطأ مؤقت: بيتخطى دقايق ويرجع، مش لآخر اليوم').run();
  } catch (e) { /* a mark that cannot be written must not stop an answer */ }
}
async function markModelDown(env, model) {
  const day = new Date().toISOString().slice(0, 10);
  try {
    await env.DB.prepare("INSERT INTO settings (key, value, note) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
      .bind(downKey(model), day, 'واقع النهاردة: آخر رد منه كان unavailable أو الحصة خلصت').run();
  } catch (e) { /* a mark that cannot be written must not stop an answer */ }
}

// What the caller has today: the wallet balance and whether a delivery pass is paying for delivery. Both are
// read here so the invoice lines and the model's context are the same numbers the app would charge.
async function orderContext(env, caller) {
  const delivery_fee = await settingNumber(env, 'delivery_fee_cents', 2000);
  const cashback_bp = await settingNumber(env, 'cashback_bp', 300);
  let wallet_cents = 0;
  let pass = false;
  try {
    const uid = caller && caller.userId;
    if (uid) {
      const bal = await env.DB.prepare('SELECT COALESCE(SUM(amount_cents),0) AS b FROM wallet_entries WHERE user_id=?').bind(uid).first();
      wallet_cents = Math.max(0, Number(bal && bal.b) || 0);
      const p = await env.DB.prepare('SELECT COALESCE(SUM(deliveries_left),0) AS left FROM delivery_passes WHERE user_id=?').bind(uid).first();
      pass = Number(p && p.left) > 0;
    }
  } catch (e) {
    // A guest has no wallet and no pass: the invoice is the goods plus delivery, and that is not an error.
  }
  // The address and the number travel with the invoice: /orders/confirm hands placeOrder the intent's own values,
  // and an intent written without them could never be turned into an order (the address rule refuses it).
  let address = String((caller && caller.address) || '').trim() || null;
  let phone = String((caller && caller.phone) || '').trim() || null;
  if ((!address || !phone) && caller && caller.userId) {
    try {
      if (!address) {
        const a = await env.DB.prepare('SELECT line1, area FROM addresses WHERE user_id=? ORDER BY is_default DESC, id DESC LIMIT 1').bind(caller.userId).first();
        if (a && a.line1) address = String(a.line1) + (a.area ? ' - ' + String(a.area) : '');
      }
      if (!phone) {
        const u = await env.DB.prepare('SELECT phone FROM users WHERE id=?').bind(caller.userId).first();
        if (u && u.phone) phone = String(u.phone);
      }
    } catch (e) { /* an account with no saved address is answered with «اكتب عنوانك», not an error */ }
  }
  return { wallet_cents, pass, delivery_fee, cashback_bp, address, phone,
    // Who is asking. The place_order tool needs it to write a prepared intent that only this customer can
    // confirm; the same guest-or-account identity the order path uses, and nothing more.
    user_id: (caller && caller.userId) || null, device_id: (caller && caller.deviceId) || null };
}

// The model's order, with its ids checked against the rows it was shown.
async function orderWithModel(env, query, rows, ctx) {
  // Twelve rows, three fields each, no description and no image: the model only needs to pick ids. The unit
  // rides along only when the row is sold by weight, because half a kilo of a quarter-kilo pack is 2 and
  // nothing else in the payload can tell it that.
  const catalogue = rows.slice(0, 12).map((r) => {
    const row = { id: r.id, n: r.name_ar, p: r.price_cents };
    if (/كجم|كيلو|جرام|جم|لتر|ملي|مل/.test(String(r.unit || ''))) row.u = r.unit;
    return row;
  });
  const user = JSON.stringify({ q: query, c: catalogue, pass: !!ctx.pass, wallet: ctx.wallet_cents || 0 });
  return withModelChain(env, 'order', async (model) => {
    const r = await geminiJson(env, model, ORDER_SYSTEM, user, 250);
    if (r.json) {
      await logTokens(env, model, r.usage, 'order');
      // The exact rows the model was shown travel back with the answer under the debug header, so a proof can
      // show what it saw and not just what it said.
      return { ok: true, value: { ...normaliseOrder(r.json), model, raw: r.text, usage: r.usage || null, sent: catalogue } };
    }
    return { ok: false, down: !!(r.error && (/http (429|50[0-9])/.test(r.error) || r.error === 'timeout')) };
  });
}

// ── Function calling over the search index and the cart ────────────────────────────────────────────────
// The single JSON call above asks the model to pick ids out of twelve rows it was handed. That works for
// one product and gets thin for a sentence that names three: the model never searches, so a row that fell
// outside the twelve is invisible to it, and a shop that stocks the first item but not the third is still
// one basket. The tool path gives it the catalogue and the cart as tools, so a sentence with three
// products becomes three searches and three adds in one turn, and every id it can add came back from a
// search in that same turn.
const TOOL_SYSTEM = `انت مساعد طلبات Cash Loop - بني مزار. العميل بيقول جملة فيها صنف أو أكتر.
- استخدم search_products مرة لكل صنف في الجملة، وكلهم في نفس الرد (نداءات متوازية، مش واحدة ورا التانية).
- العميل اللي بيقول عاوز/عايز/هاته/هاتلي/ضيف مع صنف: ده أمر، ضيفه بـadd_to_cart على طول من غير سؤال.
- لو انت اللي اقترحت الصنف أو سألت «تحب أضيفه؟»: استنى «أيوه» منه، ومتضيفش حاجة قبله.
- لو الصنف اتذكر في جملة عادية مش طلب («كلير اير غالي»): اعرضه بس، ومتضيفوش.
- بعد ما ترجع النتائج استخدم add_to_cart لكل صنف لقيته، بـproduct_id اللي رجع من البحث بس.
- ممنوع تكتب سعر أو رقم جنيه في كلامك: الكود بيحسب الفاتورة من الصفوف.
- لو search_products رجعت فاضي لصنف بالاسم: قول إنه مش موجود عندنا، وممنوع تقترح بديل أو صنف تاني مكانه.
- لو الرد فيه budget:true: ده **مش** «مش موجود» — ده إن البحث مش قادر يشتغل دلوقتي. قول «مش قادر أبحث دلوقتي، جرّب بعد شوية» ومتقولش إن الصنف مش موجود، ومتقترحش بديل.
- الكمية من كلام العميل بس. لو مش واضحة اسأل، ومتخمنش.
- ممنوع نصيحة طبية أو اقتراح دوا.
- لما تخلص رد بجملة أو جملتين بالمصري من غير مقدمات، وقول الأصناف اللي ضفتها.`;

// One turn of the loop: the sentence, the tool declarations, and whatever the model sends back.
async function geminiToolTurn(env, model, contents, remaining = 0) {
  const key = env && env.GEMINI_API_KEY;
  if (!key) return { ok: false, reason: 'no key' };
  const ctl = new AbortController();
  const budget = Math.min(await modelTimeout(env), 7000, remaining > 0 ? remaining : Infinity);
  const timer = setTimeout(() => ctl.abort(), budget);
  try {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: TOOL_SYSTEM }] },
        contents,
        tools: [{ functionDeclarations: TOOL_DECLS }],
        toolConfig: { functionCallingConfig: { mode: 'AUTO' } },
        generationConfig: { temperature: 0.2, maxOutputTokens: 400, ...thinkingCfgFor(model) },
      }),
      signal: ctl.signal,
    });
    if (!res.ok) return { ok: false, reason: `http ${res.status}`, down: res.status === 429 || res.status >= 500 };
    const data = await res.json();
    const cand = (data && data.candidates && data.candidates[0]) || null;
    const parts = (cand && cand.content && cand.content.parts) || [];
    const um = (data && data.usageMetadata) || null;
    const usage = um ? { prompt: um.promptTokenCount || 0, output: um.candidatesTokenCount || 0, total: um.totalTokenCount || 0 } : null;
    if (!parts.length) return { ok: false, reason: 'empty' };
    return { ok: true, parts, usage, model };
  } catch (e) {
    return { ok: false, reason: String((e && e.message) || e).slice(0, 120), down: timedOut(e) };
  } finally {
    clearTimeout(timer);
  }
}

const egp = (cents) => (Number(cents || 0) / 100).toFixed(2);

// What the model may touch. A search adds its rows to what this turn can add from; add_to_cart accepts
// nothing else, so an id the model made up is refused instead of priced. Every number handed back is
// read from the row, and the cart holds ids and quantities only.
// The customer's real basket. The tool path works on the cart the app shows, not on a basket invented for
// one sentence: the first sentence fills it, the next one removes from it, and the cart screen reads the same
// rows. Everything is read from D1 (carts/cart_items) and written back only when the turn touched the cart.
async function loadCart(env, caller) {
  const empty = { lines: [], rows: [], merchantId: null };
  try {
    const uid = caller && caller.userId;
    const dev = caller && caller.deviceId;
    if (!uid && !dev) return empty;
    const q = await env.DB.prepare(
      `SELECT c.merchant_id AS cart_merchant, ci.product_id, ci.qty,
              p.id AS pid, p.name_ar, p.price_cents, p.unit, p.in_stock,
              p.merchant_id AS pmerchant, m.name AS merchant_name, m.sector AS merchant_sector, m.cashback_bp
         FROM carts c JOIN cart_items ci ON ci.cart_id = c.id JOIN products p ON p.id = ci.product_id
         LEFT JOIN merchants m ON m.id = p.merchant_id
        WHERE c.status='open' AND ` + (uid ? 'c.user_id=?' : 'c.device_id=?') + `
        ORDER BY ci.id DESC LIMIT 40`
    ).bind(uid || dev).all();
    const list = (q && q.results) || [];
    return {
      lines: list.map((r) => ({ product_id: String(r.product_id), qty: Number(r.qty) || 1 })),
      rows: list.map((r) => ({
        id: r.pid, name_ar: r.name_ar, price_cents: r.price_cents, unit: r.unit, in_stock: r.in_stock,
        merchant_id: r.pmerchant, merchant_name: r.merchant_name, merchant_sector: r.merchant_sector,
        cashback_bp: r.cashback_bp == null ? null : Number(r.cashback_bp),
      })),
      merchantId: (list[0] && list[0].cart_merchant) || null,
    };
  } catch (e) {
    // A guest with no cart table access still gets an answer: the sentence works on the lines it names.
    return empty;
  }
}

// The rows behind the cart the app is showing. The screen sends merchant, product, variant and qty, so the
// price is the price of the unit he picked - a strip is not charged at the box price - and nothing here is
// guessed from a sentence.
async function cartRowsFor(env, items) {
  const ids = [...new Set((items || []).map((i) => Number(i && i.product_id)).filter(Boolean))];
  if (!ids.length) return [];
  try {
    const q = await env.DB.prepare(
      `SELECT p.id, p.name_ar, p.price_cents, p.unit, p.in_stock, p.merchant_id, m.name AS merchant_name,
              m.sector AS merchant_sector, m.cashback_bp
         FROM products p LEFT JOIN merchants m ON m.id = p.merchant_id
        WHERE p.id IN (${ids.map(() => '?').join(',')})`
    ).bind(...ids).all();
    const base = (q && q.results) || [];
    const vids = [...new Set((items || []).map((i) => Number(i && i.variant_id)).filter(Boolean))];
    const vrows = vids.length ? ((await env.DB.prepare(
      `SELECT id, product_id, price_cents, size FROM product_variants WHERE id IN (${vids.map(() => '?').join(',')})`
    ).bind(...vids).all()).results || []) : [];
    const vby = new Map(vrows.map((v) => [Number(v.id), v]));
    return base.map((r) => {
      const line = (items || []).find((i) => Number(i && i.product_id) === Number(r.id));
      const v = line && line.variant_id ? vby.get(Number(line.variant_id)) : null;
      const priced = v && Number(v.product_id) === Number(r.id) && v.price_cents > 0;
      return {
        id: r.id, name_ar: r.name_ar, price_cents: priced ? v.price_cents : r.price_cents,
        unit: (v && v.size) || r.unit, in_stock: r.in_stock, merchant_id: r.merchant_id,
        merchant_name: r.merchant_name, merchant_sector: r.merchant_sector,
        cashback_bp: r.cashback_bp == null ? null : Number(r.cashback_bp),
        variant_id: priced ? Number(v.id) : null, size: priced ? v.size : null,
      };
    });
  } catch (e) {
    return [];
  }
}

// The basket the turn ended with, written back to the open cart so the app and the next sentence see it.
async function saveCart(env, caller, lines, merchantId) {
  try {
    const uid = caller && caller.userId;
    const dev = caller && caller.deviceId;
    if ((!uid && !dev) || !merchantId) return false;
    let cart = await env.DB.prepare(
      `SELECT id FROM carts WHERE status='open' AND ` + (uid ? 'user_id=?' : 'device_id=?') + ` ORDER BY created_at DESC LIMIT 1`
    ).bind(uid || dev).first();
    if (!cart) {
      const id = crypto.randomUUID();
      await env.DB.prepare('INSERT INTO carts (id,user_id,device_id,merchant_id) VALUES (?,?,?,?)')
        .bind(id, uid || null, dev || null, merchantId).run();
      cart = { id };
    }
    const delStmt = env.DB.prepare('DELETE FROM cart_items WHERE cart_id=?').bind(cart.id);
    const insStmts = (lines || []).slice(0, 12).map((l) => {
      const qty = Math.max(0.05, Math.min(20, Number(l.qty) || 1));
      return env.DB.prepare(
        `INSERT INTO cart_items (cart_id, product_id, variant_id, qty, unit_price_cents)
         SELECT ?, id, NULL, ?, price_cents FROM products WHERE id=?`
      ).bind(cart.id, qty, Number(l.product_id));
    });
    if (typeof env.DB.batch === 'function') {
      await env.DB.batch([delStmt, ...insStmts]);
    } else {
      await delStmt.run();
      for (const s of insStmts) await s.run();
    }
    return true;
  } catch (e) {
    return false;
  }
}

// Whether the (category, price_cents) index exists, asked once per environment and remembered: a shelf filter
// should not pay a full-table read for a range an index can answer, and a database that predates the index
// still answers, it just pays for it and books it against the daily budget.
const FILTER_INDEX = new WeakMap();
async function filterIndexed(env) {
  const known = FILTER_INDEX.get(env);
  if (known !== undefined) return known;
  let yes = false;
  try {
    const r = await env.DB.prepare("SELECT name FROM sqlite_master WHERE type='index' AND name='idx_products_category_price'").first();
    yes = !!r;
  } catch (e) { yes = false; }
  if (env && typeof env === 'object') FILTER_INDEX.set(env, yes);
  return yes;
}

function toolDispatcher(env, seedRows, ctx) {
  const byId = new Map(seedRows.map((r) => [String(r.id), r]));
  const allowed = new Set();
  const suggested = new Set();
  const cart = createCart();
  // What was already in the basket before this sentence: those lines are on the invoice without being said
  // again, so the spoken-quantity guard only covers the lines this turn added.
  for (const r of (ctx && ctx.cartRows) || []) if (!byId.has(String(r.id)) || r.variant_id) byId.set(String(r.id), r);
  for (const l of (ctx && ctx.cartLines) || []) cart.add(l.product_id, l.qty);
  const visible = (r) => ({
    product_id: r.id, name: r.name_ar, price_egp: egp(r.price_cents),
    merchant: r.merchant_name, unit: r.unit || null, in_stock: r.in_stock ? 1 : 0,
    ...(r._approx || r.approximate ? {
      suggested: 1,
      question: `تقصد ${r.name_ar}${r.unit ? ' ' + r.unit : ''}؟`,
      note: 'اقتراح بالشبه: اسأله بالسؤال ده واستنى أيوه منه. ممنوع تضيفه بنفسك.',
    } : {}),
  });
  const view = () => {
    const lines = cart.lines().map((l) => {
      const r = byId.get(l.product_id) || {};
      return { product_id: r.id, name: r.name_ar, qty: l.qty, line_total_egp: egp(Number(r.price_cents || 0) * l.qty) };
    });
    const total = cart.lines().reduce((s, l) => s + Number((byId.get(l.product_id) || {}).price_cents || 0) * l.qty, 0);
    return { lines, count: lines.length, total_egp: egp(total) };
  };
  const dispatch = async (name, args) => {
    if (name === 'search_products') {
      const q = String((args && args.query) || '').trim().slice(0, 120);
      if (!q) return { error: 'empty query' };
      const found = await searchProducts(env, q, Math.max(1, Math.min(6, Number(args && args.limit) || 6)));
      // **الدفعة ١ (جيمناي ٢١ ديسمبر):** الميزانية اللي خلصت مش «مش موجود». العلامة `_budget` بتوصل
      // من `searchSegmentInner` وبتفضل على المصفوفة — لازم تتقال للتول وإلا العميل ياخد معلومة غلط.
      const budgetHit = !!(found && found._budget);
      // A row the consonants found is a question, not an answer: it is shown with its whole name, its dose and its
      // size, and it is never added to what this turn may put in the cart. The owner's rule, this morning: a
      // suggestion is never added without his own word, and the model cannot spend it.
      for (const r of found) {
        if (r._approx || r.approximate) { suggested.add(String(r.id)); continue; }
        allowed.add(String(r.id));
        if (!byId.has(String(r.id))) byId.set(String(r.id), r);
      }
      return { query: q, count: found.length, results: found.map(visible), ...(budgetHit ? { budget: true } : {}) };
    }
    if (name === 'add_to_cart') {
      const id = String((args && args.product_id) != null ? args.product_id : '');
      if (suggested.has(id) && !allowed.has(id)) return { error: 'اقتراح بالشبه مش إجابة: اسأله «تقصد ...؟» واستنى أيوه منه، وبعدها ابحث بالاسم اللي يأكده. الإضافة التلقائية ممنوعة.' };
      if (!allowed.has(id)) return { error: 'product_id مش من نتيجة بحث في نفس الرد. ابحث الأول بـsearch_products.' };
      const row = byId.get(id);
      const line = cart.add(id, args && args.qty);
      if (!line) return { error: 'السلة وصلت الحد' };
      return { added: { product_id: row.id, name: row.name_ar, qty: line.qty }, cart: view() };
    }
    if (name === 'view_cart') return view();
    if (name === 'remove_from_cart') return { removed: cart.remove(args && args.product_id), cart: view() };
    // The invoice the customer is asked to confirm. Every number comes from invoiceFromOrder, the same code
    // the order screen uses: the model never states a price of its own, and a line whose quantity the words
    // do not carry stops the whole invoice instead of being confirmed on a guess.
    if (name === 'review_and_confirm_invoice') {
      if (!cart.size()) return { ok: false, error: 'السلة فاضية، ضيف الأصناف الأول' };
      const order = { items: cart.lines().map((l) => ({ product_id: l.product_id, qty: l.qty })), recommendations: [] };
      const inv = invoiceFromOrder([...byId.values()], order, ctx || {});
      const held = inv.held || [];
      if (held.length) {
        return {
          ok: false, needs_review: true,
          held: held.map((h) => ({ product_id: h.product_id, name: h.name, reason: h.reason })),
          note: 'الفاتورة موقوفة لحد ما الكمية تتأكد من كلام العميل',
        };
      }
      if (!inv.items.length) return { ok: false, error: 'مفيش صنف في الفاتورة' };
      return {
        ok: true,
        items: inv.items.map((i) => ({
          product_id: i.product_id, name: i.name, qty: i.qty, unit: i.unit,
          line_total_egp: egp(i.line_total),
        })),
        goods_egp: egp(inv.goods), delivery_egp: egp(inv.delivery), wallet_used_egp: egp(inv.walletUsed),
        cashback_egp: egp(inv.cashback), total_egp: egp(inv.cashToPay), confirm_line: CONFIRM_LINE,
      };
    }
    // A substitute is for food, grocery and the rest of the shelf. A medicine never gets one: not a near
    // name, not another strength, not another brand. The refusal is here in the tool, so a model that
    // ignores the prompt still cannot get a drug alternative out of it.
    if (name === 'suggest_alternatives') {
      const q = String((args && args.query) || '').trim().slice(0, 120);
      const pid = args && args.product_id != null ? String(args.product_id) : '';
      const src = pid ? byId.get(pid) : null;
      const budget = args && args.budget_egp != null && Number.isFinite(Number(args.budget_egp))
        ? Math.round(Number(args.budget_egp) * 100) : null;
      if ((src && isMedical(src)) || (ctx && ctx.store_hint === 'pharmacy')) {
        return { allowed: false, reason: 'medicine', alternatives: [], note: 'الدوا مش بياخد بديل. قول للعميل إنه مش موجود وخلاص.' };
      }
      if (!q && !src) return { error: 'محتاج اسم الصنف' };
      const found = await searchProducts(env, q || String(src.name_ar || ''), 8);
      const pool = found.filter((r) => !isMedical(r) && String(r.id) !== pid
        && (budget == null || Number(r.price_cents) <= budget));
      const sameCat = src && src.category ? pool.filter((r) => r.category === src.category) : [];
      const list = (sameCat.length ? sameCat : pool).slice(0, 3);
      for (const r of list) { allowed.add(String(r.id)); if (!byId.has(String(r.id))) byId.set(String(r.id), r); }
      return { count: list.length, alternatives: list.map(visible) };
    }
    // What the database knows about a shop and an item: whether it is open, how long delivery takes, and the
    // pack the price belongs to. Read from D1, never from the model's memory of a catalogue.
    if (name === 'get_store_and_item_info') {
      const pid = args && args.product_id != null ? String(args.product_id) : '';
      const row = pid ? byId.get(pid) : null;
      const out = { item: null, store: null, delivery: null };
      if (row) {
        out.item = {
          product_id: row.id, name: row.name_ar, pack: row.unit || null,
          price_egp: egp(row.price_cents), in_stock: row.in_stock ? 1 : 0, category: row.category || null,
        };
      }
      const mid = row ? row.merchant_id : null;
      const storeName = String((args && args.store) || '').trim().slice(0, 60);
      try {
        let m = null;
        if (mid != null) {
          m = await env.DB.prepare('SELECT id, name, sector, open FROM merchants WHERE id = ?').bind(mid).first();
        } else if (storeName) {
          m = await env.DB.prepare('SELECT id, name, sector, open FROM merchants WHERE name LIKE ? LIMIT 1')
            .bind('%' + storeName + '%').first();
        }
        if (m) out.store = { merchant_id: m.id, name: m.name, open_now: m.open ? 1 : 0 };
      } catch (e) { /* a database that cannot answer leaves the field empty rather than a made-up value */ }
      try {
        const s = await env.DB.prepare("SELECT value FROM settings WHERE key IN ('eta_min','delivery_eta') ORDER BY key LIMIT 1").first();
        if (s && s.value) out.delivery = String(s.value);
      } catch (e) { /* same */ }
      if (!out.item && !out.store) return { error: 'مفيش معلومة عن الصنف أو المحل ده' };
      return out;
    }
    // Filtering the shelf itself rather than a name: "إيه اللي عندكم في المشروبات تحت 50 جنيه". A word goes
    // through the same search a spoken name does, so the read stays inside the index; a filter with no word is
    // a broad read of the table, and it pays from the same daily scan budget as the other whole-catalogue
    // reads instead of running every time somebody asks what is cheap.
    if (name === 'query_products') {
      const word = String((args && args.query) || '').trim().slice(0, 80);
      const cat = String((args && args.category) || '').trim().slice(0, 40);
      const store = String((args && args.merchant) || '').trim().slice(0, 60);
      const lim = Math.max(1, Math.min(12, Number(args && args.limit) || 8));
      const money = (v) => (v != null && Number.isFinite(Number(v)) ? Math.round(Number(v) * 100) : null);
      const min = money(args && args.min_price_egp);
      const max = money(args && args.max_price_egp);
      if (!word && !cat && min == null && max == null) {
        return { error: 'محتاج قسم أو مدى سعر أو كلمة من اسم الصنف. مش هفتح الكتالوج كله من غير سؤال.' };
      }
      let pool = [];
      if (word) {
        pool = await searchProducts(env, word, 12);
      } else {
        // A category with a price range is answered from the (category, price_cents) index, so it costs the rows
        // it returns and nothing more. A price on its own, or a database where that index has not been created
        // yet, still reads the table, and that read pays from the daily budget like every other broad one.
        if ((!cat || !(await filterIndexed(env))) && !(await reserveFullScan(env, `filter:${cat}:${min}:${max}`))) {
          return { error: 'مش هقدر أدور في الكتالوج كله دلوقتي. حدد اسم صنف أو براند وأنا أدور عليه.' };
        }
        const where = ['p.in_stock = 1', 'COALESCE(p.hidden,0) = 0'];
        const binds = [];
        if (cat) { where.push('p.category = ?'); binds.push(cat); }
        if (min != null) { where.push('p.price_cents >= ?'); binds.push(min); }
        if (max != null) { where.push('p.price_cents <= ?'); binds.push(max); }
        try {
          const r = await env.DB.prepare(
            `SELECT p.id, p.name_ar, p.price_cents, p.unit, p.category, p.merchant_id, p.in_stock,
                    m.name AS merchant_name, m.sector AS merchant_sector
               FROM products p LEFT JOIN merchants m ON m.id = p.merchant_id
              WHERE ${where.join(' AND ')} ORDER BY p.price_cents ASC LIMIT ?`
          ).bind(...binds, lim * 3).all();
          pool = r.results || [];
        } catch (e) { return { error: 'القراءة فشلت، جرّب تاني' }; }
      }
      const inRange = pool.filter((r) => (min == null || Number(r.price_cents) >= min)
        && (max == null || Number(r.price_cents) <= max)
        && (!cat || norm(String(r.category || '')) === norm(cat))
        && (!store || String(r.merchant_name || '').includes(store)));
      const list = inRange.slice().sort((a, b) => Number(a.price_cents) - Number(b.price_cents)).slice(0, lim);
      for (const r of list) { allowed.add(String(r.id)); if (!byId.has(String(r.id))) byId.set(String(r.id), r); }
      return {
        count: list.length,
        filters: { category: cat || null, min_egp: min == null ? null : egp(min), max_egp: max == null ? null : egp(max), store: store || null },
        items: list.map(visible),
      };
    }
    // A recommendation is never a new product: the pool is what the same search already found, so the answer
    // cannot leave the catalogue. A medicine is only ever weighed against itself - another pack or strength of
    // the same name - and the filter lives here, in the tool, so a model that likes a cheaper neighbour cannot
    // reach it. "Most ordered" reads order history for the pool's ids only, and says so when there is none.
    if (name === 'recommendation') {
      const q = String((args && args.query) || '').trim().slice(0, 80);
      const basis = String((args && args.basis) || '').trim().toLowerCase();
      const lim = Math.max(1, Math.min(6, Number(args && args.limit) || 3));
      if (!q) return { error: 'محتاج أعرف بيرشح في إيه' };
      if (!['cheapest', 'best_value', 'most_ordered'].includes(basis)) {
        return { error: 'الأساس لازم cheapest أو best_value أو most_ordered' };
      }
      const pool = await searchProducts(env, q, 12);
      // A medicine is not a shopping decision. This tool never ranks one and never hands its id to the basket:
      // it answers facts about the exact medicine named - the same strength and the same form - and when either
      // is missing or unclear it asks, or says it is not there. A different strength or form is a different
      // medicine, and a cheaper neighbour is not a substitute for it.
      if (pool.some((r) => isMedical(r))) {
        const nameOf = (r) => norm(`${r.name_ar || ''} ${r.name_en || ''}`);
        const named = pool.filter((r) => sharesName(q, r));
        const saidS = strengthAsk(q, named);
        const saidF = formIn(q);
        let med = named;
        if (saidF) med = med.filter((r) => hasForm(r, saidF));
        // The strength has to be stated on the row and has to be the one he said. A row that states no strength
        // is not the medicine he named a strength for, so it is not offered as if it were.
        if (saidS) med = med.filter((r) => { const rs = strengthOf(nameOf(r)); return !!rs && strengthOk(saidS, r); });
        const facts = (r) => ({
          product_id: r.id, name: r.name_ar, price_egp: egp(r.price_cents), pack: r.unit || null,
          merchant: r.merchant_name || null, in_stock: r.in_stock ? 1 : 0,
        });
        if (!med.length) {
          return {
            count: 0, basis, no_pick: true, unavailable: true, items: [],
            say: (saidS || saidF) ? `مفيش ${q} بالتركيز أو الشكل ده عندنا، ومفيش بديل دوا.` : `مفيش ${q} عندنا، ومفيش بديل دوا.`,
            note: 'الدوا مش بياخد بديل. قول للعميل إنه مش موجود وخلاص.',
          };
        }
        const strengths = [...new Set(med.map((r) => { const rs = strengthOf(nameOf(r)); return rs ? `${rs.value} ${rs.unit}` : null; }).filter(Boolean))];
        // Two strengths on the shelf and he named neither: ask, never choose. The rows come back as facts so the
        // answer can be specific, and nothing here can be added to a basket.
        if (!saidS && strengths.length > 1) {
          return {
            count: 0, basis, no_pick: true, needs_strength: true, strengths, items: med.slice(0, 4).map(facts),
            // The options are the rows' own names, so a syrup is not offered as if it were a strength of a tablet.
            say: `عندنا ${q}: ${med.slice(0, 4).map((r) => r.name_ar).join(' / ')}. تحب أنهي تركيز أو شكل؟`,
            note: 'اسأل عن التركيز بالظبط. ممنوع تختار تركيز من نفسك.',
          };
        }
        const shown = med.slice().sort((a, b) => Number(a.price_cents) - Number(b.price_cents)).slice(0, lim);
        return {
          count: shown.length, basis, no_pick: true, items: shown.map(facts),
          say: shown.length === 1
            ? `${shown[0].name_ar} بسعر ${egp(shown[0].price_cents)} جنيه من ${shown[0].merchant_name || 'المحل'}. تحب أضيفه؟`
            : `عندنا ${shown.map((r) => `${r.name_ar} بـ${egp(r.price_cents)}`).join('، ')}. تحب أنهي واحد؟`,
          note: 'دي حقائق بس. ممنوع تضيف دوا للسلة من غير ما العميل يقول هو عايزه بالاسم والكمية.',
        };
      }
      if (!pool.length) return { count: 0, basis, items: [], note: 'مفيش حاجة بالاسم ده على الرف' };
      const cheapest = () => pool.slice().sort((a, b) => Number(a.price_cents) - Number(b.price_cents));
      let list = [];
      let note = '';
      let ordered = new Map();
      if (basis === 'cheapest') {
        list = cheapest();
      } else if (basis === 'best_value') {
        // Price per 100 g or 100 ml, from the size written on the pack. A row with no size cannot be compared
        // on value, so it stays out instead of winning on a number nobody can check.
        const per = (r) => {
          const g = gramsInName(String(r.name_ar || '')) || gramsInName(String(r.unit || ''));
          if (!g || !Number(r.price_cents)) return null;
          return Math.round((Number(r.price_cents) * 100) / g);
        };
        const sized = pool.map((r) => ({ r, per: per(r) })).filter((x) => x.per != null);
        if (sized.length < 2) {
          note = 'مفيش مقاس مكتوب على أكتر من صنف، فالترشيح بالسعر';
          list = cheapest();
        } else {
          list = sized.sort((a, b) => a.per - b.per).map((x) => ({ ...x.r, __per: x.per }));
        }
      } else {
        const ids = pool.map((r) => Number(r.id)).filter(Boolean).slice(0, 40);
        try {
          const r = await env.DB.prepare(
            `SELECT product_id, SUM(qty) AS n FROM order_items
              WHERE product_id IN (${ids.map(() => '?').join(',')})
              GROUP BY product_id ORDER BY n DESC LIMIT ?`
          ).bind(...ids, lim).all();
          ordered = new Map((r.results || []).map((x) => [String(x.product_id), Number(x.n)]));
        } catch (e) { ordered = new Map(); }
        if (!ordered.size) {
          note = 'مفيش طلبات سابقة على الأصناف دي، فالترشيح بالسعر';
          list = cheapest();
        } else {
          list = pool.filter((r) => ordered.has(String(r.id)))
            .sort((a, b) => (ordered.get(String(b.id)) || 0) - (ordered.get(String(a.id)) || 0));
        }
      }
      const out = list.slice(0, lim);
      for (const r of out) { allowed.add(String(r.id)); if (!byId.has(String(r.id))) byId.set(String(r.id), r); }
      const why = { cheapest: 'أرخص سعر', best_value: 'أوفر سعر لكل 100 جم/مل', most_ordered: 'الأكثر طلبًا' }[basis];
      return {
        basis, why, count: out.length,
        ...(note ? { note } : {}),
        items: out.map((r) => ({
          ...visible(r),
          ...(r.__per ? { price_per_100_egp: egp(r.__per) } : {}),
          ...(ordered.has(String(r.id)) ? { ordered_qty: ordered.get(String(r.id)) } : {}),
        })),
      };
    }
    // Placing an order is the screen's job, not the model's. This tool reads the cart back - every line, its
    // quantity, the delivery line and the total, all from the rows - and writes a prepared intent with a token.
    // Nothing is ordered here: a spoken "yes" stops at this row, and only the confirm control on the screen can
    // turn it into an order, through /api/orders/confirm, which re-prices and stops if the shelf moved.
    if (name === 'place_order') {
      const lines = cart.lines();
      if (!lines.length) return { ok: false, error: 'السلة فاضية، ضيف الأصناف الأول' };
      const order = { items: lines.map((l) => ({ product_id: l.product_id, qty: l.qty })), recommendations: [] };
      const selected = (ctx && ctx.cartLines) || [];
      if (new Set(selected.map((l) => String(l.product_id))).size !== selected.length ||
          selected.some((l) => l.variant_id && Number(byId.get(String(l.product_id))?.variant_id) !== Number(l.variant_id))) {
        return { ok: false, error: 'راجع الوحدات المختارة في السلة قبل التأكيد' };
      }
      // The assistant confirm panel currently offers cash at delivery only.
      const payment = 'cash';
      const inv = invoiceFromOrder([...byId.values()], order, { ...ctx, wallet_cents: 0 });
      const held = inv.held || [];
      if (held.length) {
        return {
          ok: false, needs_review: true,
          held: held.map((h) => ({ product_id: h.product_id, name: h.name, reason: h.reason })),
          note: 'الطلب موقوف لحد ما الكمية تتأكد من كلام العميل',
        };
      }
      if (!inv.items.length || inv.items.length !== lines.length) return { ok: false, error: 'في أصناف مش متاحة للتأكيد، راجع السلة' };
      const uid = (ctx && (ctx.user_id || (ctx.device_id ? 'guest:' + ctx.device_id : ''))) || '';
      if (!uid) return { ok: false, error: 'محتاج أعرف مين صاحب الطلب الأول' };
      const token = 'oi-' + String(crypto.randomUUID()).replace(/-/g, '').slice(0, 20);
      const snap = inv.items.map((i) => ({
        product_id: Number(i.product_id), variant_id: i.variant_id || null, qty: Number(i.qty),
        unit_price_cents: Number(i.price), name: String(i.name || '').slice(0, 120),
      }));
      try {
        await env.DB.prepare(
          `INSERT INTO order_intents (id, user_id, items_json, subtotal_cents, delivery_cents, total_cents, expires_at)
           VALUES (?,?,?,?,?,?, datetime('now', '+15 minutes'))`
        ).bind(token, uid, JSON.stringify({ payment, address: (ctx && ctx.address) || null, phone: (ctx && ctx.phone) || null, items: snap }),
          Math.round(inv.goods), Math.round(inv.delivery), Math.round(inv.cashToPay)).run();
      } catch (e) {
        return { ok: false, error: 'مش هقدر أجهز الطلب دلوقتي، جرّب تاني' };
      }
      return {
        ok: true, needs_confirmation: true, intent_id: token, payment,
        items: inv.items.map((i) => ({
          product_id: i.product_id, variant_id: i.variant_id || null, name: i.name, qty: i.qty, unit: i.unit, qty_text: i.qty_text || null,
          // What the screen has to show: the exact pack, how many of it, and who sells it.
          pack: i.size || i.unit || null, merchant: i.merchant || null,
          unit_price_egp: egp(i.price), line_total_egp: egp(i.line_total),
        })),
        goods_egp: egp(inv.goods), delivery_egp: egp(inv.delivery), wallet_used_egp: egp(inv.walletUsed),
        cashback_egp: egp(inv.cashback), total_egp: egp(inv.cashToPay), confirm_line: CONFIRM_LINE,
        note: 'الطلب مش متسجل لسه. قول للعميل يراجع الفاتورة ويأكد من الزرار اللي على الشاشة.',
      };
    }
    return { error: `أداة مش معروفة: ${name}` };
  };
  return { dispatch, cart, byId };
}

// The tool turn, run before the single JSON call. Null means the tool path could not answer - no key, a
// model that refused, a model that never called a tool, or a cart it left empty - and the caller falls
// back to the JSON order exactly as before. A sentence with one product keeps the single call: two round
// trips are only worth paying for when there is more than one thing to find.
// When the tools are worth two model calls: a sentence with more than one thing in it, a sentence about the
// cart, the invoice, delivery or a price, and any sentence the shelf could not answer - that last one is how a
// missing item gets real alternatives instead of a bare «مفيش».
const CART_OR_INFO = /(السلة|السله|سلة|سله|شيل|أشيل|اشيل|امسح|احذف|ضيف|ضيفه|حط|الفاتورة|فاتوره|فاتورة|راجع|مراجعة|الاجمالي|الإجمالي|اجمالي|إجمالي|بديل|بدائل|فاتح|مقفول|قافل|التوصيل|يوصل|بكام|كام|العلبة|علبه|الوزن|حجم|متاح)/;
// A recommendation is its own kind of question: "إيه أرخص زيت" is one ask the shelf can answer by name, so the
// tool path has to open for it even though nothing in the sentence asks about the cart.
const RECO_WORDS = /(أرخص|ارخص|الأرخص|الارخص|أوفر|اوفر|الأوفر|الاوفر|أفضل سعر|افضل سعر|أكثر طلب|اكثر طلب|الأكثر مبيع|الاكثر مبيع|ترشح|رشحلي|اقترح|قسم|تحت \d)/;
function wantsTools(query, rows) {
  if (asksOf(query).length >= 2) return true;
  if (CART_OR_INFO.test(String(query || ''))) return true;
  if (RECO_WORDS.test(String(query || ''))) return true;
  if (!rows || !rows.length) return true;
  return false;
}
async function orderWithTools(env, query, rows, ctx) {
  const key = env && env.GEMINI_API_KEY;
  if (!key) return null;
  if (!wantsTools(query, rows)) return null;
  const made = toolDispatcher(env, rows, ctx || {});
  const question = `جملة العميل: ${query}\n\nابحث عن كل صنف في الجملة، وضيف اللي تلاقيه للسلة.`;
  // A tool turn is two model calls at best (the calls, then the sentence) and the voice screen is waiting:
  // nine seconds is the whole allowance, and a loop still asking at that point gives up its sentence
  // rather than its customer.
  const deadline = Date.now() + 9000;
  const run = await withModelChain(env, 'order', async (model) => {
    const r = await runToolLoop({
      question,
      callModel: (contents, remaining) => geminiToolTurn(env, model, contents, remaining),
      dispatch: made.dispatch,
      maxRounds: 3,
      deadline,
    });
    // Calls were made and the cart is built even if the last round ran out: that is a usable order.
    if (r.ok || (r.trace && r.trace.length)) {
      await logTokens(env, model, r.usage, 'order');
      return { ok: true, value: { ...r, model } };
    }
    return { ok: false, down: !!r.down };
  });
  const didRemove = !!(run && (run.trace || []).some((t) => t.name === 'remove_from_cart' && t.result && t.result.removed === true));
  if (!run || (!made.cart.size() && !didRemove)) return null;
  return {
    order: { reply: String(run.text || '').trim(), items: made.cart.lines(), recommendations: [], model: run.model, usage: run.usage || null },
    rows: [...made.byId.values()],
    trace: run.trace || [],
  };
}

// The short keys he asked for, with the long ones still accepted so an older reply shape cannot break.
function normaliseOrder(j) {
  const items = Array.isArray(j.i) ? j.i : (Array.isArray(j.items) ? j.items : []);
  const recs = Array.isArray(j.rec) ? j.rec : (Array.isArray(j.recommendations) ? j.recommendations : []);
  return {
    reply: String(j.r != null ? j.r : (j.reply || '')).trim(),
    items: items.map((it) => ({ product_id: it.id != null ? it.id : it.product_id, qty: it.qty })),
    recommendations: recs.map((rc) => ({ product_id: rc.id != null ? rc.id : rc.product_id, reason: rc.reason || '' })),
  };
}

// A line's quantity has to be a number the customer actually said. In the 10:31 test the recognizer turned
// خمسة into 500 and the model answered 2 for it, and that 2 became a price on the invoice. So the spoken words
// are the only source of a quantity: a line whose quantity the words do not carry is held out of the invoice
// and comes back as a question about the item and the quantity together. No guess, no clamp, no default of one.
// Phonetic normalisation for matching a spoken name against a catalogue name: أإآ to ا, ة to ه, ى to ي, ؤ to و,
// ئ to ي, doubled و collapsed, everything that is not Arabic or a digit dropped, whitespace collapsed. There is
// deliberately no letter-for-letter rewriting beyond those: an earlier draft turned كريم into كول, which would
// have corrupted every cream in the catalogue.
const AR_STRIP = /[\u064B-\u0652\u0670\u0640]/g;
function normPhon(x) {
  return String(x == null ? '' : x).replace(AR_STRIP, '')
    .replace(/[\u0623\u0625\u0622]/g, '\u0627')
    .replace(/\u0629/g, '\u0647')
    .replace(/\u0649/g, '\u064A')
    .replace(/\u0624/g, '\u0648')
    .replace(/\u0626/g, '\u064A')
    .replace(/[\u0660-\u0669]/g, (d) => String(d.codePointAt(0) - 0x660))
    .replace(/\u0648{2,}/g, '\u0648')
    .replace(/[^\u0621-\u064A0-9 ]/g, ' ')
    .replace(/\s+/g, ' ').trim();
}
// Dice over character bigrams: two spellings of the same drug share most of their bigrams, two different drugs
// do not.
function dice(a, b) {
  const grams = (t) => { const u = String(t).replace(/\s+/g, ''); const g = []; for (let i = 0; i < u.length - 1; i++) g.push(u.slice(i, i + 2)); return g.length ? g : (u ? [u] : []); };
  const A = grams(a), B = grams(b);
  if (!A.length || !B.length) return 0;
  const m = new Map();
  for (const g of A) m.set(g, (m.get(g) || 0) + 1);
  let hit = 0;
  for (const g of B) { const c = m.get(g) || 0; if (c > 0) { hit++; m.set(g, c - 1); } }
  return (2 * hit) / (A.length + B.length);
}
// Fractions said by weight; the counted numbers are NUM_WORDS above, already normalised the same way.
const FRACTIONS = { 'نص': 0.5, 'ربع': 0.25 };
const QTY_MAX = 20;
const NAME_MIN = 0.55;
const qtyValue = (tk) => {
  if (tk == null) return null;
  if (FRACTIONS[tk] != null) return FRACTIONS[tk];
  if (NUM_WORDS[tk] != null) return NUM_WORDS[tk];
  const d = String(tk).match(/^([0-9]+)$/);
  return d ? Number(d[1]) : null;
};
// What the customer actually said about one catalogue row: the name as heard, how close it is to the row, and the
// number sitting next to it. A quantity is only usable when it is a whole number from 1 to 20 - a big odd number
// is a misheard number or a dose read out as a count - and a name is only usable when it is close enough.
// The words that turn a number into part of the product's own name: a strength, a dose, or a pill's form.
// A container word is deliberately not in here - "٢ علبة" is a quantity, "٢٠ قرص" is what the box holds.
// The strength he said is part of which medicine he means, so a retry that drops the words around it must not
// drop it too: "ارموويك 50 مجم" relaxed to "ارموويك" answered the 150. The number is a modifier to the
// matcher, but it is the product to the customer.
function withStrength(text, from) {
  let out = text;
  const w = strengthIn(from);
  if (w && !strengthIn(out)) out = `${out} ${w.value} ${w.unit}`;
  const k = packIn(from);
  if (k != null && packIn(out) == null) out = `${out} ${k} قرص`;
  return out;
}
// A pack count is how many tablets the box holds, and it is part of which pack he means: بيوريفامين 200مجم
// comes as a 10-tablet pack and a 20-tablet pack, and "20 قرص" asked for the second one.
const PACK_RE = /(\d+)\s*(كبسولات|كبسوله|كبسولة|كبسول|اقراص|أقراص|قرص|امبولات|أمبولات|امبول|أمبول|فيال|تحاميل|لبوس|اكياس|أكياس|فوار)/;
function packIn(text) {
  const m = westernDigits(text).match(PACK_RE);
  return m && Number(m[1]) >= 10 ? Number(m[1]) : null;
}
function packOk(want, row) {
  if (want == null) return true;
  const has = packIn(norm(`${row.name_ar || ''} ${row.name_en || ''}`));
  return has == null || has === want;
}
// A strength is a number and its unit: "50 مجم", "500 مل", "1 جم". It is part of what a medicine is, so a row
// that states a different strength of the same unit is a different product, not a substitute for it.
// The units a strength is written in, folded to one spelling each. A percentage and a microgram are strengths
// too: a 0.5% eye drop and a 5% one are different medicines, and the first version of this guard could not see
// either, so it let one stand in for the other. The pattern carries no g flag: this regex is also used with
// .test(), and a global regex remembers its last match, which made the next read of a name start mid-string.
const STRENGTH_RE = /(\d+(?:\.\d+)?)\s*(مجم|ملجم|ملغم|ملغ|مليجرام|ملجرام|مج|mg|مكجم|ميكروجرام|mcg|مل|ملي|ml|جم|جرام|gm|g|%|٪)(?![\p{L}\p{N}])/iu;
const STRENGTH_UNIT = { مجم: 'مجم', ملجم: 'مجم', ملغم: 'مجم', ملغ: 'مجم', ملجرام: 'مجم', مليجرام: 'مجم', مج: 'مجم', mg: 'مجم', مكجم: 'مكجم', ميكروجرام: 'مكجم', mcg: 'مكجم', مل: 'مل', ملي: 'مل', ml: 'مل', جم: 'جم', جرام: 'جم', gm: 'جم', g: 'جم', '%': '%', '٪': '%' };
// Every strength a text states, in order: «20مجم/2مل» is two of them.
function strengthsIn(text) {
  const t = westernDigits(text).toLowerCase().replace(/[أإآ]/g, 'ا');
  const out = [];
  // A fresh global copy per read: the shared pattern above is also used with .test(), and a global regex that
  // remembers its last match would skip the first strength of the next name.
  const re = new RegExp(STRENGTH_RE.source, 'giu');
  for (const m of t.matchAll(re)) out.push({ value: Number(m[1]), unit: STRENGTH_UNIT[m[2]] || m[2] });
  return out;
}
function strengthIn(text) {
  const all = strengthsIn(text);
  return all.length ? all[0] : null;
}
// A strength said without its unit: "ارموويك 50". Only the catalogue can say whether that number is a
// strength, so the number is handed over and the rows decide - a number no row carries as a dose is not a
// strength, and a size in a clothing shop is never one.
function bareStrengthIn(text) {
  const t = westernDigits(text);
  if (strengthsIn(t).length) return null;
  const bare = t.match(/([\p{L}]{3,})\s+(\d{2,4})(?![\d٠-٩])(?!\s*(?:شريط|علبة|علبه|كرتونة|باكيت|زجاجة|كيس|قطعة|مقاس))/u);
  if (!bare) return null;
  const v = Number(bare[2]);
  if (v > 20 && v <= 1000) return { value: v, unit: 'مجم', assumed: true };
  return null;
}
// The strength to filter on: the one he said with a unit, or the bare number when the rows carry it as a
// strength. Without rows, a bare number is nothing.
function strengthAsk(text, rows) {
  const said = strengthIn(text);
  if (said) return said;
  const bare = bareStrengthIn(text);
  if (!bare) return null;
  return (rows || []).some((r) => strengthIsTheName(r, bare.value)) ? bare : null;
}
function strengthOf(hay) { return strengthIn(hay); }
// An ask can state more than one strength: «دكستروز 5% محلول 1000 مل» is a 5% solution AND a litre, and the row
// with 5% in a 500 ml bag is another product. The first strength is decided by strengthOk above; each further one
// is enforced when the row states a strength in that same unit (a row that says nothing in that unit is not
// contradicted), so «20% ... 500 مل» no longer answers with the 250 ml bag.
function extraStrengthsOk(text, row) {
  const asked = strengthsIn(text).slice(1);
  if (!asked.length) return true;
  const has = strengthsIn(norm(`${row.name_ar || ''} ${row.name_en || ''}`));
  return asked.every((w) => {
    const sameUnit = has.filter((h) => h.unit === w.unit);
    return !sameUnit.length || sameUnit.some((h) => h.value === w.value);
  });
}
// A row that states no strength at all is not contradicted by the ask, so it stays. A row that states strengths
// has to state the one asked for: «فيزرت 100 مجم» is not «فيزرت 50 مجم», and not «فيزرت 150 مجم» either. All the
// strengths in the name are read, not only the first, so «شراب 5 مل 100 مجم» still answers «100 مجم».
function strengthOk(want, row) {
  if (!want) return true;
  const has = strengthsIn(norm(`${row.name_ar || ''} ${row.name_en || ''}`));
  if (!has.length) return true;
  // When the unit was not said ("ارموويك 50") the number is what identifies the medicine.
  if (want.assumed) return has.some((h) => h.value === want.value);
  return has.some((h) => h.value === want.value && h.unit === want.unit);
}

const PACK_DESCRIPTORS = new Set(['مجم', 'مج', 'جم', 'جرام', 'مل', 'ملي', 'مللي', 'قرص', 'اقراص', 'أقراص', 'كبسول',
  'كبسولات', 'امبول', 'امبولات', 'أمبول', 'أمبولات', 'نقط', 'لبوس', 'فوار', 'اكياس', 'أكياس', 'فيال']);
// The words that name one unit of something. A singular unit word is a quantity of one; a plural is not read
// as a count, so "شرايط" with no number still asks.
const SINGLE_UNITS = ['شريط', 'علبة', 'علبه', 'كرتونة', 'كرتونه', 'باكيت', 'زجاجة', 'زجاجه', 'برطمان', 'كيس'];
function readSpokenLine(row, text) {
  const SPOKEN_SYN = { ميه: 'مياه', مية: 'مياه', حليب: 'لبن', رز: 'ارز', عيش: 'خبز' };
  const toks = normPhon(text).split(' ').filter(Boolean).map((t) => SPOKEN_SYN[t] || t);
  const nameWords = normPhon(row && row.name_ar).split(' ').filter(Boolean);
  const name = nameWords.slice(0, 2).join(' ');
  let best = 0, bestAt = -1, bestTok = '';
  for (let i = 0; i < toks.length; i++) {
    const cands = [toks[i], toks[i + 1] ? toks[i] + ' ' + toks[i + 1] : toks[i]];
    for (const cand of cands) {
      let sc = dice(name, cand);
      if (sc < NAME_MIN && nameWords.includes(toks[i]) && toks[i].length >= 3) sc = Math.max(sc, dice(toks[i], cand));
      if (sc > best) { best = sc; bestAt = i; bestTok = cand; }
    }
  }
  let said = null;
  if (bestAt >= 0) {
    for (const j of [bestAt - 1, bestAt + 1, bestAt - 2, bestAt + 2]) {
      // "وتلاتة دورابيوتيك": the و is the conjunction glued to the count. Only a count BEFORE the name loses its و,
      // so the next item's "وخمسة" is never read as this item's quantity.
      let v = qtyValue(toks[j]);
      if (v == null && j < bestAt && toks[j] && /^و./.test(toks[j])) v = qtyValue(toks[j].slice(1));
      // A number the drug's own name carries is a pack count, a strength or a dose, not a quantity. "20 قرص"
      // in بيوريفامين 200مجم 20 قرص is the box's content; reading it as twenty strips priced 1,260 instead of
      // 63. A number followed by a pill form or a dose unit describes the product; a number followed by a
      // container (علبة، شريط، كرتونة) is how many of them he wants.
      if (v != null && j + 1 < toks.length && PACK_DESCRIPTORS.has(toks[j + 1])) v = null;
      if (v != null) { said = v; break; }
    }
  }
  // "شريط" on its own is one strip: the customer named the product and the unit he buys it in, and the pack
  // count in the product's own name is not his quantity. Without this the turn asked "how many?" for a
  // sentence that already said it, and the number in the name was the only number in the sentence.
  if (said == null && SINGLE_UNITS.some((u) => toks.includes(u))) said = 1;
  const qtyOk = said != null && Number.isInteger(said) && said >= 1 && said <= QTY_MAX;
  const nameOk = best >= NAME_MIN;
  const reason = !nameOk ? 'name' : (!qtyOk ? (said == null ? 'qty_missing' : 'qty_unclear') : null);
  return { confident: nameOk && qtyOk, nameScore: Math.round(best * 100) / 100, spokenName: bestTok, spokenQty: said, reason };
}
// One spoken item decided against the rows the index returned. Pure, so the rule can be proved without a model
// call or a database: a whole number from 1 to 20 and a name close enough, or it goes to review with a reason and
// the closest row. Nothing here ever becomes a basket line on a guess.
const FORM_WORDS = new Set(['كريم','جل','سبراي','مرهم','شراب','نقط','اقراص','قرص','كبسول','كبسولات','فوار','لبوس','حقن','امبول','مج','مجم','جم','مل','ملي','جرام']);
// The words that say how big a pack is or what shape it comes in. None of them names a medicine: two
// different drugs share "100 مجم" every day of the week. They are stripped before two names are compared, so
// a dose can never be the thing that makes one product answer for another.
const NOT_NAME = new Set([...FORM_WORDS, 'مليجرام', 'ميكروجرام', 'وحده', 'وحدة', 'شريط', 'شرايط', 'علبه', 'علبة',
  'كرتونه', 'كرتونة', 'فيال', 'امبولات', 'أمبول', 'أمبولات', 'اكياس', 'أكياس', 'بخاخ', 'قطره', 'قطرة', 'جرعه',
  'جرعة', 'نقطه', 'نقطة', 'تحاميل', 'باكيت', 'برطمان', 'زجاجه', 'زجاجة']);
// The name words of a sentence: what is left after the numbers and the pack words go. An ask with no name word
// names no product - it names a shelf or a complaint - and is answered exactly as it was before.
function nameWordsOf(text) {
  return normPhon(String(text || '')).split(' ').filter((t) => t && t.length >= 2 && !NOT_NAME.has(t) && !/[0-9٠-٩]/.test(t));
}
// Does the row's own name share a word with what was said? A brand heard slightly differently still shares
// letters; a different drug with the same dose shares none. This is the rule the owner set after «فيزرت 100
// مجم» answered «سيلوميباتال 100 مجم»: a dose alone is never a match, and at a pharmacy a wrong drug is worse
// than "not available".
function sharesName(ask, row) {
  const said = nameWordsOf(ask);
  if (!said.length) return true;
  const words = normPhon(`${row.name_ar || ''} ${row.name_en || ''}`).split(' ').filter(Boolean);
  // Every spelling of the word counts: «ميه» and «مياه» are the same water, and the token scorer already
  // knows those pairs, so the gate uses the same list instead of a stricter rule of its own.
  return said.some((w) => [w, ...variants(w)].some((v) => v && words.some((h) => h.includes(v) || (h.length >= 3 && v.includes(h)) || dice(v, h) >= 0.7)));
}
// The form a medicine comes in, said as one of a group of words. A cream is not a tablet and a syrup is not a
// capsule: at a pharmacy the form is part of what the medicine is, exactly like its strength.
const FORM_GROUPS = [
  ['قرص', 'اقراص', 'أقراص', 'حبوب'],
  ['كبسول', 'كبسولات', 'كبسوله', 'كبسولة'],
  ['شراب', 'سائل', 'شرب'],
  ['كريم'], ['مرهم'], ['جل'], ['سبراي', 'بخاخ', 'بخاخات', 'سبري'], ['نقط', 'قطرة', 'قطره'], ['فوار'],
  ['لبوس', 'تحاميل', 'تحميله'], ['امبول', 'أمبول', 'حقن'], ['فيال'],
];
function formIn(text) {
  const t = norm(text);
  for (const g of FORM_GROUPS) if (g.some((w) => t.includes(norm(w)))) return g[0];
  return null;
}
function hasForm(row, form) {
  const group = FORM_GROUPS.find((g) => g[0] === form) || [form];
  const hay = norm(`${row.name_ar || ''} ${row.name_en || ''}`);
  return group.some((w) => hay.includes(norm(w)));
}

const coreOf = (spoken) => normPhon(spoken).split(' ').filter((t) => t && !FORM_WORDS.has(t) && !/[0-9٠-٩]/.test(t));
function decideMatch(spoken, qty, rows) {
  const name = normPhon(spoken).split(' ').filter(Boolean).slice(0, 2).join(' ');
  // The core drug name is what was said minus its form words: a hearing artefact like "كريم" must not pick the
  // product. When the catalogue holds several forms or strengths under that core name, nothing is pinned to one:
  // the line goes to review with every form as an option.
  const coreToks = coreOf(spoken);
  if (coreToks.length === 1) {
    const fam = (rows || []).filter((r) => dice(coreToks[0], normPhon(String(r.name_ar || '')).split(' ')[0] || '') >= 0.85);
    const seen = new Set();
    const options = fam.filter((r) => !seen.has(r.id) && seen.add(r.id)).slice(0, 6).map((r) => ({ id: r.id, name: r.name_ar, price_cents: r.price_cents, merchant_id: r.merchant_id }));
    if (options.length > 1) {
      return { status: 'review', reason: 'several_forms', closest: { name: options[0].name, score: 1 }, options, spoken_name: spoken, spoken_qty: qty, row: null };
    }
  }
  let best = null, bestScore = 0;
  for (const r of rows || []) {
    const sc = dice(name, normPhon(String(r.name_ar || '')).split(' ').filter(Boolean).slice(0, 2).join(' '));
    if (sc > bestScore) { bestScore = sc; best = r; }
  }
  const score = Math.round(bestScore * 100) / 100;
  const q = Number(qty);
  // **الوزن الكسري (٢٤ ديسمبر).** «نص كيلو جبنة» و«ربع كيلو لانشون» كميات كسرية على صنف بيتوزن، والعدد
  // الصحيح شرط على اللي بيتعدّ بس. الحارس القديم كان بيرفض ٠.٥ كـ«كمية مش واضحة» فالبند كان بيروح مراجعة.
  // الوحدة لازم تكون وزن/حجم صافي («كيلو»، «كجم»، «لتر») — مش عبوة بحجمها («50 جم»): عبوة شيبسي
  // ٥٠ جم بتتعدّ، ومحدش بيشتري نص عبوة. الحارس القديم كان بيمسك «جم» جوه «50 جم» وده كان هيسمح بكسر.
  const weighedRow = !!best && /^(كيلو|كيلوغرام|كيلوجرام|كجم|كج|لتر|جرام|ملي)$/.test(String(best.unit || '').trim());
  const qtyOk = Number.isFinite(q) && (weighedRow ? (q >= 0.05 && q <= QTY_MAX) : (Number.isInteger(q) && q >= 1 && q <= QTY_MAX));
  const nameOk = !!best && bestScore >= NAME_MIN;
  const closest = best ? { name: best.name_ar, score } : null;
  // The whole spoken name is compared, not its first two words. A spoken name that is a prefix of a longer,
  // different product ("cream" against "massage cream") is not that product: the row may carry extra words only
  // when they are a size, a count or a dosage form.
  // **كلمات العبوة مش هوية (٢٤ ديسمبر).** «سكر زيزي» قصاد «سكر زيزي - 1 كجم» كان بيتقرا «اسم أطول» ويترفض،
  // فنفس البند اللي المسار الفردي بيضيفه كان بيروح مراجعة في المسار البديل. الحجم والوحدة بيوصفوا العبوة،
  // مش الصنف — فبيتشالوا من مقارنة الاسم الزايد زي أي كلمة شكل أو جرعة.
  const FORM = new Set(['مجم','مج','جم','جرام','كبسول','كبسولات','قرص','اقراص','أقراص','امبول','أمبولات','امبولات','حقن','شراب','نقط','اقراص','مل','ملي','لبوس','فوار','شريط','علبة',
    'كجم','كج','كيلو','كيلوجرام','كيلوغرام','لتر','ليتر','عبوة','عبوه','كيس','اكياس','أكياس','باكو','زجاجه','زجاجة','ازاز','برطمان','قطعة','قطعه','حبة','حبه']);
  const sp = new Set(normPhon(spoken).split(' ').filter(Boolean));
  const extra = best ? normPhon(String(best.name_ar || '')).split(' ').filter((t) => t && !sp.has(t) && ![...sp].some((x) => dice(x, t) >= 0.8) && !/[0-9٠-٩]/.test(t) && !FORM.has(t)) : [];
  const fullOk = !best || extra.length === 0 || sp.size >= normPhon(String(best.name_ar || '')).split(' ').filter(Boolean).length;
  if (nameOk && !fullOk) return { status: 'review', reason: 'longer_name', closest, spoken_name: spoken, spoken_qty: qty, row: best };
  if (!nameOk) return { status: 'review', reason: best ? 'name' : 'not_available', closest, spoken_name: spoken, spoken_qty: qty, row: null };
  // The strength he said is part of which pack he means: «فيزرت 100» is not the 50 mg pack, and «ارموويك 50»
  // is not the 150. A row that states a strength the sentence contradicts is held for review, never confirmed.
  // A number that counts the box's contents (20 قرص) is the pack, not the strength, and is not read as one.
  const rowStrength = best ? strengthOf(normPhon(String(best.name_ar || ''))) : null;
  if (rowStrength) {
    const saidText = normPhon(spoken);
    const rowText = normPhon(String(best.name_ar || ''));
    // "20 قرص" counts the box's contents and is the pack, not the strength.
    const PACK_AFTER = /^\s*(كبسول|كبسوله|كبسولة|كبسولات|قرص|اقراص|أقراص|امبول|امبولات|أمبول|فيال|لبوس|اكياس|أكياس|فوار)/;
    const nums = [...saidText.matchAll(/(\d+)\s*(\S*)/g)].map((m) => ({ n: Number(m[1]), next: m[2] || '' }));
    const clash = nums.some((x) => x.n >= 10 && !PACK_AFTER.test(x.next)
      && x.n !== Number(rowStrength.value)
      && !new RegExp(`(^|\\s)${x.n}(\\s|$)`).test(rowText));
    if (clash) return { status: 'review', reason: 'strength', closest, spoken_name: spoken, spoken_qty: qty, row: best };
  }
  // And the row has to share a name word with what was said. A dose is not a name.
  if (best && !sharesName(spoken, best)) {
    return { status: 'review', reason: 'name', closest, spoken_name: spoken, spoken_qty: qty, row: null };
  }
  if (!qtyOk) return { status: 'review', reason: qty == null || qty === '' ? 'qty_missing' : 'qty_unclear', closest, spoken_name: spoken, spoken_qty: qty, row: best };
  return { status: 'confirmed', reason: null, closest, spoken_name: spoken, spoken_qty: q, row: best, qty: q };
}
// The whole decision in one pure step so it can be replayed on a captured extraction with no model call. Every
// spoken item ends up in exactly one place: on the invoice, or in review with the reason. When the two guards
// disagree (the name guard says yes, the spoken-line check says no) the line is held for review, never dropped.
function runVoiceFlow(ex, rowsFor, ctx) {
  const confirmed = [];
  const review = [];
  const decisions = [];
  for (const it of ex.items) {
    const d = decideMatch(it.spoken_name, it.qty, rowsFor(it.spoken_name));
    decisions.push({ spoken_name: it.spoken_name, qty: it.qty, status: d.status, reason: d.reason, closest: d.closest, options: d.options || undefined });
    if (d.status === 'confirmed') confirmed.push({ ...d.row, qty: d.qty, _spoken: it.spoken_name });
    else review.push({ spoken_name: it.spoken_name, spoken_qty: it.qty, reason: d.reason, closest: d.closest, options: d.options || undefined, product_id: d.row ? d.row.id : undefined, merchant_id: d.row ? d.row.merchant_id : undefined, name: d.options ? it.spoken_name : (d.row ? d.row.name_ar : (d.closest && d.closest.name) || it.spoken_name), source: 'match' });
  }
  const c = { ...ctx, text: ex.transcript, store_hint: ex.store_hint };
  // **كل سطر بيتحاكم على كلامه هو (٢٤ ديسمبر).** `invoiceFromOrder` بيقرا الرقم والاسم من نص الجملة؛
  // في جملة فيها أكتر من بند، نص الجملة كلها مش بيوصف السطر — فكل سطر بياخد الكلام اللي اتقال عنه هو.
  const inv = invoiceFromOrder(confirmed, { items: confirmed.map((r) => ({ product_id: r.id, qty: r.qty, spoken: r._spoken || null })), recommendations: [] }, c);
  const onInvoice = new Set(inv.items.map((i) => String(i.product_id)));
  const heldIds = new Set((inv.held || []).map((h) => String(h.product_id)));
  for (const h of inv.held || []) {
    const src = confirmed.find((r) => String(r.id) === String(h.product_id));
    review.push({ spoken_name: (src && src._spoken) || h.spoken_name, spoken_qty: h.spoken_qty, reason: h.reason || 'line_check', closest: h.closest, product_id: h.product_id, merchant_id: h.merchant_id, name: h.name, source: 'line_guard' });
  }
  for (const r of confirmed) {
    if (!onInvoice.has(String(r.id)) && !heldIds.has(String(r.id))) {
      review.push({ spoken_name: r._spoken, spoken_qty: r.qty, reason: 'line_check', closest: { name: r.name_ar, score: null }, product_id: r.id, merchant_id: r.merchant_id, name: r.name_ar, source: 'line_guard' });
    }
  }
  return { decisions, invoice: inv, review };
}
// The live voice order: an extraction (from the model, or a mock) goes through the same pure flow the proof
// route uses and comes back in the shape the app already renders (items, held, totals). Lines that are not a
// confirmed match never reach items; they come back in held (with every form as options when the core name has
// several) or in missing (nothing close in the catalogue). No model call happens here.
async function voiceOrder(env, ex, caller, search) {
  const find = search || ((n) => searchProducts(env, n, 8));
  if (strengthOnlyAsk(ex.transcript)) return strengthOnlyQuestion(ex.transcript, find);
  const rowsBy = {};
  // A word the spelling list knows («كليرار» → «كلير اير») is the customer's own name for the row, said in another
  // spelling. The list's rows answer it, in its order, so the line is the same row the card draws.
  const brandOf = {};
  for (const it of ex.items) {
    if (!it.spoken_name) { rowsBy[it.spoken_name] = []; continue; }
    // The family is looked up by the core drug name, so every form under it comes back, then by the full spoken
    // name for the rest. A search on "name + form word" alone would only return the forms that carry that word.
    const core = coreOf(it.spoken_name);
    const a = core.length === 1 ? await find(core[0]) : [];
    // **نداء واحد مش اتنين (٢٤ ديسمبر).** نفس الاسم كان بيتنادى مرتين على نفس الفهرس: مرة بـ`find`
    // ومرة بـ`brandOut`. النداء اللي معاه `brandOut` بيرجّع نفس الصفوف وبيعلّم الماركة كمان، فالتاني اتشال
    // والنتيجة زي ما هي بالحرف. (البحث المخصص اللي بيتسلّم من بره لسه بياخد نداءه لوحده.)
    const one = {};
    const b = search ? await find(it.spoken_name) : await searchProducts(env, it.spoken_name, 8, { brandOut: one });
    const brandRows = search ? await searchProducts(env, it.spoken_name, 8, { brandOut: one }) : b;
    const seen = new Set();
    rowsBy[it.spoken_name] = [...a, ...b].filter((r) => !seen.has(r.id) && seen.add(r.id));
    if (one.brand && brandRows.length) { brandOf[it.spoken_name] = one.brand; rowsBy[it.spoken_name] = brandRows; }
  }
  const ctx = await orderContext(env, caller);
  const f = runVoiceFlow(ex, (n) => rowsBy[n] || [], ctx);
  const inv = f.invoice;
  const held = f.review.filter((r) => r.product_id || (r.options && r.options.length));
  const missing = f.review.filter((r) => !(r.product_id || (r.options && r.options.length))).map((r) => r.spoken_name);
  const allLines = inv.items;
  // A line the spelling list resolved is offered, not added: the row is the brand's first (the one the card draws),
  // it goes to `suggested`, and the basket stays exactly as it was until he says yes.
  const suggested = [];
  const lines = [];
  for (const l of allLines) {
    const k = Object.keys(brandOf).find((n) => (rowsBy[n] || []).some((r) => String(r.id) === String(l.product_id)));
    if (k) suggested.push({ product_id: l.product_id, merchant_id: l.merchant_id || null, name: l.name, price: l.price,
      qty: l.qty || 1, unit: l.unit || '', merchant_name: l.merchant_name || '', brand: brandOf[k].brand });
    else lines.push(l);
  }
  const askLines = held.map((h) => h.name || h.spoken_name);
  const ask = held.length ? `محتاج أتأكد من: ${askLines.join('، ')}.` : '';
  const gone = missing.length ? ` مش لاقي: ${missing.join('، ')}.` : '';
  const head = lines.length ? lines.map((i) => `${i.name} ${i.qty}`).join('، ') : '';
  // The order is read back with its items and the total the invoice itself computed, then it waits for him:
  // nothing is placed from this sentence.
  const totalLine = lines.length ? ` الإجمالي ${money(inv.cashToPay)} جنيه.` : '';
  const offerLine = (suggested.length && !lines.length)
    ? `لقيت ${suggested[0].name} بـ${money(suggested[0].price)} جنيه${suggested[0].merchant_name ? ' عند ' + suggested[0].merchant_name : ''}. مقترح، مش في السلة: تحب أضيفه؟`
    : '';
  const answer = lines.length ? `${head}.${totalLine} ${CONFIRM_LINE} لو عاجبك. ${ask}${gone}`.trim()
    : (offerLine || (`${ask}${gone}`.trim() || 'مفيش الحاجة دي عندنا.'));
  return {
    mode: lines.length ? 'search' : 'question', intent: 'search', answer,
    confirm_line: lines.length ? CONFIRM_LINE : null, needs_confirm: !!lines.length,
    merchant: inv.merchant, merchants: inv.shops, items: lines, held, missing,
    total: lines.length ? inv.goods : 0, cashback: lines.length ? inv.cashback : 0, show_cashback: inv.show_cashback, delivery_fee: inv.delivery,
    wallet_used: inv.walletUsed, cash_goods: inv.cashGoods, cash_to_pay: inv.cashToPay, results: lines,
    options: [], recommendations: [], suggested, transcript: ex.transcript, store_hint: ex.store_hint,
    // No prepared order comes out of this flow, and `intent` is what the screen reads to draw the order card: a
    // bare word here drew an empty «راجع طلبك ٠ منتجات» under an answer that had just offered a row.
    intent: null,
    decisions: f.decisions, model_tokens: ex.usage || null,
  };
}
const isMedical = (row) => !!row && (row.merchant_sector === 'pharmacy' || row.merchant_sector === 'lab');

// Every number on the invoice comes from here, from the catalogue rows and the settings table. One picked
// row is one line: three things asked for in one breath are three lines with their own qty and their own
// price. Going through the single-shop basket here was what collapsed them - every pick carried the same ask
// index and the builder keeps one line per ask.
// A strength said without its unit is still a strength. "ارموويك 50" is the 50 mg row, not fifty boxes: when the
// number he said sits in the product's own name right before a dose unit, the name is what he means and the
// line is one pack. This is the same rule as the pack count, one step further out.
function strengthIsTheName(row, n) {
  if (n == null) return false;
  const num = String(Number(n));
  const name = String((row && (row.name_ar || row.name_en)) || '');
  const re = new RegExp(`(^|[^\\d])${num.replace('.', '\\.')}\\s*(مجم|ملجم|مج|مل|جم|جرام|mg|ml|g)(?![\\p{L}\\p{N}])`, 'u');
  return re.test(name);
}

// The sentence's "and" arrives glued to the word after it: «سكر وشاي» reads back as «وشاي». The letter is cut
// only when what is left is a word this row actually carries, so «ورق عنب» keeps its و.
function spokenClean(w, rowName) {
  const s = String(w || '').trim();
  const cut = s.replace(/^و(?=[\p{L}])/u, '').trim();
  if (cut === s || cut.length < 2) return s;
  return norm(String(rowName || '')).includes(norm(cut)) ? cut : s;
}


function invoiceFromOrder(rows, order, ctx) {
  const byId = new Map(rows.map((r) => [String(r.id), r]));
  const picked = [];
  const held = [];
  const guardQty = ctx && typeof ctx.text === 'string';
  for (const it of (order.items || []).slice(0, 12)) {
    const row = byId.get(String(it && it.product_id));
    if (!row) continue; // an id the catalogue never sent is not a line
    // A weighed row is sold by its own unit ("ربع كيلو"), so half a kilo is 2 and 750 grams is 3. Anything
    // counted stays a whole number: 1.4 boxes is not an order.
    const weighed = /كجم|كيلو|جرام|جم|لتر|ملي|مل/.test(String(row.unit || ''));
    const raw = Number(it.qty);
    const qty = weighed
      ? Math.max(0.05, Math.min(20, Math.round((Number.isFinite(raw) && raw > 0 ? raw : 1) * 1000) / 1000))
      : Math.max(1, Math.min(20, Math.round(Number(it.qty) || 1)));
    // The customer's own words decide whether this line can be invoiced at all: the name has to be close enough
    // to what the catalogue holds, and the number sitting next to it has to be a whole number from 1 to 20. When
    // either is not there the line leaves the invoice, comes back for review with no substitute attached, and
    // says why.
    // A medicine keeps the strength and the form that were said. A row of the same name at another strength, or
    // in another form, is a different medicine - not a substitute - so it leaves the invoice for review instead
    // of being invoiced on a guess. Only a row that states a strength is judged, and only when the sentence
    // states one too: a row that names no strength is not contradicted by silence.
    // The guard covers the line this turn added. A line the basket already held was read back and agreed to in
    // an earlier turn, and the sentence being said now says nothing about it.
    if (guardQty && isMedical(row) && !(ctx && ctx.preIds && ctx.preIds.indexOf(String(row.id)) >= 0)) {
      const rowS = strengthOf(norm(`${row.name_ar || ''} ${row.name_en || ''}`));
      const saidS = strengthAsk(String(ctx.text || ''), rows);
      if (rowS && saidS && !strengthOk(saidS, row)) {
        held.push({
          product_id: row.id, merchant_id: row.merchant_id, name: row.name_ar, acceptedInInvoice: false, needsReview: true,
          reason: 'strength', spoken_name: String(ctx.text || '').slice(0, 40), spoken_strength: `${saidS.value} ${saidS.unit}`,
          row_strength: `${rowS.value} ${rowS.unit}`,
        });
        continue;
      }
      const saidF = formIn(String(ctx.text || ''));
      if (saidF && !hasForm(row, saidF)) {
        held.push({
          product_id: row.id, merchant_id: row.merchant_id, name: row.name_ar, acceptedInInvoice: false, needsReview: true,
          reason: 'form', spoken_name: String(ctx.text || '').slice(0, 40), spoken_form: saidF,
        });
        continue;
      }
    }
    let saidQty = null;
    const before = !!(ctx && ctx.preIds && ctx.preIds.indexOf(String(row.id)) >= 0);
    if (guardQty && !before) {
      // كلام السطر نفسه لو موجود (بند من جملة متعددة)، وإلا نص الجملة زي الأول
      const sp = readSpokenLine(row, (it && it.spoken) || ctx.text);
      // **الكمية اللي جاية من التحليل مش «ناقصة» (٢٤ ديسمبر).** في جملة متعددة، كلام السطر هو اسمه بس
      // («سكر زيزي») من غير رقم — والرقم جه من النداء الواحد ومتحقق قبل كده (١ لـ٢٠). «مفيش رقم في
      // كلامه» مش سبب مراجعة لو الكمية معروفة.
      const perLineQty = (it && it.spoken && sp.reason === 'qty_missing' && Number(it.qty) > 0) ? Number(it.qty) : null;
      if (!sp.confident && perLineQty == null) {
        held.push({
          product_id: row.id, merchant_id: row.merchant_id, name: row.name_ar, acceptedInInvoice: false, needsReview: true,
          suggestedAlternative: null, reason: sp.reason, spoken_name: spokenClean(sp.spokenName, row.name_ar),
          spoken_qty: sp.spokenQty, closest: { name: row.name_ar, score: sp.nameScore },
        });
        continue;
      }
      // The spoken number, not the model's: readSpokenLine reports it as spokenQty, and `sp.qty` was
      // undefined, so every line quietly kept the model's quantity instead of the one the customer said.
      saidQty = perLineQty != null ? perLineQty : sp.spokenQty;
    }
    // A confident spoken count is the quantity on the line: it is the number the customer said next to this
    // product, not one the model supplied on its own.
    // A number that is the drug's own strength is not a count: "ارموويك 50" is one pack of the 50 mg row.
    const lineQty = saidQty != null ? (strengthIsTheName(row, saidQty) ? 1 : saidQty) : qty;
    if (picked.some((p) => String(p.id) === String(row.id))) {
      const same = picked.find((p) => String(p.id) === String(row.id));
      same.qty = Math.max(same.qty, lineQty);
      continue;
    }
    picked.push({ ...row, qty: lineQty });
  }
  // No substitute for a medicine, ever: an out-of-stock medicine says it is not available and stops. So a
  // recommendation is dropped outright when the basket or the recommended row is a pharmacy or a lab.
  const recs = [];
  const anyMedical = picked.some(isMedical) || (ctx && ctx.store_hint === 'pharmacy');
  for (const rc of (order.recommendations || []).slice(0, 3)) {
    const row = byId.get(String(rc && rc.product_id));
    if (!row || isMedical(row) || anyMedical) continue;
    if (!picked.some((p) => String(p.id) === String(row.id))) recs.push({ row, reason: String(rc.reason || '').slice(0, 80) });
  }
  // The line says the weight in kilos when the row is sold by weight: three of a quarter-kilo pack is 750 جم,
  // and that is what the customer asked for and what he should see on the invoice.
  const weightText = (p) => {
    const own = gramsInName(String(p.unit || '')) ?? gramsInName(`${p.name_ar || ''} ${p.name_en || ''}`);
    if (own == null) return null;
    const grams = Math.round(own * p.qty);
    return grams >= 1000 ? `${Math.round((grams / 1000) * 100) / 100} كجم` : `${grams} جم`;
  };
  const items = picked.map((p) => ({
    product_id: p.id, merchant_id: p.merchant_id, name: p.name_ar, name_en: p.name_en, qty: p.qty, unit: p.unit,
    variant_id: p.variant_id || null, size: p.size || null,
    qty_text: weightText(p),
    price: p.price_cents, line_total: lineCents(p.price_cents, p.qty),
    merchant: p.merchant_name, image_url: p.image_url, emoji: p.emoji,
    price_on_request: p.price_on_request ? 1 : 0, fixed_from: null,
    cashback_kind: p.cashback_kind || null, cashback_value: p.cashback_value == null ? null : Number(p.cashback_value),
    cat_cashback_kind: p.cat_cashback_kind || null, cat_cashback_value: p.cat_cashback_value == null ? null : Number(p.cat_cashback_value),
    cashback_bp: p.cashback_bp == null ? null : Number(p.cashback_bp),
  }));
  const goods = items.reduce((a, i) => a + i.line_total, 0);
  const wallet = Math.max(0, Number(ctx.wallet_cents) || 0);
  const walletUsed = Math.min(wallet, goods);
  const cashGoods = goods - walletUsed;
  const delivery = goods ? (ctx.pass ? 0 : ctx.delivery_fee) : 0;
  const cashToPay = cashGoods + delivery;
  // Per line, on the goods, scaled to the share actually paid in cash - the same rule the order uses.
  // Each line falls back to its own shop's rate, so a basket from two shops is not priced at one rate.
  let cbAll = 0;
  const plainByBp = new Map();
  for (const i of items) {
    const bp = Number(i.cashback_bp) || 0;
    if (i.cashback_kind || i.cat_cashback_kind) cbAll += lineCashbackCents({ ...i, line_total_cents: i.line_total }, bp);
    else plainByBp.set(bp, (plainByBp.get(bp) || 0) + (Number(i.line_total) || 0));
  }
  for (const [bp, sum] of plainByBp) cbAll += Math.floor((sum * bp) / 10000);
  const cashback = goods > 0 ? Math.floor((cbAll * cashGoods) / goods) : 0;
  const shops = [...new Set(picked.map((p) => p.merchant_name).filter(Boolean))];
  const first = picked[0] || null;
  return {
    items, recs, held, goods, walletUsed, cashGoods, delivery, cashToPay, cashback, shops,
    merchant: first ? { id: first.merchant_id, name: first.merchant_name } : null,
    show_cashback: first && first.show_cashback == null ? 1 : (first ? first.show_cashback : 1),
  };
}

async function askModel(env, q, hits) {
  const key = env && env.GEMINI_API_KEY;
  if (!key) return null;
  // The rows handed over are the ones the invoice is built from, never the wider search: a sentence that
  // names a product the customer cannot see under it is a price he was told and never charged.
  // The model is whichever one the list reaches: the answer path spends the same allowance as the order
  // path and fails over the same way, so a refused model costs the customer nothing but a moment.
  const facts = hits.slice(0, 6).map((h) => `- ${h.name_ar} | ${money(h.price_cents)} جنيه | ${h.merchant_name}`).join('\n') || '(لا يوجد شيء مطابق على الرف)';
  const body = {
    contents: [{ role: 'user', parts: [{ text: `سؤال العميل: ${q}\n\nالمنتجات المتاحة على الرف:\n${facts}` }] }],
    systemInstruction: { parts: [{ text: 'انت مساعد كاش لوب. رد بجملة أو جملتين بالمصري، من غير مقدمات. اتكلم عن المنتجات اللي في القائمة بس، وبالأسعار اللي فيها بالظبط: ممنوع تذكر أي منتج تاني أو أي سعر تاني، ولا تخترع اسم. لو القائمة فيها منتج واحد اتكلم عنه هو. ما تدّيش نصيحة طبية. لو الزبون سايب حاجة محتاجها (زي رجالي ولا نسائي، أو المقاس)، اسأله سؤال قصير بدل ما تفترض. التخمين غلط والسؤال هو الصح.' }] },
    generationConfig: { temperature: 0.4, maxOutputTokens: 220 },
  };
  const timeout = await modelTimeout(env);
  return withModelChain(env, 'answer', async (model) => {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), timeout);
    try {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify(withThink(body, model)),
        signal: ctl.signal,
      });
      if (!res.ok) return { ok: false, down: res.status === 429 || res.status >= 500, quota: res.status === 429 };
      const data = await res.json();
      const u = (data && data.usageMetadata) || {};
      const text = data && data.candidates && data.candidates[0] && data.candidates[0].content
        && data.candidates[0].content.parts && data.candidates[0].content.parts.map((p) => p.text || '').join('').trim();
      if (!text) return { ok: false, down: false };
      await logTokens(env, model, { prompt: u.promptTokenCount || 0, output: u.candidatesTokenCount || 0, total: u.totalTokenCount || 0 }, 'answer');
      return { ok: true, value: { text, model } };
    } catch (e) {
      // A slow call is a reason to cool this model, not a reason to keep paying it: see timedOut().
      return { ok: false, down: timedOut(e) };
    } finally {
      clearTimeout(timer);
    }
  });
}

// The assistant asks instead of guessing. A question is an answer with nothing in the basket: it says
// what is missing and hands back `pending`, which the app sends with the customer's next message so a
// one-word reply ("رجالي") finishes the request that was started.
function questionOf(answer, extra = {}) {
  return {
    mode: 'question', intent: 'question', answer,
    confirm_line: null, needs_confirm: false, merchant: null, items: [], total: 0,
    cashback: 0, show_cashback: 1, missing: [], results: [], ...extra,
  };
}


// The phone's own recogniser hears "يا كاشلوب" as "لك شروق" and there is no way back from that: only the
// transcript ever reaches us. So the sentence is transcribed from the audio itself, on the same key the
// model already uses, and the app sends the recording instead of the phone's guess.
//
// This is the one place audio comes in, and it is deliberately small: a short clip, a fixed instruction,
// no thinking, and a plain string back. Any failure returns null and the app carries on with what it has.
// The names the recogniser is told to expect. He asked for the catalogue's own drug names to be passed to the
// transcription service so دورابيوتيك and ميوكول come back as themselves instead of near-misses. The service is
// Gemini with the audio inline, so there is no hints parameter: the list goes into the prompt as text. Bounded to
// the 150 pharmacy items with the most orders, so the cost per request stays fixed and small.
const HINT_COUNT = 60;
// ماركات الهايبر بعدد أصغر: الاسم الأول للماركة كفاية («إيفا»، «المراعي»، «جهينه»)، وأكتر من كده
// بيطوّل الـprompt من غير فايدة.
const HYPER_HINT_COUNT = 40;
// The names the recogniser is told to expect, so دورابيوتيك and ميوكول come back as themselves. The service is
// Gemini with the audio inline, so there is no hints parameter: the list goes into the prompt as text.
// What goes in is drug names only. The catalogue files baby formula and consumer goods under the pharmacy as
// well, and a shelf of Aptamil variants is exactly what the hint list must not spend its sixty slots on, so those
// are excluded by name. The catalogue carries no therapeutic-group field (subcategory is empty on every pharmacy
// row), so the spread is by brand family: one name per family before any family gets a second, families ordered by
// how deep the shop stocks them. No assistant lookup log exists to rank real demand, so this is the catalogue's
// own shape; when order lines exist the order count is already the tiebreak inside a family.
// The list is the same for hours at a time, and building it reads the whole pharmacy shelf: 18,000 rows
// on every voice request, which was the single biggest D1 read in the app (1.77M rows in one morning).
// So the built list is kept in settings and rebuilt only when it is stale. Same names, same order.
// v2: اللستة بقت أدوية + ماركات الهايبر. المفتاح القديم كان بيخلي الكاش ٦ ساعات يخدم اللستة القديمة
// بعد التغيير، فالتغيير يبان بعد ٦ ساعات أو بعد إعادة نشر — ولا واحد فيهم قياس.
const HINTS_CACHE_KEY = 'catalog_hints_v2';
const HINTS_TTL_MS = 6 * 3600 * 1000;

async function pharmacyHints(env) {
  try {
    const cached = await env.DB.prepare('SELECT value, note FROM settings WHERE key = ?').bind(HINTS_CACHE_KEY).first();
    const at = cached && cached.note ? Date.parse(cached.note) : 0;
    if (cached && cached.value && Date.now() - at < HINTS_TTL_MS) {
      const list = JSON.parse(cached.value);
      if (Array.isArray(list) && list.length) return list;
    }
  } catch (e) {
    // A cache that cannot be read is not a reason to lose the hints.
  }
  try {
    const r = await env.DB.prepare(
      `SELECT p.name_ar AS name_ar FROM products p
        WHERE p.id IN (
          SELECT MIN(q.id) FROM products q
            JOIN merchants m ON m.id = q.merchant_id
           WHERE m.sector = 'pharmacy' AND q.in_stock = 1 AND COALESCE(q.hidden,0)=0 AND q.category = 'أدوية'
             AND q.name_ar NOT LIKE '%لبن%' AND q.name_ar NOT LIKE '%حليب%' AND q.name_ar NOT LIKE '%حفاض%'
             AND q.name_ar NOT LIKE '%مناديل%' AND q.name_ar NOT LIKE '%شامبو%' AND q.name_ar NOT LIKE '%صابون%'
             AND q.name_ar NOT LIKE '%معجون%'
           GROUP BY substr(q.name_ar, 1, instr(q.name_ar || ' ', ' ') - 1)
           ORDER BY COUNT(*) DESC LIMIT ?)
        ORDER BY p.name_ar`).bind(HINT_COUNT).all();
    const pharm = ((r && r.results) || []).map((x) => String(x.name_ar || '').trim()).filter(Boolean);
    // **ماركات الهايبر بجانب الأدوية (٢٤ ديسمبر).** اللستة كانت أدوية بس، فالموديل بيصحّح «كليرار» → «كلير اير»
    // ومابيعرفش يصحّح «ايفا» ولا «جهينه» ولا «المراعي»، والماركة كانت بترجع زي ما اتسمعت. نفس الاستعلام،
    // قسم تاني، ونفس الشكل: أول كلمة من الاسم (الماركة) بترتيب عدد المنتجات.
    let hyper = [];
    try {
      const hy = await env.DB.prepare(
        `SELECT p.name_ar AS name_ar FROM products p
          WHERE p.id IN (
            SELECT MIN(q.id) FROM products q
              JOIN merchants m ON m.id = q.merchant_id
             WHERE m.sector = 'hyper' AND q.in_stock = 1 AND COALESCE(q.hidden,0)=0 AND q.price_cents > 0
             GROUP BY substr(q.name_ar, 1, instr(q.name_ar || ' ', ' ') - 1)
             ORDER BY COUNT(*) DESC LIMIT ?)
          ORDER BY p.name_ar`).bind(HYPER_HINT_COUNT).all();
      hyper = ((hy && hy.results) || []).map((x) => String(x.name_ar || '').trim()).filter(Boolean);
    } catch (e) {
      // قسم الهايبر مش موجود أو استعلامه فشل: الأدوية لوحدها أحسن من ولا حاجة.
    }
    const names = [...pharm, ...hyper].filter((v, i, a) => v && a.indexOf(v) === i);
    if (names.length) {
      try {
        await env.DB.prepare(
          `INSERT INTO settings (key, value, note) VALUES (?, ?, ?)
           ON CONFLICT(key) DO UPDATE SET value = excluded.value, note = excluded.note`
        ).bind(HINTS_CACHE_KEY, JSON.stringify(names), new Date().toISOString()).run();
      } catch (e) {
        // Not caching only costs the next request the same read it used to cost every request.
      }
    }
    return names;
  } catch (e) { return []; }
}
// The two model calls of the voice flow. Both take an injectable caller so the whole path can be proved with a
// canned model response and no network: the test passes its own caller, production passes nothing.
async function voiceJson(env, prompt, audio, cfg, caller) {
  const key = (env && env.GEMINI_API_KEY) || (caller ? 'injected' : null);
  if (!key) return null;
  const parts = [{ text: prompt }];
  if (audio && audio.data) parts.push({ inlineData: { mimeType: audio.mime || 'audio/mpeg', data: audio.data } });
  const body = { contents: [{ role: 'user', parts }], generationConfig: { ...cfg, responseMimeType: 'application/json' } };
  // The two voice calls are the most expensive ones in the app, so they walk the list like everything else.
  const timeout = await modelTimeout(env);
  const doCall = caller || ((model) => async () => {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), timeout);
    try {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
        method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify(withThink(body, model)), signal: ctl.signal,
      });
      if (!res.ok) return { ok: false, down: res.status === 429 || res.status >= 500, quota: res.status === 429 };
      const data = await res.json();
      const text = data && data.candidates && data.candidates[0] && data.candidates[0].content
        && data.candidates[0].content.parts && data.candidates[0].content.parts.map((x) => x.text || '').join('').trim();
      if (!text) return { ok: false, down: false };
      const u = (data && data.usageMetadata) || {};
      const usage = { prompt: u.promptTokenCount || 0, output: u.candidatesTokenCount || 0 };
      await logTokens(env, model, { prompt: usage.prompt, output: usage.output, total: u.totalTokenCount || (usage.prompt + usage.output) }, 'voice');
      return { ok: true, value: { text, usage } };
    } catch (e) {
      return { ok: false, down: false };
    } finally { clearTimeout(timer); }
  });
  const out = caller ? await caller(body) : await withModelChain(env, 'voice', (model) => doCall(model)());
  if (!out || !out.text) return null;
  const raw = String(out.text).replace(/^```(?:json)?|```$/g, '').trim();
  let json = null;
  try { json = JSON.parse(raw); } catch (e) { json = null; }
  return json ? { json, usage: out.usage || null } : null;
}
// One call: hear the recording and pull out the items. A quantity that is not clearly a whole number comes back
// null rather than guessed, and the store hint says which shelf the sentence belongs to.
const EXTRACT_PROMPT = `اسمع التسجيل ده، مصري عادي، واستخرج اللي العميل طلبه.
رجّع JSON بس بالشكل ده: {"transcript":"اللي اتقال بالحرف","store_hint":"pharmacy|hyper|unknown","items":[{"spoken_name":"اسم الصنف زي ما اتقال","qty":رقم أو null}]}
- spoken_name: الاسم اللي سمعته، من غير تصحيح ومن غير ترجمة.
- qty: عدد صحيح من 1 لـ 20. لو الكمية مش واضحة أو مش متأكد منها سيبها null. ممنوع تخمّن أو تقرّب.
- store_hint: pharmacy لو الكلام عن دوا أو صيدلية، hyper لو سوبر ماركت، unknown لو مش واضح.
أسماء أدوية شائعة في الكتالوج، للنطق بس ومش لازم تختار منها: `;
async function extractVoice(env, audio, caller) {
  const hints = await pharmacyHints(env);
  const r = await voiceJson(env, EXTRACT_PROMPT + hints.join('، '), audio, { temperature: 0.1, maxOutputTokens: 700 }, caller);
  if (!r) return null;
  const j = r.json || {};
  const items = (Array.isArray(j.items) ? j.items : []).slice(0, 12).map((it, idx) => {
    // The sentence's "and" comes back glued to the item that follows it: «عايز سكر وشاي وبنادول» is extracted as
    // «سكر» / «وشاي» / «وبنادول», and the held list then shows names the customer never said. Only the first item
    // can start with a real و («ورق عنب»), so the letter is cut from the ones after it.
    let name = String((it && it.spoken_name) || '').trim();
    if (idx > 0) name = name.replace(/^و(?=[\p{L}])/u, '').trim();
    return { spoken_name: name, qty: it && it.qty != null && it.qty !== '' ? it.qty : null };
  }).filter((it) => it.spoken_name);
  const hint = ['pharmacy', 'hyper', 'unknown'].includes(String(j.store_hint)) ? String(j.store_hint) : 'unknown';
  return { transcript: String(j.transcript || '').trim(), store_hint: hint, items, usage: r.usage };
}
// **نداء واحد للتحليل الغامض (٢٤ ديسمبر).** التقطيع الحتمي بيحار في جملة زي «عايز حاجة للعيش وكمان حاجة
// للشرب»: البنود بتطلع مالها مطابقة. النداء ده بيرجّع البنود بس (اسم وكمية) بصيغة واحدة، والمطابقة بعدها
// حتمية في الكود بنفس المحرك — الموديل بيحلّل، مش بيختار منتج. مابيتنادىش على جملة التقطيع فيها مفهوم.
const TEXT_EXTRACT_PROMPT = `استخرج من الجملة دي اللي العميل طلبه، مصري عادي.
رجّع JSON بس بالشكل ده: {"transcript":"الجملة زي ما هي","store_hint":"pharmacy|hyper|unknown","items":[{"spoken_name":"اسم الصنف زي ما اتقال","qty":رقم أو null}]}
- spoken_name: الاسم زي ما هو، من غير تصحيح ومن غير ترجمة.
- qty: الرقم اللي اتقال عن الصنف ده (اتنين = 2، نص = 0.5)، ومش متأكد → null.
- ممنوع تخترع صنف مش مذكور في الجملة.`;
async function extractText(env, text, caller) {
  const said = String(text || '').trim();
  if (!said) return null;
  const hints = await pharmacyHints(env);
  const prompt = `${TEXT_EXTRACT_PROMPT}\n\nالجملة: ${said}`
    + (hints.length ? `\n\nأسماء موجودة في الكتالوج (لو الاسم قريب من واحد منهم اكتبه زي ما هو): ${hints.join('، ')}` : '');
  const r = await voiceJson(env, prompt, null, { temperature: 0.1, maxOutputTokens: 700 }, caller);
  if (!r) return null;
  const j = r.json || {};
  const items = (Array.isArray(j.items) ? j.items : []).slice(0, 12).map((it, idx) => {
    let name = String((it && it.spoken_name) || '').trim();
    if (idx > 0) name = name.replace(/^و(?=[\p{L}])/u, '').trim();
    return { spoken_name: name, qty: it && it.qty != null && it.qty !== '' ? it.qty : null };
  }).filter((it) => it.spoken_name);
  if (!items.length) return null;
  const hint = ['pharmacy', 'hyper', 'unknown'].includes(String(j.store_hint)) ? String(j.store_hint) : 'unknown';
  return { transcript: String(j.transcript || said).trim() || said, store_hint: hint, items, usage: r.usage || null };
}
// The second call writes the two lines and may name up to two recommendations, but only ids from the hyper
// candidates it was given. It never sees a pharmacy row, so it cannot recommend a drug even if it tries.
const REPLY_PROMPT = `اكتب رد قصير بالمصري، سطرين بالكتير، على اللي العميل طلبه.
رجّع JSON بس: {"reply":"الرد","rec_ids":[أرقام من قائمة الترشيحات بس]}
- ممنوع تذكر أي سعر أو أي منتج مش في قائمة الترشيحات.
- ممنوع ترشح أي دوا أو بديل دوا. لو مفيش ترشيحات سيب rec_ids فاضية.
- متقولش "طلبت" ولا "ضفت" قبل ما العميل يأكد: قول "لقيت" واسأله.`;
async function replyVoice(env, said, confirmed, candidates, caller) {
  const facts = confirmed.map((c) => `- ${c.name} × ${c.qty} = ${Math.round((c.line_total || 0) / 100)} جنيه`).join('\n') || '(مفيش أصناف مؤكدة)';
  const cands = candidates.slice(0, 6).map((c) => `#${c.id} ${c.name_ar} ${Math.round(c.price_cents / 100)} جنيه`).join('\n') || '(مفيش)';
  const prompt = `${REPLY_PROMPT}\n\nاللي اتقال: ${said}\n\nالمؤكد في الفاتورة:\n${facts}\n\nالترشيحات المسموحة:\n${cands}`;
  const r = await voiceJson(env, prompt, null, { temperature: 0.2, maxOutputTokens: 200 }, caller);
  if (!r) return null;
  const j = r.json || {};
  return { reply: String(j.reply || '').trim(), rec_ids: (Array.isArray(j.rec_ids) ? j.rec_ids : []).slice(0, 2), usage: r.usage };
}
// A recommendation id is only ever a pointer: the price, the name and the shop come from the row, never from the
// model. An id that is not in the candidates it was given, or that is a drug, is dropped.
function resolveRecs(candidates, recIds) {
  const byId = new Map((candidates || []).map((c) => [String(c.id), c]));
  const out = [];
  for (const id of recIds || []) {
    const row = byId.get(String(id));
    if (!row || isMedical(row)) continue;
    if (out.some((x) => String(x.id) === String(row.id))) continue;
    out.push({ id: row.id, name: row.name_ar, price_cents: row.price_cents, merchant_id: row.merchant_id, image_url: row.image_url || '' });
  }
  return out;
}
async function transcribeAudio(env, base64, mime) {
  const key = env && env.GEMINI_API_KEY;
  if (!key || !base64) return null;
  // Transcription spends the same allowance, leaves a trace in the counter, and walks the same list.
  const hintList = await pharmacyHints(env);
  const hintText = hintList.join('، ');
  const body = {
    contents: [{ role: 'user', parts: [
      { text: 'اكتب بالحرف اللي بيتقال في التسجيل ده، بالمصري زي ما هو. ممنوع تترجم أو تلخص أو تصلّح. لو مفيش كلام اكتب: مفيش كلام.' + (hintText ? `\n\nأسماء أدوية موجودة في الكتالوج. لو سمعت اسم قريب من واحد منهم اكتبه زي ما هو بالظبط: ${hintText}.` : '') },
      { inlineData: { mimeType: mime || 'audio/webm', data: base64 } },
    ] }],
    generationConfig: { temperature: 0, maxOutputTokens: 120 },
  };
  const timeout = await modelTimeout(env);
  const heard = await withModelChain(env, 'stt', async (model) => {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), timeout);
    try {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify(withThink(body, model)),
        signal: ctl.signal,
      });
      if (!res.ok) return { ok: false, down: res.status === 429 || res.status >= 500, quota: res.status === 429 };
      const data = await res.json();
      const text = data && data.candidates && data.candidates[0] && data.candidates[0].content
        && data.candidates[0].content.parts && data.candidates[0].content.parts.map((p) => p.text || '').join('').trim();
      if (!text) return { ok: false, down: false };
      const clean = text.replace(/^["'«»\s]+|["'«»\s]+$/g, '').trim();
      if (!clean || /^مفيش كلام\.?$/.test(clean)) return { ok: false, down: false };
      const u = (data && data.usageMetadata) || {};
      const usage = { prompt: u.promptTokenCount || 0, output: u.candidatesTokenCount || 0, total: u.totalTokenCount || 0 };
      await logTokens(env, model, usage, 'stt');
      return { ok: true, value: { text: clean, model, usage, hints: hintList.length } };
    } catch (e) {
      return { ok: false, down: false };
    } finally {
      clearTimeout(timer);
    }
  });
  return heard || null;
}

// Everyday Egyptian complaints and needs, translated into the words the catalogue itself uses. This is not
// a product list and it is not built by hand over thousands of rows: it is the dozen phrases a customer
// says when he does not know the shelf's name for what he wants ("حاجة للصداع", "حاجة للبرد"). The shelf
// still does the matching, so every price and name in the answer comes from a real row.
const INTENTS = [
  { key: 'headache', re: /صداع|صدع|وجع\s*(راس|دماغ)|شقيقه/,
    words: ['مسكن', 'صداع', 'باراسيتامول', 'ايبوبروفين', 'كتافلام'],
    narrow: { q: 'حبوب ولا شراب؟', options: ['حبوب', 'شراب'], forms: { 'حبوب': ['اقراص', 'حبوب', 'كبسول'], 'شراب': ['شراب', 'سائل', 'نقط'] } } },
  { key: 'cold', re: /برد|زكام|(^|\s)رشح(\s|$)|كحه|كحة|سخوني|سخونه|حراره|انفلونزا/,
    words: ['خافض', 'حرارة', 'برد', 'شراب', 'سيتال', 'فيتامين'],
    narrow: { q: 'حبوب ولا شراب؟', options: ['حبوب', 'شراب'], forms: { 'حبوب': ['اقراص', 'حبوب', 'كبسول'], 'شراب': ['شراب', 'سائل', 'نقط'] } } },
  { key: 'stomach', re: /مغص|وجع\s*(بطن|معدة)|اسهال|امساك|قولون|حموضه/,
    words: ['مغص', 'قولون', 'اسهال', 'املاح', 'معدة'] },
  { key: 'diapers', re: /حفاض|بامبرز|بيبي/,
    words: ['حفاضات', 'بامبرز', 'بيبي'] },
  { key: 'water', re: /(^|\s)ميه(\s|$)|مياه|ماء/,
    words: ['مياه', 'ميه', 'معدنيه'] },
  { key: 'bread', re: /عيش|خبز/,
    words: ['عيش', 'خبز', 'توست'] },
  { key: 'tissue', re: /مناديل|كلينكس/,
    words: ['مناديل', 'كلينكس', 'فاين'] },
  { key: 'milk', re: /لبن|حليب/,
    words: ['لبن', 'حليب'] },
  { key: 'clean', re: /منظف|صابون|كلور|مسحوق غسيل/,
    words: ['منظف', 'صابون', 'كلور', 'مسحوق'] },
  { key: 'period', re: /دورة|بريود|فوط صحية|فوط/,
    words: ['فوط', 'صحية', 'بريود'] },
];
function intentFor(q) {
  const n = norm(q);
  return INTENTS.find((i) => i.re.test(n)) || null;
}
// The one-word answer to a form question ("حبوب") means nothing on its own: it finishes the ask that asked.
function formAnswer(q, pending) {
  if (!pending || pending.need !== 'form' || !pending.words) return null;
  const said = norm(q).replace(/\s+/g, ' ').trim();
  if (said.split(' ').length > 3) return null;
  for (const intent of INTENTS) {
    if (intent.key !== pending.intent || !intent.narrow) continue;
    for (const [form, ws] of Object.entries(intent.narrow.forms)) {
      if (ws.some((w) => said.includes(norm(w))) || said === norm(form)) return ws.concat(pending.words).join(' ');
    }
  }
  return null;
}

// ── Sentences that are an act, not a product ─────────────────────────────────────────────────────────
// «شيل الرز» added شيلدال to the basket, because شيل was searched as a product word and a row that begins
// with those letters answered it. Removing, showing the basket and asking about the shop are all code: they
// work with no model at all, which is the state the app is in whenever the day's quota is spent.
// Arabic letters are not word characters to \b, so the boundary is written out: «شيل» is a verb, «شيلدال»
// is a product name, and only the space after the verb tells them apart.
const NEAR_LIMIT = 120;   // names the nearest-word probe may read; see the note at its use
const REMOVE_START = /^(شيل|امسح|احذف|الغي|ازال|نشيل|طلع)(?=\s|$)/;
const SHOW_WORDS = /(وريني|اوريني|أوريني|اعرض|عرض|شوف|فتح|فاتورتي|سلتي|السله فيها|ايه في السله|اشوف|اعرف|أعرف)/;
// «امسح كل حاجة» and «فضي السلة» empty the basket. They used to be read as «remove a product called كل حاجة».
const CLEAR_ALL = /^(?:(?:امسح|شيل|احذف|الغي|ازال|نشيل|فضي|فضّي|فرغ|نضف)\s+)?(?:كل\s*(?:حاجه|الاصناف|المنتجات|اللي\s*في\s*(?:السله|العربيه))|الكل|كله|السله(?:\s*كلها)?|العربيه|الطلب(?:\s*كله)?|الفاتوره)$|^(?:فضي|فضّي|فرغ|نضف)\s+(?:السله|العربيه|الطلب)$/;
const TOTAL_WORDS = /(كام|بكام|بكم|اجمالي|الاجمالي|مجموع|المجموع|حساب|الحساب|فيها|محتويات)/;
// The customer's own words are the order: «عاوز/هاته/ضيف» with an item is an instruction, and it lands in the
// basket at once. A line the assistant offered, or one mentioned in passing («كلير اير غالي»), is shown and waits
// for «أيوه». Removing is the same rule the other way (see cartActOf).
const ADD_SAID = /(^|\s)(عاوز|عايز|عايزه|عايزها|هاته|هاتها|هاتلي|هات|ضيف|ضيفه|ضيفها|ضيفلي|اضف|أضف|محتاج)(\s|$)/;
function saysAdd(q) {
  const said = norm(String(q || '')).replace(/\s+/g, ' ').trim();
  if (!said) return false;
  if (/(اعرف|اسال|اقول|تشوف|شوف|بكام|سعره|سعرها|فين|امتى)/.test(said)) return false;
  return ADD_SAID.test(said);
}
function cartActOf(query) {
  const said = norm(String(query || '')).replace(/\s+/g, ' ').trim();
  if (!said) return null;
  if (REMOVE_START.test(said) || /^(فضي|فضّي|فرغ|نضف)(?=\s|$)/.test(said)) {
    const rest0 = said.replace(REMOVE_START, ' ').replace(/^(فضي|فضّي|فرغ|نضف)(?=\s|$)/, ' ').replace(/\s+/g, ' ').trim();
    if (CLEAR_ALL.test(said) || CLEAR_ALL.test(rest0)) return { kind: 'clear' };
  }
  if (REMOVE_START.test(said)) {
    // The thing to remove: the sentence minus the verb and minus "من السلة".
    let what = said.replace(REMOVE_START, ' ').replace(/من (السله|العربيه|الطلب)(?=\s|$)/g, ' ').replace(/\s+/g, ' ').trim();
    if (!what) return { kind: 'ask_what' };
    return { kind: 'remove', what };
  }
  if (/^(السله|الفاتوره|سلتي|فاتورتي|العربيه)$/.test(said)) return { kind: 'show' };
  // «الفاتورة كام» and «اجمالي السلة» ask what the basket comes to: the basket is shown with its total.
  if (/(السله|الفاتوره|فاتورتي|سلتي)/.test(said) && (SHOW_WORDS.test(said) || TOTAL_WORDS.test(said))) return { kind: 'show' };
  // **سؤال الإجمالي بالكلمة لوحدها (جيمناي ٢٢ ديسمبر):** «كام» · «بكام» · «الإجمالي» · «الحساب» —
  // من غير أي كلمة منتج، ومع سلة موجودة، ده سؤال عن الإجمالي مش عن صنف. «الفاتورة كام» كان بيوصل
  // للقرار الصح وطبقة الأعراض بتقلب الرد بعديه، و«الإجمالي» لوحدها ماكانتش بتوصل أصلًا.
  // كل الكلام كلمات إجمالي (واحدة أو اتنين): «كام» · «الإجمالي» · «الإجمالي كام» · «كام الحساب».
  const TOT1 = /^(?:كام|بكام|بكم|الاجمالي|اجمالي|المجموع|مجموع|الحساب|حساب)$/;
  if (said.split(' ').every((w) => TOT1.test(w))) return { kind: 'show' };
  return null;
}
// What the shop itself can answer: the delivery fee, the pass, whether it is open, the cashback, and how
// the customer pays. Hours and a phone number are not in this database, and saying so is the honest answer -
// a product row is never an answer to a question about the shop.
// The words a question about the shop is made of. A sentence is only a shop question when it holds nothing
// but these: «عايز لبن والتوصيل بكام» is still an order for milk, and it is answered as one.
const SHOP_GENERIC = new Set(['بكام', 'كام', 'ايه', 'إيه', 'من', 'في', 'عندكم', 'عندك', 'لو', 'سمحت', 'يا', 'فندم',
  'دلوقتي', 'المحل', 'المتجر', 'بتاعكم', 'هو', 'هي', 'ال', 'و', 'ولا', 'ازاي', 'إزاي', 'اكون', 'أكون', 'اقدر', 'أقدر',
  'ممكن', 'قوللي', 'قولي', 'عايز', 'اعرف', 'أعرف', 'سعر', 'السعر', 'سعرها', 'سعره', 'التكلفه', 'التكلفة', 'قد', 'ايه؟']);
// The more specific question is asked first: «باقة التوصيل بكام» names the pass, and only the pass is priced.
const SHOP_ASK = [
  { key: 'pass', words: ['الباقه', 'الباقة', 'باقه', 'باقة', 'اشتراك', 'توصيله', 'توصيلة'] },
  { key: 'hours', words: ['مواعيد', 'بتفتح', 'بتقفل', 'فاتح', 'مفتوح', 'بتقفلوا', 'بتفتحوا', 'شغالين', 'العمل', 'ساعات', 'امتى', 'إمتى', 'وقت'] },
  { key: 'delivery_fee', words: ['التوصيل', 'الشحن', 'الدليفري', 'التوصيله', 'التوصيلة', 'مجاني', 'ببلاش', 'فلوس', 'رسوم'] },
  { key: 'pay', words: ['الدفع', 'بدفع', 'كاش', 'فيزا', 'محفظه', 'محفظة', 'فودافون', 'انستاباي', 'انستا', 'استلام'] },
  { key: 'cashback', words: ['الكاش', 'كاش', 'باك', 'بترجعولي', 'الاسترجاع', 'استرجاع'] },
  { key: 'pickup', words: ['استلام', 'اخد', 'آخد', 'بنفسي', 'المحل'] },
];
const SHOP_WORDS = new Set(SHOP_ASK.flatMap((a) => a.words));
function shopAskOf(query) {
  const toks = norm(String(query || '')).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  if (!toks.length) return null;
  for (const a of SHOP_ASK) {
    const hit = toks.some((t) => a.words.includes(t) || a.words.includes(bare(t)));
    if (!hit) continue;
    // Every word of the sentence has to be a shop word or grammar; a product word means it is an order.
    // Any shop word counts, not only this key's: «باقة التوصيل بكام» names the pass and the delivery.
    const leftover = toks.filter((t) => !SHOP_GENERIC.has(t) && !SHOP_GENERIC.has(bare(t))
      && !SHOP_WORDS.has(t) && !SHOP_WORDS.has(bare(t)));
    if (!leftover.length) return a.key;
  }
  return null;
}

// A strength describes a product, but it never identifies one. Keep the model and the cart out of this turn.
function strengthOnlyAsk(query) {
  const text = foldDigits(norm(query)).replace(/[٫,]/g, '.');
  const dose = /(?:^|\s)(\d+(?:\.\d+)?)\s*(?:ملجم|مليجرام|مجم|ملغ|مج|جرام|جم|مل|mg|g|ml)(?=$|[^\p{L}\p{N}])/u;
  if (!dose.test(text)) return false;
  return !text.replace(dose, ' ').split(/[^\p{L}\p{N}]+/u).some((w) => w && !REQUEST_VERB.test(w) && !STOP.has(w) && !['تركيز', 'بتركيز', 'بتركيزه', 'لو', 'سمحت', 'من', 'فضلك'].includes(w));
}
async function strengthOnlyQuestion(query, find) {
  // Use shelf names as choices, never as recommendations or basket lines. A sole match is still just a choice.
  const lookup = foldDigits(norm(query)).replace(/[٫,]/g, '.')
    .replace(/(\d)\s*(?:ملجم|مليجرام|ملغ|mg)(?=$|[^\p{L}\p{N}])/u, '$1 مجم')
    .replace(/(\d)\s*(ml|g)(?=$|[^\p{L}\p{N}])/u, (_, n, unit) => `${n} ${unit === 'g' ? 'جم' : 'مل'}`);
  const strength = strengthIn(lookup);
  const hits = strength ? await find(`${strength.value} ${strength.unit}`) : [];
  const options = [...new Set(hits.filter((r) => r.merchant_sector === 'pharmacy' && strengthOf(norm(`${r.name_ar || ''} ${r.name_en || ''}`)) && strengthOk(strength, r)).map((r) => r.name_ar).filter(Boolean))].slice(0, 3);
  return questionOf('تقصد أنهي دوا؟ قوللي اسمه الأول.', { need: 'product', options, pending: { need: 'product', ask: query } });
}

async function respondCore(env, q, pending, caller, appCart) {
  let query = String(q || '').trim().slice(0, 1000);
  if (!query) return { error: 'اكتب سؤالك', code: 400 };
  // **أخطاء السماع بتتصحح قبل أي تحليل (٢٤ ديسمبر).** «كليرار» و«فيلكس» و«بندول» بترجع من المتعرّف كده،
  // والمطابقة بعدها بترفض الصف الصح لأن الاسم مختلف في حرفين. التصحيح بيحصل هنا مرة واحدة، فالتقطيع
  // والمطابقة والاختيار كلهم بيشوفوا الاسم الصح — مش طبقة تصحيح في الآخر.
  query = fixConfusions(query);
  // **فهرس الصيغ بيتطبّق قبل البحث في كل مسارات المساعد (٢٤ ديسمبر).** الحراسة جوه `aliasRewrite`
  // بتمنع أي مدخل بيصلّح كلمة صح لكلمة مش في الكتالوج، فاللي بيفضل هو غلطة إملائية حقيقية
  // («صاونه» → «صابونه»، «اتوفيلس» → «اتوفيلوس») — والتصحيح ده نفس الصنف مش صنف تاني.
  const aliasFix = await aliasRewrite(env, query).catch(() => null);
  if (aliasFix && aliasFix !== query) query = aliasFix;
  // **فعل الطلب بيتشال من أول الجملة (٢٤ ديسمبر).** «جبلي كيلو ونص بروستانورم» كان بيتقري على إنه
  // «جبلي» = عسل جبلي، فيرجّع «امتنان كشميري عسل سدر جبلي» ويسيب البند الحقيقي. نفس اللي التقطيع بيعمله،
  // بس المسار الفردي كان بيبعت الفعل للبحث زي ما هو. بيتشال بس لو أول كلمة والجملة فيها كلام بعده.
  // بس الأفعال اللي بتتلخبط مع اسم صنف («جبلي» = عسل جبلي). «هات/عايز» التقطيع والبحث بيتعاملوا معاهم
  // خلاص، وشيلهم هنا كان بيغيّر نتيجة ١٧ جملة في بنك الـ١٠٠ (منها «هات شعرية» اللي كانت بتلاقي وبقت لأ).
  {
    const _w = query.split(/\s+/).filter(Boolean);
    const COLLIDE = /^(جبلي|جيبلى|جيبلي|هاتلي|هاتلى|اديني|ديني|عاوزلي|ابعتلي)$/;
    if (_w.length > 1 && COLLIDE.test(norm(_w[0]))) query = _w.slice(1).join(' ');
  }
  if (strengthOnlyAsk(query)) return strengthOnlyQuestion(query, (q) => searchProducts(env, q, 12));
  // The reply to "رجالي ولا نسائي؟" is one word. It is joined to the ask that was waiting for it.
  if (pending && pending.need === 'audience' && pending.ask && audienceOf(norm(query))) {
    query = `${String(pending.ask).slice(0, 200)} ${query}`.slice(0, 1000);
  }
  // "دابل" alone answers "تحب أنهي حجم؟": the size is joined to the dish the question was about.
  if (pending && pending.need === 'size' && pending.ask && sizeAskedIn(query)) {
    query = `${String(pending.ask).slice(0, 200)} ${query}`.slice(0, 1000);
  }
  // "حبوب" on its own answers "حبوب ولا شراب؟": the form is joined to the words the question was about.
  const form = formAnswer(query, pending);
  if (form) query = form;

  // Confirming is a cart action, not a chat action: the assistant points at the cart and never
  // places an order from a sentence.
  // "أكدلي الطلب" and "تمام أكد" are the same act as "أكد": the words around it are politeness, and
  // searching them answered a confirmation with a product.
  const qn0 = norm(query).replace(/\s+/g, ' ').trim();
  // A confirmation is a sentence made of nothing but confirming: the verb, politeness, and the thing being
  // confirmed. It is read word by word. The old test looked for the letters "اكد" anywhere in a short sentence,
  // so "هل انت متأكد" and "عايز اتأكد من السعر" were taken for an order confirmation and the question was never
  // answered. The regex word boundary does not see Arabic letters, so the old verb test could never match.
  const CONFIRM_VERB = new Set(['اكد', 'اكدلي', 'اكدها', 'اكده', 'اكدوا', 'تاكيد', 'تاكيدها', 'تاكيده', 'تم', 'اطلب', 'اطلبها', 'اطلبه', 'ابعت', 'ابعتها', 'ابعته', 'confirm', 'ok', 'okay']);
  const CONFIRM_POLITE = new Set(['تمام', 'يلا', 'خلاص', 'ايوه', 'ايوا', 'اه', 'ماشي', 'دلوقتي', 'كده', 'الطلب', 'الاوردر', 'الفاتوره', 'السله', 'ده', 'دا', 'دي', 'يا', 'باشا', 'ياباشا', 'فندم', 'يافندم', 'حضرتك', 'كاشلوب', 'لو', 'سمحت', 'فضلك', 'ممكن', 'ياريت', 'طيب', 'بقي', 'بقى', 'الان', 'حالا', 'كله', 'كلها', 'من', 'و', 'ثم']);
  const confirmToks = qn0.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const saysConfirm = CONFIRM_WORDS.includes(query) || CONFIRM_WORDS.includes(qn0)
    || (confirmToks.length > 0 && confirmToks.length <= 6
      && confirmToks.some((t) => CONFIRM_VERB.has(t))
      && confirmToks.every((t) => CONFIRM_VERB.has(t) || CONFIRM_POLITE.has(t) || CONFIRM_POLITE.has(bare(t))));
  if (saysConfirm) {
    return { mode: 'confirm', intent: 'confirm', answer: `مفيش أوردر بيتعمل من الشات. ${CONFIRM_LINE} في السلة.`,
      confirm_line: CONFIRM_LINE, needs_confirm: false, items: [], total: 0, cashback: 0, results: [] };
  }

  // The basket the app is showing, priced from the catalogue rows themselves.
  const cartItems = (appCart && Array.isArray(appCart.items) ? appCart.items : [])
    .map((i) => ({ product_id: String(i.product_id), variant_id: i.variant_id || null, qty: Math.max(0.05, Number(i.qty) || 1) }))
    .filter((i) => i.product_id);
  const cartAnswer = async (items, answer, intent) => {
    const octx = await orderContext(env, caller);
    if (!items.length) {
      return { mode: 'cart', intent, answer, needs_confirm: false, merchant: null, items: [], total: 0,
        cashback: 0, show_cashback: 1, missing: [], results: [], cart: null };
    }
    const rows = await cartRowsFor(env, items);
    const inv = invoiceFromOrder(rows, { items }, octx);
    const lines = inv.items || [];
    const mid = (lines[0] && lines[0].merchant_id) || (rows[0] && rows[0].merchant_id) || null;
    const mname = (lines[0] && lines[0].merchant_name) || (rows[0] && rows[0].merchant_name) || '';
    if (typeof answer === 'function') answer = answer(inv);
    return { mode: 'cart', intent, answer, needs_confirm: lines.length > 0, merchant: mid ? { id: mid, name: mname } : null,
      items: lines, total: inv.cashToPay || 0, goods: inv.goods || 0, delivery: inv.delivery || 0,
      cashback: inv.cashback || 0, show_cashback: inv.show_cashback == null ? 1 : inv.show_cashback, missing: [],
      results: lines,
      cart: lines.length ? { merchant_id: mid, items: lines.map((i) => ({ merchant_id: i.merchant_id || mid, product_id: i.product_id, variant_id: i.variant_id || null, qty: i.qty })) } : null };
  };
  const act = cartActOf(query);
  if (act && act.kind === 'ask_what') {
    return questionOf('تشيل إيه من السلة؟', { need: 'remove', pending: { need: 'remove', ask: '' } });
  }
  // A removal the customer asked for is written, not only said: the saved basket follows his words.
  const writeCart = async (rest) => {
    let mid = (cartItems[0] && cartItems[0].merchant_id) || null;
    if (!mid) {
      const uid0 = caller && caller.userId, dev0 = caller && caller.deviceId;
      if (uid0 || dev0) {
        try {
          const c = await env.DB.prepare(`SELECT merchant_id FROM carts WHERE status='open' AND ` +
            (uid0 ? 'user_id=?' : 'device_id=?') + ' ORDER BY created_at DESC LIMIT 1').bind(uid0 || dev0).first();
          mid = c && c.merchant_id;
        } catch (e) { mid = null; }
      }
    }
    return saveCart(env, caller, (rest || []).map((i) => ({ product_id: i.product_id, qty: i.qty })), mid);
  };
  if (act && act.kind === 'clear') {
    if (cartItems.length) await writeCart([]);
    return cartAnswer([], cartItems.length ? 'فضيت السلة.' : 'السلة فاضية أصلاً.', 'clear_cart');
  }
  if (act && act.kind === 'show') {
    if (!cartItems.length) return cartAnswer([], 'السلة فاضية. قوللي عايز إيه وأنا أضيفه.', 'show_cart');
    const rows = await cartRowsFor(env, cartItems);
    const names = rows.slice(0, 3).map((r) => r.name_ar).join(' و');
    const more = rows.length > 3 ? ` وكمان ${ar(rows.length - 3)}` : '';
    // The total is the catalogue's own number, priced the same way the invoice is: asking «الفاتورة كام» gets it.
    return cartAnswer(cartItems, (inv) => `دي سلتك: ${names}${more}. الإجمالي ${ar(Math.round((inv.cashToPay || 0) / 100))} جنيه بالتوصيل.`, 'show_cart');
  }
  if (act && act.kind === 'remove') {
    if (!cartItems.length) return cartAnswer([], 'السلة فاضية أصلاً، مفيش حاجة أشيلها.', 'remove_from_cart');
    const rows = await cartRowsFor(env, cartItems);
    const want = nameWordsOf(act.what).map((w) => bare(w).replace(/^ال/, ''));
    const hit = rows.find((r) => {
      const hay = norm(`${r.name_ar || ''} ${r.name_en || ''}`).split(/[^\p{L}\p{N}]+/u).map((x) => bare(x).replace(/^ال/, '')).join(' ');
      return (want.length && want.every((w) => hay.includes(w))) || sharesName(act.what, r);
    });
    if (!hit) return cartAnswer(cartItems, `مفيش ${act.what} في السلة.`, 'remove_from_cart');
    // «شيل واحد لبن» from two milks takes one off; it does not drop the line. Only a count smaller than what is in the
    // basket is read as «some of it» - no count, or all of it, removes the line as before.
    const cur = cartItems.find((i) => String(i.product_id) === String(hit.id));
    const takeN = quantityOf(act.what).count;
    if (cur && takeN && Number.isInteger(takeN) && takeN < Number(cur.qty)) {
      const left = Number(cur.qty) - takeN;
      const rest2 = cartItems.map((i) => (String(i.product_id) === String(hit.id) ? { ...i, qty: left } : i));
      await writeCart(rest2);
      return cartAnswer(rest2, `شلت ${ar(takeN)} من ${hit.name_ar}، وفاضل ${ar(left)}.`, 'remove_from_cart');
    }
    const rest = cartItems.filter((i) => String(i.product_id) !== String(hit.id));
    await writeCart(rest);
    return cartAnswer(rest, `شلت ${hit.name_ar} من السلة.`, 'remove_from_cart');
  }
  // A question about the shop is answered with the shop's own numbers, never with a product row.
  // A rate is not a catalogue-wide fact. Even a known merchant may have product overrides, so point
  // to the priced invoice for the amount rather than answering with the merchant’s base rate.
  const cashbackQuestion = /^(?:(?:عايز اعرف|ممكن|قولي|قوللي|كام|بكام)\s+)?(?:ال)?كاش\s*باك(?:$|[\s؟?])/u.test(norm(query));
  const shopKey = cashbackQuestion ? 'cashback' : shopAskOf(query);
  if (shopKey === 'cashback') {
    const answer = cartItems.length
      ? 'الكاش باك بيختلف حسب المحل والمنتج. افتح فاتورة السلة عشان تشوف المبلغ على طلبك.'
      : 'الكاش باك بيختلف حسب المحل والمنتج. قوللي على أنهي منتج أو ضيفه للسلة عشان نقدر نعرف المبلغ من الفاتورة.';
    return questionOf(answer, { mode: 'shop', intent: 'cashback' });
  }
  if (shopKey) {
    const octx = await orderContext(env, caller);
    const fee = Math.round((octx.delivery_fee || 0) / 100);
    const openRows = await env.DB.prepare('SELECT name, open FROM merchants ORDER BY id LIMIT 50').all().catch(() => ({ results: [] }));
    const shops = (openRows.results || []);
    const openOnes = shops.filter((s) => Number(s.open) === 1).map((s) => s.name);
    const closedOnes = shops.filter((s) => Number(s.open) !== 1).map((s) => s.name);
    let answer = '';
    if (shopKey === 'delivery_fee') {
      answer = fee ? `التوصيل ${ar(fee)} جنيه على الطلب.` : 'التوصيل مجاني دلوقتي.';
    } else if (shopKey === 'pass') {
      const price = Math.round((await settingNumber(env, 'pass_price_cents', 3000)) / 100);
      const rides = await settingNumber(env, 'pass_deliveries', 15);
      answer = `باقة التوصيل ${ar(price)} جنيه مقابل ${ar(rides)} توصيلة، وبتتفعل من الأدمن بعد ما التحويل يوصل.`;
    } else if (shopKey === 'hours') {
      // Not in the database, and inventing opening hours is worse than saying they are not written down.
      answer = openOnes.length
        ? `المحلات اللي بتستقبل طلبات دلوقتي: ${openOnes.slice(0, 3).join(' و')}.${closedOnes.length ? ` ومقفول دلوقتي: ${closedOnes.slice(0, 3).join(' و')}.` : ''} مواعيد الفتح والقفل مش مسجلة عندنا.`
        : 'مواعيد الفتح والقفل مش مسجلة عندنا، وكل المحلات مقفولة دلوقتي.';
    } else if (shopKey === 'pay') {
      answer = 'الدفع كاش عند الاستلام، وممكن كمان من المحفظة لو فيها رصيد.';
    } else if (shopKey === 'pickup') {
      answer = 'الاستلام من المحل متاح في المحلات اللي مفعّلة الاستلام، وهتلاقيه مكتوب على صفحة المحل.';
    }
    return { mode: 'shop', intent: shopKey, answer, needs_confirm: false, merchant: null, items: [], total: 0,
      cashback: 0, show_cashback: 1, missing: [], results: [] };
  }

  // Too short to be a request. A lone number, a lone unit word, or nothing in the sentence that could
  // name a product means the sentence did not arrive whole: the customer is asked to say it again, and
  // nothing is built. This is the one failure that cannot be undone at the door - an invoice for 32 of
  // something nobody asked for.
  // A complaint is a request, not a product name: "عايز حاجة للصداع" is a painkiller, and the shelf knows
  // painkillers by their own words. The complaint is translated first, then the ordinary path answers - so
  // the names, prices and cashback are still the catalogue's, never the map's.
  const intent = productWords(query).length ? null : intentFor(query);
  if (intent) {
    const said = norm(query);
    const named = intent.narrow && Object.entries(intent.narrow.forms).find(([, ws]) => ws.some((w) => said.includes(norm(w))));
    // A broad ask with two shapes on the shelf gets one short question, and one word finishes it.
    if (intent.narrow && !named) {
      return questionOf(intent.narrow.q, {
        need: 'form', options: intent.narrow.options,
        pending: { need: 'form', intent: intent.key, words: intent.words },
      });
    }
    return respondCore(env, (named ? named[1] : []).concat(intent.words).join(' '), null, caller);
  }
  if (!productWords(query).length) {
    const toks = spokenTokens(query);
    // The recognizer hears ميه as a hundred, and the commonest sentence in the shop arrives that way. With
    // no product word in the sentence at all, a hundred is water: the answer is the water, and the customer
    // corrects it in the cart if he really meant a hundred.
    if (toks.some((t) => /^(100|١٠٠|مائة|مئه|مائه)$/.test(t))) return respondCore(env, 'ميه', null, caller);
    const saysRequest = toks.some((t) => REQUEST_VERB.test(t) || REQUEST_VERB.test(bare(t)));
    // "عايز حاجة" is a request with nothing named yet, so it is asked about. "عايز تلاته" said a count and
    // lost what to count, which is the microphone, not the customer: it is asked to be said again.
    const counted = toks.some((t) => isNumberWord(t));
    if (saysRequest && !counted && toks.length > 1) {
      return questionOf('تحب تاخد إيه بالظبط؟ قوللي اسم المنتج أو نوعه.', { need: 'product', pending: { need: 'product', ask: query } });
    }
    // A bare number that follows an earlier ask is the count for that ask, still as a question. Clothes are
    // left out: a number next to a shirt is a size, and "تقصد 32 تيشرت" asks the wrong question.
    const earlier = pending && pending.ask && !CLOTHES_WORD_RE.test(norm(pending.ask)) ? itemWords(pending.ask).join(' ') : '';
    const n = quantityOf(query).count;
    if (earlier && n) {
      return questionOf(`تقصد ${ar(n)} ${earlier}؟ لو مش كده قوللي اسم الحاجة تاني.`, {
        need: 'product', options: [`${ar(n)} ${earlier}`], pending: { need: 'product', ask: pending.ask },
      });
    }
    // Every "did not hear you" offers water as a tap, because that is what the lost sound usually is, and
    // says the item can be said again. Nothing is ever added from the number.
    return questionOf('مسمعتكش. تقصد ميه؟ قول آه، أو اسم الحاجة تاني.', {
      need: 'product', options: ['ميه'], pending: { need: 'product', ask: query },
    });
  }
  const askParts = asksOf(query).length ? asksOf(query) : [query];
  // Nothing in the sentence could be a product: "عايز حاجة". Ask what, do not answer "not available".
  const anyProduct = askParts.some((pt) => words(pt).length || shelfOf(pt) || symptomFor(pt) || sectorFor(pt));
  if (!anyProduct) {
    return questionOf('تحب تاخد إيه بالظبط؟ قوللي اسم المنتج أو نوعه.', { need: 'product' });
  }
  // Clothes are cut for a man, a woman or a child, and the sentence did not say which. Listing anything
  // is a guess, so the customer is asked first.
  const noAudience = askParts.find((pt) => sectorFor(pt) === 'clothes' && !audienceOf(norm(pt)));
  if (noAudience) {
    return questionOf('رجالي ولا نسائي ولا أطفال؟', {
      need: 'audience', options: ['رجالي', 'نسائي', 'أطفال'],
      pending: { need: 'audience', ask: query },
    });
  }
  // The catalogue is searched first, and the model only ever sees rows that really exist. It answers in JSON -
  // reply, items by product_id and qty, recommendations - and every piaster on the invoice is computed below
  // from those rows and the settings table. When no model can answer (the free tier gives 20 requests a day
  // per model), nothing is guessed: a row that only came from a corrected word is dropped, because a word the
  // catalogue does not have must get nothing rather than the nearest neighbour.
  // الحاجز الطبي قبل أي بحث وقبل أي موديل: صياغة عَرَض خطرة فيها علامة شخص بترد «استشير دكتور» بصفر صفوف.
  // كلمة عرض لوحدها من غير علامة شخص بتروح بحث عادي، والمطابقة بالحرف/الـskel مش تقريبية.
  // الحاجز الطبي v2: **مقفول افتراضيًا** لحد ما يعدّي اختبار الطب على المسار الحقيقي.
  // جرّبت `!== '0'` (شغال افتراضيًا) → كسر `test_medicine_rule`: «جرعة مش متوفرة» بقت
  // «استشير دكتور» بدل «مش متوفر». البوابة اللي بتقفل دوا صح أسوأ من بوابة مقفولة.
  if (env.MED_GATE === '1') {
    const med = await medGateFor(env, query).catch((e) => { noteSwallow('s6', e); return null; });
    if (med && med.kind === 'hard') {
      return { mode: 'search', intent: 'search', escalate: true, escalate_sid: med.sid,
        answer: 'الحالة دي محتاجة دكتور. استشير دكتور قبل أي دوا.',
        results: [], items: [], proposed: [], total: 0, cart: null, missing: [],
        semantic_ids: null, semantic_section: null, debug_hits: [],
        need: 'doctor', options: ['تمام', 'أوريني حاجة تانية'], pending: { need: 'doctor', ask: query } };
    }
    // rx_class مش منع شراء (قرار كريم): بيمشي بحث عادي، والمعلومة بترجع مع الرد بس.
  }
  const escHit = await escalationFor(env, query).catch((e) => { noteSwallow('s7', e); return null; });
  if (escHit) {
    return {
      mode: 'search', intent: 'search', escalate: true, escalate_sid: escHit.sid,
      answer: 'الحالة دي محتاجة دكتور. استشير دكتور قبل أي دوا.',
      results: [], items: [], proposed: [], total: 0, cart: null, missing: [],
      semantic_ids: null, semantic_section: null, debug_hits: [],
      need: 'doctor', options: ['تمام', 'أوريني حاجة تانية'], pending: { need: 'doctor', ask: query },
    };
  }
  const brandOut = {};
  const semOut = {};
  let hits = await searchProducts(env, query, 12, { brandOut, semOut });
  // A word the spelling list resolved («كليرار» → «كلير اير») is an answer he already gave: the rows are on the
  // screen, the sentence names the brand, and the only thing left to ask is «أضيفه؟». So this turn is built from
  // the rows, not from a reading of the sentence, and the word is never reported as missing.
  let brand = brandOut.brand || null;
  // The storefront only promotes a spelling when the question IS the brand, and the sentence's own order puts the
  // strip before the box. The sentence is read word by word here instead: the word the list resolves answers the
  // whole turn, and the rows are the list's order, so the line is the row the card draws.
  if (!brand && env && env.SEARCH_CORE === '1') {
    const inCat = (w) => DUAL_QTY_SET.has(w) || CATSET.has(w) || CATSET.has(w.replace(/ئ/g, 'ي').replace(/ؤ/g, 'و'));
    const brandWords = itemWords(query).map(norm)
      .filter((x) => x && x.length >= 4 && !inCat(x) && !(x in NUM_WORDS))
      .slice(0, 3);
    if (brandWords.length) {
      const checked = await Promise.all(brandWords.map(async (w) => {
        const one = {};
        const rows = await searchProducts(env, w, 12, { brandOut: one });
        return { brand: one.brand, rows };
      }));
      const found = checked.find((c) => c.brand && c.rows.length);
      if (found) { brand = found.brand; hits = found.rows; }
    }
  }
  // **الباب التالت (كيرلس، ٢١ ديسمبر): قبل أي جملة «مفيش».** البحث بيرجّع صفوف وكلها تخمين
  // (`_approx`)، والسلة بتقع فبيرد «مفيش … عندنا» على نية معروفة. مقيس: «حاجة للفيتامينات» و
  // «حاجة للشاي» — الجدول فيهم القسم (فيتامينات ومكملات · شاي) والكتالوج فيه ٤٩٨٩ و١٠٠ صف.
  // البابين اللي تحت (searchSegment · searchProducts) مابيوصلوش هنا لأن البحث رجّع صفوف فعلاً.
  if (!(hits && hits.length) || hits.every((h) => h._approx)) {
    const semRows = await semRescue(env, query, 12, sectorFor(query), null).catch(() => null);
    if (semRows && semRows.length) hits = semRows;
  }
  // جدول النية: العبارة اللي مش اسم صنف ليها قسم معروف. القسم بيظهر كسطر زيادة وصفوفه بتتضاف ورا صفوف
  // البحث (في غير الصيدلية بس) — الصيدلية بتوصل الـids من غير صفوف ومن غير سطر.
  // **قرار المكان (جيمناي ٢١ ديسمبر):** الكلمة البقالية مع فعل شراء **متسألش جدول النية خالص** —
  // مش بس تتخطى سطر الدوا. أول محاولة تخطّت السطر بس، فالقسم ردّ بأدوية السكري في السلة.
  const BUYV0 = new Set(['عايز','عاوز','هات','محتاج','محتاجه','اشتري','أشتري','اطلب','عايزه','هاتلي','جبلي','كيلو','نص','ربع']);
  const qToks0b = norm(query).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const stapleAsk0 = qToks0b.some((t) => BUYV0.has(t))
    && qToks0b.some((t) => STAPLES.some((w) => t === w || t === 'ال' + w || t === 'و' + w || t === 'لل' + w));
  const sem = stapleAsk0 ? null : await semLookup(env, query);
  let semLine = null;
  let semScreen = [];
  let semPharmLine = null;
  // **الصيدلية: القسم بيتقال، والدوا مابيتوصّفش (كيرلس، ٢١ ديسمبر).** ومفيش جملة «مفيش» على نية
  // معروفة: العميل قال العَرَض أو النية، والجواب اسم القسم + استشارة صيدلي — مش نفي ولا صف دوا.
  // **كلمة بقالة + فعل شراء = طلب، مش عَرَض (جيمناي ٢١ ديسمبر).** «عايز سكر» كانت توقف هنا:
  // مفتاح «سكر» في جدول النية بيشاور على قسم «أدوية سكري»، والسطر ده بيبلع الطلب قبل أي بحث.
  // الكلمة اللي في STAPLES (سكر · لبن · ارز · زيت · ملح …) مع فعل شراء لازم تروح للبحث.
  const BUYV = new Set(['عايز','عاوز','هات','محتاج','محتاجه','اشتري','أشتري','اطلب','عايزه','هاتلي','جبلي','كيلو','نص','ربع']);
  const qToks0 = norm(query).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const stapleAsk = qToks0.some((t) => BUYV.has(t))
    && qToks0.some((t) => STAPLES.some((w) => t === w || t === 'ال' + w || t === 'و' + w || t === 'لل' + w));
  if (sem && sem.section && isDrugSection(sem.section) && !stapleAsk) {
    semPharmLine = `حاجة زي دي في قسم ${sem.section}، بس استشير صيدلي قبل أي دوا.`;
  } else if (sem && sem.section) {
    const have = new Set((hits || []).map((h) => String(h.id)));
    // صفوف القسم على الشاشة بس: الرد المنطوق بياخد سطر واحد زيادة («القسم: …») ومش بيسمّي ٣ صفوف
    // كمان، والسلة والفاتورة مالهمش دعوة — دول صفوف القسم، مش حاجة اتطلبت.
    // الصفوف بتتضاف بس لما الرف نفسه ملقاش حاجة. لو لقى، السطر بيقول القسم والصفوف اللي على الشاشة
    // بتفضل صفوفه هو: الرد ما بيطولش، والشاشة ما بتتكررش.
    // الصفوف بتتضاف لما الرف ملقاش حاجة، أو لما لاقى حاجة من رف تاني غير رف القسم: «حاجة للعيش» ردّت
    // بقطرة عين، والقسم بيقول خبز. غير كده الصفوف اللي على الشاشة بتفضل صفوف الرف.
    const secSector2 = await semSector(env, sem.ids);
    const hitSector = (hits || []).length ? await semSector(env, (hits || []).slice(0, 3).map((h) => h.id)) : '';
    const sameShelf = !!hitSector && hitSector === secSector2;
    const secRows = await semRows(env, sem.ids, 2);
    if ((hits || []).length && !sameShelf && secRows.length) {
      // الرف رد من رف تاني: «حاجة للعيش» ردّت بقطرة عين والقسم بيقول خبز. صفوف القسم بتبقى هي الرد.
      hits = secRows;
      semScreen = [];
    } else {
      semScreen = (hits || []).length && sameShelf ? [] : secRows.filter((r) => !have.has(String(r.id)));
    }
    semLine = `القسم: ${sem.section}.`;
  }
  // The size decides the price, so it is settled on the rows before a basket or an invoice exists. A dish
  // whose units include the size said takes that unit's own price; a dish that has several sizes and heard
  // none is never priced at whichever size came first; a size the dish does not have is reported, not
  // replaced by one it does.
  const sizeWant = sizeAskedIn(query);
  const sizeMissing = [];
  if (hits.length) {
    const vmap = await variantsFor(env, hits.map((h) => h.id));
    if (vmap.size) {
      const kept = [];
      for (const h of hits) {
        const vs = vmap.get(Number(h.id)) || [];
        if (!vs.length) { kept.push(h); continue; }
        // Every priced unit of the row, for the card to offer as a choice. The price on the row stays the price of
        // the size it names until one is chosen.
        h._variants = vs.filter((x) => Number(x.price_cents) > 0);
        if (sizeWant) {
          const v = vs.find((x) => sameSize(x.size, sizeWant.size));
          if (!v) { sizeMissing.push({ name: h.name_ar, sizes: [...new Set(vs.map((x) => x.size).filter(Boolean))] }); continue; }
          if (Number(v.price_cents) > 0) h.price_cents = Number(v.price_cents);
          h.variant_id = v.id; h.size = v.size;
          h.name_ar = `${h.name_ar} ${v.size}`.trim();
          kept.push(h);
        } else {
          // Only the sizes this file can read are a meal's sizes. A shirt's L, M and XL are a fit the shop
          // confirms, and a pack's weight is in its own name: neither is touched here.
          const meal = vs.filter((x) => isMealSize(x.size, h.merchant_sector) && Number(x.price_cents) > 0);
          if (meal.length > 1) { h._sizes = meal; kept.push(h); }
          else if (meal.length === 1) {
            h.price_cents = Number(meal[0].price_cents); h.variant_id = meal[0].id; h.size = meal[0].size;
            h.name_ar = `${h.name_ar} ${meal[0].size}`.trim();
            kept.push(h);
          } else kept.push(h);
        }
      }
      hits.splice(0, hits.length, ...kept);
    }
  }
  const parts = askParts;
  // A form word on its own is a kind of thing, not a product: «بخاخ» is an ice spray, a nose spray and a hair
  // spray at once, and the answer used to pick one of them and put it in the cart. The kinds the shelf actually
  // holds are said back, and he picks.
  const qWords = itemWords(query).map(norm).filter(Boolean);
  const formOnly = qWords.length > 0 && qWords.every((w) => FORM_GROUPS.some((g) => g.some((x) => norm(x) === w)));
  if (formOnly && (hits || []).length >= 2) {
    const KINDS = [['أنف', /انف|أنف|nasal/], ['شعر', /شعر|hair/], ['جسم', /جسم|body|عضل/], ['فم', /فم|oral|حلق/],
      ['عين', /عين|eye/], ['جلد', /جلد|skin|فطر/]];
    const kinds = [];
    for (const h of hits) {
      const hay = norm(`${h.name_ar || ''} ${h.name_en || ''}`);
      for (const [label, re] of KINDS) if (re.test(hay) && !kinds.includes(label)) kinds.push(label);
    }
    if (kinds.length >= 2) {
      const word = itemWords(query).join(' ');
      return questionOf(`${word} لإيه: ${kinds.slice(0, 3).join(' ولا ')}؟`, {
        need: 'product', options: kinds.slice(0, 3),
        pending: { need: 'product', ask: `${word} ${kinds[0]}` },
      });
    }
  }
  let basket = basketOf(hits);
  // One dish, more than one size, and the customer named none: the sizes and their prices are offered as
  // taps, and nothing is priced until he picks one. Picking for him is how a سنجل turns into a دابل.
  if (basket && basket.items.length === 1) {
    const h = hits.find((x) => Number(x.id) === Number(basket.items[0].product_id));
    const sizes = h && h._sizes ? h._sizes.filter((v) => Number(v.price_cents) > 0) : [];
    if (sizes.length > 1) {
      // A drug sold by the strip and by the box is asked as a unit question, in the words a pharmacist uses,
      // and the two prices are said out loud so the choice is made with the numbers in front of him.
      const asUnit = unitOf(norm(String(sizes[0].size || '')));
      const line = asUnit
        ? `${h.name_ar}: ${sizes.map((v) => `${v.size} بـ${money(v.price_cents)} جنيه`).join('، ')}. تحب شريط ولا علبة؟`
        : `${h.name_ar} فيه ${ar(sizes.length)} أحجام: ${sizes.map((v) => `${v.size} بـ${money(v.price_cents)} جنيه`).join('، ')}. تحب أنهي حجم؟`;
      return questionOf(line, {
        need: 'size', options: sizes.map((v) => v.size),
        pending: { need: 'size', ask: h.name_ar, product_id: h.id, merchant_id: h.merchant_id },
      });
    }
  }
  // The dish is on the shelf but not in the size he said: say which sizes it does have. No substitute size,
  // the same way a missing medicine is never answered with another medicine.
  if (!basket && sizeWant && sizeMissing.length) {
    const m = sizeMissing[0];
    const tail = m.sizes.length === 1
      ? `فيه ${m.sizes[0]} بس. أضيفه؟`
      : `الأحجام المتاحة: ${m.sizes.join('، ')}. تحب أنهي واحد؟`;
    return questionOf(`${m.name} مفيش منه ${sizeWant.size}. ${tail}`, {
      need: 'size', options: m.sizes,
      pending: { need: 'size', ask: m.name },
    });
  }
  // Every ask that loses its item is reported: an answer that quietly drops half a sentence is the customer
  // finding out at the door.
  const covered = new Set(basket ? basket.items.map((i) => i.ask) : []);
  // «مفيش» is a claim about the shelf, so it is made from the rows, not from an index: the ask used to be looked up
  // by its position in the sentence, and one mismatch marked every part missing while five rows sat in the answer.
  const missing = parts.map((pt, i) => ({ i, pt })).filter(({ i, pt }) => {
    if (covered.has(i) || covered.has(String(i))) return false;
    if (brand) return false;
    const ws = itemWords(pt).map(norm).filter(Boolean);
    if (!ws.length) return false;
    return !(hits || []).some((h) => {
      const n = norm(String(h.name_ar || ''));
      return ws.some((w) => n.includes(w));
    });
  }).map(({ pt }) => ({ ask: itemWords(pt).join(' ') || pt, found_at: null, item: null }));
  // A sentence that asks for several things is answered here, in code, and never by the model's mood: «عايز سكر
  // وشاي وبنادول» used to come back as sugar alone, with the other two dropped silently, and the same sentence
  // gave a different basket on the next run. Every part is looked up on its own, all of them are named, and
  // nothing goes into the cart until he says yes.
  const multiParts = parts.filter((pt) => itemWords(pt).length);
  if (multiParts.length >= 2) {
    const found = [];
    const gone = [];
    const partLookups = await Promise.all(multiParts.map(async (pt) => {
      const ws = itemWords(pt).map(norm).filter(Boolean);
      let row = null;
      let bestScore = 0;
      for (const h of (hits || [])) {
        const n = norm(String(h.name_ar || ''));
        if (!ws.length) break;
        const matched = ws.filter((w) => n.includes(w)).length;
        if (!matched) continue;
        // Prefer rows covering all words of this part, then highest word count.
        const score = matched * 10 + (matched === ws.length ? 5 : 0);
        if (score > bestScore) { bestScore = score; row = h; }
      }
      let isClear = !!row && ws.length > 0 && ws.every((w) => norm(String(row.name_ar || '')).includes(w));
      if (!row || !isClear) {
        try {
          const rs = (await searchProducts(env, pt, 3, { cheap: true })) || [];
          if (rs.length) {
            const top = rs[0];
            const nm = norm(String((top && top.name_ar) || ''));
            const topClear = rs.length === 1 || (ws.length > 0 && ws.every((w) => nm.includes(w)));
            if (!row || topClear) { row = top; isClear = topClear; }
          }
        } catch (e) { if (!row) isClear = false; }
      }
      return { pt, row, isClear };
    }));
    for (const { pt, row, isClear } of partLookups) {
      if (row && !found.some((f) => String(f.product_id) === String(row.id))) {
        found.push({ product_id: row.id, merchant_id: row.merchant_id, name: row.name_ar,
          price: Number(row.price_cents) || 0, cashback_bp: Number(row.cashback_bp) || 0,
          merchant_name: row.merchant_name || null,
          // The quantity is what he said about the thing, not a number written on the thing: «بيض بلدي طبق ٣٠» is
          // one tray, and «٢ بيض بلدي طبق ٣٠» is two. The row's own words are taken out of the part first, and the
          // number left over is the count.
          qty: (() => {
            // The row's own words come out of the sentence first, on the raw text, so a digit he said survives:
            // «٢ بيض بلدي طبق ٣٠» leaves «2», and «لبن جهينة كامل الدسم ١ لتر» leaves nothing.
            let raw = norm(String(pt));
            for (const w of norm(String(row.name_ar || '')).split(/[^\p{L}\p{N}]+/u).filter(Boolean)) raw = raw.split(w).join(' ');
            return Math.max(1, Number(quantityOf(raw).count) || 1);
          })(), ask: itemWords(pt).join(' ') || pt,
          clear: isClear, acceptedInInvoice: false, needsReview: !isClear, reason: 'multi_item' });
      } else if (!row) {
        gone.push(itemWords(pt).join(' ') || pt);
      }
    }
    // An order verb adds what is clear, now, with the quantity he said; only a part whose match is not clear is
    // asked about. The owner's rule is that «عايز» is the instruction - asking him again about a line he just
    // ordered is the thing he complained about. A question («فيه لبن وبيض؟») still only offers.
    const clear = found.filter((f) => f.clear);
    const unsure = found.filter((f) => !f.clear);
    // Only the deterministic path adds here. When a model is configured the turn goes through the tool dispatcher
    // (search_products + add_to_cart), and answering before it would take the trace away from a caller that reads
    // it - the app shows which tools built the cart.
    if (!(env && env.GEMINI_API_KEY) && saysAdd(query) && clear.length) {
      const items = clear.map((f) => ({ product_id: f.product_id, name: f.name, qty: f.qty, merchant_id: f.merchant_id,
        price: f.price, line_total: Math.round(f.price * f.qty) }));
      const [, octx] = await Promise.all([
        saveCart(env, caller, items.map((i) => ({ product_id: i.product_id, qty: i.qty })), items[0].merchant_id),
        orderContext(env, caller).catch(() => null),
      ]);
      const goods = items.reduce((a, i) => a + i.line_total, 0);
      const delivery = octx && octx.pass ? 0 : Number((octx && octx.delivery_fee) || 0);
      const cashback = clear.reduce((a, f) => a + Math.floor((Math.round(f.price * f.qty) * (f.cashback_bp || 0)) / 10000), 0);
      const ask = unsure.length ? ` ومحتاج أتأكد من ${unsure.map((f) => f.ask).join(' و')}: تقصد إيه بالظبط؟` : '';
      const missNote = gone.length ? ` وملقتش ${gone.join(' و')}.` : '';
      return {
        mode: 'search', intent: 'search',
        answer: `ضفتلك ${items.map((i) => `${i.name} ${i.qty}`).join('، ')}. المنتجات ${money(goods)} جنيه`
          + (delivery ? ` والتوصيل ${money(delivery)} جنيه، الإجمالي ${money(goods + delivery)} جنيه.` : '، والتوصيل مجاني.')
          + `${missNote}${ask}`,
        confirm_line: CONFIRM_LINE, needs_confirm: true,
        merchant: { id: items[0].merchant_id, name: clear[0].merchant_name || null },
        merchants: [], items, total: goods + delivery, cashback, show_cashback: 1,
        missing: gone.map((g) => ({ ask: g, found_at: null, item: null })),
        results: items, held: unsure,
        cart: { merchant_id: items[0].merchant_id,
          items: items.map((i) => ({ merchant_id: i.merchant_id, product_id: i.product_id, variant_id: null, qty: i.qty })) },
        options: unsure.map((f) => f.ask),
        pending: unsure.length ? { need: 'confirm', ask: unsure.map((f) => f.product_id).join(',') } : null,
      };
    }
    // A configured model answers the sentence itself, through the tools (search_products + add_to_cart). Offering
    // here would take that turn away from it and leave the caller with no trace of what built the cart.
    if (found.length && !(env && env.GEMINI_API_KEY)) {
      const names = found.map((f) => f.name).join('، ');
      const tail = gone.length ? ` وملقتش ${gone.join(' و')}.` : '.';
      return {
        mode: 'question', intent: 'search',
        answer: `لقيت ${names}${tail} تحب أضيفهم؟`,
        confirm_line: null, needs_confirm: false,
        merchant: null, merchants: [], items: [], total: 0, cashback: 0, show_cashback: 1,
        held: found, missing: gone.map((g) => ({ ask: g, found_at: null, item: null })),
        results: found.map((f) => ({ product_id: f.product_id, name: f.name, merchant_id: f.merchant_id })),
        cart: null, options: found.map((f) => f.name),
        pending: { need: 'confirm', ask: found.map((f) => f.product_id).join(',') },
      };
    }
  }
  const ctx = await orderContext(env, caller);
  // The customer's own words travel with the invoice so a quantity can be traced back to something said.
  ctx.text = query;
  // The cart on the shelf is the cart the app shows: read before the turn, written back when the turn changed it.
  const saved = await loadCart(env, caller);
  ctx.cartLines = saved.lines;
  ctx.cartRows = saved.rows;
  ctx.preIds = saved.lines.map((l) => String(l.product_id));
  // The app sends the cart it is showing, with the unit he picked. That basket is what the screen and the
  // confirm button work on, so it is the basket the readback prices; the saved cart is the fallback for a
  // caller with no screen. Without this the sentence and the cart were two different baskets.
  if (appCart && Array.isArray(appCart.items) && appCart.items.length) {
    const rows = await cartRowsFor(env, appCart.items);
    if (rows.length) {
      ctx.cartLines = appCart.items.map((i) => ({ product_id: String(i.product_id), variant_id: i.variant_id || null, qty: Math.max(0.05, Number(i.qty) || 1) }));
      ctx.cartRows = rows;
      ctx.preIds = ctx.cartLines.map((l) => String(l.product_id));
    }
  }
  // No candidates from the catalogue means no model call at all: there is nothing for it to pick from, and a
  // request with an empty shelf can be answered from code for zero tokens.
  // A brand the spelling list resolved is answered from the rows, end to end: no model reading of the sentence and
  // no tool run, because either one picks a row of its own - «كليرار» was answered with the 7-tablet strip while the
  // card above showed the 14-tablet box, same price, two different packs.
  const toolRun = (!brand && wantsTools(query, hits)) ? await orderWithTools(env, query, hits, ctx) : null;
  // A turn that added or removed something is written back to the cart, so the next sentence and the cart
  // screen work on the same basket.
  if (toolRun && (toolRun.trace || []).some((t) => t.name === 'add_to_cart' || t.name === 'remove_from_cart')) {
    const first = (toolRun.order.items || [])[0];
    const row = first ? (toolRun.rows || []).find((r) => String(r.id) === String(first.product_id)) : null;
    await saveCart(env, caller, toolRun.order.items || [], (row && row.merchant_id) || saved.merchantId);
  }
  let order = toolRun ? toolRun.order : ((hits.length && !brand) ? await orderWithModel(env, query, hits, ctx) : null);
  let invoiceRows = toolRun ? toolRun.rows : hits;
  // The invoice is the whole basket, not this turn's lines. The cart the app shows was filled by earlier
  // sentences, so a readback built from one sentence told him 126 while the button charged 378. The saved
  // cart is merged into this turn's order before anything is priced, and the merged basket is written back,
  // so the cart screen, the quote and the sentence are one basket and one number.
  if (order && !toolRun) {
    const pre = (ctx.cartLines || []).map((l) => ({ product_id: String(l.product_id), qty: Math.max(0.05, Number(l.qty) || 1) }));
    if (pre.length) {
      const items = pre.map((l) => ({ ...l }));
      for (const it of (order.items || [])) {
        const id = String(it && it.product_id);
        if (!id) continue;
        const same = items.find((x) => x.product_id === id);
        // Said again in a new sentence means one more, the same way the cart adds a line it already holds.
        // The same line said again without a new number is the same line: the basket keeps the larger of the
        // two quantities instead of doubling what he already had.
        if (same) same.qty = Math.max(same.qty, Math.min(20, Number(it.qty) || 1));
        else items.push({ product_id: id, qty: it.qty });
      }
      order = { ...order, items };
      const seen = new Set(invoiceRows.map((r) => String(r.id)));
      invoiceRows = [...invoiceRows, ...(ctx.cartRows || []).filter((r) => !seen.has(String(r.id)))];
    }
  }
  const alt = null;
  if (order) {
    const inv = invoiceFromOrder(invoiceRows, order, ctx);
    const lines = inv.items;
    // The basket the invoice just priced is the basket the next sentence and the cart screen work on. Only
    // the lines that survived the invoice are written back, so a line held for review never becomes a
    // silent line in the cart that a later turn invoices without asking.
    // The cart is written only when the sentence itself asked for the item: an explicit order verb is the
    // customer's instruction. An answer the assistant offered waits for «أيوه», and a passing mention writes
    // nothing - both are shown as `proposed` only.
    const saidAdd = saysAdd(query);
    if (saidAdd && lines.length) {
      const firstRow = invoiceRows.find((r) => String(r.id) === String(lines[0].product_id)) || invoiceRows[0];
      await saveCart(env, caller, lines.map((i) => ({ product_id: i.product_id, qty: i.qty })),
        (firstRow && firstRow.merchant_id) || saved.merchantId);
    }
    let said = String(order.reply || '').trim();
    // Second net: the model was told not to name a price, and if it names one that is not on the invoice the
    // sentence is not read out. The numbers the customer sees are the invoice's.
    const guard = { items: lines, total: inv.goods };
    if (said && !pricesAreReal(said, guard)) said = said.replace(/\d+(?:[.,]\d+)?\s*(?:جنيه|ج(?:\s|$|[.)،]))/g, '').replace(/\s{2,}/g, ' ').trim();
    const heldQty = (inv.held || []);
    const heldNames = heldQty.map((h) => h.name).join('، ');
    const addedLine = lines.map((i) => `${i.name} ${i.qty}`).join('، ');
    const askQty = heldQty.length
      ? `محتاج أتأكد من الكمية: ${heldNames}. قولي كل واحد كام وأنا أضيفه.`
      : '';
    // A sentence that says «تم إضافة» over a line that was held is a lie he sees the moment the cart opens: the
    // basket is empty and the total is zero. So when anything was held, the sentence is written here from the
    // invoice - what actually went in, and what is still waiting on him - never taken from the model.
    let head = said || (lines.length ? addedLine : (askQty || 'مفيش الحاجة دي عندنا.'));
    if (heldQty.length) head = lines.length ? `ضفتلك ${addedLine}.` : `لقيت ${heldNames}، ${heldQty.length === 1 ? 'تحب أضيفه؟' : 'تحب أضيفهم؟'}`;
    // What he pays, in the order the button charges it: the goods, the delivery, and the number that leaves
    // his hand. When the wallet covers part of it, the number he pays is the one that is said last.
    const basketTotal = inv.goods + inv.delivery;
    const payBits = [`المنتجات ${money(inv.goods)} جنيه`];
    if (inv.delivery) payBits.push(`التوصيل ${money(inv.delivery)} جنيه`);
    else payBits.push('التوصيل مجاني');
    const payLine = inv.walletUsed
      ? `${payBits.join('، ')}، الإجمالي ${money(basketTotal)} جنيه، والمحفظة بتغطي ${money(inv.walletUsed)}، تدفع ${money(inv.cashToPay)} جنيه.`
      : `${payBits.join('، ')}، الإجمالي ${money(basketTotal)} جنيه.`;
    // The cashback comes back later and changes nothing about what he pays now, so it is said after the
    // number and only when the sentence does not already carry it.
    const cbLine = inv.show_cashback && inv.cashback > 0 && !String(head).includes(money(inv.cashback))
      ? ` وهيرجعلك ${money(inv.cashback)} جنيه على المحفظة.` : '';
    // جدول النية في مسار الأدوات كمان (ده المسار اللي الموديل بيشتغل فيه): نفس السطر، ونفس القاعدة —
    // الصيدلية ملهاش سطر وملهاش صفوف.
    const semTool = sem;
    const semToolOk = !!(semTool && semTool.section && (await semSector(env, semTool.ids)) !== 'pharmacy');
    const semPre = semToolOk ? `القسم: ${semTool.section}. ` : '';
    return {
      mode: lines.length ? 'search' : 'question',
      intent: 'search',
      semantic_section: semToolOk ? semTool.section : null,
      semantic_ids: semToolOk ? semTool.ids : null,
      // The cashback is said before the prices, so the sentence ends on the number he pays: a listener who
      // stops at the last figure stops on the amount leaving his hand, not on money coming back later.
      answer: (semPre + (lines.length ? `${String(head).replace(/[.،]\s*$/, '')}.${cbLine} ${payLine} ${CONFIRM_LINE} لو عاجبك.${askQty ? ' ' + askQty : ''}` : head)).trim(),
      confirm_line: lines.length ? CONFIRM_LINE : null,
      needs_confirm: !!lines.length,
      merchant: inv.merchant,
      merchants: inv.shops,
      items: lines,
      held: heldQty,
      total: inv.goods,
      cashback: inv.cashback,
      show_cashback: inv.show_cashback,
      delivery_fee: inv.delivery,
      wallet_used: inv.walletUsed,
      cash_goods: inv.cashGoods,
      cash_to_pay: inv.cashToPay,
      missing: [],
      results: lines,
      // The screen adopts this as its cart, so what it shows is the basket that was just priced instead of
      // its own copy that could drift by a line.
      cart: (saidAdd && lines.length) ? { merchant_id: (lines[0] && lines[0].merchant_id) || null,
        items: lines.map((i) => ({ merchant_id: i.merchant_id || null, product_id: i.product_id, variant_id: i.variant_id || null, qty: i.qty })) } : null,
      options: inv.recs.map((r) => r.row.name_ar),
      recommendations: inv.recs.map((r) => ({ product_id: r.row.id, name: r.row.name_ar, reason: r.reason })),
      note: `model:${order.model}`,
      model_tokens: order.usage,
      model_rows: order.sent || null,
      model_json: order.raw,
      // Which tools the model asked for and in what order, so a proof can show the dispatch itself.
      tool_calls: toolRun ? toolRun.trace.map((t) => ({ name: t.name, args: t.args })) : null,
      // The order the assistant prepared and did not place. The screen shows this read-back and posts the token
      // to /api/orders/confirm; nothing else can place it, and nothing here has been ordered yet.
      intent: (() => {
        const t = toolRun && (toolRun.trace || []).find((x) => x.name === 'place_order' && x.result && x.result.intent_id);
        return t ? {
          id: t.result.intent_id, payment: t.result.payment, items: t.result.items || [],
          goods_egp: t.result.goods_egp, delivery_egp: t.result.delivery_egp, total_egp: t.result.total_egp,
        } : null;
      })(),
    };
  }
  // No model, no invented answer: keep only the rows that matched the words he actually said.
  const sure = hits.filter((h) => !h._fix && !h._approx);
  if (basket && basket._hits && basket._hits.some((h) => h._fix || h._approx)) basket = basketOf(sure);
  // A row that came from a cut letter is not an answer, it is a question: «ملقتش شوكة، عندي شوك، تقصده؟».
  // Nothing from it reaches the cart, and the screen is handed the words, not a line to price.
  const approxHit = (hits || []).find((h) => h._approx);
  const ap = approxHit ? approxHit._approx : null;
  // **التخمين لازم يكون تخمين حروف، مش كلمة تانية (كيرلس، ٢١ ديسمبر).** «حاجة للبيرة» ردّت
  // «عندي أحذية لايت ريسر 4.0»: اللي اتخمّن عليه («حاجة») مالوش حروف من الاسم. التخمين المسموح
  // بيشارك أول ٣ حروف («شوكة» → «شوك» · «كليرار» → «كلير اير»). غير كده: مفيش سؤال تخمين.
  const apFrom = normPhon(String((ap && ap.from) || ''));
  const apNear = !!ap && (apFrom.length < 3 || normPhon(String(ap.to || '')).includes(apFrom.slice(0, 3)));
  if (approxHit && apNear && (!basket || !(basket.items || []).length)) {
    return questionOf(`ملقتش ${ap.from}، عندي ${ap.to}، تقصده؟`, {
      need: 'product',
      options: [`أيوه ${ap.to}`, 'لا شكراً'],
      pending: { need: 'product', ask: ap.to, approx: { from: ap.from, to: ap.to, product_id: approxHit.id } },
      debug_hits: (hits || []).slice(0, 12).map((h) => ({ id: h.id, name: h.name_ar, price: h.price_cents })),
    });
  }
  // **الصيغة بتتعرض سؤال، مش إضافة (٢٤ ديسمبر).** فهرس الصيغ (aliases2) بيرجّع صفوف بعلامة `_fix`
  // («صاونه» → «صابونه»)، والمسار كان بيرميها لأنها مش «sure» فبيرد «مفيش صاونه» — يعني الفهرس
  // موجود وموصّل وبرضه مش مستخدم. دلوقتي بتتعرض بنفس صيغة التخمين: «فهمتها صابونه، عندي …، تقصده؟»،
  // ومفيش حاجة بتتضاف للسلة من غير «أيوه».
  const fixHit = (hits || []).find((h) => h && h._alias);
  if (fixHit && (!basket || !(basket.items || []).length)) {
    const fx = fixHit._alias;
    const fxName = String(fixHit.name_ar || fixHit.name || '');
    return questionOf(`فهمتها ${fx.to}، عندي ${fxName}، تقصده؟`, {
      need: 'product',
      options: [`أيوه ${fx.to}`, 'لا شكراً'],
      pending: { need: 'product', ask: fx.to, approx: { from: fx.from, to: fx.to, product_id: fixHit.id || fixHit.product_id } },
      debug_hits: (hits || []).slice(0, 12).map((h) => ({ id: h.id, name: h.name_ar, price: h.price_cents })),
    });
  }
  // The cart the screen holds is on this invoice too. A code-built answer that totals only the sentence he
  // just said reads one number while the confirm button charges another, and that is the whole defect.
  if (basket && ctx.cartLines && ctx.cartLines.length) {
    const extra = [];
    for (const l of ctx.cartLines) {
      if (basket.items.some((i) => String(i.product_id) === String(l.product_id))) continue;
      const row = (ctx.cartRows || []).find((r) => String(r.id) === String(l.product_id));
      if (!row) continue;
      const qty = Math.max(1, Number(l.qty) || 1);
      extra.push({ product_id: row.id, name: row.name_ar, price: row.price_cents, qty, line_total: Number(row.price_cents) * qty,
        unit: row.unit, merchant: row.merchant_name });
    }
    // A line the basket already holds keeps the quantity it has: saying the item again without a new number is
    // not a second one.
    for (const i of basket.items) {
      const same = ctx.cartLines.find((l) => String(l.product_id) === String(i.product_id));
      if (same) i.qty = Math.max(Number(i.qty) || 1, Number(same.qty) || 1);
    }
    if (extra.length) basket = { ...basket, items: [...basket.items, ...extra] };
  }
  // Everything he named is priced on request: there is nothing to invoice and nothing to confirm. That is a
  // question to the shop, not an empty cart and not a zero.
  if (basket && !(basket.items || []).length && (basket.on_request || []).length) {
    const names = basket.on_request.slice(0, 2).join(' و');
    return questionOf(`سعر ${names} عند الطلب، مش متسجل عندنا. تحب أسأل ${basket.merchant_name || 'المحل'} وأقولك؟`, {
      need: 'price_on_request', options: ['أيوه اسأل', 'لا شكراً'], pending: { need: 'price_on_request', ask: names },
    });
  }
  // Nothing to put on the invoice. This answer is built in code, with no model call: it says the word he
  // actually said, says it is not there, and asks one short question he can answer. Never a bare مفيش, and
  // never "write the name more clearly" - that is the line he called a database.
  // **نية دوائية معروفة: مفيش سلة (كيرلس، ٢١ ديسمبر).** «حاجة للمناعة» ضافت بند من غير سؤال.
  // العميل قال حالة/نية، والدوا مابيتضافش من غير «أيوه» — البوابة هي نفسها، بس من فوق.
  if (semPharmLine) basket = null;
  if (!basket) {
    // Before saying it is not there: the shelf may carry it with a price the pharmacist confirms. His rule
    // (13 Dec): «موجود بس سعره عند الطلب، الصيدلي بيأكده», and no price is ever invented for it.
    const onReq = await priceOnRequestMatches(env, query, 2).catch(() => []);
    if (onReq.length) {
      const names = onReq.map((r) => r.name_ar).slice(0, 2).join(' و');
      return {
        mode: 'search', intent: 'search', on_request: names,
        answer: `${names} موجود بس سعره عند الطلب، الصيدلي بيأكده. تحب أضيفه للسلة وأسأله؟`,
        results: onReq.map((r) => ({ product_id: r.id, name: r.name_ar, price: null, price_on_request: 1, merchant_id: r.merchant_id, merchant_name: r.merchant_name })),
        need: 'price_on_request', options: ['أيوه اسأل', 'لا شكراً'], pending: { need: 'price_on_request', ask: names },
      };
    }
    // **«مفيش» لازم يكون فيها اسم (كيرلس، ٢١ ديسمبر).** «حاجة مش موجودة خالص» طلّعت «مفيش مش خالص
    // عندنا» — الكلمات اللي اتشالت من الطلب (مش · خالص) هي اللي فضلت. الاسم بيتصفّى من كلمات النفي
    // والحشو، ولو مافضلش اسم فالجواب سؤال محايد، مش نفي على كلام فاضي.
    const NOT_WHAT = /^(?:مش|مو|ما|خالص|موجود|موجوده|موجودة|حاجه|حاجة|في|عندك|عندكم|لو|سمحت|من|فضلك|عايز|عاوز|محتاج|هات|لي|ممكن|ياريت)$/;
    const what = itemWords(query).filter((t) => !NOT_WHAT.test(t)).slice(0, 4).join(' ');
    if (!what) {
      return questionOf(FALLBACK_ASK, {
        need: 'product', options: ['أيوه دورلي', 'لا شكراً'], pending: { need: 'product', ask: query }, ask: [FALLBACK_ASK],
      });
    }
    // **الجدول الدلالي قبل جملة «مفيش» (كيرلس، ٢١ ديسمبر).** الجملة دي بتتكتب هنا، والعميل ساعتها
    // بيكون قال نية معروفة: «حاجة للفيتامينات» · «حاجة للشاي» — والجدول عارف القسم. الصيدلية بتاخد
    // سطر القسم + استشارة صيدلي (مفيش صف دوا)، وغيرها بياخد صفوف القسم. لو الجدول ماعرفش، «مفيش» زي ما هي.
    if (semPharmLine) {
      return questionOf(semPharmLine, {
        need: 'product', options: ['أيوه هقولك الاسم'], pending: { need: 'product', ask: query }, ask: [semPharmLine],
      });
    }
    if (sem && sem.section) {
      const semRows2 = await semRescue(env, query, 12, sectorFor(query), null).catch(() => null);
      if (semRows2 && semRows2.length) {
        const picked = semRows2.slice(0, 2);
        const names = picked.map((r) => r.name_ar).join(' و');
        const q2 = `ملقتش «${what}» بالاسم، بس دي حاجات من قسم ${sem.section}: ${names}. تقصده؟`;
        return questionOf(q2, {
          results: picked.map((r) => ({ product_id: r.id, name: r.name_ar, price: r.price_cents, merchant_id: r.merchant_id,
            merchant_name: r.merchant_name, proposed: 1 })),
          suggested: picked.map((r) => ({ product_id: r.id, merchant_id: r.merchant_id, name: r.name_ar,
            price: r.price_cents, qty: 1, unit: r.unit || '', merchant_name: r.merchant_name })),
          semantic_section: sem.section, ask: [q2], need: 'product', options: ['أيوه', 'لا شكراً'],
          pending: { need: 'product', ask: query },
        });
      }
    }
    return questionOf(`مفيش ${what} عندنا. تحب أدورلك على حاجة تانية بتعمل نفس الشغل؟`, {
      need: 'product', options: ['أيوه دورلي', 'لا شكراً'], pending: { need: 'product', ask: query },
    });
  }
  // The customer's own words are the order: an explicit verb writes the basket here too, so the app and the next
  // sentence see the line he asked for. A mention or an offer writes nothing.
  if (saysAdd(query) && basket && (basket.items || []).length) {
    await saveCart(env, caller, basket.items.map((i) => ({ product_id: i.product_id, qty: i.qty })), basket.merchant_id);
  }
  const base = {
    mode: 'search', intent: 'search',
    answer: (basket && basket._hits.some((h) => h._fix)
      ? `فهمتها ${basket._hits.find((h) => h._fix)._fix.to}. ` : '')
      + (basket ? answerFor(basket, hits, query, missing, alt, { delivery_fee: ctx.delivery_fee, pass: ctx.pass, wallet_cents: ctx.wallet_cents })
        : answerFor(null, [], query, missing, alt))
      // A row priced on request is said out loud and left out of the invoice: no price is invented for it and
      // it never counts as free.
      + (basket && basket.on_request && basket.on_request.length
        ? ` و${basket.on_request.slice(0, 2).join(' و')} سعره عند الطلب، بنسأل المحل ونقولك.` : ''),
    confirm_line: basket ? CONFIRM_LINE : null,
    needs_confirm: !!basket,
    merchant: basket ? { id: basket.merchant_id, name: basket.merchant_name } : null,
    items: basket ? basket.items : [],
    total: basket ? basket.total : 0,
    cashback: cashbackOf(basket),
    show_cashback: basket ? basket.show_cashback : 1,
    missing,
    results: basket ? basket.items : [],
    // The lines this answer offers. Offered, not added: the cart is written only by the customer's own tap.
    proposed: basket ? basket.items : [],
    // The brand the spelling list named, so the reply carries it as a result and not as a question.
    did_you_mean: brand,
    // جدول النية: العبارة اللي مش اسم صنف والقسم اللي بيرد عليها، بنفس المحرك اللي المتجر بيشتغل بيه.
    semantic_ids: semOut.ids || null,
    semantic_section: semOut.section || null,
    // What the search handed over, so a live proof can see the rows the rules worked on and not only the one
    // line that came out. Only ever returned to a caller that asks for the debug header.
    debug_hits: (hits || []).map((h) => ({ id: h.id, name: h.name_ar, price: h.price_cents })),
    // Same rule as the model path: a sentence with an order verb writes the basket, an answer the assistant
    // offered does not.
    cart: (saysAdd(query) && basket && basket.items.length) ? { merchant_id: basket.merchant_id || null,
      items: basket.items.map((i) => ({ merchant_id: i.merchant_id || basket.merchant_id || null, product_id: i.product_id, variant_id: i.variant_id || null, qty: i.qty })) } : null,
  };

  // نية معروفة في الصيدلية: السطر هو الرد. مفيش صفوف (الدوا مابيتوصّفش) ومفيش «مفيش … عندنا».
  if (semPharmLine && !(base.items || []).length && !(base.results || []).length) {
    base.answer = semPharmLine;
    base.ask = [semPharmLine];
    base.mode = 'question';
    base.needs_confirm = false;
    base.total = 0;
  }

  // سطر القسم: واحد بالكتير، وقدّام الرد عشان يتقال الأول.
  if (semLine) {
    base.answer = `${semLine} ${base.answer}`.trim();
    base.semantic_section = sem.section;
    base.semantic_ids = sem.ids;
    if (semScreen.length) {
      const screen = semScreen.map((r) => ({ product_id: r.id, name: r.name_ar, price: r.price_cents, qty: 1, line_total: r.price_cents,
        unit: r.unit, merchant: r.merchant_name, merchant_id: r.merchant_id, section: sem.section, proposed: 1 }));
      for (const key of ['items', 'results', 'proposed']) if (Array.isArray(base[key])) base[key] = [...base[key], ...screen];
    }
  }
  // A colour or a size that is not on the shelf does not lose the product: the answer says which one it
  // picked, so nobody is surprised by a white shirt when they asked for a blue one.
  const relaxedHit = (basket ? basket._hits : hits).find((h) => h._relaxed && h._relaxed.length);
  // "كيلو لبن" against a shelf of 200 ml cartons: the closest thing is said, and the gap is named.
  const gramsAsked = quantityOf(query).grams;
  if (basket && gramsAsked && !/كجم|كيلو/.test(norm(String(basket.items[0].unit || '')))) {
    const g = gramsInName(basket.items.map((i) => i.name).join(' '));
    if (g != null && Math.abs(g - gramsAsked) > Math.max(25, gramsAsked * 0.25)) {
      base.answer = `مفيش بالوزن ده، أقرب حاجة ${basket.items[0].name}. ${base.answer}`;
    }
  }
  // A size is not in this catalogue, so the app says who confirms it instead of pretending a shirt is
  // large because the word لارج was in the sentence.
  // A size is said two ways: "مقاس 32" or just the number in a sentence about clothes ("تيشيرت رجالي 32").
  // Both mean the shop has to confirm it, because the size is not written on the shelf.
  const sizeAsked = (norm(query).match(/لارج|ميديم|سمول|xl|xxl|اكس لارج|مقاس ?[0-9٠-٩]+/) || [])[0]
    || (CLOTHES_WORD_RE.test(norm(query)) ? ((norm(query).match(/(?:^|\s)[0-9٠-٩]{2,3}(?=\s|$)/) || [])[0] || '').trim() || null : null);
  if (basket && sizeAsked && !relaxedHit && !basket.items.some((i) => norm(String(i.name || '')).includes(sizeAsked))) {
    base.answer = `المقاس مش مكتوب عندنا، فالمحل هو اللي يأكد المقاس. ${base.answer}`;
  }

  if (relaxedHit) {
    const droppedWords = [...new Set(relaxedHit._relaxed)];
    const sizeOnly = droppedWords.some((t) => /^\p{Nd}+$/u.test(t) || /مقاس|size|l|x/i.test(t));
    // A number that could not be matched is a size in a clothes sentence. Anywhere else it was how many,
    // and saying "مفيش المقاس ده" over a grocery count is a sentence about nothing.
    const said = droppedWords.filter((t) => !/^\p{Nd}+$/u.test(t) && !isNumberWord(t));
    const dropped = said.length ? said.join(' و') : (sizeOnly && CLOTHES_WORD_RE.test(norm(query)) ? 'المقاس ده' : null);
    const picked = basket ? basket.items.map((i) => i.name).slice(0, 2).join(' و') : relaxedHit.name_ar;
    if (dropped) base.answer = `مفيش ${dropped} في اللي على الرف، فجبتلك ${picked}. ${base.answer}`;
  }

  // The model reads the sentence and says it in Egyptian Arabic; the catalogue still owns every fact. It
  // is given the invoice's own lines, and anything it says that carries a price the invoice does not have
  // is thrown away rather than shown: a number the customer hears must be a number he is charged.
  const facts = basket
    ? basket.items.map((i) => ({ name_ar: i.name, price_cents: i.price, merchant_name: basket.merchant_name }))
    : hits;
  // The model is spent only where a choice has to be explained: the search came back with more than one
  // distinct row, or the reply itself is a question. One clear product is answered in code, so the free quota
  // is not spent on every word he says.
  const distinct = new Set((hits || []).map((h) => String(h.name_ar || ''))).size;
  const needsWords = base.mode === 'question' || (base.items || []).length > 1 || distinct > 1;
  const model = needsWords ? await askModel(env, query, facts) : null;
  if (model && pricesAreReal(model.text, basket)) {
    return { ...base, mode: 'model', answer: (base.semantic_section ? `القسم: ${base.semantic_section}. ` : '') + (base.total ? `${model.text} ${CONFIRM_LINE} لو عاجبك.` : model.text), note: `model:${model.model}` };
  }
  if (brand) {
    // The one row the sentence is about: the first row of the search, the same row the card draws. It is offered,
    // not added - the basket is empty until he says yes - so the panel says «مقترح» and the badge does not move.
    const line = (basket && (basket.items || [])[0]) || null;
    base.suggested = line ? [{ product_id: line.product_id, merchant_id: line.merchant_id || (basket && basket.merchant_id) || null,
      name: line.name, price: line.price, qty: line.qty || 1, unit: line.unit || '', merchant_name: (basket && basket.merchant_name) || '' }] : null;
    base.items = [];
    base.needs_confirm = false;
    base.total = 0;
    base.cashback = 0;
    base.confirm_line = null;
    base.cart = null;
    if (line) {
      base.answer = `لقيت ${line.name} بـ${money(line.price)} جنيه عند ${basket.merchant_name}. مقترح، مش في السلة: تحب أضيفه؟`;
    }
  }
  return base;
}

// A sentence with one unclear part is not a blocked sentence. The parts that are clear are answered, the
// unclear one (clothes with no gender) becomes a question, and `pending` carries only that part so the
// customer's one-word reply completes it. A reply is joined to the part that was waiting.
// Which brain answered, said plainly so it can be checked rather than guessed at: the model by name when it
// wrote the sentence, "code" when the answer was built without one (no model, or nothing on the shelf to
// show it). It rides alongside the answer and never changes a word the customer hears.
function withBrain(out) {
  if (out && !out.error && !out.brain) {
    out.brain = out.note && String(out.note).startsWith('model:') ? String(out.note).slice(6)
      : (out.model_tokens ? 'model' : 'code');
  }
  return out;
}

async function respond(env, q, pending, caller, appCart) {
  // The medicine rule comes before everything: a condition is never searched for, never sent to the model and
  // never turned into a suggestion. Only a product he names himself goes on from here.
  const med = medicineGuard(q);
  if (med) {
    if (!med.keep) {
      // **الصيدلية: القسم بيتقال، والدوا مابيتوصّفش (كيرلس، ٢١ ديسمبر).** العميل قال العَرَض بنفسه،
      // فـ«قوللي العَرَض» مش سؤال — ده رد على سؤال سأله، ومابيسيبش رد. اللي بيتقال: اسم القسم من
      // جدول النية (اسم قسم، مش اسم دوا) + «استشير صيدلي». ولو الجدول ماعرفهوش، السطر العام زي ما هو.
      const semSec = await semLookup(env, q).then((x) => (x && x.section) || null).catch(() => null);
      const line = semSec
        ? `حاجة زي دي في قسم ${semSec}، بس استشير صيدلي قبل أي دوا.`
        : MEDICINE_SAFE;
      return withBrain(questionOf(line, {
        need: 'product', options: ['أيوه هقولك الاسم'], pending: { need: 'product', ask: '' }, ask: [line],
      }));
    }
    const out = await respondInner(env, med.keep, pending, caller, appCart);
    if (out && !out.error && out.answer) out.answer = oneQuestion(`${out.answer} ${med.tail}`.trim());
    return withBrain(out);
  }
  const final = await respondInner(env, q, pending, caller, appCart);
  if (final && !final.error && final.answer) final.answer = oneQuestion(final.answer);
  return withBrain(neverSilent(final));
}

// **السكوت ممنوع (كيرلس، ٢١ ديسمبر).** رد فيه سؤال في `answer` ومفيش حاجة في `ask` = الواجهة
// مابتقولش حاجة، والصوت مابيسألش. والرد اللي كله فاضي (مفيش بند ولا سؤال ولا اقتراح ولا نص) أسوأ.
// القاعدة بتتنفّذ بعد كل المسارات، في مكان واحد: سؤال بيتنقل لـ`ask`، ورد فاضي بياخد سؤال افتراضي.
const FALLBACK_ASK = 'مش لاقي الطلب ده، تقصد إيه بالظبط؟';
function neverSilent(out) {
  if (!out || out.error) return out;
  const ask = Array.isArray(out.ask) ? out.ask.filter((x) => String(x || '').trim()) : [];
  const text = String(out.answer || '').trim();
  if (!ask.length && text && out.mode === 'question') ask.push(text);
  // **«مفيش» مش رد على نية (كيرلس، ٢١ ديسمبر).** لو مفيش بند ولا اقتراح ولا بند ناقص بالاسم،
  // وجملة الرد «مفيش … عندنا»، فده فراغ بلُغة تانية: العميل قال نية، والجواب عنها سؤال محايد
  // أو قسم — مش نفي. النفي بيفضل لما يكون فيه بند بالاسم مالوش وجود.
  const named = Array.isArray(out.missing) ? out.missing.filter((m) => m && (m.name || m.ask)) : [];
  const bare = !(out.items || []).length && !(out.suggestions || []).length && !(out.results || []).length
    && !(out.proposed || []).length && !named.length;
  if (bare && !ask.length && /^(?:مفيش|ملقتش)/.test(text)) {
    out.answer = FALLBACK_ASK;
    ask.push(FALLBACK_ASK);
  }
  const any = (out.items || []).length || (out.suggestions || []).length || (out.recommendations || []).length
    || (out.results || []).length || (out.proposed || []).length || ask.length || String(out.answer || '').trim();
  if (!any) {
    out.mode = 'question'; out.answer = FALLBACK_ASK; ask.push(FALLBACK_ASK);
    out.needs_confirm = false; out.items = []; out.total = 0;
  }
  out.ask = ask;
  return out;
}

async function respondInner(env, q, pending, caller, appCart) {
  let query = String(q || '').trim().slice(0, 1000);
  if (!query) return respondCore(env, q, pending, caller, appCart);
  // A one-word reply that finishes the waiting ask is joined here, and then the waiting ask is spent: the
  // answer may not read the same reply a second time.
  let waiting = pending;
  if (pending && pending.need === 'audience' && pending.ask && audienceOf(norm(query))) {
    query = `${String(pending.ask).slice(0, 200)} ${query}`.slice(0, 1000);
    waiting = null;
  }
  const parts = asksOf(query).length ? asksOf(query) : [query];
  const unclear = parts.filter((pt) => sectorFor(pt) === 'clothes' && !audienceOf(norm(pt)));
  const clear = parts.filter((pt) => !unclear.includes(pt));
  if (!unclear.length || !clear.length) return respondCore(env, query, waiting, caller, appCart);
  const r = await respondCore(env, clear.join('، '), null, caller, appCart);
  if (r.error) return r;
  const Q = 'رجالي ولا نسائي ولا أطفال؟';
  return {
    ...r,
    answer: `${r.answer} ${words(unclear[0]).join(' ') || 'الهدوم'}: ${Q}`,
    question: Q, options: ['رجالي', 'نسائي', 'أطفال'],
    pending: { need: 'audience', ask: unclear.join('، ') },
  };
}

export { fixConfusions, quantityOf, setSuggester, setPharmacyMatch, keyOf, respond, invoiceFromOrder, extractText, searchProducts, priceOnRequestMatches, extraStrengthsOk, looseSearch, looseNorm, readSpokenLine, strengthIn, strengthOk, strengthAsk, strengthIsTheName, toolDispatcher, orderWithTools, asksOf, basketOf, cashbackOf, answerFor, norm, words, bare, shelfOf, SHELVES, STAPLES, VARIETIES, CONFIRM_LINE, transcribeAudio, decideMatch, normPhon, dice, extractVoice, replyVoice, resolveRecs, EXTRACT_PROMPT, REPLY_PROMPT, orderContext, runVoiceFlow, voiceOrder, loadCart, saveCart, wantsTools };