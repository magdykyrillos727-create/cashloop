// تقطيع جملة فيها أكتر من منتج لبنود.
//
// القواعد الأول (رخيصة وحتمية)، والموديل للغامض بس:
//   1) افصل على و / مع / وكمان
//   2) شيل أفعال الطلب من أول الجملة (عايز/عاوز/محتاج/هات/أضف/ضيف)
//   3) الثنائي المقدّس: لو الجزءين اللي حوالين «و» بيكوّنوا اسم منتج موجود في الكتالوج، متقسمهمش
//      («لبن جهينة» مش «لبن» + «جهينة»)
//   4) الكمية: «٢ كيلو»، «علبتين»، «٣ علب» تتشال من البند وتتحفظ في qty
//
// اللي بيرجع: [{ q, qty }] بترتيب الجملة. مفيش تخمين منتج هنا — التقطيع بس.

const REQUEST_VERBS = /^(?:عايز|عاوز|عايزة|محتاج|محتاجة|هات|هاتي|أضف|اضف|ضيف|ضيفي|أريد|اريد|ابعت|ابعتلي)\s+/u;
const SPLIT_RE = /\s*(?:و|مع|وكمان|وكل|وبرضه|وكذلك)\s+/u;
// كلمات بتبدأ بـ«و» ومش عطف: قسم («والله»)، صفة («وحش»)، اسم منتج («ويفر»)، وأدوات.
const WAW_STOP = new Set(['واحد','ولو','والله','وجع','ورق','وش','ودن','واقف','وصل','وسخ','وقف','وحش','ولا','واخد','وفيه','وكان','واحدة','ويفر','وصلت','وقت','وسط','وزن','وضع','وجه','وسادة','وجبة','ويفي','وحدات','وحدة']);
// الرقم كمية بس لو معاه وحدة، أو ≤ ٩٩، أو في أول البند. «بنادول ٥٠٠» رقمه جزء من الاسم مش كمية.
const QTY_RE = /(?:^|\s)(\d+|[٠-٩]+|واحد|واحدة|اتنين|تلاتة|تلات|اربعة|أربعة|خمسة|خمس|ستة|ست|سبعة|سبع|تمان|تمانية|تسعة|تسع|عشرة|عشر|نص|نصف|ربع)(\s*(?:كيلو|كجم|جرام|جم|علبة|علب|كيس|اكياس|أكياس|شريط|شرايط|زجاجة|زجاجتين|برطمان|كرتونة|قرص|اقراص|أقراص))?/u;
const UNIT_RE = /كيلو|كجم|جرام|جم|علبة|علب|كيس|اكياس|أكياس|شريط|شرايط|زجاجة|زجاجتين|برطمان|كرتونة|قرص|اقراص|أقراص/u;
const WORD_NUM = { 'واحد': 1, 'واحدة': 1, 'اتنين': 2, 'تلاتة': 3, 'تلات': 3, 'اربعة': 4, 'أربعة': 4, 'خمسة': 5, 'خمس': 5, 'ستة': 6, 'ست': 6, 'سبعة': 7, 'سبع': 7, 'تمان': 8, 'تمانية': 8, 'تسعة': 9, 'تسع': 9, 'عشرة': 10, 'عشر': 10, 'نص': 0.5, 'نصف': 0.5, 'ربع': 0.25 };
// كلمات حشو: قسم، مجاملة، فعل طلب، حرف جر
const FILLER_HEAD = /^(?:والله|ولو|لو\s+سمحت|لو\s+سحمت|من\s+فضلك|أنا|انا|واقف|عند\s+الفرع|عايز|عاوز|عايزة|محتاج|محتاجة|هات|هاتي|أضف|اضف|ضيف|ضيفي|لي|بس|كام|كمان|عندك|عندكم|فيه|فيها|معاهم|معايا|معاك|ومعاهم|وكمان|وبرضه|بعدين|برضه|بص\s+يا\s+عم|يا\s+عم|بص)\s+/u;
const FILLER_BACK = /\s*(?:من\s+غير\s+\S+|بدون\s+\S+|بس|كده|لو\s+سمحت|هاته|هاتها|من\s+فضلك)$/u;
const REPLACE_PREFIX = /^بدل\s+\S+\s+/u;
// فروق كلام مصري بتغيّر اسم المنتج: الوش = الوجه، الشفايف = الشفاه، الزور = الحلق.
const DIALECT = [['للوش','للوجه'],['الوش','الوجه'],['وش','وجه'],['الشفايف','الشفاه'],['شفايف','شفاه'],['الزور','الحلق'],['زور','حلق']];
// حارس البند الطويل: جملة الوصف بتتقص عند «اللي/التي» وجاي بعدها كلام مش اسم منتج.
function trimClause(q) {
  let x = q;
  const rel = /\s+(?:اللي|الي|التي|اللى)\s+/u.exec(x);
  if (rel && rel.index > 0) x = x.slice(0, rel.index);
  // صفات مقاس/حجم في الآخر مش جزء من اسم المنتج
  x = x.replace(/\s+(?:الكبيرة|الصغيرة|الكبير|الصغير|الوسط|الوسطاني)$/u, '');
  return x.trim();
}
function undialect(q) { let x = q; for (const [a, b] of DIALECT) x = x.split(a).join(b); return x; }

