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
const QTY_RE = /(?:^|\s)(\d+|[٠-٩]+|اتنين|تلاتة|تلات|اربعة|أربعة|خمسة|خمس|ستة|ست|سبعة|سبع|تمان|تمانية|تسعة|تسع|عشرة|عشر)\s*(كيلو|كجم|جرام|جم|علبة|علب|كيس|اكياس|أكياس|شريط|شرايط|زجاجة|زجاجتين|برطمان|كرتونة|قرص|اقراص|أقراص)?/u;
const WORD_NUM = { 'اتنين': 2, 'تلاتة': 3, 'تلات': 3, 'اربعة': 4, 'أربعة': 4, 'خمسة': 5, 'خمس': 5, 'ستة': 6, 'ست': 6, 'سبعة': 7, 'سبع': 7, 'تمان': 8, 'تمانية': 8, 'تسعة': 9, 'تسع': 9, 'عشرة': 10, 'عشر': 10 };

function stripQty(part) {
  const m = QTY_RE.exec(part);
  if (!m) return { q: part.trim(), qty: null };
  const raw = m[1];
  const n = /^\d+$/.test(raw) ? Number(raw)
    : /^[٠-٩]+$/.test(raw) ? Number(raw.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))))
    : WORD_NUM[raw];
  const q = (part.slice(0, m.index) + ' ' + part.slice(m.index + m[0].length)).replace(/\s+/g, ' ').trim();
  return { q: q || part.trim(), qty: n || null };
}

// isProduct(text) بترجّع true لو النص اسم منتج موجود فعلًا في الكتالوج.
export function segmentSentence(sentence, isProduct) {
  let s = String(sentence || '').trim().replace(REQUEST_VERBS, '');
  if (!s) return [];
  // العربي بيلزق الواو في الكلمة («وشيبسي»)، فالفصل لازم يكون على الكلمة اللي بتبدأ بـ«و»
  // مش على مسافة بعد واو منفصلة.
  const toks = s.split(/\s+/).filter(Boolean);
  const raw = [];
  for (const t of toks) {
    if (/^و/u.test(t) && t.length > 2 && raw.length) { raw.push(t.slice(1)); continue; }
    if (raw.length) raw[raw.length - 1] += ' ' + t; else raw.push(t);
  }
  // لمّ الأجزاء اللي بتكوّن مع بعضها اسم منتج معروف (الثنائي المقدّس)
  const merged = [];
  for (let i = 0; i < raw.length; i++) {
    let cur = raw[i];
    while (i + 1 < raw.length && isProduct && isProduct(cur + ' ' + raw[i + 1])) { cur = cur + ' ' + raw[i + 1]; i++; }
    merged.push(cur);
  }
  return merged.map(stripQty).filter((x) => x.q && x.q.length > 1);
}

export default segmentSentence;
