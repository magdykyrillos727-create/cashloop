// Voice ordering intent router. It turns one Egyptian-Arabic utterance into tool calls from
// src/tools.js and a spoken reply. The wake word itself is handled on the phone, before this runs.
//
// The ladder below is the whole command surface: corrections, cart reading, money questions
// (total, cashback, wallet, savings, delivery, pass), order questions (status, repeat, cancel),
// catalogue questions (price, availability, cheapest, what is in a store) and navigation.
// Anything it does not understand gets an honest "I did not catch that" plus what it can do.
const { runTool, cartToken, armedToken, invoice, splitCashback, normCart, searchProducts } = require('./tools');
const C = require('./core');
const T = require('./text');
const { norm } = T;

const NUM = { 'واحد': 1, 'اتنين': 2, 'اثنين': 2, 'تلاته': 3, 'تلاتة': 3, 'ثلاثه': 3, 'اربعه': 4, 'اربعة': 4, 'خمسه': 5, 'خمسة': 5,
  'سته': 6, 'ستة': 6, 'سبعه': 7, 'سبعة': 7, 'تمانيه': 8, 'تمانية': 8, 'تسعه': 9, 'تسعة': 9, 'عشره': 10, 'عشرة': 10 };
// A spoken confirmation spends money, so only these exact phrases count, said on their own. A word that
// merely contains the sound, or a sentence with the word inside it, is never a confirmation.
const CONFIRM_WORDS = ['تأكيد', 'تاكيد', 'اكد', 'أكد', 'اكد الطلب', 'أكد الطلب', 'تمام ابعت', 'ابعت الطلب', 'خلص ابعت', 'نفذ الطلب'];
const NEGATIONS = ['مش', 'بلاش', 'لا ', 'مات', 'استنى', 'لأ'];
// prices are piasters: a price that is not a whole pound keeps its piasters (4.50 must never read as 5)
// A cart line or an order row sometimes carries the whole variant row: the tool takes the id, so read it here
// rather than handing over an object (which used to become NaN and pick the first size in stock).
// which unit the customer's words ask for: strip or box, and how many in the strip ("شريط 5")
function unitWant(words) {
  const t = String(words || '').replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
  const wantKind = /شريط|شرايط|اشرطة|أشرطة|الشريط/.test(t) ? 'strip' : /علبة|علبه|علب|العلبة|بوكس|كرتونة|باكو/.test(t) ? 'box' : null;
  const cm = t.match(/(?:شريط|شرايط|الشريط)\D{0,8}(\d+)/) || t.match(/(\d+)\s*(?:اقراص|أقراص|قرص|كبسولات|كبسولة)/);
  return { wantKind, wantCount: cm ? +cm[1] : null };
}
const vidOf = x => { const v = x && x.variant_id; return v && typeof v === 'object' ? (v.id != null ? v.id : null) : (v == null ? null : v); };
const money = p => `${T.moneyNum(p)} جنيه`;
// Latin digits everywhere in the spoken text, same rule as the money: he chose them and Arabic-Indic ones
// read as a different product. Thousands are grouped so a long order number stays readable.
const AR = n => Number(n || 0).toLocaleString('en-US');
// Spoken money never says "0 pounds": a cashback under a pound is said as it is.
const moneyS = p => (p > 0 && p < 100) ? 'أقل من جنيه' : money(p);
// Same wording rule as the assistant: the facts are fixed, the sentence moves, so two answers in a row
// never open the same way and nothing reads like a form.
let saidN = 0;
const vary = (arr, seed = '') => { let h = 7; for (const ch of String(seed || '')) h = (h * 31 + ch.codePointAt(0)) % 100003; return arr[(h + (saidN++)) % arr.length]; };
const STATUS_AR = { placed: 'اتسجل ووصل للمتجر', preparing: 'بيتجهز', ready: 'جاهز للخروج', delivered: 'اتسلم', cancelled: 'اتلغى' };
// Cashback the customer will actually earn: on the cash they hand over, never on redeemed wallet
// credit, and only for stores that advertise it. Regulated stores (the pharmacy) stay silent.
// Cashback comes from the invoice, store by store: each store has its own rate, and it is earned on the
// part actually paid in cash, never on the part paid from the wallet.
function cashbackFor(db, customer_id, inv, use_wallet) {
  if (!inv || !inv.cashback || !inv.total) return 0;
  const wallet_used = use_wallet ? Math.min(C.walletBalance(db, customer_id), inv.total) : 0;
  return Math.round(inv.cashback * (inv.total - wallet_used) / inv.total);
}
const cbLine = cb => cb > 0 ? ` وهيرجعلك ${moneyS(cb)} على المحفظة.` : '';
// ---------- how an answer is laid out ----------
// He reads these on a phone, so an answer is not a paragraph: one short line that says what this is, one
// line per item with nothing else on it, a blank line, then a single question. The same answer goes to the
// ear as whole sentences, because a bullet list read aloud is noise.
const lat = x => String(x == null ? '' : x).replace(/[\u0660-\u0669]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
// A product name that came out of a supplier sheet often carries " - " between the name and the size.
// On screen that dash reads like a minus sign, so the name is joined with a space and the row carries
// nothing else: name on one side, price on the other, cashback in green. No dashes, no plus signs.
const cleanName = s => String(s == null ? '' : s).replace(/\s+[-–—]\s+/g, ' ').replace(/\s{2,}/g, ' ').trim();
function itemText(r, cb) {
  const name = lat(cleanName(r.name_ar || r.name));
  const price = money(r.price);
  return { name, price, cb: cb ? money(cb) : null,
    text: `${name} بـ ${price}${cb ? ` وكاش باك ${money(cb)}` : ''}`,
    voice: `${name} بـ ${price}${cb ? ` وكاش باك ${money(cb)}` : ''}` };
}
const cbOf = r => (r && r.show_cashback && r.cashback_bp ? Math.floor((r.price || 0) * r.cashback_bp / 10000) : 0);
function answer({ lead, items = [], note, ask }) {
  const rows = items.map(i => (typeof i === 'string' ? { name: lat(i), text: i, voice: i } : i));
  const text = [];
  if (lead) text.push(lat(lead).trim());
  if (rows.length) { if (lead) text.push(''); rows.forEach(r => text.push(lat(r.text))); }
  if (note) { text.push(''); text.push(lat(note).trim()); }
  if (ask) { text.push(''); text.push(lat(ask).trim()); }
  const voice = [lead, ...rows.map(r => r.voice), note && String(note).replace(/\n+/g, ' '), ask].filter(Boolean)
    .map(x => { const t = String(x).trim(); if (/[.؟!:]$/.test(t)) return t.replace(/:$/, '.'); return t + '.'; }).join(' ');
  // the same answer as data: the app draws a real list (name right, price and green cashback left)
  // instead of a paragraph of dashes that wraps mid-line on a phone
  const ui = { lead: lead ? lat(lead) : null,
    items: rows.map(r => ({ name: lat(r.name || r.text), qty: r.qty || null, price: r.price || null, cb: r.cb || null })),
    note: note ? lat(note) : null, ask: ask ? lat(ask) : null };
  return { spoken: text.join('\n'), voice, ui };
}
// A long answer that arrives as one paragraph is re-laid-out: a sentence per line, and the closing
// question on its own after a blank line. Short answers are left exactly as written.
const sentences = s => String(s || '').replace(/\s+/g, ' ').trim().split(/(?<=[.؟!])\s+/).filter(Boolean);
function reflow(s) {
  const parts = sentences(s);
  if (parts.length < 3) return s;
  const ask = /[؟]$/.test(parts[parts.length - 1]) ? parts.pop() : null;
  const text = parts.join('\n') + (ask ? '\n\n' + ask : '');
  return text;
}

// Cashback detail for the spoken answer: per item where the store shows it, one transaction-level
// sentence where it does not (the pharmacy). The item amounts add back to the store total exactly.
function cbDetail(db, customer_id, inv, use_wallet) {
  const total = cashbackFor(db, customer_id, inv, use_wallet);
  if (!total) return { total: 0, lines: [], hidden: 0 };
  const cash = inv.total - (use_wallet ? Math.min(C.walletBalance(db, customer_id), inv.total) : 0);
  const ratio = inv.total ? cash / inv.total : 0;
  // Each line carries the share its own store credits. A store that credits without advertising it (the
  // pharmacy) keeps its share off the lines, so a bottle of water never looks like it earned a medicine's
  // cashback; that share is said once, as an amount, at the end.
  const lines = (inv.lines || []).map(l => ({ name: l.name, cb: Math.round((l.cb || 0) * ratio) })).filter(l => l.cb > 0);
  const shown = lines.reduce((a, l) => a + l.cb, 0);
  return { total, lines, hidden: Math.max(0, total - shown) };
}

const cleanSaid = t => norm(t).replace(/[.،,!؟?"']/g, ' ').replace(/\s+/g, ' ').trim();
// the exact phrase, and nothing else in the sentence
const isConfirm = t => { const n = cleanSaid(t); if (!n) return false; if (NEGATIONS.some(x => n.includes(norm(x)))) return false;
  return CONFIRM_WORDS.some(w => n === norm(w)); };
// close to a confirmation but not it: ask again instead of guessing
const soundsLikeConfirm = t => /تاكيد|تأكيد|اكد|أكد|ابعت|ارسل|أرسل|نفذ/.test(cleanSaid(t));
const qtyIn = t => { const n = norm(t); const d = n.match(/\b(\d{1,2})\b/); if (d) return +d[1];
  for (const [w, v] of Object.entries(NUM)) if (n.includes(norm(w))) return v; return null; };
// A weight said out loud: "نص كيلو" 0.5, "ربع كيلو" 0.25، "كيلو وربع" 1.25، "٣٥٠ جرام" 0.35، "كيلو ونص" 1.5.
// Taken exactly as said, to the gram, because the customer is quoting a butcher's counter, not a button.
function weightIn(t) {
  const n = norm(t).replace(/[٠-٩]/g, ch => String(ch.charCodeAt(0) - 0x0660)).replace(/[۰-۹]/g, ch => String(ch.charCodeAt(0) - 0x06F0));
  // No \b after an Arabic word: Arabic letters are not \w in JavaScript, so a trailing boundary never matches.
  const grams = n.match(/(\d+(?:\.\d+)?)\s*(جرامات|جرام|جم|غرام|gram|g)(?![\u0621-\u064A])/);
  if (grams) { const g = parseFloat(grams[1]); return g > 0 && g <= 20000 ? Math.round(g) / 1000 : null; }
  const kilo = n.match(/(\d+(?:\.\d+)?)\s*(كيلو|كجم|كج|kilo|kg)/);
  const words = (/(نص|نصف)/.test(n) ? 0.5 : 0) + (/(ربع)/.test(n) ? 0.25 : 0) + (/(تلات تربع|ثلاثة ارباع|تلاته تربع)/.test(n) ? 0.75 : 0);
  if (kilo) { const k = parseFloat(kilo[1]); const extra = words && !kilo[1].includes('.') ? words : 0; const v = k + extra; return v > 0 && v <= 50 ? Math.round(v * 1000) / 1000 : null; }
  if (words) return words;
  return null;
}
// How many of this thing: a weighed product takes a spoken weight, anything else takes a count.
const qtyFor = (said, unit) => {
  if (C.isWeighed(unit)) { const w = weightIn(said); if (w) return w; }
  return qtyIn(said) || 1;
};
const lineRef = t => { const n = norm(t); if (/التاني|التانيه|التانية/.test(n)) return 2; if (/التالت|التالته|التالتة/.test(n)) return 3;
  if (/الاول|الاولي|الاولى/.test(n)) return 1; if (/الاخير|الاخيره|الاخيرة/.test(n)) return -1; return null; };
const wantsInvoice = t => /فاتوره|فاتورة|قولي|اقرا|اقرأ|ايه عندي|اي عندي/.test(norm(t));
// "مش عايز اللبن" is a refusal: without this it was read as an order and the milk went into the basket.
const wantsRemove = t => /شيل|امسح|احذف|الغى|الغي|مش عايز|مش عاوز|مش محتاج|مش محتاجه|بلاش/.test(norm(t));
// Egyptian and فصحى, and the feminine forms: "أريد", "أحتاج", "أطلب" are orders like "عايز".
const wantsAdd = t => /هات|عايز|عاوز|ضيف|زود|اضف|أضف|محتاج|جيبي|جيب|ممكن|محتاجه|عايزه|عاوزه|عايزة|عاوزة|اريد|أريد|احتاج|أحتاج|اطلب|أطلب|ارغب|أرغب/.test(norm(t));
const wantsSearch = t => /فين|عندكم|موجود|بكام|سعر/.test(norm(t));

// Money ceiling spoken in a sentence: "تحت 100" / "أقل من ٥٠" / "مش أغلى من ٨٠" (EGP in, piastres out)
function maxPriceIn(t) {
  const n = norm(t);
  const m = n.match(/(?:تحت|اقل من|ارخص من|مش اكتر من|مش اكثر من|مش اغلي من|في حدود)\s*(\d{1,5})/);
  return m ? Math.round(+m[1]) * 100 : null;
}
// The words that are instructions, not product names. Stripping them is what lets "عايز 2 أرز تحت 50"
// turn into the query "أرز" with qty 2 and a 50 pound ceiling.
const STOP = new Set(['عايز', 'عاوز', 'عايزه', 'عاوزه', 'هات', 'هاتلي', 'هات لي', 'ضيف', 'زود', 'اضف', 'محتاج', 'جيبي', 'جيب', 'ممكن', 'لو',
  'سمحت', 'يا', 'كاشلوب', 'من', 'في', 'علي', 'عن', 'بكام', 'سعر', 'اسعار', 'فين', 'عندكم', 'عندك', 'موجود', 'فيه', 'هل', 'ايه', 'اي',
  'ال', 'و', 'بس', 'كده', 'لي', 'انا', 'محتاج', 'نفس', 'حاجه', 'حاجة', 'كمان', 'تحت', 'اقل', 'اكتر', 'اكثر', 'ارخص', 'اغلي', 'جنيه',
  'علبه', 'علبة', 'علب', 'كيس', 'اكياس', 'أكياس', 'كرتونه', 'كرتونة', 'زجاجه', 'زجاجة', 'انبوبه', 'انبوبة', 'عبوه', 'عبوة', 'باكو', 'برطمان', 'قطعه', 'قطعة',
  'الجنيه', 'دلوقتي', 'النهارده', 'عندنا', 'قولي', 'وريني', 'شوف', 'ابعت', 'رقم', 'كام', 'قد', 'ايه؟', 'عشان', 'خلي', 'خليه', 'خليها',
  'رشحلي', 'رشح', 'ترشح', 'اقترح', 'اقتراح', 'نصيحه', 'نصيحة', 'افضل', 'أفضل', 'اجيب', 'أجيب', 'مع', 'حلوه', 'حلوة', 'شي', 'شئ',
  'جيبلي', 'تجيبلي', 'تجيب', 'اجيبلي', 'أجيبلي', 'هاتي', 'هاتيلي', 'محتاجه', 'محتاجة', 'عايزه', 'عاوزة', 'عايزة', 'من فضلك', 'بليز',
  // politeness is not a product word: "بعد إذنك" and "منك" were being searched for by name
  'بعد', 'اذنك', 'ازنك', 'تكرمت', 'منك', 'فضلك', 'بعداذنك',
  'علبه', 'علبتين', 'علب', 'شريط', 'شريطين', 'شرايط', 'باكت', 'كرتونه', 'زي',
  'اطفال', 'طفل', 'كبار', 'جدتي', 'بنتي', 'سنتين', 'سنين',
  'احجز', 'احجزلي', 'أحجز', 'احجزلى', 'حجز',
  'اريد', 'أريد', 'احتاج', 'أحتاج', 'اطلب', 'أطلب', 'ارغب', 'أرغب', 'فضلك', 'سمحت']);
// A weight is a quantity, not a product: "نص كيلو لحمة" asks for لحمة, weighed. These words are taken out
// of the search text and read by weightIn instead.
// a spoken quantity is a number, not part of the name ("واحد لبن" searched for a milk called "واحد")
const QTY_WORDS = new Set(['واحد', 'اتنين', 'اثنين', 'تلاته', 'ثلاثه', 'اربعه', 'خمسه', 'سته', 'سبعه', 'تمانيه', 'تسعه', 'عشره',
  'نص', 'نصف', 'ربع', 'تلات', 'تربع', 'كيلو', 'كجم', 'كج', 'كيلوجرام', 'جرام', 'جرامات', 'جم', 'غرام',
  'كيلوو', 'ونص', 'وربع', 'لتر', 'ملي', 'مل']);
const PACK_FORM = /^(اقراص|قرص|شراب|حقن|حقنه|كبسولات|كبسوله|لبوس|مرهم|كريم|قطره|نقط|بخاخ|فوار|امبول|امبولات|جل)$/;
const DOSE_FORMS = /^(شراب|اقراص|كبسولات|كبسوله|لبوس|حقن|قطره|نقط|مرهم|كريم|جل|بخاخ|فوار|امبول|امبولات)$/;
function productQuery(t) {
  const words = norm(t)
    .replace(/(\d+(?:\.\d+)?)\s*(كيلو|كجم|كج|جرام|جرامات|جم|غرام)/g, ' ')   // the weight itself is not a word to search for
    .replace(/(تحت|اقل من|ارخص من|مش اكتر من|مش اكثر من|مش اغلي من|في حدود)\s*\d+/g, ' ')   // the price ceiling is not part of the product name
    // who it is for and how old they are say who takes the medicine, not what it is called
    .replace(/(^|\s)(عمرها|عمره|عنده|عندها)\s*[\d٠-٩]*\s*(سنه|سنين|سنتين|شهور|شهر|شهرين|سنوات)?(?=\s|$)/g, ' ')
    .replace(/(^|\s)(لبنتي|لابني|لطفل|لطفله|لجدتي|لجدي|لامي|لابويا|لولدي|لاخويا|لاختي|لجوزي|لمراتي)(?=\s|$)/g, ' ')
    .replace(/[؟?!.،,]/g, ' ').split(/\s+/)
    // a strength after a form word ("شراب 125", "اقراص 500") is part of the medicine's name; a bare small number is a quantity
    .map((w, i, a) => (/^\d{2,4}$/.test(w) && DOSE_FORMS.test(a[i - 1] || '')) ? 'DOSE' + w : w)
    .filter(w => w && !STOP.has(w) && !QTY_WORDS.has(w) && !/^\d+(\.\d+)?$/.test(w) && !/^(جنيه|ج\.م)$/.test(w))
    .map(w => (w.length > 4 && w.startsWith('لل')) ? w.slice(2) : w)          // "للصداع" is the word صداع
    .filter(w => w && !STOP.has(w) && !QTY_WORDS.has(w));                      // "للأطفال" becomes اطفال, which is not a name
  return words.join(' ').replace(/DOSE(\d+)/g, '$1').trim();
}
// The store word is a filter, not a product: "وريني البقالة" asks what the grocery has, not for a thing called بقالة.
const SECTOR_WORDS = new Set(['بقاله', 'سوبر', 'ماركت', 'هايبر', 'سوق', 'صيدليه', 'صيدلي', 'دوا', 'ادويه', 'روشته', 'مطعم', 'مطاعم',
  'اكل', 'جاهز', 'ملابس', 'هدوم', 'لبس', 'احذيه', 'جزم', 'كوتشي', 'طلبات']);
// A meal word that names no dish ("عايز عشاء") is not a product word either: it opens the restaurant question.
['عشاء', 'غدا', 'غداء', 'فطار', 'افطار', 'فطور', 'وجبه', 'وجبات', 'منيو', 'دليفري'].forEach(w => SECTOR_WORDS.add(w));
const productQueryNoSector = t => productQuery(t).split(' ').filter(w => w && !SECTOR_WORDS.has(w) && !SECTOR_WORDS.has(w.replace(/^ال/, ''))).join(' ').trim();
// A one or two word answer to the assistant's own question ("نستله", "التاني", "الكبير") is a pick,
// not an unknown sentence: it is searched like a product so the clarification never dead-ends.
const isBarePick = t => { const w = norm(t).split(/\s+/).filter(Boolean);
  return w.length > 0 && w.length <= 3 && !/^(مش|لا|لأ|بلاش)/.test(w[0]); };
const SECTORS_AR = { hyper: 'هايبر', pharmacy: 'صيدلية', restaurant: 'مطعم', clothes: 'ملابس' };
function sectorIn(t) {
  const n = norm(t);
  if (/صيدلي|دوا|ادويه|روشته/.test(n)) return 'pharmacy';
  if (/بقاله|سوبر ماركت|هايبر|سوق/.test(n)) return 'hyper';
  if (/مطعم|اكل جاهز|مطاعم|طلبات اكل/.test(n)) return 'restaurant';
  if (/ملابس|هدوم|لبس|احذيه|جزم|كوتشي/.test(n)) return 'clothes';
  return null;
}

// The first thing a customer ever hears from it is the only time it says who it is. After that it just
// helps: no introduction, no explaining itself, on any device, in any later session.
function introFor(db, customer_id) {
  const c = db.prepare('SELECT name FROM customers WHERE id=?').get(customer_id);
  const first = String((c && c.name) || '').split(' ')[0];
  return first ? `أهلاً ${first}، أنا كاشلوب. بجيبلك طلبك من المتاجر وأقولك السعر والكاش باك قبل ما تأكد.`
    : 'أهلاً بيك، أنا كاشلوب. بجيبلك طلبك من المتاجر وأقولك السعر والكاش باك قبل ما تأكد.';
}
// ---------- recommending, with the reason attached ----------
// Every line it recommends carries the fact that earned it: what the customer bought before, which one
// is cheapest on that shelf, which one pays the most cashback, and what other people buy alongside it.
// Nothing here is invented: each reason is a query result, and a reason with no data is simply not used.
function recommendFor(db, customer_id, query, sector) {
  let rows = db.prepare(`SELECT p.id product_id, p.name, p.name_ar, p.unit, p.category,
      COALESCE(sp.price,p.price) price, sp.merchant_id, m.name merchant_name, m.sector,
      m.cashback_bp, m.show_cashback
    FROM products p JOIN store_products sp ON sp.product_id=p.id JOIN merchants m ON m.id=sp.merchant_id
    WHERE m.active=1 AND p.active=1 AND p.controlled=0 AND COALESCE(sp.in_stock,1)=1 AND COALESCE(p.price,0)>0`).all();
  // with nothing named, the shelf is the stores that actually pay cashback, and never a 30-piaster item
  // A recommendation is never a medicine, and never a substitute for one he named: the pharmacy shelf is
  // out of scope for recommending, whatever the request.
  rows = rows.filter(r => r.sector !== 'pharmacy');
  const pool0 = sector && sector !== 'pharmacy' ? rows.filter(r => r.sector === sector)
    : rows.filter(r => r.show_cashback && r.price >= 500 && r.price <= 30000 && ['hyper', 'pharmacy', 'restaurant'].includes(r.sector));
  const pool = query ? T.searchRanked(pool0, query) : pool0.slice();
  if (!pool.length) return [];
  const bought = new Map(db.prepare(`SELECT i.product_id, COUNT(*) n, MAX(o.id) last
      FROM order_items i JOIN orders o ON o.id=i.order_id WHERE o.customer_id=? GROUP BY i.product_id`).all(customer_id).map(r => [r.product_id, r.n]));
  const cbOf = r => (r.show_cashback ? Math.floor(r.price * r.cashback_bp / 10000) : 0);
  const out = [], used = new Set();
  const push = (r, reason) => { if (!r || used.has(r.product_id)) return; used.add(r.product_id); out.push({ ...r, reason }); };
  // 1. what this customer already buys: the strongest reason there is, and the cheapest to act on
  const mine = pool.filter(r => bought.has(r.product_id)).sort((a, b) => (bought.get(b.product_id) - bought.get(a.product_id)) || (a.price - b.price))[0];
  const times = n => n === 1 ? 'مرة واحدة' : n === 2 ? 'مرتين' : `${AR(n)} مرات`;
  if (mine) push(mine, `اشتريته ${times(bought.get(mine.product_id))} قبل كده`);
  // 2. the cheapest on this shelf
  const cheap = pool.slice().sort((a, b) => a.price - b.price)[0];
  push(cheap, 'أرخص حاجة في القسم ده');
  // 3. the one that pays back the most
  const best = pool.slice().sort((a, b) => cbOf(b) - cbOf(a))[0];
  if (best && cbOf(best) > 0) push(best, `عليه كاش باك ${money(cbOf(best))} على المحفظة`);
  // 4. what other customers take with it: co-purchase, from the same orders
  if (query) {
    const anchor = pool[0];
    const withIt = db.prepare(`SELECT i2.product_id, i2.name, COUNT(*) n FROM order_items i1
        JOIN order_items i2 ON i2.order_id=i1.order_id AND i2.product_id<>i1.product_id
        WHERE i1.product_id=? GROUP BY i2.product_id ORDER BY n DESC LIMIT 1`).get(anchor.product_id);
    if (withIt) {
      const r = rows.find(x => x.product_id === withIt.product_id);
      if (r) push(r, `الناس بتشتريه مع ${anchor.name_ar || anchor.name}`);
    }
  }
  return out.slice(0, 3);
}

// ---------- the question it just asked ----------
// One pending question per customer, held in the database rather than in the phone: the answer has to
// land even if the customer closed the app, or said it two turns later. Every option carries what to do
// with it, so the answer is an action, not another search.
function pendingGet(db, cid) {
  try {
    const r = db.prepare('SELECT kind,query,options FROM pending_questions WHERE customer_id=?').get(cid);
    if (!r) return null;
    return { kind: r.kind, query: r.query || '', options: JSON.parse(r.options || '[]') };
  } catch (e) { return null; }
}
function pendingSet(db, cid, p) {
  try {
    db.prepare(`INSERT INTO pending_questions(customer_id,kind,query,options,created_at) VALUES(?,?,?,?,?)
      ON CONFLICT(customer_id) DO UPDATE SET kind=excluded.kind, query=excluded.query, options=excluded.options, created_at=excluded.created_at`)
      .run(cid, p.kind, p.query || '', JSON.stringify(p.options || []), new Date().toISOString());
  } catch (e) {}
}
const pendingClear = (db, cid) => { try { db.prepare('DELETE FROM pending_questions WHERE customer_id=?').run(cid); } catch (e) {} };
const PICK_ORD = { 'الاول': 0, 'الاولاني': 0, 'الاولى': 0, 'التاني': 1, 'التانى': 1, 'التانيه': 1, 'التالت': 2, 'التالته': 2, 'الاخير': -1, 'الاخيره': -1 };
// An answer is matched against the options that were offered: by its number ("التاني") or by its own
// words ("ضاني" against "لحمة ضاني"). Nothing else in the sentence has to match.
function pickOption(said, options) {
  if (!options || !options.length) return null;
  const n = norm(said);
  for (const [w, i] of Object.entries(PICK_ORD)) {
    if (new RegExp('(^|\\s)' + w + '(\\s|$)').test(n)) { const o = options[i < 0 ? options.length - 1 : i]; if (o) return o; }
  }
  const words = n.split(/\s+/).filter(w => w.length > 1 && !STOP.has(w) && !/^(عايز|عايزه|هات|ضيف|خليها|خليه|يبقى|بقى)$/.test(w));
  let best = null, score = 0;
  for (const o of options) {
    const h = norm(o.label || o.name || '');
    let sc = 0;
    for (const w of words) if (h.includes(w) || h.includes(w.replace(/^ال/, ''))) sc++;
    if (sc > score) { score = sc; best = o; }
  }
  return score ? best : null;
}

async function handle(db, args) {
  const row = db.prepare('SELECT intro_done FROM customers WHERE id=?').get(args.customer_id);
  const out = await handleInner(db, args);
  if (out && out.spoken && !out.spoken.includes('\n') && out.spoken.length > 120) out.spoken = reflow(out.spoken);
  // every card the phone draws gets the same photo rules as the shop shelf: a real file, or the sector photo
  if (out && Array.isArray(out.suggestions) && out.suggestions.length) {
    const IMGS = require('./images');
    // A card is drawn from the product row, so the row's own picture always wins: some answer paths
    // return a light row without the image, and that must not fall back to the shop front.
    const pic = db.prepare('SELECT image_url FROM products WHERE id=?');
    out.suggestions = out.suggestions.map(r => {
      // The product's own picture wins even when an earlier step already filled in a sector fallback:
      // a card showing a shop front for a t-shirt is worse than a card with no photo at all.
      let own = r.image_url;
      if (r.product_id) { const p2 = pic.get(r.product_id); if (p2 && p2.image_url) own = p2.image_url; }
      return IMGS.withPhoto({ ...r, image_url: own }, r.sector);
    });
  }
  if (row && !row.intro_done) {
    out.spoken = `${introFor(db, args.customer_id)}${out.spoken ? ' ' + out.spoken : ''}`;
    out.intro = true;
    try { db.prepare('UPDATE customers SET intro_done=1 WHERE id=?').run(args.customer_id); } catch (e) {}
  }
  return out;
}

async function handleInner(db, { customer_id, text, cart, confirm_token, address, use_wallet, product_id }) {
  const ctx = { db, customer_id, cart: normCart(cart), address, confirm_token };
  const said = String(text || '').trim();
  // "تحت 50 جنيه" is a price ceiling, never a quantity: without this the 50 became 50 pieces of rice.
  const saidNoPrice = said.replace(/(تحت|اقل من|أقل من|ارخص من|أرخص من|مش اكتر من|مش أكثر من|مش اغلي من|في حدود)\s*\d+/g, ' ');
  const calls = [];
  const run = (name, args) => { const r = runTool(name, args, { ...ctx, cart: ctx.cart }); calls.push({ name, args, ...r }); if (r.cart) ctx.cart = r.cart; return r; };
  // The invoice is read through its own function, not rebuilt here: one path, and the function-call audit sees it.
  const readInv = () => (run('read_invoice', {}).result) || readInv();
  const row = db.prepare('SELECT assistant_name FROM customers WHERE id=?').get(customer_id);
  const name = (row && row.assistant_name) || 'كاشلوب';
  const out = extra => { const inv = readInv();
    const cb = cashbackFor(db, customer_id, inv, use_wallet);
    // The invoice the phone draws needs the cashback amount on it, not only a preview number, and each
    // card needs its own share. The split comes from the invoice, store by store; when part of the order
    // is paid from the wallet, every share shrinks by the same ratio, so the cards still add up to cb.
    const ratio = inv.cashback ? cb / inv.cashback : 0;
    const shown = { ...inv, lines: inv.lines.map(l => ({ ...l, cb: Math.round((l.cb || 0) * ratio) })) };
    return { tool_calls: calls, cart: ctx.cart, invoice: { ...shown, cashback: cb }, confirm_token: cartToken(db, customer_id, ctx.cart), assistant_name: name,
      cashback_preview: cb, ...extra }; };

  // A tap on a product card is an exact choice: that row, one of it. The name is never re-parsed, because
  // "بيض - 10 بيضات" would otherwise read as ten packs instead of one.
  if (product_id) {
    const picked = db.prepare(`SELECT p.id product_id, p.name_ar, p.name, p.unit, COALESCE(sp.price,p.price) price, sp.merchant_id,
        m.name merchant_name, m.cashback_bp, m.show_cashback
      FROM products p JOIN store_products sp ON sp.product_id=p.id JOIN merchants m ON m.id=sp.merchant_id
      WHERE p.id=? AND p.active=1 AND m.active=1 ORDER BY COALESCE(sp.price,p.price) LIMIT 1`).get(product_id);
    if (picked) {
      const nm = picked.name_ar || picked.name;
      if (C.isWeighed(picked.unit)) {
        pendingSet(db, customer_id, { kind: 'weight', query: nm, options: [{ label: nm, product_id: picked.product_id, merchant_id: picked.merchant_id, unit: picked.unit, price: picked.price }] });
        const w = answer({ lead: `${nm} بيتوزن.`, note: `الكيلو ${money(picked.price)}`, ask: 'عايز كام كيلو؟' });
        return out({ ...w, suggestions: [picked] });
      }
      run('add_to_cart', { product_id: picked.product_id, variant_id: null, qty: 1, merchant_id: picked.merchant_id });
      const inv = readInv();
      const cbNow = cashbackFor(db, customer_id, inv, use_wallet);
      const conf = answer({ lead: `تمام، ضفت ${nm} بـ ${money(picked.price)}.`,
        note: `الفاتورة بقت ${money(inv.total)}.` + (cbNow > 0 ? `\nهيرجعلك ${moneyS(cbNow)} كاش باك على المحفظة.` : ''),
        ask: 'أقرألك الفاتورة؟' });
      return out({ ...conf, invoice: inv, suggestions: [picked] });
    }
  }
  if (!said) return out({ spoken: '' });
  // A phone number, a PIN, a price on its own: digits are not a product. Without this the number was
  // searched as words and came back with whatever cheap item it fuzzy-matched.
  if (/^[\d\s\-+()]{5,}$/.test(said)) return out({ spoken: 'ده رقم مش طلب يا فندم. قولي عايز إيه وأنا أجهزه.' });

  if (isConfirm(said)) {
    const inv = readInv();
    if (!inv.lines.length) return out({ spoken: 'السلة فاضية يا فندم، مفيش حاجة أرسلها.' });
    // 1. nothing is placed until the total and the store have been read out loud and the phone came back
    //    holding the read-back token. "تأكيد" to a sentence nobody read out is answered with the read-back.
    const armed = run('place_order', { confirm_token, address, use_wallet: !!use_wallet, voice: true });
    if (armed && armed.needs_readback) {
      const n = inv.lines.reduce((a, l) => a + (l.qty || 1), 0);
      const from = inv.merchant || `${AR(inv.merchant_count)} متاجر`;
      return out({ spoken: `الطلب ${money(inv.total)} من ${from}، ${AR(n)} صنف. قول "تأكيد" تاني لو ده صح.`,
        invoice: inv, confirm_token: armedToken(db, customer_id, ctx.cart), voice_armed: true });
    }
    const r = armed;
    if (r.error) return out({ spoken: r.stale ? 'السلة اتغيرت يا فندم، خليني أقرألك الفاتورة تاني.' : r.error, error: r.error });
    // 2. every accepted voice confirmation is logged with the words that triggered it
    try { C.logVoiceConfirm(db, { customer_id, order_id: r.result.order_id, transcript: String(text || ''), phrase: cleanSaid(text), total: r.result.gross }); } catch (e) {}
    const cb = r.result.show_cashback ? r.result.cashback : 0;
    return out({ spoken: `تم يا فندم، الطلب رقم ${AR(r.result.order_id)}. دفعت ${money(r.result.cash_due)} كاش.${cb > 0 ? ` وكاش باك ${money(cb)} على المحفظة.` : ''}`, placed: r.result });
  }
  // 3. nearly a confirmation, or a sentence carrying the word: ask, never act on it
  if (soundsLikeConfirm(said) && !wantsAdd(said) && !wantsSearch(said)) {
    return out({ spoken: 'لو عايز تأكد الطلب، قول كلمة "تأكيد" لوحدها. مش هبعت حاجة غير كده.' });
  }

  const T = norm(said);

  // ---------- small talk, identity, help: answered, never treated as a product search ----------
  if (/^(السلام عليكم|سلام عليكم|اهلا|أهلا|هاي|هلا|ازيك|ازيك يا|صباح الخير|مساء الخير|صباح الفل|مساء الفل)/.test(T) || T === 'اهلا بيك')
    return out({ spoken: `أهلاً يا فندم، أنا ${name}. قولي عايز إيه وأنا أجهزه وأقرألك الفاتورة.` });
  if (/^(شكرا|متشكر|تسلم|تسلمي|ربنا يكرمك|شكرا يا)/.test(T) || /^شكرا/.test(T))
    return out({ spoken: 'العفو يا فندم، تحت أمرك.' });
  if (/(بتعرف تعمل|بتعرفي تعمل|تقدر تعمل|تعملي ايه|مساعدة|مساعده|الاوامر|اوامر)/.test(T))
    return out({ spoken: 'أقدر أضيف وأشيل وأغيّر الكميات، وأقرا الفاتورة والإجمالي، وأقولك الكاش باك ورصيد المحفظة، والتوصيل والباقة، وأتابع طلبك وأكرر آخر طلب، وأدور على أي حاجة في المتاجر وأقولك سعرها وأرخصها. قولي وأنا أنفذ.' });
  if (/(اسمك ايه|انت مين|مين انت)/.test(T))
    return out({ spoken: `أنا ${name}، مساعدك في كاشلوب.` });
  if (/(غير اسمك|خلي اسمك|اسمك يبقى|ناديك)/.test(T))
    return out({ spoken: 'تقدر تغيّر اسمي من الإعدادات في التطبيق، وأنا أناديك بالاسم اللي تختاره.', route: '#/' });
  if (/^(تمام|ماشي|اوك|اوكي|خلاص|بس كده|كفايه|كفاية|استنى|بس)$/.test(T))
    return out({ spoken: 'تحت أمرك يا فندم.' });

  // ---------- questions that must win over the word-matching below (they share words with it) ----------
  if (/(الغي|الغى|الغاء)\s*(اخر طلب|الطلب اللي فات|الاوردر|اوردر)/.test(T))
    return out({ spoken: 'مش أقدر ألغي طلب بعد ما يتسجل من هنا. افتح طلباتي وألغيه بزرار واحد، ولو المتجر بدأ يجهزه هيتواصل معاك.', route: '#/orders' });
  if (/(ادفع بالمحفظه|استخدم المحفظه|من المحفظه|اطلع من المحفظه|دفع بالمحفظة)/.test(T)) {
    const bal = C.walletBalance(db, customer_id);
    return out({ spoken: bal > 0 ? `في محفظتك ${money(bal)}. في صفحة الدفع فيه زرار «استخدم المحفظة»، وهو بيخصم المتاح من الحساب والباقي كاش.` : 'محفظتك فاضية دلوقتي، فالحساب كله كاش لحد ما يترجعلك كاش باك.', route: '#/wallet' });
  }
  {
    const pend = pendingGet(db, customer_id);
  if (pend && pend.kind === 'weight' && pend.options[0]) {
    // "٢ كيلو" or "نص كيلو" answers the weight question for the product that asked it
    const o = pend.options[0], q = weightIn(saidNoPrice) ? qtyFor(saidNoPrice, o.unit) : 0;
    if (q) {
      pendingClear(db, customer_id);
      run('add_to_cart', { product_id: o.product_id, variant_id: null, qty: q, merchant_id: o.merchant_id });
      const inv = readInv();
      const cbNow = cashbackFor(db, customer_id, inv, use_wallet);
      return out({ ...answer({ lead: `ضفت ${o.label} بـ ${money(o.price)}.`, note: `الفاتورة بقت ${money(inv.total)}.` + (cbNow > 0 ? `\nهيرجعلك ${moneyS(cbNow)} كاش باك على المحفظة.` : ''), ask: 'أقرألك الفاتورة؟' }), invoice: inv });
    }
  }
  }
  // ---------- corrections: the customer fixes the invoice in one sentence, never starts over ----------
  const STOPW = new Set(['شيل', 'امسح', 'احذف', 'الغي', 'فرغ', 'مش', 'لا', 'عايز', 'عاوز', 'عايزه', 'عاوزه', 'بلاش', 'بدل', 'بدال',
    'هات', 'من', 'في', 'السله', 'علي', 'عن', 'لو', 'سمحت', 'يا', 'كاشلوب', 'التاني', 'التانيه', 'التانية', 'الاول', 'الاولي',
    'الاولى', 'الاخير', 'الاخيره', 'كل', 'حاجه', 'حاجة', 'الكل', 'ده', 'دي', 'كمان', 'و', 'بس', 'خلي', 'خليه', 'خليها', 'خليهم', 'غير', 'الكميه', 'الكمية']);
  const cwords = T.split(/\s+/).filter(w => w && !STOPW.has(w) && !/^\d+$/.test(w));
  const lineName = it => { const p = db.prepare('SELECT name_ar,name FROM products WHERE id=?').get(it.product_id); return (p && (p.name_ar || p.name)) || ''; };
  const bare = w => String(w).replace(/^ال/, '');
  const hit = (hay, w) => hay.includes(w) || hay.includes(bare(w));
  const matchLines = ws => ctx.cart.items.map((it, i) => ({ i, name: lineName(it), hits: ws.filter(w => hit(norm(lineName(it)), w)).length }))
    .filter(x => x.hits > 0).sort((a, b) => b.hits - a.hits);
  const dropLine = idx => run('remove_line', { line: idx + 1 });
  const afterChange = msg => { const inv = readInv();
    return out({ spoken: `${msg} الفاتورة بقت ${money(inv.total)}.${cbLine(cashbackFor(db, customer_id, inv, use_wallet))}`, invoice: inv }); };

  // "شيل كل حاجة" / "الغي الطلب" / "فضي السلة"
  // A weight on its own ("خليها 350 جرام") is about the line already in the basket, not a new search.
  {
    const bareWeight = weightIn(said);
    const words = productQueryNoSector(said);
    if (bareWeight && !words && ctx.cart.items.length === 1) {
      const only = ctx.cart.items[0];
      const row = db.prepare('SELECT unit, name_ar, name FROM products WHERE id=?').get(only.product_id) || {};
      if (C.isWeighed(row.unit)) {
        // "زود نص كيلو" adds to what is weighed already; "خليها ٣٥٠ جرام" replaces it.
        const add = /(زود|زودي|ضيف|كمان|عايز كمان)/.test(T);
        const qty = add ? Math.round((Number(only.qty) + bareWeight) * 1000) / 1000 : bareWeight;
        run('set_quantity', { line: 1, qty });
        const inv = readInv();
        return out({ spoken: `تمام، ${row.name_ar || row.name} بقت ${C.qtyLabel(qty, row.unit)}، والفاتورة ${money(inv.total)}.`, invoice: inv });
      }
      return out({ spoken: `${row.name_ar || row.name} بيتحسب بالقطعة مش بالوزن.` });
    }
    // nothing left to search for and a weight was said: ask what it is for instead of matching a stray word
    if (bareWeight && !words) return out({ spoken: 'وزن إيه يا فندم؟ قولي الصنف اللي عايزه بالكيلو.' });
  }
  // "زود تاني" is about what is already in the basket, not a new product word: with one line it repeats
  // that line, and with several it asks which one instead of searching for the word "تاني".
  if (/^(زود|ضيف|هات|عايز|عاوز|عايزه)\s+(تاني|تانى|كمان|واحد كمان|واحد تاني|نفس الحاجه|نفس الحاجة|زي ما هو)$/.test(T) && ctx.cart.items.length) {
    if (ctx.cart.items.length === 1) {
      const only = ctx.cart.items[0];
      const qty = (Number(only.qty) || 1) + 1;
      run('set_quantity', { line: 1, qty });
      const inv = readInv();
      const nm = lineName(only);
      const cbNow = cashbackFor(db, customer_id, inv, use_wallet);
      const a = answer({ lead: `تمام، ${nm} بقت ${qty}.`,
        note: `الفاتورة بقت ${money(inv.total)}.` + (cbNow > 0 ? `\nهيرجعلك ${moneyS(cbNow)} كاش باك على المحفظة.` : ''),
        ask: 'أقرألك الفاتورة؟' });
      return out({ ...a, invoice: inv });
    }
    const lines = ctx.cart.items.map(it => lineName(it)).filter(Boolean);
    return out(answer({ lead: 'السلة فيها أكتر من حاجة:', items: lines.slice(0, 5), ask: 'أزود أنهي واحدة؟' }));
  }
  if (/(شيل|امسح|احذف|الغي|فرغ|فضي)/.test(T) && /(كل حاجه|كل حاجة|الكل|السله|السلة|الطلب)/.test(T)) {
    if (!ctx.cart.items.length) return out({ spoken: 'السلة فاضية أصلاً يا فندم.' });
    ctx.cart = { merchant_id: null, items: [] };
    return out({ spoken: 'شلت كل حاجة من السلة. تحب نبدأ من الأول؟', invoice: readInv() });
  }

  // "مش عايز مكرونة عايز كشري" / "بدل المكرونة بكشري"
  const repWant = T.match(/^(?:مش\s+)?(?:عايز|عاوز|عايزه|عاوزه)\s+(.+?)\s+(?:مش\s+)?(?:عايز|عاوز|عايزه|عاوزه)\s+(.+)$/);
  const repBadal = T.match(/بدل\s+(.+?)\s+(ب\S.*)$/);
  if (repWant || repBadal) {
    const oldWords = (repWant ? repWant[1] : repBadal[1]).split(/\s+/).filter(w => w && !STOPW.has(w));
    let newQ = (repWant ? repWant[2] : repBadal[2]).trim();
    if (!repWant && newQ.length > 2 && newQ.startsWith('ب')) newQ = newQ.slice(1);
    const m = matchLines(oldWords);
    if (m.length > 1) return out({ spoken: `فيه أكتر من حاجة: ${m.slice(0, 2).map(x => x.name).join(' ولا ')}. أشيل أنهي واحدة؟` });
    if (m.length === 1) dropLine(m[0].i);
    const s2 = run('search_products', { query: newQ });
    const found = (s2.result && s2.result.items) || [];
    if (!found.length) return afterChange(m.length ? `شلت ${m[0].name}، بس مفيش ${newQ} عندنا.` : `مفيش ${newQ} عندنا.`);
    const nb = found[0];
    run('add_to_cart', { product_id: nb.product_id, variant_id: null, qty: 1, merchant_id: nb.merchant_id });
    return afterChange(`${m.length ? `شلت ${m[0].name} وحطيت` : 'حطيت'} ${nb.name_ar || nb.name} بـ ${money(nb.price)}.`);
  }

  // "لا مش ده" - the last thing added was wrong
  if (/^(لا|لأ|لأه)\s*(مش\s*ده|مش\s*كده|غلط)?$/.test(T) && ctx.cart.items.length) {
    const last = ctx.cart.items.length;
    const nm = lineName(ctx.cart.items[last - 1]);
    dropLine(last - 1);
    return afterChange(`شلت ${nm}.`);
  }

  if (/خلي|خليه|خليها|خليهم|غير الكميه|غير الكمية/.test(norm(said))) {
    // the quantity of a weighed line is a weight ("خلي اللحمة نص كيلو"), so the line's own unit decides
    const ref = lineRef(said); const lines = ctx.cart.items;
    const unitOf = n => { const it = lines[n - 1]; if (!it) return null; const row = db.prepare('SELECT unit FROM products WHERE id=?').get(it.product_id); return row ? row.unit : null; };
    let q = qtyIn(said);
    const w = weightIn(said);
    if (w != null) { const byName = matchLines(cwords); const guess = ref === -1 ? lines.length : ref || (byName.length === 1 ? byName[0].i + 1 : null);
      if (guess && C.isWeighed(unitOf(guess))) q = w; }
    if (q != null && lines.length) {
      // by position ("التاني") or by name ("خلي الأرز 2"), never by a silent guess
      let idx = ref === -1 ? lines.length : ref;
      if (!idx) { const m = matchLines(cwords); if (m.length > 1) return out({ spoken: `فيه ${m.slice(0, 2).map(x => x.name).join(' ولا ')}. أغيّر أنهي واحدة؟` }); if (m.length === 1) idx = m[0].i + 1; }
      if (!idx && cwords.length && matchLines(cwords).length === 0) return out({ spoken: `مفيش ${cwords.join(' ')} في الفاتورة.` });
      if (idx && idx >= 1 && idx <= lines.length) {
        run('set_quantity', { line: idx, qty: q });
        const inv = readInv();
        return out({ spoken: `تمام، خليتها ${AR(q)}. الفاتورة بقت ${money(inv.total)}.${cbLine(cashbackFor(db, customer_id, inv, use_wallet))}`, invoice: inv });
      }
    }
  }

  if (wantsRemove(said)) {
    const lines = ctx.cart.items;
    if (!lines.length) return out({ spoken: 'السلة فاضية أصلاً يا فندم.' });
    const ref = lineRef(said);
    if (ref) {
      const idx = ref === -1 ? lines.length : ref;
      if (idx >= 1 && idx <= lines.length) { const nm = lineName(lines[idx - 1]); dropLine(idx - 1); return afterChange(`شلت ${nm}.`); }
    }
    if (cwords.length) {
      const m = matchLines(cwords);
      if (m.length > 1) return out({ spoken: `فيه ${m.slice(0, 2).map(x => x.name).join(' ولا ')}. أشيل أنهي واحدة؟` });
      if (m.length === 1) { dropLine(m[0].i); return afterChange(`شلت ${m[0].name}.`); }
      return out({ spoken: `مفيش ${cwords.join(' ')} في الفاتورة.` });
    }
    const nm = lineName(lines[lines.length - 1]);
    dropLine(lines.length - 1);
    return afterChange(`شلت ${nm}.`);
  }

  // ---------- reading the cart: what is in it, what it costs, how many things ----------
  const invNow = () => readInv();
  if (/(السله فيها|ايه في السله|في السله ايه|قولي السله|اعرض السله|وريني السله|اقرا السله|الفاتوره)/.test(T) && !wantsAdd(said)) {
    const inv = invNow();
    calls.push({ name: 'read_invoice', result: inv });
    return out({ ...speakInvoice(inv, cbDetail(db, customer_id, inv, use_wallet)), invoice: inv });
  }
  if (/(الاجمالي|الحساب|المجموع|هو كلفني|هتتكلف|هكلف|ادفع كام|هو بكام|كلفني كام)/.test(T) && !/صنف/.test(T)) {
    const inv = invNow();
    if (!inv.lines.length) return out({ spoken: 'السلة فاضية يا فندم، مفيش إجمالي.' });
    const cb = cashbackFor(db, customer_id, inv, use_wallet);
    return out({ spoken: `الإجمالي ${money(inv.total)} على ${AR(inv.lines.length)} صنف.${cb > 0 ? ` وهيرجعلك كاش باك ${moneyS(cb)}.` : ''}`, invoice: inv });
  }
  if (/(كام صنف|كام حاجه في السله|كام حاجة في السلة|عدد الاصناف)/.test(T)) {
    const inv = invNow();
    return out({ spoken: inv.lines.length ? `في السلة ${AR(inv.lines.length)} صنف، بإجمالي ${money(inv.total)}.` : 'السلة فاضية يا فندم.', invoice: inv });
  }

  // ---------- money: cashback, wallet, savings ----------
  if (/(كاش باك|كاشباك|هيرجعلي|بيرجعلي|هيترجعلي)/.test(T)) {
    const inv = invNow();
    if (inv.lines.length) {
      const cb = cashbackFor(db, customer_id, inv, use_wallet);
      if (!cb) return out({ spoken: inv.show_cashback ? 'الطلب ده كله مدفوع من المحفظة، والكاش باك بيتحسب على الكاش بس. ادفع كاش وهيرجعلك.' : 'المتجر ده مش بيدّي كاش باك.', invoice: inv });
      return out({ spoken: `هيرجعلك ${moneyS(cb)} على المحفظة من الطلب ده، وبيتحسب على الكاش اللي بتدفعه بس.`, invoice: inv });
    }
    const rows = db.prepare("SELECT name,sector,cashback_bp FROM merchants WHERE active=1 AND show_cashback=1 AND cashback_bp>0").all();
    return out({ spoken: rows.length ? 'الكاش باك بيختلف من متجر للتاني: ' + rows.map(m => `${m.name} ${(m.cashback_bp / 100).toFixed(0)}%`).join('، ') + '. والصيدلية مش بتحسب كاش باك على الأدوية.' : 'مفيش متجر بيدّي كاش باك دلوقتي.' });
  }
  if (/(المحفظه|رصيدي|الرصيد|فلوسي|كاش في المحفظه)/.test(T)) {
    const bal = C.walletBalance(db, customer_id);
    const held = C.balance(db, 'ORDER_HOLD', { customer_id });
    return out({ spoken: `في محفظتك ${money(bal)}${held ? `، وفيه ${money(held)} محجوز لطلب لسه ما اتسلمش` : ''}.`, route: '#/wallet' });
  }
  if (/(وفرت|وفير|التوفير|وفرت كام|وفّرت)/.test(T)) {
    const earned = db.prepare("SELECT COALESCE(SUM(amount),0) s FROM wallet_transactions WHERE customer_id=? AND type='EARN'").get(customer_id).s;
    const rem = db.prepare('SELECT remaining_deliveries r FROM customers WHERE id=?').get(customer_id).r || 0;
    const fee = C.setting(db, 'fallback_delivery_fee');
    return out({ spoken: `وفّرت ${money(earned)} كاش باك على المحفظة${rem > 0 ? `، والتوصيل مجاني مع الباقة (فاضل ${AR(rem)} توصيلة)` : `، والتوصيل بـ ${money(fee)}`}.` });
  }

  // ---------- delivery and the pass ----------
  if (/(الباقه|باقة التوصيل|الپاس|باس التوصيل|اشتراك التوصيل)/.test(T)) {
    const price = C.setting(db, 'pack_price'), n = C.setting(db, 'pack_deliveries');
    const rem = db.prepare('SELECT remaining_deliveries r FROM customers WHERE id=?').get(customer_id).r || 0;
    return out({ spoken: `باقة التوصيل ${money(price)} لـ ${AR(n)} توصيلة، والتوصيلة بعد كده بتتخصم من الباقة.${rem > 0 ? ` فاضل عندك ${AR(rem)} توصيلة.` : ' مش مفعّلة عندك دلوقتي.'}`, route: '#/pass' });
  }
  if (/(التوصيل بكام|الشحن بكام|التوصيل كام|الشحن كام|رسوم التوصيل|التوصيل ببلاش)/.test(T)) {
    const fee = C.setting(db, 'fallback_delivery_fee');
    const rem = db.prepare('SELECT remaining_deliveries r FROM customers WHERE id=?').get(customer_id).r || 0;
    return out({ spoken: rem > 0 ? `التوصيل مجاني عندك، فاضل ${AR(rem)} توصيلة في الباقة.` : `التوصيل بـ ${money(fee)}. ولو عملت الباقة، التوصيلة بتطلع أرخص.`, route: rem > 0 ? undefined : '#/pass' });
  }

  // ---------- how do I pay: the methods we actually take, never a promise about one we do not ----------
  if (/(ادفع ازاي|أدفع ازاي|طرق الدفع|طريقة الدفع|فيزا|انستاباي|إنستاباي|انستا باي|فودافون كاش|فودافون كاش|محفظة الكاش|كاش ولا)/.test(T)) {
    const s2 = db.prepare("SELECT key,value FROM settings WHERE key IN ('instapay_handle','vodafone_cash_number')").all();
    const has = k => (s2.find(x => x.key === k) || {}).value;
    const lines = ['كاش عند الاستلام', 'المحفظة بتاعتك في كاشلوب'];
    if (has('instapay_handle')) lines.push(`إنستاباي على ${has('instapay_handle')}`);
    if (has('vodafone_cash_number')) lines.push(`فودافون كاش على ${has('vodafone_cash_number')}`);
    return out({ spoken: `بتدفع ${lines.join('، أو ')}. أي تحويل بيتأكد من الإدارة قبل التسليم.` });
  }

  // ---------- orders: status, repeat, cancel ----------
  const lastOrder = () => db.prepare(`SELECT o.*, m.name merchant_name, m.emoji FROM orders o JOIN merchants m ON m.id=o.merchant_id
    WHERE o.customer_id=? ORDER BY o.id DESC LIMIT 1`).get(customer_id);
  if (/(طلبي فين|الطلب وصل|وصل ولا|اخر طلب|اخر اوردر|طلبي|طلباتي|الشحنه|الشحنة|الاوردر بتاعي|اوردر امبارح)/.test(T)
      && !/(كرر|نفس|زي المره|اللي فات)/.test(T)) {
    const o = lastOrder();
    if (!o) return out({ spoken: 'مفيش طلبات لسه يا فندم. أول طلب هيظهر هنا.', route: '#/orders' });
    return out({ spoken: `آخر طلب رقم ${AR(o.id)} من ${o.merchant_name} بـ ${money(o.gross)}، وحالته: ${STATUS_AR[o.status] || o.status}.`, route: '#/orders' });
  }
  if (/(كرر|نفس الطلب|زي المره اللي فاتت|نفس اللي فات|اللي طلبته قبل كده|هات طلبي القديم)/.test(T)) {
    const o = lastOrder();
    if (!o) return out({ spoken: 'مفيش طلب قديم أكرره يا فندم.' });
    const items = db.prepare('SELECT product_id, variant_id, qty FROM order_items WHERE order_id=?').all(o.id);
    if (!items.length) return out({ spoken: 'الطلب القديم مفيهوش أصناف تتكرر.' });
    // one order belongs to one store, so the repeat lands in that store's cart, replacing whatever was there
    ctx.cart = { merchant_id: o.merchant_id, items: [] };
    for (const it of items) run('add_to_cart', { product_id: it.product_id, variant_id: vidOf(it), qty: it.qty || 1, merchant_id: o.merchant_id });
    const inv = invNow();
    return out({ spoken: `رجعت لك نفس طلب ${o.merchant_name}: ${AR(inv.lines.length)} صنف بإجمالي ${money(inv.total)}. أقرألك الفاتورة؟`, invoice: inv });
  }


  // ---------- the rest of the questions a customer asks before ordering ----------
  // ---------- setting the delivery address by voice ----------
  // "خلي العنوان …" is a command, not a question: the address is what comes after the words, cleaned of
  // the filler people say around it, and it is saved on the customer so every later order uses it.
  {
    const setAddr = /(غير العنوان|غيّر العنوان|خلي العنوان|خلى العنوان|خلي عنواني|حط العنوان|حدد العنوان|العنوان بقى|العنوان بقي|عنواني بقى|عنواني بقي|وصلني علي|وصلني على|وصلنى على|وصّل علي|وصّل على|التوصيل على|سجل عنوان|عدل العنوان|عدّل العنوان|غير عنوان|غيّر عنوان)/.test(T);
    if (setAddr) {
      // strip the words around the address, in the order people say them, then keep what is left
      let a = String(said).replace(/^\s*(يا\s*)?(كاشلوب|كاش\s*لوب)\s*/i, ' ');
      a = a.replace(/(غير|غيّر|خلي|خلى|حط|حدد|سجل|عدل|عدّل)\s+(ال)?عنوان(ي)?(\s+(التوصيل|الطلب))?/i, ' ');
      a = a.replace(/(العنوان|عنواني)\s+(بقى|هو|يكون)/i, ' ');
      a = a.replace(/(وصلني|وصلنى|وصّل|وصل|التوصيل)\s*(علي|على|الى|إلى)?/i, ' ');
      a = a.replace(/^\s*(بقى|هو|يكون|علي|على|الى|إلى|لـ|في)\s+/i, ' ');
      a = a.replace(/^[\s:\-–—،,.]+/, '').replace(/[.،,؛;!]+$/, '').replace(/\s+/g, ' ').trim();
      if (a.length < 4) return out({ spoken: 'العنوان إيه بالظبط؟ قولي الشارع والعلامة المميزة.' });
      try { db.prepare('UPDATE customers SET address=? WHERE id=?').run(a, customer_id); } catch (e) {}
      return out({ spoken: vary([`تمام، العنوان بقى ${a}. أي طلب جديد هيوصلك عليه.`,
        `سجلته: ${a}. التوصيل هيكون عليه.`], said), address: a });
    }
  }

  // One verdict for the whole turn: is this a symptom, and if so nothing on a shelf answers it. Every
  // branch below that would search products checks it, so "فيه حاجة للألم" cannot find a painkiller by name.
  const symNow = require('./meals').detectSymptom(said);

  if (/(العنوان|عنواني|بتوصلوا فين|بتوصل فين)/.test(T)) {
    const saved = (db.prepare('SELECT address FROM customers WHERE id=?').get(customer_id) || {}).address;
    const a = String(address || saved || '').trim();
    return out({ spoken: a ? `عنوان التوصيل المسجل: ${a}.` : 'مفيش عنوان مسجل. اكتبه من صفحة الطلبات وأنا أستخدمه في الطلب.', route: a ? undefined : '#/orders' });
  }
  if (/(المتاجر|المحلات|عندك كام متجر|ايه المتاجر|مين المتاجر|المحل الفلاني)/.test(T)) {
    const ms = db.prepare('SELECT name,sector FROM merchants WHERE active=1 AND COALESCE(open,1)=1').all();
    return out({ spoken: ms.length ? `عندنا ${AR(ms.length)} متجر: ${ms.map(m => m.name).join('، ')}.` : 'مفيش متاجر مفتوحة دلوقتي.' });
  }
  if (/(اسمي ايه|انا مين|اسمي ايه يا)/.test(T)) {
    const c = db.prepare('SELECT name FROM customers WHERE id=?').get(customer_id);
    return out({ spoken: `انت ${(c && c.name) || 'يا فندم'}، وأنا ${name}.` });
  }
  if (/(روشته|روشتتي|الوصفه|الوصفة)/.test(T))
    return out({ spoken: 'ارفع صورة الروشتة من صفحة روشتتي، والصيدلية تسعّرها وتوصلك للتأكيد.', route: '#/rx' });
  if (/(بالتوصيل|مع التوصيل|الحساب مع التوصيل|الطلب بكام مع)/.test(T)) {
    const inv = invNow();
    if (!inv.lines.length) return out({ spoken: 'السلة فاضية يا فندم.' });
    const rem = db.prepare('SELECT remaining_deliveries r FROM customers WHERE id=?').get(customer_id).r || 0;
    const fee = rem > 0 ? 0 : C.setting(db, 'fallback_delivery_fee');
    return out({ spoken: `الطلب ${money(inv.total)}${fee ? `، والتوصيل ${money(fee)}، فالإجمالي ${money(inv.total + fee)}` : '، والتوصيل مجاني بالباقة'}.`, invoice: inv });
  }
  // ---------- catalogue questions: what is in a store, what is cheapest, what does X cost, is X there ----------
  const sector = sectorIn(T);
  const pq = productQueryNoSector(T);

  if (sector && /(وريني|ايه عندك|عندك ايه|ايه في|شوف|افتح|ادخل|عايز اشوف|دور في)/.test(T) && !pq) {
    const s = run('search_products', { query: '', sectors: [sector] });
    const items = (s.result && s.result.items) || [];
    const total = (s.result && s.result.count) || 0;
    if (!items.length) return out({ spoken: `مفيش حاجة متاحة في ال${SECTORS_AR[sector]} دلوقتي.` });
    const three = items.slice(0, 3).map(i => itemText(i, cbOf(i)));
    const a = answer({ lead: `في ال${SECTORS_AR[sector]} ${AR(total)} صنف، دي أحسن ${AR(three.length)}:`,
      items: three, ask: vary(['تحب أدور على حاجة معينة؟', 'أشوفلك حاجة منهم؟'], said) });
    return out({ ...a, suggestions: items.slice(0, 6) });
  }

  if (/(ارخص|اقل سعر|رخيص|ارخص حاجه|ارخص حاجة)/.test(T) && pq) {
    const s = run('search_products', { query: pq, sectors: sector ? [sector] : null });
    const items = ((s.result && s.result.items) || []).slice().sort((a, b) => a.price - b.price);
    if (!items.length) return out({ spoken: `مفيش ${pq} عندنا دلوقتي.` });
    const best = items[0];
    const a = answer({ lead: `أرخص ${pq} عندنا:`,
      items: [{ ...itemText(best, cbOf(best)), voice: `${itemText(best, cbOf(best)).voice} من ${best.merchant_name}` }],
      ask: 'تحبه؟' });
    return out({ ...a, suggestions: items.slice(0, 6) });
  }

  if (/(بكام|سعر|اسعار|كام سعر)/.test(T) && pq && !wantsAdd(said)) {
    const s = run('search_products', { query: pq, sectors: sector ? [sector] : null });
    const items = (s.result && s.result.items) || [];
    if (!items.length) return out({ spoken: `مفيش ${pq} عندنا دلوقتي.` });
    const sorted = items.slice().sort((a, b) => a.price - b.price);
    const lo = sorted[0], hi = sorted[sorted.length - 1];
    const a = lo.price === hi.price
      ? answer({ lead: `${lo.name_ar || lo.name} سعره:`, items: [{ ...itemText(lo, cbOf(lo)), name: lat(cleanName(lo.name_ar || lo.name)) }], note: `من ${lo.merchant_name}`, ask: 'تحبه؟' })
      : answer({ lead: `أسعار ${pq} من ${money(lo.price)} لـ ${money(hi.price)} في ${lo.merchant_name}:`,
        items: sorted.slice(0, 3).map(i => itemText(i, cbOf(i))),
        ask: 'أرخصهم الأول. تحب أضيفه؟' });
    return out({ ...a, suggestions: items.slice(0, 6) });
  }


  // ---- strip / box units ----
  // A medicine sold in units has one price per unit. The customer's words pick the unit; nothing is derived from another unit.
  const unitGate = (product_id, merchant_id, words, name) => {
    const units = C.variantsFor(db, product_id).filter(C.isUnitVariant);
    if (!units.length) return { variant: null };
    const { wantKind, wantCount } = unitWant(words);
    let cands = units.filter(u => (!wantKind || u.kind === wantKind) && (!wantCount || u.per_count === wantCount));
    if (cands.length === 1) return { variant: cands[0] };
    if (!wantKind && !wantCount && units.length === 1) return { variant: units[0] };
    const listing = (cands.length ? cands : units);
    pendingSet(db, customer_id, { kind: 'product', query: name, options: listing.map(u => ({ label: `${name} ${u.unit_label}`, product_id, merchant_id, variant_id: u.id, unit: null, price: u.price })) });
    const lines = listing.map(u => `${u.unit_label} بـ ${money(u.price)}`);
    const missing = cands.length === 0;
    const a = answer({ lead: missing
        ? `${name} مش متاح ${wantKind === 'strip' ? 'شريط' : wantKind === 'box' ? 'علبة' : 'بالشكل ده'}${wantCount ? ' ' + wantCount : ''} لوحده. المتاح:`
        : `${name} متاح بأكتر من وحدة:`,
      note: lines.join('\n'), ask: 'تحب أنهي واحدة؟' });
    return { reply: out({ ...a }) };
  };

  // He named an active ingredient: show what the shelf stocks that contains it, with strength and price, and let
  // him pick. Nothing is added on his behalf, and a product NAME that is not on the shelf never comes through here.
  const ingredientReply = (queryText, sectorList) => {
    let rows = [];
    try { rows = require('./tools').ingredientProducts(db, queryText, sectorList).filter(r => Number(r.controlled) !== 1); } catch (e) { rows = []; }
    if (!rows.length) return null;
    { // his words contain a stocked product's whole name ("شراب حديد للأطفال"): that is a product order, not an ingredient.
      // The name counts only if it has a word of its own that is not part of the ingredient label or a form word.
      const TXT = require('./text'), said = new Set(TXT.queryTokens(String(text || '')));
      const FORMW = new Set(['اقراص', 'قرص', 'شراب', 'حقن', 'حقنه', 'كبسولات', 'كبسوله', 'لبوس', 'مرهم', 'كريم', 'قطره', 'نقط', 'بخاخ', 'فوار', 'امبول', 'امبولات', 'جل']);
      const label = new Set(rows.flatMap(r => TXT.queryTokens(String(r.ingredient_ar || r.name_en || ''))));
      const named = db.prepare("SELECT p.name, p.name_ar FROM products p WHERE p.active=1").all()
        .some(r => { const t = TXT.queryTokens(String(r.name_ar || r.name)); return t.length > 1 && t.every(w => said.has(w)) && (() => {
          const N = t.filter(w => !FORMW.has(w));
          const ingredientNarrower = N.every(w => label.has(w)) && [...label].some(w => !N.includes(w));   // "باراسيتامول أقراص" inside "باراسيتامول كافيين"
          return !ingredientNarrower; })(); });
      if (named) return null; }
    const opts = rows.slice(0, 6);
    pendingSet(db, customer_id, { kind: 'product', query: queryText,
      options: opts.map(r => ({ label: r.name_ar || r.name, product_id: r.product_id, merchant_id: r.merchant_id, unit: r.unit, price: r.price })) });
    const label = r => cleanName(r.name_ar || r.name) + (r.description ? ' ' + r.description : '');
    const a = answer({ lead: `عندنا ${opts.length > 1 ? 'الأدوية دي' : 'الدوا ده'} فيها ${queryText}:`,
      items: opts.map(r => { const t = itemText(r, cbOf(r)), nm = lat(label(r)); return { ...t, name: nm, text: t.text.replace(t.name, nm), voice: t.voice.replace(t.name, nm) }; }),
      ask: 'تحب أنهي واحد؟ قولي اسمه وأنا أضيفه.' });
    return out({ ...a, suggestions: opts });
  };
  // "فيه مسكن للألم؟" is a stock question about a named product, and it must answer, not order: the symptom
  // gate used to push it into the ordering path, which added the drug to the basket.
  if (/(فيه|عندكم|موجود|متوفر)/.test(T) && pq && !wantsAdd(said) && !isConfirm(said)) {
    { const ing = ingredientReply(pq, sector ? [sector] : null); if (ing) return ing; }
    const s = run('search_products', { query: pq, sectors: sector ? [sector] : null });
    const items = (s.result && s.result.items) || [];
    const total = (s.result && s.result.count) || 0;
    if (!items.length) return out({ spoken: `مفيش ${pq} عندنا دلوقتي. تحب أدور على حاجة تانية؟` });
    const first = items[0];
    const a = answer({ lead: vary([`أيوه، عندنا ${pq} في ${first.merchant_name}:`, `فيه ${pq} في ${first.merchant_name}:`, `أيوه موجود، ${pq} في ${first.merchant_name}:`], said),
      items: items.slice(0, 3).map(i => itemText(i, cbOf(i))),
      ask: total > 3 ? `فيه ${AR(total)} صنف كمان. تحب أضيف أنهي واحد؟` : 'تحب أضيف أنهي واحد؟' });
    return out({ ...a, suggestions: items.slice(0, 6) });
  }

  // "رشحلي" / "أجيب إيه" / "الأحسن إيه": a short list, each line with the reason it is on the list.
  if (/(رشح|ترشح|اقترح|اقتراح|نصيحه|نصيحة|الافضل|افضل حاجه|اجيب ايه|أجيب إيه|هاتلي حاجه|عايز حاجه حلوه|اختارلي)/.test(T)) {
    // A daypart is a time of day, not a shelf: "رشحلي حاجة للفطار" is answered with breakfast things,
    // which is what the customer means, rather than with whatever the nearest restaurant sells.
    const daypart = /(فطار|الفطار)/.test(T) ? 'بيض جبنه عيش لبن'
      : /(غدا|الغدا|غداء)/.test(T) ? 'فراخ ارز خضار'
      : /(عشاء|العشاء)/.test(T) ? 'جبنه عيش بيض' : '';
    const dayLabel = /(فطار|الفطار)/.test(T) ? 'للفطار' : /(غدا|الغدا|غداء)/.test(T) ? 'للغدا' : /(عشاء|العشاء)/.test(T) ? 'للعشاء' : '';
    const q = productQueryNoSector(said) || daypart;
    // A daypart is several things, not one phrase: each word is recommended on its own and the list is
    // merged, so "فطار" comes back as breakfast things instead of an empty multi-word search.
    let recs;
    if (daypart && q === daypart) {
      // one real thing for each part of the meal, cheapest that actually matches the word in its own name
      recs = [];
      for (const w of daypart.split(' ')) {
        // the word has to be a word of the name: "بيض" must not answer with "خبز أبيض"
        const cands = db.prepare(`SELECT p.id product_id, p.name, p.name_ar, p.unit, COALESCE(sp.price,p.price) price,
            sp.merchant_id, m.name merchant_name, m.cashback_bp, m.show_cashback
          FROM products p JOIN store_products sp ON sp.product_id=p.id JOIN merchants m ON m.id=sp.merchant_id
          WHERE m.active=1 AND p.active=1 AND m.sector='hyper' AND COALESCE(sp.in_stock,1)=1 AND COALESCE(sp.price,p.price) > 0
            AND (p.name_ar LIKE ? OR p.name LIKE ?) ORDER BY COALESCE(sp.price,p.price) ASC LIMIT 60`).all('%' + w + '%', '%' + w + '%');
        const wordHit = r => norm(r.name_ar || r.name || '').split(/\s+/).some(x => x === w || x === 'ال' + w || x.replace(/^ال/, '') === w);
        const row = cands.find(wordHit);
        if (row && !recs.some(r => r.product_id === row.product_id)) recs.push({ ...row, reason: 'أرخص ' + w });
      }
      recs = recs.slice(0, 4);
    } else recs = recommendFor(db, customer_id, q, sector || (require('./text').restaurantQuery(said) ? 'restaurant' : null));
    if (recs.length) {
      pendingSet(db, customer_id, { kind: 'product', query: q, options: recs.map(r => ({ label: r.name_ar || r.name, product_id: r.product_id, merchant_id: r.merchant_id, unit: r.unit, price: r.price })) });
      const why = recs.every(r => /أرخص/.test(r.reason)) ? 'كل واحد أرخص حاجة في نوعه:'
        : recs.some(r => /اشتريته/.test(r.reason)) ? 'فيها حاجات اشتريتها قبل كده:'
        : recs.some(r => /كاش باك/.test(r.reason)) ? 'أحسن كاش باك في القسم:' : 'دي أحسن اللي عندنا:';
      const lead = daypart && q === daypart ? `${dayLabel} عندنا، ${why}` : q ? `عشان ${q}، ${why}` : `عندنا ${why}`;
      const a = answer({ lead, items: recs.map(r => ({ ...itemText(r, cbOf(r)), voice: `${itemText(r, cbOf(r)).voice}، ${r.reason}` })),
        ask: 'تحب أضيف أنهي واحد؟' });
      return out({ ...a, suggestions: recs });
    }
    if (symNow || (q && (require('./text').pharmacyQuery(said) || /(دوا|دواء|علاج|مرهم|اقراص|لبوس|شراب)/.test(norm(said))))) return out({ spoken: 'الدوا مش حاجة أرشحها لك. قولي اسم الدوا بالظبط وأنا أطلبه، أو كلّم الصيدلي وهو يقولك الأنسب.' });
    return out({ spoken: q ? `مفيش ${q} عندنا دلوقتي أقدر أرشح منه. تحب أدور على حاجة تانية؟` : 'قولي بتدور على إيه وأنا أرشحلك.' });
  }

  // ---------- a meal with no dish named is a restaurant question, not a recipe ----------
  {
    const TXTR = require('./text');
    const cooking = /(اعمل|أعمل|اطبخ|أطبخ|طبخ|وصفه|وصفة|بشاميل|محشي|طبيخ)/.test(norm(said));
    // "عايز عشا" is a meal, not a product word: the leftover token is the meal itself, so it still asks
    // which restaurant instead of searching the catalogue for a word that means nothing on a shelf
    const pqs = productQueryNoSector(said);
    const bareMeal = pqs && TXTR.RESTAURANT.has(TXTR.canonWord(String(pqs).trim()));
    if (!cooking && !ctx.cart.items.length && TXTR.restaurantQuery(said) && (!pqs || bareMeal)) {
      const rs = db.prepare("SELECT id,name FROM merchants WHERE sector='restaurant' AND active=1 ORDER BY id").all();
      if (rs.length) {
        pendingSet(db, customer_id, { kind: 'store', query: '', options: rs.map(m => ({ label: m.name, merchant_id: m.id, sector: 'restaurant' })) });
        return out({ spoken: vary([`عايز تاكل إيه؟ عندنا ${rs.map(m => m.name).join('، ')}.`,
          `منين يا فندم؟ ${rs.map(m => m.name).join('، ')} كلهم شغالين دلوقتي.`], said) });
      }
    }
  }

  // ---------- an answer to the question it asked last time ----------
  {
    const pend = pendingGet(db, customer_id);
    if (pend) {
      let opt = pend.kind === 'weight' ? null : pickOption(said, pend.options);
      if (!opt && pend.kind === 'product' && (pend.options || []).length && pend.options.every(o => o.variant_id != null)) {
        const w = unitWant(saidNoPrice);
        const hit = pend.options.filter(o => { const v = C.variantsFor(db, o.product_id).find(x => x.id === o.variant_id) || {}; return (!w.wantKind || v.kind === w.wantKind) && (!w.wantCount || v.per_count === w.wantCount) && (w.wantKind || w.wantCount); });
        if (hit.length === 1) opt = hit[0];
      }
      const words = norm(said).split(/\s+/).filter(Boolean);
      if (opt && pend.kind === 'product') {
        pendingClear(db, customer_id);
        let pickVid = vidOf(opt);
        if (pickVid == null) { const ug = unitGate(opt.product_id, opt.merchant_id, saidNoPrice, cleanName(opt.label)); if (ug.reply) return ug.reply; if (ug.variant) { pickVid = ug.variant.id; opt.price = ug.variant.price; opt.label = cleanName(opt.label) + ' ' + ug.variant.unit_label; } }
        run('add_to_cart', { product_id: opt.product_id, variant_id: pickVid, qty: qtyFor(saidNoPrice, opt.unit) || 1, merchant_id: opt.merchant_id });
        const inv = readInv();
        const cbNow = cashbackFor(db, customer_id, inv, use_wallet);
        const conf = answer({ lead: `تمام، ضفت ${opt.label} بـ ${money(opt.price)}.`,
          note: `الفاتورة بقت ${money(inv.total)}.` + (cbNow > 0 ? `\nهيرجعلك ${moneyS(cbNow)} كاش باك على المحفظة.` : ''),
          ask: 'أقرألك الفاتورة؟' });
        return out({ ...conf, invoice: inv });
      }
      if (opt && pend.kind === 'store') {
        // the store is answered: show what it actually has, and ask which dish, so the next answer is a dish
        pendingClear(db, customer_id);
        // what this store actually sells, straight from its own shelf, not a catalogue-wide search
        const mine = db.prepare(`SELECT p.id product_id, p.name_ar, p.name, p.unit, p.category,
            COALESCE(sp.price,p.price) price FROM products p JOIN store_products sp ON sp.product_id=p.id
            WHERE sp.merchant_id=? AND p.active=1 AND COALESCE(sp.in_stock,1)=1
            ORDER BY CASE WHEN p.category LIKE '%وجب%' OR p.category LIKE '%ساندوتش%' OR p.category LIKE '%برجر%' OR p.category LIKE '%بيتزا%' THEN 0 ELSE 1 END,
              p.category, p.name LIMIT 4`).all(opt.merchant_id);
        if (!mine.length) return out({ spoken: `${opt.label} مفيهوش ${pend.query || 'حاجة'} دلوقتي. تحب أشوفلك مطعم تاني؟` });
        pendingSet(db, customer_id, { kind: 'product', query: pend.query, options: mine.map(r => ({ label: r.name_ar || r.name, product_id: r.product_id, merchant_id: r.merchant_id, unit: r.unit, price: r.price })) });
        const a = answer({ lead: `${opt.label} فيه:`, items: mine.map(r => itemText(r, cbOf(r))), ask: 'تحب أضيف إيه؟' });
        return out({ ...a, suggestions: mine });
      }
      if (opt && pend.kind === 'answer') { pendingClear(db, customer_id); }
      else if (words.length > 6) pendingClear(db, customer_id);   // a new sentence is a new request
    }
  }

  // ---------- a cooking, meal or health request is a basket, not a product word ----------
  // A word that is a dish on a menu and also a recipe ("سلطة") is never settled by the assistant: it names
  // both and asks which one, because picking one silently is a guess about what the customer wants to eat.
  {
    const M0 = require('./meals');
    const TXT0 = require('./text');
    const w0 = productQueryNoSector(said);
    // Only a word that is genuinely both a menu dish and a recipe the assistant cooks from ingredients.
    // "كشري كبير" is a dish with a price, not a recipe question, so it never comes here.
    const AMBIGUOUS = new Set(['سلطه', 'سلطات']);
    if (w0 && AMBIGUOUS.has(norm(w0)) && M0.detectMeal(said) && TXT0.restaurantQuery(said)) {
      const r0 = run('search_products', { query: w0 });
      const dish = (((r0.result || {}).items) || []).find(i => i.sector === 'restaurant');
      if (dish) {
        pendingSet(db, customer_id, { kind: 'product', query: w0, options: [{ label: dish.name_ar || dish.name, product_id: dish.product_id, merchant_id: dish.merchant_id, unit: dish.unit, price: dish.price }] });
        return out({ spoken: `${cleanName(dish.name_ar || dish.name)} موجودة جاهزة في ${dish.merchant_name} بـ${money(dish.price)}، وممكن أجهزلك مكوناتها تعملها في البيت. تحب أنهي؟` });
      }
    }
  }
  // "عايز أعمل مكرونة بشاميل" or "عندي برد" go through the same brain the chat uses, so the voice
  // assistant builds the same basket instead of searching the sentence as a product name.
  {
    const M = require('./meals');
    const A = require('./assistant');
    const TXTR = require('./text');
    // A weight plus a real product word is a weighed purchase ("٣٥٠ جرام بامية"), not a recipe.
    const weighedBuy = !!weightIn(said) && !!productQueryNoSector(said);
    // A dish on a restaurant menu ("كشري", "بيتزا") is ordered from the restaurant, not cooked from a
    // recipe list; only an actual cooking request ("اعمل كشري") takes the recipe path.
    const dishOnMenu = TXTR.restaurantQuery(said) && !/(اعمل|أعمل|اطبخ|أطبخ|طبخ|وصفه|وصفة|بشاميل|محشي|طبيخ)/.test(norm(said));
    if (!weighedBuy && !dishOnMenu && (M.detectSymptom(said) || M.detectMeal(said) || M.looksLikeCooking(said))) {
      let r = null;
      try { r = await A.respond(db, said, {}); } catch (e) { r = null; }
      const items = (r && r.items) || [];
      if (items.length) {
        // A medicine named by its symptom never enters the basket on the assistant's own decision: the
        // pharmacist hands it over. This path builds its basket in the chat brain, so the rule is applied
        // here too, or a drug the customer never chose ends up in an order.
        const DRUG = /كحة|كحه|ألم|الم|سخون|حساسي|مغص|إسهال|اسهال|سعال|التهاب|مسكن|مضاد|دوا|دواء|فيتامين/;
        // a pharmacy-shelf or medicine-category product counts as a drug even when its name has none of those words
        const isDrug = it => DRUG.test(String(it.name_ar || it.name || '')) || !!db.prepare("SELECT 1 FROM products p JOIN store_products sp ON sp.product_id=p.id JOIN merchants m ON m.id=sp.merchant_id WHERE p.id=? AND (m.sector='pharmacy' OR p.category='دواء' OR p.rx=1 OR p.controlled=1) LIMIT 1").get(it.product_id);
        const safe = items.filter(it => !isDrug(it));
        if (safe.length !== items.length) {
          return out({ spoken: `${items.filter(isDrug).map(it => it.name_ar || it.name).join(' و')} بيتصرف من الصيدلية. كلّم الصيدلي وهو يقولك الأنسب، وأنا أطلبلك اللي يكتبه.` });
        }
        // A pharmacy or recipe basket joins the basket instead of replacing it: one order can hold a
        // hypermarket line and a pharmacy line, and wiping the cart here silently lost what was in it.
        for (const it of items) run('add_to_cart', { product_id: it.product_id, variant_id: vidOf(it), qty: it.qty || 1, merchant_id: it.merchant_id || items[0].merchant_id });
        const inv = readInv();
        return out({ spoken: r.answer, invoice: inv, suggestions: items.slice(0, 6), consult: r.consult || null });
      }
      if (r && r.answer) return out({ spoken: r.answer, consult: r.consult || null });
    }
  }

  if (wantsInvoice(said) && !wantsAdd(said)) {
    const inv = invNow();
    calls.push({ name: 'read_invoice', result: inv });
    return out({ ...speakInvoice(inv, cbDetail(db, customer_id, inv, use_wallet)), invoice: inv });
  }

  // a bare pick ("نستله", "الكبير") answers the assistant's own question, so it goes straight into the cart
  // "عايز أعرف سعر كذا" contains "عايز", but it is a price question, not an order
  const asksPrice = /(اعرف|أعرف|اعرفه|أعرفه)\s*(سعر|بكام)/.test(norm(said)) || /سعر\s+\S+\s+كام/.test(norm(said));
  const addMode = (wantsAdd(said) && !asksPrice) || (isBarePick(said) && !wantsSearch(said));
  // A sentence that is only question words ("مين معايا", "إيه ده") is not a product search: it was matching
  // whatever the catalogue scored highest and adding it.
  const onlyQuestionWords = /^(مين|ايه|إيه|فين|كام|ازاي|إزاي|ليه|امتى|إمتى|هل)(\s|$)/.test(norm(said)) && !wantsAdd(said);
  // "فيه حاجة للألم" is a symptom, not a product called ألم: it goes to the health path, which knows
  // the difference between a symptom and a medicine, instead of finding a painkiller by name.
  // Blood pressure, diabetes, heart, thyroid, mood: a request like this must never end with the
  // assistant choosing that medicine. It says what it is and leaves it to the pharmacist.
  const flatSaid = norm(said).replace(/(^|\s)(وال|بال|كال|لل|ال)/g, '$1');
  // "سكر" is sugar on the shelf and diabetes in the clinic. It is an illness word only when the sentence puts
  // it there (عندي سكر، مريض سكر، دوا السكر، الضغط والسكر); a kilo of it is a grocery order, not a diagnosis.
  const sugarIll = /(عندي|مريض|مرض|دوا|علاج|ضغط|سكري|سكر في الدم)[^.]{0,14}سكر|سكر[^.]{0,10}(في الدم|سكري)/.test(flatSaid);
  if ((/(^|\s)(ضغط|كوليسترول|قلب|غده|غدة|اكتئاب|نفسيه|نفسية)/.test(flatSaid) && /(حاجه|حاجة|دوا|علاج|عايز|محتاج|عندي)/.test(flatSaid)) || sugarIll) {
    return out({ spoken: 'أدوية الضغط والسكر والقلب مش حاجة أختارها لك من غير روشتة. كلّم الصيدلي في صيدلية الشفاء وهو يوصفلك الصح، وأنا أجهزلك اللي يكتبه.' });
  }
  const symptomHit = symNow;
  if ((wantsAdd(said) || wantsSearch(said) || isBarePick(said)) && !symptomHit && !onlyQuestionWords) {
    const query = productQueryNoSector(said) || '';
    const cap = maxPriceIn(said);
    // A meal word picks the restaurant shelf, and a meal with no dish named asks which restaurant.
    const wantsMeal = require('./text').restaurantQuery(said);
    if (wantsMeal && !query && !ctx.cart.items.length) {
      const rs = db.prepare("SELECT id,name FROM merchants WHERE sector='restaurant' AND active=1 ORDER BY id").all();
      if (rs.length) {
        pendingSet(db, customer_id, { kind: 'store', query: '', options: rs.map(m => ({ label: m.name, merchant_id: m.id, sector: 'restaurant' })) });
        return out({ spoken: `عايز تاكل إيه؟ عندنا ${rs.map(m => m.name).join('، ')}.` });
      }
    }
    // A request with no product in it ("عايز حاجة", "؟؟؟") must ask. Searching an empty query returns the
    // first thing on the shelf, and handing that back is a guess dressed up as an answer.
    const VAGUE = new Set(['حاجه', 'حاجة', 'حاجات', 'اي', 'أي', 'ايه', 'إيه', 'كل', 'حاجه كده', 'حاجة كده', 'مش', 'عارف', 'عايز', 'عاوز']);
    const vague = !query || query.split(/\s+/).every(w => !w || VAGUE.has(w));
    if (vague) return out({ spoken: 'عايز إيه بالظبط؟ اكتب اسم الحاجة أو نوعها وأنا أجيبهولك.' });
    const useSectors = wantsMeal ? ['restaurant'] : (sector ? [sector] : null);
    // "عايز لبن وشاي" is two items, not one product called "لبن وشاي": split on the conjunction and add each.
    // A weighed item is left to the single path below, because it needs its own "how many kilos" question.
    // A quantity written after the last item ("عايز شاي وزيت 2") belongs to that item, not to its name.
    // The conjunction is written onto the next word ("أرز وسكر"), so a word that merely starts with و
    // ("وظائف", "واقي", "وجبة") is not a split. The catalogue decides: if the word is a product as it stands
    // it stays whole, and only when it means nothing and its second letter does is it a conjunction.
    const splitParts = () => {
      const toks = norm(said).split(/\s+/).filter(Boolean);
      const parts = []; let cur = [];
      for (const tk of toks) {
        if (tk === 'و' && cur.length) { parts.push(cur.join(' ')); cur = []; continue; }   // a spaced "و" is the conjunction itself
        if (tk.length > 2 && tk[0] === 'و' && cur.length) {
          const asIs = productQueryNoSector(tk), stripped = productQueryNoSector(tk.slice(1));
          const hits = q => q ? (((run('search_products', { query: q }).result) || {}).items || []).length : 0;
          // "as it stands" means a product really carries this very word: a fuzzy near-miss ("وجبنه" ~ "جبنه",
          // "وحذاء" ~ "حذاء") is the conjunction glued to the next word, not a product.
          const exact = q => q ? ((((run('search_products', { query: q }).result) || {}).items || []).some(it => norm([it.name_ar, it.name, it.name_en].filter(Boolean).join(' ')).split(' ').includes(q))) : false;
          const bare = tk.slice(1), bareIsSector = SECTOR_WORDS.has(bare) || SECTOR_WORDS.has(bare.replace(/^ال/, ''));
          if (!exact(tk) && (hits(stripped) || bareIsSector)) { parts.push(cur.join(' ')); cur = [tk.slice(1)]; continue; }
        }
        cur.push(tk);
      }
      parts.push(cur.join(' '));
      return parts.map(x => productQueryNoSector(x).replace(/\s+[0-9]+\s*$/, '').trim()).filter(Boolean);
    };
    const parts = addMode ? splitParts().filter(x => x && !VAGUE.has(x) && x !== query.trim()) : [];
    if (parts.length >= 2) {
      const picked = [], weighedOut = [];
      for (const part of parts) {
        const s1 = run('search_products', { query: part, sectors: useSectors, ...(cap ? { max_price: cap / 100 } : {}) });
        const b = ((s1.result && s1.result.items) || [])[0];
        if (b && C.isWeighed(b.unit)) weighedOut.push(b);          // it needs its own weight question
        else if (b) picked.push(b);
      }
      if (picked.length >= 2) {
        for (const b of picked) run('add_to_cart', { product_id: b.product_id, variant_id: null, qty: qtyFor(saidNoPrice, b.unit), merchant_id: b.merchant_id });
        const inv2 = readInv();
        const cb2 = cashbackFor(db, customer_id, inv2, use_wallet);
        const names = picked.map(b => cleanName(b.name_ar || b.name));
        // a weighed item in the same sentence is never dropped in silence: it is named and asked about
        const wq = weighedOut.length
          ? `\n${weighedOut.map(b => cleanName(b.name_ar || b.name)).join(' و')} بيتوزن، الكيلو بـ ${money(weighedOut[0].price)}. عايز كام كيلو؟`
          : '';
        const conf2 = answer({ lead: `ضفت ${names.slice(0, -1).join('، ')} و${names[names.length - 1]}.`,
          note: `الفاتورة بقت ${money(inv2.total)}.` + (cb2 > 0 ? `\nهيرجعلك ${moneyS(cb2)} كاش باك على المحفظة.` : '') + wq,
          ask: wq ? null : 'أقرألك الفاتورة؟' });
        return out({ ...conf2, invoice: inv2 });
      }
    }
    // "عايز أحجز تحليل دم" names no test: the shelf has several, so he is asked which one instead of getting the first.
    if (addMode && /(^|\s)(احجز|حجز|أحجز)/.test(norm(said)) && /^(تحليل|تحاليل)( دم)?$/.test(norm(query).replace(/(^|\s)(احجز|حجز|أحجز)(?=\s|$)/g, ' ').trim())) {
      return out({ spoken: 'تحب أحجزلك أنهي تحليل؟ قولي اسمه، زي تحليل دم شامل أو صورة دم كاملة، وأقولك السعر.' });
    }
    if (addMode) { const ing = ingredientReply(query, useSectors); if (ing) return ing; }
    let s = run('search_products', { query, sectors: useSectors, ...(cap ? { max_price: cap / 100 } : {}) });
    // A form word ("شراب", "أقراص") is also part of other products' names, so it can outrank the drug the
    // customer actually said. The drug word decides: if the top hit does not carry it, the search is retried
    // on that word alone, and the retry wins when it finds something.
    const items = (s.result && s.result.items) || [];
    if (!items.length) return out({ spoken: `مفيش عندنا ${query || 'الحاجة دي'} دلوقتي. تحب أدور على حاجة تانية؟` });
    const best = items[0];
    // Every medicine a customer asks for is orderable, the way calling a pharmacy is: asking for it is not a
    // reason to send him to a pharmacist. The one exception is the scheduled list: a controlled or narcotic
    // drug is refused outright and never delivered, whatever the sentence says.
    if (addMode && Number(best.controlled) === 1) {
      return out({ spoken: `${cleanName(best.name_ar || best.name)} من الأدوية المخدرة المدرجة في الجدول، ومش بنبيعها ولا بتتوصّل. لو عندك روشتة خاصة بيها، كلّم الصيدلي مباشرة.` });
    }
    // A medicine named by its symptom ("شراب كحة") is the pharmacist's to hand over, never a line the
    // Every medicine a customer names is orderable, the way calling a pharmacy is. Refusing a named
    // medicine sent him to the pharmacist for things he had already chosen; only the scheduled list
    // above is refused, and only a symptom with no medicine named goes to the pharmacist.
    if (addMode) {
      // A generic name ("باراسيتامول") is sold under its own name in several forms, and the brand
      // that happens to share the molecule is not the answer: ask which form instead of picking one.
      {
        const TXTG = require('./text');
        // the customer's own words, not the synonym canonical form: "بنادول" is a brand, and its
        // synonym entry points at the molecule, which would turn a brand order into a form question.
        const toks = TXTG.queryTokens(query);
        const FORM = /أقراص|اقراص|لبوس|شراب|كبسولات|نقط|مرهم|حقن|قطرة|قطره|تحاميل|فوار|جل/;
        const named = items.filter(it => {
          const words = norm(String(it.name_ar || it.name || '')).split(' ');
          return toks.some(t => t.length >= 4 && words.includes(t));
        });
        const topNamed = named.some(it => it.product_id === items[0].product_id);
        const forms = [...new Set(named.map(it => (String(it.name_ar || it.name || '').match(FORM) || [''])[0]))].filter(Boolean);
        if (!topNamed && named.length >= 2 && forms.length >= 2) {
          const opts = named.slice(0, 3);
          pendingSet(db, customer_id, { kind: 'product', query,
            options: opts.map(r => ({ label: r.name_ar || r.name, product_id: r.product_id, merchant_id: r.merchant_id, unit: r.unit, price: r.price })) });
          const q3 = answer({ lead: `${cleanName(opts[0].name_ar || opts[0].name)} وغيره موجودين، تحب أنهي شكل؟`,
            items: opts.map(r => itemText(r, cbOf(r))),
            ask: `تحب ${opts.map(r => r.name_ar || r.name).join(' ولا ')}؟` });
          return out({ ...q3, suggestions: opts });
        }
      }
      // when two candidates are equally good, ask one short question instead of guessing
      const TXT = require('./text');
      const scored = items.slice(0, 3).map(r => ({ r, s: TXT.searchScore(r, query) })).filter(x => x.s > 0);
      if (scored.length >= 2 && scored[0].r.product_id !== scored[1].r.product_id && Math.abs(scored[0].s - scored[1].s) < 0.06) {
        const a = scored[0].r, b = scored[1].r;
        pendingSet(db, customer_id, { kind: 'product', query, options: [a, b].map(r => ({ label: r.name_ar || r.name, product_id: r.product_id, merchant_id: r.merchant_id, unit: r.unit, price: r.price })) });
        const q2 = answer({ lead: 'في حاجتين قريبين من اللي طلبته:',
          items: [itemText(a, cbOf(a)), itemText(b, cbOf(b))], ask: `قصدك ${a.name_ar || a.name} ولا ${b.name_ar || b.name}؟` });
        return out({ ...q2, suggestions: items.slice(0, 3) });
      }
      // A kilo product needs a weight: "3 علب تونة" must not quietly become three kilos at 350 a kilo.
      if (C.isWeighed(best.unit) && !weightIn(saidNoPrice)) {
        // the question has to be remembered, or "٢ كيلو" next turn has no product to belong to
        pendingSet(db, customer_id, { kind: 'weight', query: cleanName(best.name_ar || best.name), options: [{ label: cleanName(best.name_ar || best.name), product_id: best.product_id, merchant_id: best.merchant_id, unit: best.unit, price: best.price }] });
        const w = answer({ lead: `${cleanName(best.name_ar || best.name)} بيتوزن.`, note: `الكيلو بـ ${money(best.price)}`, ask: 'عايز كام كيلو؟' });
        return out({ ...w, suggestions: items.slice(0, 4) });
      }
      let variant = (best.matching_variants || [])[0];
      const ug = unitGate(best.product_id, best.merchant_id, saidNoPrice, cleanName(best.name_ar || best.name));
      if (ug.reply) return ug.reply;
      if (ug.variant) variant = ug.variant;
      // "بيض - 10 بيضات" is a pack of ten, not ten packs: a number that is already in the name is not a quantity
      const asked = qtyFor(saidNoPrice, best.unit);
      const inName = new RegExp(`(^|\\D)${asked}(\\D|$)`).test(norm(best.name_ar || best.name || ''));
      run('add_to_cart', { product_id: best.product_id, variant_id: variant ? variant.id : null, qty: inName ? 1 : asked, merchant_id: best.merchant_id });
      const inv = readInv();
      const vtxt = variant && variant.kind ? ' ' + variant.unit_label : variant ? ` مقاس ${variant.size || ''} لون ${variant.colour_ar || variant.colour || ''}` : '';
      const cbNow = cashbackFor(db, customer_id, inv, use_wallet);
      const conf = answer({ lead: `ضفت ${best.name_ar || best.name}${vtxt} بـ ${money(variant && variant.kind ? variant.price : best.price)}.`,
        note: `الفاتورة بقت ${money(inv.total)}.` + (cbNow > 0 ? `\nهيرجعلك ${moneyS(cbNow)} كاش باك على المحفظة.` : ''),
        ask: 'أقرألك الفاتورة؟' });
      return out({ ...conf, invoice: inv, suggestions: items.slice(0, 6) });
    }
    return out({ spoken: vary([
      `لقيت ${best.name_ar || best.name} بـ ${money(best.price)} من ${best.merchant_name}. تحبه؟`,
      `أرخص حاجة لقيتها ${best.name_ar || best.name} بـ ${money(best.price)} من ${best.merchant_name}.`,
      `${best.name_ar || best.name} موجود في ${best.merchant_name} بـ ${money(best.price)}.`,
    ], said), suggestions: items.slice(0, 6) });
  }

  return out({ spoken: `مش فاهم قصدك يا فندم. تقولي مثلاً «عايز أرز»، «شيل المكرونة»، «الإجمالي كام»، «الكاش باك»، «طلبي فين»، أو «كرر آخر طلب».` });
}

function speakInvoice(inv, detail) {
  if (!inv.lines || !inv.lines.length) return { spoken: 'السلة فاضية يا فندم.', voice: 'السلة فاضية يا فندم.' };
  const d = typeof detail === 'number' ? { total: detail, lines: [] } : (detail || { total: 0, lines: [] });
  // one line per item, then the money on its own lines: this is the moment he checks the arithmetic
  const items = inv.lines.map((l, i) => {
    // the quantity reads the way the shelf does: "2 × 1.5 لتر", "0.35 كجم", "3 علبة"
    const qty = C.isWeighed(l.unit) ? C.qtyLabel(l.qty, l.unit)
      : (l.unit && /\d/.test(lat(l.unit)) ? `${l.qty} × ${lat(l.unit)}` : `${l.qty} ${lat(l.unit) || 'قطعة'}`.trim());
    const name = `${lat(l.name)}${l.variant ? ' ' + lat(l.variant) : ''}`;
    return { name, qty, price: money(l.line), text: `${name} ${qty} بـ ${money(l.line)}`, voice: `${name}، ${qty}، بـ ${money(l.line)}` };
  });
  const note = [`الإجمالي ${money(inv.total)}.`];
  if (d.total > 0) {
    if (inv.show_cashback && d.lines.length) {
      const per = d.lines.filter(l => l.cb > 0);
      if (per.length > 1) note.push(`الكاش باك: ${per.map(l => `${l.name} ${money(l.cb)}`).join('، ')}.`);
      note.push(`هيرجعلك ${money(d.total)} كاش باك على المحفظة.`);
    } else {
      note.push(`إجمالي الكاش باك على المعاملة ${money(d.total)} على المحفظة.`);   // pharmacy: never a discount on a medicine
    }
    if (d.hidden > 0 && d.lines.length) note.push(`وفيه كمان ${money(d.hidden)} كاش باك على المعاملة.`);
  }
  const n = inv.lines.length;
  const a = answer({ lead: `الفاتورة فيها ${n === 1 ? 'حاجة واحدة' : n === 2 ? 'حاجتين' : AR(n) + ' حاجات'}:`, items, note: note.join('\n'), ask: 'أبعتها؟' });
  a.voice = a.voice;   // the ear gets the same order: items, total, cashback, question
  return a;
}

module.exports = { handle, speakInvoice, isConfirm, cbDetail };