function stripQty(part) {
  const m = QTY_RE.exec(part);
  if (!m) return { q: part.trim(), qty: null };
  const atStart = m.index === 0;
  const hasUnit = !!(m[2] && UNIT_RE.test(m[2]));
  const raw = m[1];
  const n = /^\d+$/.test(raw) ? Number(raw)
    : /^[٠-٩]+$/.test(raw) ? Number(raw.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))))
    : WORD_NUM[raw];
  // رقم كبير من غير وحدة ومش في أول البند = جزء من اسم المنتج («بنادول ٥٠٠»، «ايبوبروفين ٤٠٠»)
  if (!hasUnit && !atStart && n > 99) return { q: part.trim(), qty: null };
  // الرقم اللي جزء من الاسم مش كمية: ملزوق بحروف («25مجم»)، أو بعده وحدة قياس/جرعة
  // («500 جم»، «10 مل»، «2 مجم/مل»)، أو رقم+وحدة في آخر البند (حجم العلبة مش عدد).
  const after = part.slice(m.index + m[0].length);
  const tail = after.replace(/[\s\-–—.|]+/gu, '');
  const atEnd = !tail.length || /^(قطعة|قطع|قرص|اقراص|أقراص|كبسولة|كبسولات|كيس|اكياس|أكياس|فيال|امبول|امبولات|شريط|علبة|عبوة)$/u.test(tail);
  if (/^[\p{L}\/]/u.test(after) || /^(مجم|مج|مل|جم|جرام|وحده|وحدة|iu)/iu.test(after.trim())
      || (hasUnit && atEnd)) return { q: part.trim(), qty: null };
  // وحدة قياس (جم/مل/مجم/كيلو) في وسط الاسم = خاصية («فيتاسيد سي 1 جم»)، وفي أوله = كمية («2 كيلو طماطم»).
  const MEASURE = /^(كيلو|كجم|جرام|جم|مل|مجم|مج)$/u;
  if (hasUnit && MEASURE.test(String(m[2]).trim()) && !atStart) return { q: part.trim(), qty: null };
  // «عبوة من 52 قطعة»: رقم في آخر البند قبله اسم عبوة = حجم الباكو مش كمية.
  if (atEnd && /(عبوة|علبة|كيس|قطعة|قطع|قرص|كرتونة|شريط|زجاجة|برطمان|فيال|امبول)\s*(من\s*)?$/u.test(part.slice(0, m.index))) {
    return { q: part.trim(), qty: null };
  }
  const q = (part.slice(0, m.index) + ' ' + part.slice(m.index + m[0].length)).replace(/\s+/g, ' ').trim();
  // الوحدة تتحفظ كنص: «2 كيلو» مش 2
  const U = { 'علب': 'علبة', 'اكياس': 'كيس', 'أكياس': 'كيس', 'شرايط': 'شريط', 'اقراص': 'قرص', 'أقراص': 'قرص', 'زجاجات': 'زجاجة' };
  const unit = hasUnit ? (U[String(m[2]).trim()] || String(m[2]).trim()) : '';
  return { q: q || part.trim(), qty: hasUnit ? (n + ' ' + unit) : String(n) };
}

// تنضيف البند: حشو في الأول/الآخر، «بدل X»، ووحدة من غير رقم («كيلو طماطم» = 1 كيلو).
function clean(part) {
  let q = part.replace(REPLACE_PREFIX, '').replace(FILLER_HEAD, '').replace(FILLER_BACK, '').trim();
  while (FILLER_HEAD.test(q)) q = q.replace(FILLER_HEAD, '').trim();
  const bare = /^(كيلو|كجم|نص كيلو|ربع كيلو|نصف كيلو)\s+(.+)$/u.exec(q);
  if (bare) return { q: bare[2].trim(), qty: /^(كيلو|كجم)$/u.test(bare[1]) ? '1 ' + bare[1] : bare[1] };
  // وحدة من غير رقم: «علبة سردين» = سردين، الكمية «1 علبة»
  const unitOnly = /^(علبة|علب|كيس|شريط|زجاجة|برطمان|كرتونة|قرص|اقراص)\s+(.+)$/u.exec(q);
  if (unitOnly) return { q: unitOnly[2].trim(), qty: '1 ' + unitOnly[1] };
  return { q, qty: null };
}

