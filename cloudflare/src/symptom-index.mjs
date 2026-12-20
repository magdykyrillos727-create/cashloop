// طبقة الأعراض: تطبيع جملة العميل ومطابقتها بعَرَض من الجدول (٤٠٠ عَرَض · ١٬٧٩٦ صياغة).
// الترتيب هو الأمان: (١) كشف النفي الأول — «مش عندي صداع» مش صداع.
// (٢) شيل الحشو بس، من غير ما يلمس النفي/المدة/الشدة/مين التعبان/الأرقام.
// (٣) مطابقة القاموس بالأطول أول — «صداع نصفي» قبل «صداع»، وإلا الشقيقة بقت صداع عادي.
export const fold = (s) => String(s || '')
  .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, '')
  .replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/[ىئ]/g, 'ي').replace(/ؤ/g, 'و')
  .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
  .replace(/\s+/g, ' ').trim();

const NEG = ['مش', 'مفيش', 'مافيش', 'من غير', 'بدون', 'ما عنديش'];
export function isNegated(text) {
  const f = ' ' + fold(text) + ' ';
  return NEG.some((n) => f.includes(' ' + n + ' '));
}

const FILLER = ['عندي', 'عندنا', 'حاسس', 'حاسه', 'محتاج', 'محتاجه', 'عايز', 'عايزه',
  'ممكن', 'من فضلك', 'لو سمحت', 'يا باشا', 'والله', 'بقالي', 'بقاله', 'فيا', 'بقى', 'كده',
  'حاجه', 'حاجة', 'دوا', 'علاج', 'عشان', 'يعني', 'انا'];
export function stripFillers(text) {
  let f = ' ' + fold(text) + ' ';
  for (const w of [...FILLER].sort((a, b) => b.length - a.length)) f = f.split(' ' + w + ' ').join(' ');
  return f.replace(/\s+/g, ' ').trim();
}

export function matchSymptom(index, text) {
  if (!index || !Array.isArray(index.items)) return null;
  if (isNegated(text)) return { negated: true, sid: null };
  const q = stripFillers(text);
  if (!q) return null;
  // «حاسس بصداع» بعد شيل «حاسس» بيفضل «بصداع» — الـ«ب» بتلزق في أول الكلمة، فبنجرب نسخة من غيرها.
  const variants = [q, q.split(' ').map((w) => (w.length > 3 && w.startsWith('ب') ? w.slice(1) : w)).join(' ')];
  const pads = variants.map((v) => ' ' + v + ' ');
  let best = null, bestLen = 0;
  for (const it of index.items) {
    for (const ph of (it.folded || [])) {
      const p = ' ' + ph + ' ';
      if (pads.some((pad) => pad.includes(p)) && ph.length > bestLen) { best = it; bestLen = ph.length; }
    }
  }
  return best ? { sid: best.sid, symptom: best.symptom, category: best.category, otc_class: best.otc_class, rx_class: best.rx_class, red_flags: best.red_flags, escalate: best.escalate, say: best.say || null, shelf: best.shelf || null, shelf_nav_only: !!best.shelf_nav_only, product_note: best.product_note || null, matched_len: bestLen } : null;
}
