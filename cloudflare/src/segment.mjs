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
const WAW_STOP = new Set(['واحد','ولو','والله','وجع','ورق','وش','ودن','واقف','وصل','وسخ','وقف','وحش','ولا','واخد','وفيه','وكان','واحدة','ويفر','وصلت','وقت']);
// الرقم كمية بس لو معاه وحدة، أو ≤ ٩٩، أو في أول البند. «بنادول ٥٠٠» رقمه جزء من الاسم مش كمية.
const QTY_RE = /(?:^|\s)(\d+|[٠-٩]+|اتنين|تلاتة|تلات|اربعة|أربعة|خمسة|خمس|ستة|ست|سبعة|سبع|تمان|تمانية|تسعة|تسع|عشرة|عشر)(\s*(?:كيلو|كجم|جرام|جم|علبة|علب|كيس|اكياس|أكياس|شريط|شرايط|زجاجة|زجاجتين|برطمان|كرتونة|قرص|اقراص|أقراص))?/u;
const UNIT_RE = /كيلو|كجم|جرام|جم|علبة|علب|كيس|اكياس|أكياس|شريط|شرايط|زجاجة|زجاجتين|برطمان|كرتونة|قرص|اقراص|أقراص/u;
const WORD_NUM = { 'اتنين': 2, 'تلاتة': 3, 'تلات': 3, 'اربعة': 4, 'أربعة': 4, 'خمسة': 5, 'خمس': 5, 'ستة': 6, 'ست': 6, 'سبعة': 7, 'سبع': 7, 'تمان': 8, 'تمانية': 8, 'تسعة': 9, 'تسع': 9, 'عشرة': 10, 'عشر': 10 };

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
  const q = (part.slice(0, m.index) + ' ' + part.slice(m.index + m[0].length)).replace(/\s+/g, ' ').trim();
  // الوحدة تتحفظ كنص: «2 كيلو» مش 2
  return { q: q || part.trim(), qty: hasUnit ? (n + ' ' + String(m[2]).trim()) : String(n) };
}

// isProduct(text) بترجّع true لو النص اسم منتج موجود فعلًا في الكتالوج.
// أداة سؤال أو نفي: المقطع ده مش بند سلة، حتى لو فيه اسم منتج.
const QUESTION_RE = /(?:^|\s)(?:ايه|إيه|كام|فين|امتى|إمتى|ليه|هل|ازاي|إزاي|مفيش|مش|ولا|لسه|بينفع|بينفعش|أعرف|اعرف)(?:\s|\?|$)/u;

export function segmentSentence(sentence, isProduct, isTok) {
  let s = String(sentence || '').trim().replace(REQUEST_VERBS, '');
  if (!s) return [];
  // العربي بيلزق الواو في الكلمة («وشيبسي»)، فالفصل لازم يكون على الكلمة اللي بتبدأ بـ«و»
  // مش على مسافة بعد واو منفصلة.
  const toks = s.split(/\s+/).filter(Boolean);
  const raw = [];
  for (const t of toks) {
    // عطف صريح: «وكمان» و«ومع» و«وبرضه» بتفصل، والكلمة نفسها مش بند
    const CONJ = new Set(['وكمان','ومع','وبرضه','وكذلك','وكل']);
    if (CONJ.has(t) && raw.length) { raw.push(''); continue; }
    const rest = t.slice(1);
    const knownRest = (isProduct && isProduct(rest)) || (isTok && isTok(rest));
    const shouldSplit = /^و/u.test(t) && t.length > 2 && raw.length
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
      if (QUESTION_RE.test(part)) return { q: part.trim(), qty: null, question: true };
      return stripQty(part);
    })
    .filter((x) => x.q && x.q.length > 1);
}

export default segmentSentence;