// isProduct(text) بترجّع true لو النص اسم منتج موجود فعلًا في الكتالوج.
// أداة سؤال أو نفي: المقطع ده مش بند سلة، حتى لو فيه اسم منتج.
const QUESTION_RE = /(?:^|\s)(?:ايه|إيه|كام|فين|امتى|إمتى|ليه|هل|ازاي|إزاي|مفيش|مش|ولا|لسه|بينفع|بينفعش|أعرف|اعرف)(?:\s|\?|$)/u;

export function segmentSentence(sentence, isProduct, isTok) {
  let s = String(sentence || '').trim().replace(REQUEST_VERBS, '').replace(/ولو\s+سمحت/gu, ' ');
  if (!s) return [];
  // العربي بيلزق الواو في الكلمة («وشيبسي»)، فالفصل لازم يكون على الكلمة اللي بتبدأ بـ«و»
  // مش على مسافة بعد واو منفصلة.
  const toks = s.split(/\s+/).filter(Boolean);
  const raw = [];
  for (const t of toks) {
    // عطف صريح: «وكمان» و«ومع» و«وبرضه» بتفصل، والكلمة نفسها مش بند
    // «و3 علبة اوكتانيت» = بداية بند جديد بكمية، مش تكملة اسم البند اللي قبله.
    if (/^و[0-9٠-٩]+$/u.test(t) && raw.length) { raw.push(t.slice(1)); continue; }
    const CONJ = new Set(['وكمان','ومع','وبرضه','وكذلك','وكل']);
    if (CONJ.has(t) && raw.length) { raw.push(''); continue; }
    const rest = t.slice(1);
    const knownRest = (isProduct && isProduct(rest)) || (isTok && isTok(rest));
    // اسم براند بيبدأ بـ«و» («وايت مناديل»، «ويفر») مش عطف — الكلمة نفسها بتفضل زي ما هي.
    const BRAND_W = /^(وايت|ويفر|ويفي|وندز|وندر|ونجا|وول|واشنطن|وجبة|وسط|ورق|وزن|وجه|وقت|واحة|وادي|والد|وحدة|وحدات)/u;
    const shouldSplit = /^و/u.test(t) && t.length > 2 && !BRAND_W.test(t) && raw.length
      && !WAW_STOP.has(t)
      && !(isProduct && isProduct(t))
      && (knownRest || !isProduct);
    if (shouldSplit) { raw.push(rest); continue; }
    if (raw.length) raw[raw.length - 1] += ' ' + t; else raw.push(t);
  }
  // لمّ الأجزاء اللي بتكوّن مع بعضها اسم منتج معروف (الثنائي المقدّس)
  const merged = [];
  for (let i = 0; i < raw.length; i++) {
    let cur = raw[i];
    while (i + 1 < raw.length && isProduct && isProduct(cur + ' ' + raw[i + 1])) { cur = cur + ' ' + raw[i + 1]; i++; }
    merged.push(cur);
  }
  return merged
    .map((part) => {
      const c = clean(trimClause(undialect(part)));
      if (QUESTION_RE.test(c.q)) return { q: c.q, qty: null, question: true };
      const sq = stripQty(c.q);
      return { q: sq.q, qty: c.qty || sq.qty };
    })
    .filter((x) => x.q && x.q.length > 1);
}

export default segmentSentence;

// ── مطابقة البند اللي العميل قاله بالمنتج اللي دخل السلة ─────────────────────────
// طلب كيرلس (٢٠ ديسمبر): الحارس ده **دايم في الكود**، مش قياس لمرة واحدة. أي منتج مش
// مطابق للبند مايدخلش السلة مهما كان سكوره عالي، ويروح «تقصد كذا؟» بالاختيار من ٣.
const SYN = {
  'بيبسي': ['بيبسي','بيبسى','كولا','كوكاكولا','ببسي'],
  'كولا': ['كولا','كوكاكولا','بيبسي','بيبسى'],
  'جبنه': ['جبنه','جبن','جبنة'], 'جبن': ['جبن','جبنه'],
  'لبن': ['لبن','حليب'], 'حليب': ['حليب','لبن'],
  'مكرونه': ['مكرونه','معكرونه','مكرونة'], 'معكرونه': ['معكرونه','مكرونه'],
  'شاي': ['شاي','شاى','شاى'], 'سكر': ['سكر','سكّر'],
  'زيت': ['زيت','زيوت'], 'ارز': ['ارز','رز'], 'رز': ['رز','ارز'],
  'صابون': ['صابون','صابن'], 'شامبو': ['شامبو','شامبوو'],
  'تونة': ['تونة','تونة','تونه'], 'تونه': ['تونه','تونة'],
  'سردين': ['سردين','سردينة'], 'نسكافيه': ['نسكافيه','نسكافية','نسكافي'],
  'شيبسي': ['شيبسي','شيبسى','شيبس'], 'مياه': ['مياه','ميه','ماء','مياه معدنية'],
  'ميه': ['ميه','مياه','ماء'],
};
const UNITWORDS = new Set(['علبه','علب','كيس','اكياس','شريط','شرايط','زجاجه','زجاجتين','برطمان',
  'كرتونه','قرص','اقراص','كيلو','كجم','جرام','جم','لتر','ليتر','قطعه','قطع','نص','ربع','نصف']);

export function normName(x) {
  return String(x || '').toLowerCase()
    .replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
    .replace(/[^\p{L}\p{N} ]+/gu, ' ').replace(/\s+/g, ' ').trim();
}


// ── توقيع الجرعة/الحجم/العدد ────────────────────────────────────────────────
// قرار كيرلس (٢٠ ديسمبر): الجرعة مش كلمة بحث، الجرعة **شرط**. «دابسون ١٠٠ مجم» مش المفروض
// تجيب «دابسون ٥٠ مجم» أصلًا؛ تجيبها كسؤال بس لو مفيش ١٠٠.
const DOSE_CLASS = [
  [/^(مجم|مج|مكجم|ميكروجرام|mg)$/u, 'mg'],
  [/^(جم|جرام|جرامات|g)$/u, 'g'],
  [/^(مل|مليلتر|ml)$/u, 'ml'],
  [/^(وحدة|وحدات|iu)$/u, 'iu'],
  [/^(قرص|اقراص|أقراص|كبسولة|كبسولات|فيال|امبول|امبولات|أمبول|قطعة|قطع|فلتر|باكو|سرنجة|سرنجه|شريط)$/u, 'count'],
];
const DOSE_WORDS = /(\d+(?:\.\d+)?)\s*(مجم|مج|مكجم|ميكروجرام|mg|جم|جرام|g|مل|مليلتر|ml|وحدة\s*دولية|iu|قرص|اقراص|أقراص|كبسولة|كبسولات|فيال|امبول|امبولات|أمبول|قطعة|قطع|فلتر|باكو|سرنجة|سرنجه|شريط)/giu;
function arDigits(x) { return String(x).replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))); }
export function doseSig(text) {
  const out = new Set();
  const t = arDigits(text);
  let m;
  DOSE_WORDS.lastIndex = 0;
  while ((m = DOSE_WORDS.exec(t))) {
    const num = String(Number(m[1]));
    const unit = m[2].replace(/\s+/g, ' ');
    let cls = 'count';
    for (const [re, c] of DOSE_CLASS) if (re.test(unit)) { cls = c; break; }
    out.add(cls + ':' + num);
  }
  return out;
}

// كل كلمة مهمة في البند لازم تكون في اسم المنتج أو في مرادفاتها من القاموس.
export function matchItem(q, productName, opts = {}) {
  const name = normName(productName);
  const toks = normName(q).split(' ').filter((t) => t.length > 1 && !UNITWORDS.has(t));
  if (!toks.length) return { match: false, missing: [], reason: 'empty' };
  const missing = toks.filter((t) => {
    const alts = SYN[t] || [t];
    return !alts.some((a) => name.includes(a));
  });
  // كلمة واحدة عامة («بيض») لازم تكون بداية الاسم، مش أي حتة فيه.
  if (toks.length === 1 && !missing.length && !name.startsWith(toks[0])) {
    const alts = SYN[toks[0]] || [toks[0]];
    if (!alts.some((a) => name.startsWith(a))) return { match: false, missing: [toks[0]], reason: 'generic_word' };
  }
  // الجرعة/الحجم/العدد: لو اتقالوا لازم يتطابقوا بالحرف — مفيش استثناء.
  if (!opts.noDose) {
    const wantDose = doseSig(q), gotDose = doseSig(productName);
    const doseMissing = [...wantDose].filter((d) => !gotDose.has(d));
    if (doseMissing.length) return { match: false, missing: doseMissing, reason: 'dose_mismatch' };
  }
  return { match: missing.length === 0, missing, reason: missing.length ? 'missing_words' : 'ok' };
}
