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

import { CATALOG_TOKENS } from './catalog-tokens.js';
import { CATALOG_NAMES } from './catalog-names.js';
// كلمات الكتالوج نفسها، على مستوى الموديول: صفر استعلام في الطلب (الملف مبني من build_postings).
// عضوية الكتالوج تغلب أي تخمين: «وريدي» و«ايه» كلمات منتجات، مش عطف ولا أداة سؤال.
const CATALOG = new Set(CATALOG_TOKENS.split('\n'));
// أسماء منتجات كاملة: لو المدى كله اسم منتج موجود، يبقى مش عطف — مهما كان فيه «و» أو «+» أو «،».
const NAMES = new Set(CATALOG_NAMES.split('\n'));
// بادئات أسماء المنتجات (١–٣ توكنز) — «و» العطف بتتفرّق من الكتالوج مش من قايمة استثناءات.
let PREFIX_SET = null;
let WAW_BIGRAMS = null;
let WAW_HEADS = null;
function ensureCatalogMeta() {
  if (PREFIX_SET && WAW_BIGRAMS && WAW_HEADS) return;
  const pref = new Set();
  const bigrams = new Set();
  const heads = new Set();
  for (const n of NAMES) {
    const tk = String(n || '').split(' ').filter(Boolean);
    if (!tk.length) continue;
    if (tk[0].startsWith('و') && tk[0].length > 2) heads.add(tk[0]);
    for (let k = 1; k <= Math.min(3, tk.length - 1); k++) pref.add(tk.slice(0, k).join(' '));
    for (let i = 0; i + 1 < tk.length; i++) {
      if (tk[i + 1].startsWith('و') && tk[i + 1].length > 2) bigrams.add(tk[i] + ' ' + tk[i + 1]);
    }
  }
  PREFIX_SET = pref;
  WAW_BIGRAMS = bigrams;
  WAW_HEADS = heads;
}
function prefixSet() { ensureCatalogMeta(); return PREFIX_SET; }
function wawBigrams() { ensureCatalogMeta(); return WAW_BIGRAMS; }
function wawHeads() { ensureCatalogMeta(); return WAW_HEADS; }
export { CATALOG_TOKENS };
// «معايا طلب:» و«طلب:» ومقدمات الكلام المصري («بص يا باشا عايز»، «لو سمحت هات») تتشال من أول البند الأول.
const REQUEST_VERBS = /^(?:(?:(?:والله|بص|بصي|طب|طيب|لو\s+سمحت|لو\s+سحمت|من\s+فضلك|بعد\s+اذنك|بعد\s+إذنك|ممكن|ياريت|يا\s+ريت|يا\s+(?:باشا|عم|فندم|غالي|ريس|استاذ|أستاذ))\s+)*(?:(?:معايا|عندي|عندنا)\s+طلب\s*:?\s*|طلب\s*:?\s*|عايز|عاوز|عايزة|عاوزة|محتاج|محتاجة|هاتلي|هاتلى|جبلي|جيبلي|اديني|ديني|عاوزلي|ابعتلي|تجيبلي|تجبلي|تديني|تبعتلي|هات|هاتي|جيب|جب|أضف|اضف|ضيف|ضيفي|أريد|اريد|ابعت|اطلب|اطلبلي)\s+)+/u;
// كلمات بتبدأ بـ«و» ومش عطف: قسم («والله»)، صفة («وحش»)، اسم منتج («ويفر»)، وأدوات.
// «وX» مش عطف لما تكون كلمة عربية حقيقية. التقطيع بيشتغل من غير وصول للكتالوج
// (segmentSentence(gateSaid, null, null)) فمفيش طريقة نتأكد إن «ريدي» منتج — القايمة دي هي الحاجز.
// الحالة اللي كسرت: «محلول ملح وريدي» اتقسمت لـ«محلول ملح» + «ريدي»، والأول طابق ٥٠٠ مل بدل ٥ مل.
const WAW_STOP = new Set(['واحد','ولو','والله','وجع','ورق','وش','ودن','واقف','وصل','وسخ','وقف','وحش','ولا','واخد','وفيه','وكان','واحدة','ويفر','وصلت','وقت','وسط','وزن','وضع','وجه','وسادة','وجبة','ويفي','وحدات','وحدة',
  'وريدي','وريد','وصفة','وصفه','وظيفة','وظيفه','وقاية','وقايه','وصف','وجنة','والد','وادي','واد','واقية','واقيه','وباء','وتد','وحمة','وسطي','وسطى','وضح','وطن','وعد','وعاء','وفير','وقود','وكيل','ولادة','ولاده','وميض','ونش','وهج','ويل','وهم']);
// الرقم كمية بس لو معاه وحدة، أو ≤ ٩٩، أو في أول البند. «بنادول ٥٠٠» رقمه جزء من الاسم مش كمية.
const QTY_RE = /(?:^|\s)(\d+(?:\.\d+)?|[٠-٩]+|واحد|واحدة|واحده|اتنين|تلاتة|تلاته|ثلاثه|تلات|اربعة|أربعة|خمسة|خمس|ستة|ست|سبعة|سبع|تمان|تمانية|تسعة|تسع|عشرة|عشر|نص|نصف|ربع|علبتين|كيسين|شريطين|كيلوين|طبقين|زجاجتين|ازازتين|كوبين)(\s*(?:كيلو|كجم|جرام|جم|علبة|علب|كيس|اكياس|أكياس|شريط|شرايط|زجاجة|زجاجتين|ازازة|ازازتين|برطمان|كرتونة|قرص|اقراص|أقراص))?/u;
const UNIT_RE = /كيلو|كجم|جرام|جم|علبة|علب|كيس|اكياس|أكياس|شريط|شرايط|زجاجة|زجاجتين|ازازة|ازازتين|برطمان|كرتونة|قرص|اقراص|أقراص/u;
const WORD_NUM = { 'واحد': 1, 'واحدة': 1, 'اتنين': 2, 'تلاتة': 3, 'تلات': 3, 'اربعة': 4, 'أربعة': 4, 'خمسة': 5, 'خمس': 5, 'ستة': 6, 'ست': 6, 'سبعة': 7, 'سبع': 7, 'تمان': 8, 'تمانية': 8, 'تسعة': 9, 'تسع': 9, 'عشرة': 10, 'عشر': 10, 'نص': 0.5, 'نصف': 0.5, 'ربع': 0.25, 'علبتين': 2, 'كيسين': 2, 'شريطين': 2, 'كيلوين': 2, 'طبقين': 2, 'زجاجتين': 2, 'ازازتين': 2, 'كوبين': 2, 'واحده': 1, 'تلاته': 3, 'ثلاثه': 3, 'اربعه': 4, 'خمسه': 5, 'سته': 6, 'سبعه': 7, 'تمانيه': 8, 'تسعه': 9, 'عشره': 10, 'اتناشر': 12, 'حداشر': 11 };
// كلمات حشو: قسم، مجاملة، فعل طلب، حرف جر
const FILLER_HEAD = /^(?:والله|ولو|لو\s+سمحت|لو\s+سحمت|من\s+فضلك|بعد\s+اذنك|بعد\s+إذنك|ممكن|ياريت|يا\s+ريت|أنا|انا|واقف|عند\s+الفرع|عايز|عاوز|عايزة|عاوزة|محتاج|محتاجة|هاتلي|هاتلى|جبلي|جيبلي|اديني|ديني|ابعتلي|هات|هاتي|جيب|جب|أضف|اضف|ضيف|ضيفي|زود|زودلي|لي|بس|كام|كمان|عندك|عندكم|فيه|فيها|معاه|معاها|معاهم|معايا|معاك|ومعاه|ومعاها|ومعاهم|وكمان|وبرضه|وبرضو|بعدين|برضه|برضو|بص\s+يا\s+\S+|يا\s+(?:باشا|عم|فندم|غالي|ريس)|بص|بصي|طب|طيب|كده|كدا|طلب|معايا\s+طلب)\s+/u;
const FILLER_BACK = /\s*(?:من\s+غير\s+\S+|بدون\s+\S+|بس|كده|لو\s+سمحت|هاته|هاتها|من\s+فضلك)$/u;
const REPLACE_PREFIX = /^بدل\s+\S+\s+/u;
// فروق كلام مصري بتغيّر اسم المنتج: الوش = الوجه، الشفايف = الشفاه، الزور = الحلق.
const DIALECT_RE = [['للوش','للوجه'],['الوش','الوجه'],['وش','وجه'],['الشفايف','الشفاه'],['شفايف','شفاه'],['الزور','الحلق'],['زور','حلق']]
  .map(([a, b]) => [new RegExp('(^|\\s)' + a.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?=\\s|$)', 'gu'), b]);
// حارس البند الطويل: جملة الوصف بتتقص عند «اللي/التي» وجاي بعدها كلام مش اسم منتج.
function trimClause(q) {
  let x = q;
  const rel = /\s+(?:اللي|الي|التي|اللى)\s+/u.exec(x);
  if (rel && rel.index > 0) x = x.slice(0, rel.index);
  // صفات مقاس/حجم في الآخر مش جزء من اسم المنتج
  x = x.replace(/\s+(?:الكبيرة|الصغيرة|الكبير|الصغير|الوسط|الوسطاني)$/u, '');
  return x.trim();
}
function undialect(q) {
  // بالكلمة الكاملة بس: «اولازوريكس» اسم براند فيه «زور» — مش «زور» اللي معناه الحلق.
  let x = String(q || '');
  for (const [re, b] of DIALECT_RE) {
    x = x.replace(re, (m, p1) => p1 + b);
  }
  return x;
}

function stripQty(part) {
  const m = QTY_RE.exec(part);
  if (!m) return { q: part.trim(), qty: null };
  const atStart = m.index === 0;
  const hasUnit = !!(m[2] && UNIT_RE.test(m[2]));
  const raw = m[1];
  const n = /^\d+(\.\d+)?$/.test(raw) ? Number(raw)
    : /^[٠-٩]+$/.test(raw) ? Number(raw.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))))
    : WORD_NUM[raw];
  // رقم كبير من غير وحدة ومش في أول البند = جزء من اسم المنتج («بنادول ٥٠٠»، «ايبوبروفين ٤٠٠»)
  if (!hasUnit && !atStart && n > 99) return { q: part.trim(), qty: null };
  // **قاعدة الكمية المعتمدة (قرار كيرلس ٢٠ ديسمبر)**: الرقم كمية بس لو
  // (أ) في أول البند ومعاه كلمة وحدة، أو (ب) مكتوب بالحروف (اتنين/تلاتة/نص)، أو
  // (ج) معاه وحدة والبند فيه كلمات تانية. غير كده الرقم جزء من الاسم — «نان اوبتي برو 2»،
  // «حياة مياه 1.5 لتر»، «Baby Joy Size 3»، «6 قطع استربس».
  const spelled = !/^[\d٠-٩]/.test(String(raw));
  const others = (part.slice(0, m.index) + ' ' + part.slice(m.index + m[0].length))
    .replace(/[^\p{L}]+/gu, ' ').trim().split(/\s+/).filter(Boolean);
  const qtyOk = (atStart && hasUnit) || spelled || (hasUnit && others.length > 0);
  if (!qtyOk) return { q: part.trim(), qty: null };
  // الرقم اللي جزء من الاسم مش كمية: ملزوق بحروف («25مجم»)، أو بعده وحدة قياس/جرعة
  // («500 جم»، «10 مل»، «2 مجم/مل»)، أو رقم+وحدة في آخر البند (حجم العلبة مش عدد).
  // الرقم جزء من الاسم لو قبله شرطة أو كلمة مقاس: «لمار كريمة طهي - 1 لتر»، «مقاس 5 - 58 قطعة».
  // من غير الحاجز ده «1 لتر» بيتشال ككمية، والبند يطابق عبوة تانية — منتج غلط مش سؤال.
  const before = part.slice(0, m.index);
  // آخر كلمة قبل الرقم: «رقم التصميم 5»، «مقاس 5»، «كود 12» — الرقم خاصية مش كمية.
  const attrBefore = /(?:^|\s)(?:-|–|—|\||مقاس|رقم|حجم|وزن|تصميم|التصميم|كود|الكود|موديل|الموديل|لون|اللون|شكل|الشكل|نمره|النمره|size|سايز)\s*$/iu.test(before);
  if (attrBefore) return { q: part.trim(), qty: null };
  const after = part.slice(m.index + m[0].length);
  const tail = after.replace(/[\s\-–—.|]+/gu, '');
  const atEnd = !tail.length || /^(قطعة|قطع|قرص|اقراص|أقراص|كبسولة|كبسولات|كيس|اكياس|أكياس|فيال|امبول|امبولات|شريط|علبة|عبوة)$/u.test(tail);
  if (/^[%٪]/u.test(after) || /^[\p{L}\/]/u.test(after) || /^(مجم|مج|مل|جم|جرام|وحده|وحدة|iu)/iu.test(after.trim())
      || (hasUnit && atEnd)) return { q: part.trim(), qty: null };
  // وحدة قياس (جم/مل/مجم/كيلو) في وسط الاسم = خاصية («فيتاسيد سي 1 جم»)، وفي أوله = كمية («2 كيلو طماطم»).
  const MEASURE = /^(كيلو|كجم|جرام|جم|مل|مجم|مج)$/u;
  if (hasUnit && MEASURE.test(String(m[2]).trim()) && !atStart) return { q: part.trim(), qty: null };
  // «عبوة من 52 قطعة»: رقم في آخر البند قبله اسم عبوة = حجم الباكو مش كمية.
  const COUNT_UNIT = /^(قطعة|قطع|قرص|اقراص|أقراص|كبسولة|كبسولات|كيس|اكياس|أكياس|فيال|امبول|امبولات|شريط|علبة|عبوة)$/u;
  if (atEnd && (COUNT_UNIT.test(tail) || (hasUnit && COUNT_UNIT.test(String(m[2]).trim())))) {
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

// كود جيمناي (٢١ ديسمبر) — نسخة بحارس الترجيح. `has` = هل النص ده اسم منتج أو بادئته.
const isNumTok = (t) => /^\d+([.,]\d+)?$/.test(String(t || ''));
const isUnitTok = (t) => STOP.has(t);
const isContentful = (toks) => toks.some((t) => !isNumTok(t) && !isUnitTok(t));

function coverScore(toks, has) {
  if (!toks.length) return 0;
  let k = 0;
  for (let i = 1; i <= toks.length; i++) {
    if (has(toks.slice(0, i).join(' '))) k = i; else break;
  }
  return k / toks.length;
}

export function repairParts(parts, has) {
  if (!Array.isArray(parts) || parts.length < 2) return parts;
  const toksOf = (p) => normName((p && (p.q || p.text)) || '')
    .split(' ').filter((t) => t.length > 1 && !STOP.has(t));

  let out = parts.map((p) => ({ ...p, __t: Array.isArray(p.toks) ? p.toks.slice() : toksOf(p) }));
  const join = (a, b) => {
    a.q = (a.q + ' ' + b.q).trim();
    a.__t = [...a.__t, ...b.__t];
    if (!a.qty && b.qty) a.qty = b.qty;
    return a;
  };

  const p1 = [];
  for (let i = 0; i < out.length; i++) {
    const cur = out[i], next = out[i + 1];
    if (!cur.question && next && !next.question) {
      const merged = [...cur.__t, ...next.__t];
      const bad = !isContentful(cur.__t);
      const noLoss = coverScore(merged, has) >= Math.max(coverScore(cur.__t, has), coverScore(next.__t, has));
      if (bad || (isContentful(next.__t) && noLoss && coverScore(merged, has) > coverScore(next.__t, has))) {
        out[i + 1] = join(cur, next);
        continue;
      }
    }
    p1.push(cur);
  }

  const p2 = [];
  for (const cur of p1) {
    const prev = p2[p2.length - 1];
    if (!cur.question && !isContentful(cur.__t) && prev && !prev.question) {
      p2[p2.length - 1] = join(prev, cur);
      continue;
    }
    p2.push(cur);
  }

  if (p2.length > 1) {
    const bad = p2.findIndex((p) => !p.question && !isContentful(p.__t));
    if (bad >= 0) {
      if (p2[bad + 1]) { p2[bad + 1] = join(p2[bad], p2[bad + 1]); p2.splice(bad, 1); }
      else if (p2[bad - 1]) { p2[bad - 1] = join(p2[bad - 1], p2[bad]); p2.splice(bad, 1); }
    }
  }

  return p2.map(({ __t, ...rest }) => rest);
}

// هل النص ده اسم منتج موجود أو بادئة اسم؟ (لحارس الترجيح في repairParts)
// كلمة وصف محايدة («كبير»، «طبيعي»، «جم») مش اسم صنف — البند الفردي بيسأل عنها، والمتعدد بيسأل كمان.
export const isNeutralWord = (t) => GENERIC.has(normName(t));
export const hasName = (x) => { const n = normName(x); return !!n && (NAMES.has(n) || prefixSet().has(n)); };

// كود جيمناي (٢١ ديسمبر): قرار الواو من الكتالوج — المنفصلة والملزوقة.
function spanIsName(toks, i, has) {
  for (const L of [1, 2]) {
    for (const R of [1, 2, 3]) {
      const a = toks.slice(Math.max(0, i - L), i);
      const b = toks.slice(i + 1, i + 1 + R);
      if (!a.length || !b.length) continue;
      if (has([...a, 'و', ...b].join(' '))) return true;
      if (has([...a, 'و' + b[0], ...b.slice(1)].join(' '))) return true;
    }
  }
  return false;
}

export function wawCuts(toks, has) {
  const cuts = [];
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i];
    if (t === 'و' && i > 0 && i < toks.length - 1) {
      if (!spanIsName(toks, i, has)) cuts.push(i);
      continue;
    }
    if (t.length > 2 && t[0] === 'و') {
      if (has(t)) continue;
      const bare = t.slice(1);
      if (bare.length > 1 && has(bare)) cuts.push(i);
    }
  }
  return cuts;
}

export function segmentSentence(sentence, isProduct, isTok) {
  // «ولو سمحت» في وسط الجملة بتفصل بندين: شيلها بمسافة كان بيلزق اسمين («…حديدي فستان…»)
  // فيبقى بند واحد مالوش مطابق. بتتحول لفاصل عطف بدل ما تتشال.
  // **الفواصل و«مع» مش بتفصل (جيمناي ٢٤ ديسمبر):** «عايز لبن، بيض، جبنة رومي» كانت ترجع **بند
  // واحد**، و«شاي ليبتون مع سكر» بند واحد — فالبحث يدوّر على اسم مركّب مالوش وجود. الفاصلة و«مع»
  // و«ثم» و«بعد كده» بتتحوّل لعطف قبل أي تقطيع تاني، زي «وكمان» بالحرف.
  let s = String(sentence || '').trim().replace(REQUEST_VERBS, '')
    .replace(/(?:و\s*)?لو\s+سمحت/gu, ' وكمان ')
    .replace(/من\s+فضلك/gu, ' وكمان ')
    // **«٤ حاجات: سكر» (٢٤ ديسمبر).** عدّ الأصناف قبل النقطتين كان بيلزق في أول بند، فالبند
    // يبقى «٤ حاجات: سكر» ومايطابقش حاجة، والسكر يتسأل عنه وهو أول حاجة في الجملة.
    .replace(/(^|\s)(?:\d+|[٠-٩]+)\s*حاجات?\s*[:：]\s*/gu, ' ')
    // **«كيلو ونص» كمية واحدة + العدد قبل الوحدة جزء من نفس الكمية (حتى لو ملزوق بواو عطف «واتنين كيلو ونص»).**
    .replace(/(^|\s)(و?)((?:\d+(?:\.\d+)?)|(?:[٠-٩]+)|اتنين|اثنين|تنين|تلاته|ثلاثه|تلات|تلاتة|اربعه|أربعه|اربعة|خمسه|خمسة|سته|ستة|سبعه|سبعة|تمانيه|تمانية|تسعه|تسعة|عشره|عشرة)\s*(?:كيلو|كيلوجرام|كيلوغرام|كجم|كج)\s*(?:و\s*)?(?:نص|نصف|ربع|تلت)(?=\s|$)/gu,
      (m, pre, waw, num) => {
        const W = { اتنين: 2, اثنين: 2, تنين: 2, تلاته: 3, ثلاثه: 3, تلات: 3, تلاتة: 3, اربعه: 4, أربعه: 4, اربعة: 4,
          خمسه: 5, خمسة: 5, سته: 6, ستة: 6, سبعه: 7, سبعة: 7, تمانيه: 8, تمانية: 8, تسعه: 9, تسعة: 9, عشره: 10, عشرة: 10 };
        const base = W[num] != null ? W[num] : Number(String(num).replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(',', '.'));
        if (!Number.isFinite(base)) return m;
        const frac = /ربع/.test(m) ? 0.25 : /تلت/.test(m) ? 0.33 : 0.5;
        return pre + (waw ? 'وكمان ' : '') + String(Math.round((base + frac) * 100) / 100) + ' كيلو';
      })
    .replace(/(^|\s)1\s*(?:كيلو|كجم|كج)\s*(?:و\s*)?(?:نص|نصف)/gu, '$11.5 كيلو')
    .replace(/(?:^|\s)و?(?:نص|نصف)\s*(?:كيلو|كجم|كج)/gu, ' وكمان 0.5 كيلو')
    .replace(/(?:^|\s)و?كيلو\s*(?:و\s*)?(?:نص|نصف)/gu, ' وكمان 1.5 كيلو')
    .replace(/(^|\s)(و?)ربع\s*(?:كيلو|كجم|كج)/gu, (_, pre, waw) => pre + (waw ? 'وكمان ' : '') + '0.25 كيلو')
    .replace(/[،,؛;\n]+/gu, ' وكمان ')
    .replace(/(?:^|\s)(?:و?(?:معاه|معاهم|معاها|معايا)|مع|ثم|بعد\s+كده|وبعدين|و?(?:كمان|برضه|برضو)|و(?:هات|هاتلي|هاتلى|جبلي|جيبلي|اديني|عايز|عاوز|ضيف|زود))(?=\s)/gu, ' وكمان ');
  if (!s) return [];
  // العربي بيلزق الواو في الكلمة («وشيبسي»)، فالفصل لازم يكون على الكلمة اللي بتبدأ بـ«و»
  // مش على مسافة بعد واو منفصلة.
  const toks = s.split(/\s+/).filter(Boolean);
  // **لمّ الكلمة اللي اتقسمت بحرف زيادة:** «برا ئحة» → «برائحة» · «اوتر يفين» → «اوترفين».
  // شرطين: النصّين مش كلمات كتالوج، والملمومة كلمة كتالوج موجودة. قاعدة بتضيف بس — مابترميش توكن.
  // مقيس على ٠:١٠٠: ٧ من ٥٢ بند تطبيع، ٧/٧ الصنف الأول صح.
  for (let i = 0; i + 1 < toks.length; i++) {
    const a = normName(toks[i]), b = normName(toks[i + 1]);
    if (a && b && !CATALOG.has(a) && !CATALOG.has(b) && CATALOG.has(a + b)) { toks.splice(i, 2, toks[i] + toks[i + 1]); i--; }
  }
  // قطع الواو من الكتالوج (كود جيمناي): بتتحسب مرة واحدة قبل اللوب.
  const PREFIX0 = prefixSet();
  const BIGRAMS0 = wawBigrams();
  const HEADS0 = wawHeads();
  const WAW_CUTS = new Set(wawCuts(toks, (x) => hasName(x)));
  const raw = [];
  for (let ti = 0; ti < toks.length; ti++) {
    const t = toks[ti];
    // عطف صريح: «وكمان» و«ومع» و«وبرضه» بتفصل، والكلمة نفسها مش بند
    // «و3 علبة اوكتانيت» = بداية بند جديد بكمية، مش تكملة اسم البند اللي قبله.
    if (/^و[0-9٠-٩]+$/u.test(t) && raw.length) { raw.push(t.slice(1)); continue; }
    const CONJ = new Set(['وكمان','ومع','ومعاه','ومعاهم','ومعاها','ومعايا','وبرضه','وبرضو','وكذلك','وكل','وبعدين','وكذا','وهات','وهاتلي','وجبلي','واديني','وضيف','وزود']);
    if (CONJ.has(t) && raw.length) { raw.push(''); continue; }
    if (WAW_CUTS.has(ti)) {
      if (t === 'و') { raw.push(''); continue; }
      raw.push(t.slice(1));
      continue;
    }
    const rest = t.slice(1);
    const nt = normName(t);
    const nrest = normName(rest);
    const knownRest = (isProduct && isProduct(rest)) || (isTok && isTok(rest));
    // اسم براند بيبدأ بـ«و» («وايت مناديل»، «ويفر») مش عطف — الكلمة نفسها بتفضل زي ما هي.
    const BRAND_W = /^(وايت|ويفر|ويفي|وندز|وندر|ونجا|وول|واشنطن|وجبة|وسط|ورق|وزن|وجه|وقت|واحة|وادي|والد|وحدة|وحدات)/u;
    // كلمة موجودة في الكتالوج بنفس شكلها («وريدي»، «وحدة»): في الكتالوج ٢٠٩ كلمة مركّبة فيها واو عطف داخلية
    // («وزيت»، «وملح»، «وعسل»، «وشوكولاته»…)، بينما ٦ كلمات بس بتبدأ اسم منتج بـ«و» وليها مجرّد في الكتالوج.
    // فـ wholeKnown تمنع القطع بس لو (أ) المجرّد مش كلمة كتالوج/كمية («وريدي»→«ريدي» مش موجود)، أو
    // (ب) الكلمة نفسها بداية اسم منتج حقيقي بـ«و» (`HEADS0`)، أو (ج) الثنائي «آخر_كلمة وX» جزء حقيقي من اسم منتج (`BIGRAMS0`).
    const wholeKnown = (isTok && isTok(t)) || (isProduct && isProduct(t)) || CATALOG.has(nt);
    const restIsQtyOrUnit = STOP.has(nrest) || Object.prototype.hasOwnProperty.call(WORD_NUM, rest) || Object.prototype.hasOwnProperty.call(WORD_NUM, nrest);
    const restKnown = CATALOG.has(nrest) || restIsQtyOrUnit;
    const restIsCat = restKnown && !CATALOG.has(nt);
    const cur = raw.length ? String(raw[raw.length - 1]) : '';
    const curToks = normName(cur).split(' ').filter(Boolean);
    const curWords = cur.split(/\s+/u).filter(Boolean).length;
    const lastCur = curToks[curToks.length - 1] || '';
    const curDone = /(\d+\s*(?:جم|مل|مجم|مج|كجم|كيلو|لتر|قرص|كبسول|قطعه|قطعة|شريط|كيس|اكياس|فيال|امبول|عبوه|علبه)|[-|])/u.test(cur);
    const spanIsName = NAMES.has(normName(cur + ' ' + t)) || NAMES.has(normName(cur + ' ' + rest)) || PREFIX0.has(normName(cur + ' ' + t));
    // «شيبسي خل وملح» أو «دبوس دجاج متبل بالبيض والبقسماط»: الواو داخل اسم واحد موجود في الكتالوج (مش أول كلمة لوحدها «خل وملح»).
    const internalWaw = !curDone && curWords >= 2 && lastCur && BIGRAMS0.has(lastCur + ' ' + nt);
    const startsProductWithWaw = HEADS0.has(nt) && !restIsQtyOrUnit;
    const doubleWaw = /^وو/u.test(t) && (!CATALOG.has(nrest) || CATALOG.has(nt));
    const blockedByWhole = wholeKnown && (!restKnown || startsProductWithWaw || internalWaw);
    const shouldSplit = !doubleWaw && !spanIsName && !internalWaw && /^و/u.test(t) && t.length > 2
      && (!BRAND_W.test(t) || (restIsCat && !startsProductWithWaw)) && raw.length
      && !WAW_STOP.has(t) && !WAW_STOP.has(nt)
      && (!blockedByWhole || (curDone && restKnown))
      && (CONJ.has(t) || curDone || !/^وال/u.test(t) || curWords <= 2)
      && (restIsCat || restKnown || knownRest || !isProduct);
    if (shouldSplit) { raw.push(rest); continue; }
    if (raw.length) raw[raw.length - 1] += ' ' + t; else raw.push(t);
  }
  // لمّ الأجزاء اللي بتكوّن مع بعضها اسم منتج معروف (الثنائي المقدّس)
  // **قرار كيرلس ٢١ ديسمبر: صفر بند يختفي.** اللمّ ده كان بيلزق بندين كاملين في بند واحد
  // (كل واحد فيه حجم/عدد أو شرطة) فيختفي واحد منهم. اللمّ بقى مسموح بس والجزء الحالي
  // **لسه مش مكتمل**: ≤٣ كلمات ومن غير حجم/عدد/شرطة. «بنادول اكسترا» يتلمّ،
  // «بوت صحاروي مسطح» + «بيتزا سوبر سوبريم» لأ.
  const DONE_RE = /(\d+\s*(?:جم|مل|مجم|مج|كجم|كيلو|لتر|قرص|كبسول|قطعه|قطعة|شريط|كيس|اكياس|فيال|امبول|عبوه|علبه)|[-|])/u;
  const merged = [];
  for (let i = 0; i < raw.length; i++) {
    let cur = raw[i];
    while (i + 1 < raw.length && isProduct && isProduct(cur + ' ' + raw[i + 1])
      && !DONE_RE.test(cur) && cur.split(/\s+/u).filter(Boolean).length <= 3) { cur = cur + ' ' + raw[i + 1]; i++; }
    merged.push(cur);
  }
  // **صفر بند يختفي (٢١ ديسمبر):** جزء واحد فيه بندين ملزوقين. علامة الحدود اللي بنثق فيها:
  // كلمة في الكتالوج بتبدأ اسم جديد، والكلمة اللي قبلها **مكمّلة** (حجم/عدد/شرطة/وحدة).
  // «… - 500 جم مناديل غسول…» → «…- 500 جم» + «مناديل غسول…». اللمّ اللي فات مش بيمنع ده.
  // **قرار جيمناي ٢١ ديسمبر: التقسيم يدفع تمنه.** نفصل بس لو عدد الأجزاء اللي بتحلّ في
  // الكتالوج بعد التقسيم > اللي قبل التقسيم + ١. «سويسلاك بريميوم ايه آر لبن اطفال» كله ١
  // ومقسّم ١ → مايفصلش (ده اللي كان بيكسر ١٩ بند).
  // VOCAB = كل توكنز أسماء المنتجات · PREFIX = كل بادئاتها (تتبني مرة عند بدء العزل).
  // **البادئات المتكيشة (جيمناي ٢٤ ديسمبر):** كان بيبني `Set` لكل بادئات الكتالوج جوه كل نداء —
  // والنسخة المتكيشة `prefixSet()` موجودة فوق أصلًا. نفس المحتوى، بدون rebuild في كل جملة.
  const PREFIX = prefixSet();
  // resolve(span) = k/طول الجزء، وk = أطول بادئة منتج من بدايته. مفيش بادئة → ٠.٣ × نسبة
  // التوكنز اللي في الـVOCAB. الجزء اللي كله كلام كتالوج بيسكور، واللي نصه كلام عادي لأ.
  const resolveSpan = (q) => {
    const tk = normName(q).split(' ').filter(Boolean);
    if (!tk.length) return 0;
    let k = 0;
    for (let n = Math.min(4, tk.length); n >= 1; n--) {
      const head = tk.slice(0, n).join(' ');
      if (NAMES.has(head) || PREFIX.has(head)) { k = n; break; }
    }
    if (!k) { const inv = tk.filter((t) => CATALOG.has(t)).length; return 0.3 * (inv / tk.length); }
    return k / tk.length;
  };
  const scoreOf = (arr) => arr.reduce((a, q) => a + resolveSpan(q), 0);
  const splitMerged = [];
  const ambParts = [];
  for (const part of merged) {
    const tk = String(part || '').split(/\s+/u).filter(Boolean);
    let start = 0;
    const cand = [];
    for (let i = 1; i < tk.length - 1; i++) {
      if (!CATALOG.has(normName(tk[i]))) continue;
      // **مقيس بالـoffsets:** «الوحة بيض أبيض - 18 قطعة» كانت بتتقصّ لسطرين، والعدد بيتحوّل
      // بند لوحده. الكلمة اللي بتبدأ البند الجديد لازم تكون كلمة منتج مش عدد ولا وحدة.
      if (/^(\d+|[٠-٩]+|جم|مل|مجم|مج|كجم|كيلو|لتر|قرص|اقراص|كبسول|كبسوله|كبسولات|قطعه|قطعة|قطع|كيس|اكياس|شريط|شرايط|فيال|امبول|عبوه|علبه|جرعه)$/u.test(tk[i])) continue;
      const prev = tk[i - 1];
      // الجزء اللي قبله لازم يكون **خلص**: رقم/شرطة، أو وحدة بالظبط، أو كلمة بتنتهي برقم.
      // المطابقة الواسعة كانت بتقصّ أسماء سليمة («… مسطح بيتزا…») فالسلة تفضى والأسئلة تزيد.
      // نقطة قطع مرشحة = الجزء اليسار **بادئة منتج** (زي ما جيمناي وصف)، والكلمة اللي
      // بتبدأ اليمين كلمة كتالوج مش عدد/وحدة. القرار النهائي للسكور، مش لعلامة الشرطة.
      const headOk = (() => { const h = normName(tk.slice(start, i).join(' ')); return h && (PREFIX.has(h) || NAMES.has(h)) && tk.slice(start, i).length >= 2; })();
      if (!headOk) continue;
      const head = tk.slice(start, i).join(' ');
      if (head.split(/\s+/u).filter(Boolean).length >= 2) { cand.push(head); start = i; }
    }
    cand.push(tk.slice(start).join(' '));
    // سقف الأجزاء = عدد الكميات + ١، والجزء ≥٢ توكن (إلا لو كلمة واحدة منتج كامل).
    const qtyCount = (String(part).match(/\d+/gu) || []).length;
    const okLen = cand.every((q) => q.split(/\s+/u).filter(Boolean).length >= 2 || NAMES.has(normName(q)));
    const accepted = cand.length >= 2 && cand.length <= qtyCount + 1 && okLen
      && scoreOf(cand) >= scoreOf([part]) + 1;
    const parts = accepted ? cand : [part];
    for (const q of parts) splitMerged.push(q);
    // **صفر إخفاء + صفر تقطيع زيادة:** لو الجزء شكله بندين والتقسيم مش مستحق، بنسيبه
    // سطر واحد وبنعلّمه عشان الرد يسأل عليه — بدل ما البند التاني يختفي بصمت.
    if (!accepted && cand.length >= 2) ambParts.push(part);
  }
  const mapped = splitMerged
    .map((part) => {
      const c = clean(trimClause(undialect(part)));
      // أداة السؤال بتتحسب سؤال لو هي في أول البند أو البند قصير (≤٣ كلمات). «سويسلاك بريميوم
      // **ايه** آر لبن اطفال» كان بيتحسب سؤال لأن «ايه» جزء من اسم المنتج (A.R)، فالبند كله يتشال
      // من غير أثر — العميل طلب ٥ حاجات والنظام رد على ٤.
      const qm = QUESTION_RE.exec(c.q);
      // كلمة السؤال لو هي نفسها كلمة في الكتالوج («ايه» جوه «سويسلاك بريميوم ايه آر») → كلمة منتج.
      const qIsProductWord = qm && CATALOG.has(normName(qm[0]));
      if (qm && !qIsProductWord && (qm.index === 0 || normName(c.q).split(' ').length <= 3)) return { q: c.q, qty: null, question: true };
      const sq = stripQty(c.q);
      return { q: sq.q, qty: c.qty || sq.qty };
    })
    // صفر إسقاط: البند القصير جدًا مايتشالش — بيرجع معلَّم عشان الرد يسأل عليه.
    // الإسقاط الصامت كان بيخلّي العميل يطلب ٥ حاجات والنظام يرد على ٤ ويسكت.
    // الجزء الفاضي (بعد أداة عطف لوحدها) مش بند — يتشال. البند القصير لأ: بيرجع سؤال.
    .filter((x) => String((x && x.q) || '').trim().length > 0)
    .map((x) => ((x.q && x.q.length > 1) ? x : { q: String(x.q || '').trim(), qty: null, dropped: 'too_short' }));
  for (const a of ambParts) mapped.push({ q: String(a || '').trim(), qty: null, dropped: 'ambiguous_split' });
  return mapped;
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
  'عيش': ['عيش','خبز','توست'], 'خبز': ['خبز','عيش'],
  'فلافل': ['فلافل','طعميه','طعمية'], 'طعميه': ['طعميه','فلافل'],
  'فرشاه': ['فرشاه','فرشه','فرشاة'], 'فرشه': ['فرشه','فرشاه','فرشاة'],
};
const UNITWORDS = new Set(['علبه','علب','كيس','اكياس','شريط','شرايط','زجاجه','زجاجتين','برطمان',
  'كرتونه','قرص','اقراص','كيلو','كجم','جرام','جم','لتر','ليتر','قطعه','قطع','نص','ربع','نصف']);

// **خطوة ١ (جيمناي ٢١ ديسمبر):** وحدات الجرعة كانت ناقصة من `UNITWORDS`، فبتتحسب
// «كلمة مطلوبة» في `toks` و«كلمة زيادة» في `extra` في نفس الوقت. `STOP` = وحدات + وحدات جرعة.
// `doseSig` يفضل شرط صلب زي ما هو — إحنا بس مش بنطالب بالكلمة مرتين.
const DOSE_UNITS = new Set(['مجم','مج','مكجم','ميكروجرام','mg','جم','جرام','g','مل','مليلتر','ml',
  'وحده','وحدات','iu','قرص','اقراص','كبسوله','كبسولات','فيال','امبول','امبولات','قطعه','قطع',
  'فلتر','باكو','سرنجه','شريط']);
// **خطوة ٢ (جيمناي ٢١ ديسمبر):** المثنّى/الجمع + أدوات التعريف + أرقام منطوقة.
// الدليل من الشريحة: «علبتين ميرفوزا» كان «علبتين» كلمة مطلوبة → رفض. و«لل برجر» ضد «للبرجر».
const UNIT_PLURAL = new Set(['علبتين','كيسين','شريطين','قرصين','كبسولتين','كرتونتين','برطمانين',
  'باكوين','امبولتين','فيالين','سرنجتين','فتلتين','شيتين','انبوبه','انبوبتين','شوال','شوالين',
  'ساشيه','ساشيهين','لبوسه','لبوس','تحاميل','لصقات','لاصق','كوليه','كوليهين','زجاجتين','زجاجه']);
const QUANTITY_FILLER = new Set(['واحد','اتنين','تنين','تلاته','تلاتة','ثلاثه','اربعه','خمسه','سته',
  'سبعه','تمانيه','تسعه','عشره','ميتين','الف','كام','حوالي','تقريبا',
  'تلاتميه','ربعميه','خمسميه','خمسمية','ستميه','سبعميه','تمنميه','تسعميه','نص','ربع']);
const ARTICLES = new Set(['ال','لل','بال','كال','فال','وال','ولل','وبال']);
export const STOP = new Set([...UNITWORDS, ...DOSE_UNITS, ...UNIT_PLURAL, ...QUANTITY_FILLER, ...ARTICLES]);

export function normName(x) {
  // تطبيع حتمي واحد للفهرس والسؤال مع بعض: مش fuzzy، ده بيخلي «جهينه» و«جهينة» نفس التوكن.
  return String(x || '').toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/gu, '')
    .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ئ/g, 'ي').replace(/ؤ/g, 'و').replace(/ة/g, 'ه')
    // **أرقام عربية-هندية → لاتينية** («١٧٥مل» كانت توكن مالوش مثيل في «175 مل»).
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    // **لزق الرقم بالوحدة بيتفك**: «175مل» = «175 مل». العميل بيكتب الاتنين ملزوقين.
    .replace(/(\p{N})(\p{L})/gu, '$1 $2').replace(/(\p{L})(\p{N})/gu, '$1 $2')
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
const DOSE_WORDS = /((?:\d+(?:\.\d+)?)|(?:\.\d+))\s*(مجم|مج|مكجم|ميكروجرام|mg|جم|جرام|g|مل|مليلتر|ml|وحدة\s*دولية|iu|قرص|اقراص|أقراص|كبسولة|كبسولات|فيال|امبول|امبولات|أمبول|قطعة|قطع|فلتر|باكو|سرنجة|سرنجه|شريط)/giu;
function arDigits(x) { return String(x).replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))); }
const COUNT_UNIT = new Set(['قرص','اقراص','كبسوله','كبسولات','فيال','امبول','امبولات','قطعه','قطع',
  'فلتر','باكو','سرنجه','شريط','علبه','علب','كيس','اكياس','ساشيه','شيت','لاصق','لصقات','لبوس','تحاميل','حقنه']);
const STRENGTH_UNIT = new Set(['مجم','مج','مكجم','ميكروجرام','mg','جم','جرام','g','مل','مليلتر','ml',
  'لتر','كجم','كيلو','iu','وحده','وحدات','%','٪']);

export function doseSig(text) {
  const MASS = { 'مجم':1,'مج':1,'mg':1,'مكجم':0.001,'ميكروجرام':0.001,'جم':1000,'جرام':1000,'g':1000 };
  const VOL  = { 'مل':1,'مليلتر':1,'ml':1 };
  const out = new Set();
  const t = arDigits(String(text || ''));

  const RANGE = /(\d+(?:\.\d+)?)\s*[-–]\s*(\d+(?:\.\d+)?)\s*(مجم|مج|mg|مكجم|ميكروجرام|جم|جرام|g|مل|مليلتر|ml)/giu;
  let m;
  while ((m = RANGE.exec(t))) {
    const lo = Number(m[1]), hi = Number(m[2]), u = m[3].toLowerCase();
    const k = MASS[u] !== undefined ? 'mg' : VOL[u] !== undefined ? 'ml' : 'count';
    const f = MASS[u] !== undefined ? MASS[u] : VOL[u] !== undefined ? VOL[u] : 1;
    out.add('range:' + k + ':' + (lo * f) + '-' + (hi * f));
  }

  DOSE_WORDS.lastIndex = 0;
  while ((m = DOSE_WORDS.exec(t))) {
    const num = Number(String(m[1]).startsWith('.') ? '0' + m[1] : m[1]);
    const unit = m[2].replace(/\s+/g, ' ').toLowerCase();
    let cls = 'count', f = 1;
    if (MASS[unit] !== undefined) { cls = 'mg'; f = MASS[unit]; }
    else if (VOL[unit] !== undefined) { cls = 'ml'; f = VOL[unit]; }
    out.add(cls + ':' + +(num * f).toFixed(6));
  }

  const toks = normName(t).split(' ').filter(Boolean);
  for (let i = 0; i < toks.length; i++) {
    if (!COUNT_UNIT.has(toks[i])) continue;
    for (let j = i + 1; j <= Math.min(i + 3, toks.length - 1); j++) {
      if (COUNT_UNIT.has(toks[j])) break;
      if (/^\d+([.,]\d+)?$/.test(toks[j])) {
        if (!STRENGTH_UNIT.has(toks[j + 1] || '')) out.add('count:' + Number(toks[j].replace(',', '.')));
        break;
      }
    }
  }
  return out;
}

// هل توقيع المنتج بيغطي توقيع البند؟ (نفس الوحدة، والمدى بيقبل أي رقم جواه)
function doseCovered(want, got) {
  const missing = [];
  for (const w of want) {
    if (got.has(w)) continue;
    const parts = w.split(':');
    if (parts[0] === 'range') {
      const cls = parts[1]; const [lo, hi] = parts[2].split('-').map(Number);
      const hit = [...got].some((g) => {
        const p = g.split(':');
        if (p[0] === 'range') {
          const [glo, ghi] = p[2].split('-').map(Number);
          return p[1] === cls && glo <= hi && ghi >= lo;
        }
        return p[0] === cls && Number(p[1]) >= lo && Number(p[1]) <= hi;
      });
      if (!hit) missing.push(w);
      continue;
    }
    const n = Number(parts[1]);
    const hit = [...got].some((g) => {
      const p = g.split(':');
      if (p[0] !== parts[0]) return false;
      if (p[0] === 'range') { const [glo, ghi] = p[2].split('-').map(Number); return n >= glo && n <= ghi; }
      return Number(p[1]) === n;
    });
    if (!hit) missing.push(w);
  }
  return missing;
}

// كل كلمة مهمة في البند لازم تكون في اسم المنتج أو في مرادفاتها من القاموس.
// غلطة إملائية بحرف واحد: «بانادول» = «بنادول»، «فلكس» = «فليكس».
function lev1(a, b) {
  if (a === b) return true;
  const la = a.length, lb = b.length;
  if (Math.abs(la - lb) > 1) return false;
  // **خطوة ٣ (جيمناي ٢١ ديسمبر):** التبديل بين حرفين متجاورين (Damerau).
  // «ريايض»→«رياضي» · «بتيزا»→«بيتزا» · «جريبكوسن»→«جريبكسون» · «ابرياتا»→«اربياتا».
  // lev1 القديم كان بيعدّها غلطتين فكان بيرفض منتج صح.
  if (la === lb) {
    let diff = [];
    for (let i = 0; i < la; i++) if (a[i] !== b[i]) { diff.push(i); if (diff.length > 2) return false; }
    if (diff.length <= 1) return true;
    if (diff.length === 2) {
      const [i, j] = diff;
      return j === i + 1 && a[i] === b[j] && a[j] === b[i];
    }
    return false;
  }
  let i = 0, j = 0, d = 0;
  while (i < la && j < lb) {
    if (a[i] === b[j]) { i++; j++; continue; }
    if (++d > 1) return false;
    if (la > lb) i++; else j++;
  }
  return true;
}

// **الوصف المحايد على مستوى الموديول (٢٤ ديسمبر).** كان معرّفًا جوّه `matchItem`، فأي كود برّه
// (زي حكم «الكلمة الواحدة زي المسار الفردي» في index.js) ماكانش شايفه — والحارس بيقع في صمت.
const NEUTRAL_RAW = ['كريم','شراب','اقراص','معلق','بخاخ','جل','لوشن','سبراي','امبول','فيال','قطره',
  'بودره','مرهم','كبسولات','كبسوله','اكياس','كيس','قطع','قطعه','عبوه','علبه','جم','مل','مجم','كجم','كيلو','جرام','لتر',
  'وريد','وريدي','معباه','معبا','للحقن','مركز','مركزه','فاخر','فاخره','مريح','طبيعي','طبيعيه','بلدي','بلديه','مستورد','مستورده','محلي','محليه',
  'ساده','كامل','كامله','الدسم','دسم','خفيف','لايت','جديد','جديده','كبير','صغير','وسط','مزدوج','مزدوجه',
  'سهل','الارتداء','منعم','اقمشه','مطاط','ايفا','قطن','قطني','ساده',
  // من تصنيف الـ٤٤ سطر: وصف وشكل، مش هوية
  'مضاد','للبكتريا','ذايبه','بالفم','محمص','مطحونه','جامبو','2b','بالمفصل','مره','في'];
// لاحقة التاجر بعد آخر «-» في اسم المنتج: لون أو ماركة أو كلمة شكل — مش مميّز العميل بيقصده.
// «تيشيرت رجالي - LC Waikiki» و«جاكيت نسائي صوف بسحاب - أحمر»: اللي بعد الشرطة وصف مش هوية.
// القايمة مستخرجة من الكاتالوج نفسه (توكن بعد آخر شرطة ظهر في ≥٨ أسماء) + قايمة ألوان.
const SUFFIX_NEUTRAL = new Set(["100مجم", "10مجم", "120مل", "500مجم", "5مجم", "5مل", "caesar", "decathlon", "defacto", "diadora", "waikiki", "ابيض", "اتش", "اجيال", "احمر", "اخضر", "ازرق", "اسود", "اشقر", "اصفر", "اظرف", "اقراص", "اكس", "الوان", "امبولات", "اندورا", "اوف وايت", "ايجل", "ايه", "بالفم", "برتقالي", "بكره", "بلس", "بلسم", "بني", "بيج", "تركواز", "ترينديول", "تصميم", "جرام", "حفاضه", "خمري", "داكن", "درجه", "ذائب", "ذهبي", "رمادي", "زيتوني", "سبراي", "سكري", "سيمون", "شامبو", "شراب", "شفرات", "عود", "غامق", "غسول", "فاتح", "فضي", "فواتح", "فوشيا", "فوطه", "كافيه", "كاكي", "كبير", "كحلي", "كير", "لبني", "للفم", "لوشن", "متعدد", "متنوعه", "متوسط", "محلول", "مرهم", "مستورد", "مضغ", "معلق", "مغلف", "مهبلي", "موديل", "موف", "ناي", "نبيتي", "نسيج", "نقط", "نيلي", "وات", "وايت", "وايكيكي", "وحده", "وردي"]);
const GENERIC = new Set(NEUTRAL_RAW.map((t) => normName(t)));

export function matchItem(q, productName, opts = {}) {
  const name = normName(productName);
  const nameAll = (opts.nameEn && /[A-Za-z]/.test(String(q || '')))
    ? (name + ' ' + normName(opts.nameEn)).trim() : name;
  const toks = normName(q).split(' ').filter((t) => t.length > 1 && !STOP.has(t));
  // كود جيمناي (٢١ ديسمبر): كل الأسباب بتتجمع. في الإنتاج السلوك زي ما هو (أول سبب).
  const fails = [];
  const fail = (rule, words) => fails.push({ rule, words: words || [] });
  const done = (extra) => opts.collectFails
    ? { match: fails.length === 0, fails, reason: (fails[0] || {}).rule || 'ok', ...extra }
    : (fails.length
        ? { match: false, missing: fails[0].words, reason: fails[0].rule, ...extra }
        : { match: true, missing: [], reason: 'ok', ...extra });

  if (!toks.length) { fail('empty'); return done(); }

  // **خطوة ٢:** «ال»/«لل» الملزوقة مش فرق هوية: «لل برجر» = «للبرجر».
  const DEART = (t) => String(t).replace(/^(?:وبال|وال|وكال|وفال|ولل|بال|كال|فال|لل|ال)(?=[\u0600-\u06FF]{2})/u, '');
  const deart = (t) => { const d = DEART(t); return d === t ? [t] : [t, d]; };
  const nameToksSet = new Set(nameAll.split(' ').flatMap(deart));
  const overlap = toks.filter((t) => (SYN[t] || [t]).flatMap(deart).some((a) => nameToksSet.has(a)));
  if (!overlap.length) { fail('no_token_overlap', toks.slice(0, 4)); return done(); }

  const raw = String(productName || '').trim();
  const suspect = /[\/\-+.|\\،]\s*$/.test(raw) || normName(raw).split(' ').filter(Boolean).length < 2;

  const nameToks = name.split(' ').flatMap(deart);
  const missing = toks.filter((t) => {
    const alts = (SYN[t] || [t]).flatMap(deart);
    if (alts.some((a) => nameAll.includes(a) || nameToksSet.has(a))) return false;
    if (t.length >= 4 && !opts.noTypo) return !nameToks.some((n) => n.length >= 4 && lev1(t, n));
    return true;
  });
  if (toks.length === 1 && !missing.length && !name.startsWith(toks[0])) {
    const alts = SYN[toks[0]] || [toks[0]];
    if (!alts.some((a) => name.startsWith(a))) fail('generic_word', [toks[0]]);
  }
  if (/(^|\s)بدون\s+\S+/u.test(name) && !/(^|\s)بدون/u.test(normName(q))) fail('negative_property', ['بدون']);

  if (!opts.noDose) {
    const dm = doseCovered(doseSig(q), doseSig(productName));
    if (dm.length) {
      const isPack = (w) => w.startsWith('count:') || w.startsWith('range:count:');
      const hard = dm.filter((w) => !isPack(w));
      const soft = dm.filter(isPack);
      if (hard.length) fail('dose_mismatch', hard);
      else fail('pack_mismatch', soft);
    }
  }
  if (missing.length) fail('missing_words', missing);

  const reqNums = (normName(q).match(/\d+([.,]\d+)?/gu) || []);
  const gotCount = new Map();
  for (const n of (normName(productName).match(/\d+([.,]\d+)?/gu) || [])) gotCount.set(n, (gotCount.get(n) || 0) + 1);
  const need = new Map();
  for (const n of reqNums) need.set(n, (need.get(n) || 0) + 1);
  const numMissing = [];
  for (const [n, k] of need) if ((gotCount.get(n) || 0) < k) numMissing.push(n);
  if (numMissing.length) fail('number_mismatch', numMissing);

  // كلمات هوية: ماركة فرعية أو نكهة أو مادة فعالة. لو موجودة في المنتج ومش في البند → رفض وسؤال،
  // لأن «بنادول ٥٠٠» مش «بنادول اكسترا ٥٠٠» (اكسترا فيه كافيين). تتنقل من NEUTRAL فوق لو اتقرر غير كده.
  const IDENTITY = new Set(['اكسترا','كافيين','سودوافيدرين','فورت','جونيور','ادفانس','بلص','بلس','نايت','كولد',
    'خوخ','فراوله','مانجا','ليمون','برتقال','شوكولاته','فانيلا','كراميل','عسل','تفاح','بسمتي','هندي'].map((t) => normName(t)));
  // توكن المنتج اللي = توكن البند + «و»/«ال» مش كلمة زيادة: «خلطة شاورما اللحم **والدجاج**».
  // ونفس الحكاية للجرعة الملزوقة («20قرص»، «120مل») — دي وحدة وشكل، مش هوية.
  const stripAffix = (t) => String(t).replace(/^وال/u, '').replace(/^بال/u, '').replace(/^ال/u, '').replace(/^و/u, '').replace(/^ب/u, '');
  const GLUED = /^\d+([.,]\d+)?(قرص|اقراص|كبسوله|كبسولات|مل|مجم|مج|جم|كجم|لتر|فيال|امبول|امبولات|شريط|كيس|قطعه|قطعة)$/u;
  // اللاحقة بعد آخر «-»: كلمة لون/ماركة/شكل مش «كلمة زيادة» في اسم المنتج.
  // الشرطة بتتشال في normName، فالمدى بيتحسب من الاسم الخام.
  const rawName = String(productName || '');
  const dashAt = rawName.lastIndexOf('-');
  const tailToks = new Set(dashAt >= 0 ? normName(rawName.slice(dashAt + 1)).split(' ').filter(Boolean) : []);
  const extra = name.split(' ').filter((t) => {
    if (tailToks.has(t) && (SUFFIX_NEUTRAL.has(t) || /^[a-z0-9]{2,}$/i.test(t))) return false;
    if (t.length <= 1 || STOP.has(t) || GENERIC.has(t) || /^\d+([.,]\d+)?$/u.test(t)) return false;
    if (GLUED.test(t)) return false;
    const base = stripAffix(t);
    const levOk = (w) => t.length >= 4 && w.length >= 4 && !IDENTITY.has(t) && lev1(t, w);
    return !toks.some((w) => w === t || w === base || (SYN[w] || [w]).includes(t) || (SYN[w] || [w]).includes(base) || levOk(w));
  });
  if (extra.length && opts.ignoreExtra) return done({ extra: extra.slice(0, 4) });
  if (extra.length) fail(extra.some((t) => IDENTITY.has(t)) ? 'identity_word' : 'extra_words', extra.slice(0, 4));

  return done({ suspect, extra: extra.slice(0, 4) });
}

// ── اقتراح واحد بشرط ────────────────────────────────────────────────────────
// البند اللي رجع «كلمة زيادة» مابيدخلش السلة أبدًا. بس لو فيه **مرشح واحد** والفرق شكلي
// (ريحة/طعم/لون) في صابون/منظفات/أكل — نعرضه بالفرق مكتوب: «فيه «X» — بيختلف في الريحة. تحب ده؟».
// سبعة شروط، وأي واحد يفشل = سؤال مفتوح بدون منتج معروض.
const HARD_IDENTITY = new Set(['اكسترا','فورت','ماكس','جونيور','بلص','بلس','كافيين','سودوافيدرين','سودوإيفيدرين','اطفال','رضع','ادفانس'].map((t) => normName(t)));
const COSMETIC = new Set(['ريحه','رائحه','عطر','لافندر','ياسمين','روز','ورد','ليمون','برتقال','تفاح','فانيلا','فانيليا','شوكولاته','كراميل','عسل','نعناع','بابونج','صندل','مسك','فواكه','خوخ','فراوله','مانجا','جوز','هند','بندق','لوز','زيتون','مدخن','حار','حلو','مالح'].map((t) => normName(t)));
const COSMETIC_SECTORS = /صابون|شامبو|منظف|معطر|مزيل|كريم|لوشن|جل|شاي|عصير|بسكويت|شيبسي|جبن|لبن|زبادي|مكرونه|ارز|سكر|زيت|معلب|مجمّد|مجمد/u;

// ── قرار الاختيار: نسبة السكور + تغطية الاسم + حارس العبوة ────────────────────
// قرار كيرلس (٢٠ ديسمبر): المختصر مش تخمين. البند يدخل السلة بس لو
// (أ) سكوره ≥ ١.٥ × سكور التالي، و(ب) كلمات البند تغطي ≥ ٦٠٪ من كلمات اسم المرشح.
// إلا لو أول ٣ نفس المنتج بعبوة مختلفة وحجمهم معروف → أرخص سعر وحدة، من غير سؤال.
const FORM_WORDS = new Set(['قرص','اقراص','كبسوله','كبسولات','فيال','امبول','امبولات','شراب','مرهم',
  'قطره','قطرات','لبوس','كريم','جيل','بخاخ','سبراي','ساشيه','اكياس','شيكاره','امبوله']);
const SIZE_UNIT = { 'مجم':'mg','مج':'mg','mg':'mg','جم':'g','جرام':'g','g':'g','مل':'ml','مليلتر':'ml','ml':'ml',
  'قرص':'count','اقراص':'count','كبسوله':'count','كبسولات':'count','فيال':'count','امبول':'count',
  'قطعه':'count','قطع':'count','شريط':'count','شرايط':'count' };
export function sizeOf(name) {
  // الحجم من الاسم نفسه بس. مفيش حجم → null، والقرار سؤال مش تخمين.
  const t = arDigits(normName(name));
  const R = /(\d+(?:\.\d+)?)\s*(مجم|مج|mg|جم|جرام|g|مل|مليلتر|ml|قرص|اقراص|كبسوله|كبسولات|فيال|امبول|قطعه|قطع|شريط|شرايط)/giu;
  const got = {};
  let m;
  while ((m = R.exec(t))) {
    const cls = SIZE_UNIT[m[2].toLowerCase()] || SIZE_UNIT[m[2]] || null;
    if (!cls) continue;
    const n = Number(m[1]);
    if (!(n > 0)) continue;
    if (!got[cls] || n > got[cls]) got[cls] = n;
  }
  // العدّ (عدد الأقراص) أدقّ من الجرعة في مقارنة العبوة، وبعده الحجم، وبعده الوزن.
  for (const cls of ['count', 'ml', 'g', 'mg']) if (got[cls]) return { cls, n: got[cls] };
  return null;
}
const unitPrice = (c, sz) => Math.round(Number(c.price_cents) / sz.n);
export function decidePick(q, matched, cands, opts = {}) {
  const RATIO = Number(opts.ratio || 1.5);
  const COVER = Number(opts.cover || 0.6);
  const qn = normName(q);
  const qt = qn.split(' ').filter((t) => t.length > 1 && !UNITWORDS.has(t));
  if (!qt.length) return { action: 'add', reason: 'empty_q' };
  // **mixed_script (قرار كيرلس ٢١ ديسمبر):** بند فيه حروف لاتينية بيتطابق على الاسم العربي
  // **+ الإنجليزي**. الكلمة اللاتينية مش في الاسم العربي، فكانت بتطلع «ناقص كلمة» وتروح سؤال.
  // الجزاء (`extra`) بيتحسب على الاسم العربي بس — عشان الإنجليزي مايبقاش «كلمة زيادة».
  const latinQ = /[A-Za-z]/.test(String(q || ''));
  const list = (cands && cands.length ? cands : [matched]).map((c) => {
    const arNm = normName(c.name_ar);
    const enNm = (latinQ && c.name_en) ? normName(c.name_en) : '';
    const nm = enNm ? (arNm + ' ' + enNm).trim() : arNm;
    const nt = nm.split(' ').filter(Boolean);
    const arN = arNm.split(' ').filter(Boolean).length;
    // **خطوة ١٠ (جيمناي ٢١ ديسمبر):** حساب التغطية هنا كان بيستخدم «يحتوي» الحرفي بس،
    // بينما `matchItem` (الحارس اللي البند عدّاه بالفعل) بيقبل غلطة حرف واحدة. فبند غلطته حرف
    // — «زالتكي» → «زالتيك» — كان بيتطابق ويتسأل برضه بسبب `coverage_extra_words`.
    // القياس: ١٠ بنود في شريحة ٨٠–١٦٠ المرشح الأول فيهم **هو المنتج الصح** وبرضه سألنا.
    const ntL = nt.filter((x) => x.length >= 4);
    let hit = 0;
    for (const t of qt) {
      const alts = SYN[t] || [t];
      if (alts.some((a) => nm.includes(a) || (a.length >= 4 && ntL.some((x) => lev1(a, x))))) hit++;
    }
    const cov = hit / qt.length;
    const extra = Math.max(0, arN - Math.min(hit, arN));
    return { c, nt, hit, cov, extra, score: cov / (1 + 0.35 * extra) };
  });
  list.sort((a, b) => (b.score - a.score) || (Number(a.c.price_cents) - Number(b.c.price_cents)));
  const s0 = list[0].score;
  const s1 = list[1] ? list[1].score : 0;
  const ratio = s1 > 0 ? s0 / s1 : Infinity;
  const nameCov = list[0].hit / Math.max(1, list[0].nt.length);
  const top = list.find((x) => Number(x.c.id) === Number(matched.id)) || list[0];
  // صف عام بنفس الاسم بالظبط وفوقه نسخ بأوصاف: «فستان نسائي» موجود كصف، والكاتالوج فيه
  // «فستان نسائي كم قصير - أخضر». الاسم المطابق حرفيًا مش دليل كفاية → سؤال.
  const isPrefixOf = (a, b) => b.nt.length > a.nt.length && a.nt.every((t, i) => b.nt[i] === t);
  const generic = list.filter((y) => y !== top && isPrefixOf(top, y)).length;
  // **قرار ٢ (٢٠ ديسمبر)**: لو في صف في الكاتالوج اسمه بالحرف زي اللي العميل قاله — خده هو.
  // السؤال بس لما مفيش صف بالاسم ده والنسخ الموصوفة موجودة.
  const nameOf = (x) => normName(x.c.name_ar);
  // **الاسم العام**: كلمات البند مجموعة جزئية صارمة من أسماء ٣ منتجات أو أكتر، والبند ناقص مميّز
  // (لون/مقاس/تصميم/موديل/ماركة/رقم). النتيجة ٣ اختيارات، مش منتج واحد يتخمّن (بوابة كيرلس ٢١ ديسمبر:
  // صفر غلط). الحكم ده **قبل** الصف المطابق بالحرف: الصف العام موجود، بس النسخ اللي تحته هي اللي بتتباع.
  const DISTINCT = new Set(['لون','الوان','مقاس','مقاسات','تصميم','موديل','ماركه','براند','اصدار','نوع','حجم','وزن','طول','كم','فتحه','نقشه','صنف','نمره']);
  const qHasDistinct = qt.some((t) => DISTINCT.has(t)) || /\d/.test(qn);
  const supersets = list.filter((y) => y.nt.length > qt.length
    && qt.every((t) => y.nt.some((n) => n === t || n.includes(t) || t.includes(n))));
  // **قاعدة التفرد (جيمناي ٢١ ديسمبر):** لو **مرشح واحد بس** في الكتالوج بيحتوي كل كلمات البند،
  // مفيش بديل يتسأل بينه — يتعرض ويضاف. الدليل: «اكسوبار» → «اكسوبار 15مجم 20 قرص» الوحيد،
  // و«إينكونا جيرك» → «اينكونا جيرك صوص باربكيو 142 مل» الوحيد، وإحنا كنا بنسأل.
  // الشرط: القايمة كاملة (مفيش قطع) والجرعة متوافقة أو البند مقالش جرعة.
  // **(جيمناي ٢١ ديسمبر):** الرقم في البند مش غموض — «اكسوبار 15مجم» فيه رقم وبرضه منتج واحد بس
  // بيحتوي كلماته. فقاعدة التفرد بتشتغل حتى لو البند فيه رقم؛ اللي بيتخطاها هو `qHasDistinct` بتاع
  // بوابة `generic_many` بس.
  if (supersets.length === 1 && list.length >= Number(opts.total || 0)) {
    const only = supersets[0].c;
    const hardOf = (x) => [...doseSig(x)].filter((z) => !/^(count|range:count)/.test(z)).sort();
    const qHard = hardOf(q);
    const cHard = hardOf(only.name_ar || only.name);
    if (!qHard.length || JSON.stringify(qHard) === JSON.stringify(cHard)) {
      return { action: 'add', pick: only, reason: 'unique_candidate', ratio, nameCov, uniq: 1 };
    }
  }
  if (!qHasDistinct && (supersets.length >= 3 || Number(opts.total || 0) >= 3)) return { action: 'ask', reason: 'generic_many', ratio, nameCov, supersets: supersets.length };
  const exactRow = list.find((x) => nameOf(x) === qn);
  // **(٢) تغطية كاملة**: كلمات البند == كلمات اسم المنتج بالعدد → ضيف.
  // ٣ فتحات من مراجعة جيمناي (٢١ ديسمبر): البند لازم ≥٢ كلمة (كلمة واحدة مبهمة دايماً)،
  // والمقارنة multiset مش set («اوميجا ٣ ٣» ≠ «اوميجا ٣»)، وبتعدّي فحص المحل بعدين.
  const cnt = (arr) => { const m = new Map(); for (const t of arr) m.set(t, (m.get(t) || 0) + 1); return m; };
  const qtC = cnt(qt);
  const sameMultiset = (nt) => {
    const nc = cnt(nt);
    if (nc.size !== qtC.size) return false;
    for (const [k, v] of qtC) if ((nc.get(k) || 0) !== v) return false;
    return true;
  };
  const fullCover = qt.length >= 2
    ? list.find((x) => sameMultiset(x.nt) || (x.nt.length === qt.length && qt.every((t) => x.nt.some((n) => n === t || n.includes(t) || t.includes(n)))))
    : null;
  if (fullCover) return { action: 'add', pick: fullCover.c, reason: 'full_coverage', ratio, nameCov };
  // **نفس الاسم في أكتر من محل** («بيتزا هوت دوج» في مطعم ٧ بـ١٦٠ وفي ٨ بـ١١٠): المحل بيغيّر
  // السعر والخدمة، فالاختيار مش آمن → سؤال. ده كان بيبان «فرق تطبيع» وهو غلط حقيقي.
  const sameNameMerchants = new Set(list.filter((x) => nameOf(x) === nameOf(top)).map((x) => Number(x.c.merchant_id) || 0));
  if (sameNameMerchants.size >= 2 || Number(opts.merchants || 0) >= 2) return { action: 'ask', reason: 'merchant_ambiguous', ratio, nameCov, merchants: Math.max(sameNameMerchants.size, Number(opts.merchants || 0)) };
  if (exactRow) return { action: 'add', pick: exactRow.c, reason: 'exact_name_row', ratio, nameCov };
  // المنتج فيه كمية زيادة البند ماقالهاش (باكتين: «800 جم + 125 جم») → سؤال، مش الباكيت.
  const sigOf = (x) => new Set([...doseSig(x)].map((z) => z.replace(/^range:/, '')).filter((z) => !/^count:/.test(z)));
  const qSig = sigOf(q);
  const extraSig = [...sigOf(top.c.name_ar)].filter((z) => !qSig.has(z));
  if (extraSig.length) return { action: 'ask', reason: 'extra_quantity', ratio, nameCov, extra: extraSig.slice(0, 2) };
  if (ratio >= RATIO && nameCov >= COVER && generic < 2) return { action: 'add', pick: matched, ratio, nameCov };
  if (ratio >= RATIO && nameCov >= COVER && generic >= 2) return { action: 'ask', reason: 'generic_variant', ratio, nameCov, generic };
  // حارس العبوة: نفس المنتج بعبوات مختلفة → أرخص سعر وحدة، مش سؤال.
  const baseOf = (x) => x.nt.filter((t) => !/^\d+(\.\d+)?$/.test(t) && !UNITWORDS.has(t)
    && !FORM_WORDS.has(t) && !SIZE_UNIT[t]).join(' ');
  const b0 = baseOf(top);
  // الجرعة جزء من هوية المنتج: «٤٠ مجم» و«٢٠ مجم» منتجين مختلفين، مش عبوة مختلفة.
  const doseKey = (name) => [...doseSig(name)].filter((x) => !/^(count|range:count)/.test(x)).sort().join('|');
  // البند بيحدّد العبوة بس لو قال **عدد/وحدة** («٢٤ قرص»، «١٠ اقراص»). رقم جرعة لوحده
  // («باوريكتا 10مجم») مش اختيار عبوة، والحارس لازم يشتغل أو يسأل.
  const qHasCount = [...doseSig(q)].some((x) => /^(count|range:count)/.test(x));
  const qDigits = /\d/.test(arDigits(normName(q)));
  // الحارس بيشتغل على **كل** المرشحين بنفس الاسم الأساسي، مش أول ٣ بس: أول ٣ ممكن
  // يكونوا عبوة واحدة والكاتالوج فيه جرعة تانية برّه أول ٣ — الاختيار ساعتها تخمين.
  const group = b0 ? list.filter((x) => baseOf(x) === b0) : [];
  if (group.length >= 2) {
    // **خطوة ٨ (جيمناي ٢١ ديسمبر):** `baseOf` بتشيل كل الأرقام، فـ«ابتاميل اتش ايه 1 لبن» و«… 2 لبن»
    // بيبقوا نفس المجموعة و`pack_cheapest` يختار الأرخص = **المرحلة الغلط**. غلط منتج حقيقي في لبن أطفال.
    // الحل: لو أعضاء المجموعة بيختلفوا في رقم مفرد ١–٤ **مش متبوع بوحدة** → **سؤال**، مش أرخص سعر وحدة.
    // (المقاسات الحقيقية زي «2 لتر» و«40 قرص» مابتتأثرش — الرقم متبوع بوحدة.)
    const stageOf = (x) => x.nt.filter((t, i) => /^[1-4]$/.test(t)
      && !UNITWORDS.has(x.nt[i + 1] || '') && !SIZE_UNIT[x.nt[i + 1] || '']).join(',');
    // **تشديد:** الفحص ده بس لما البند **مالوش أي رقم**. لو العميل قال «2» أو «600 مل» يبقى اختار،
    // والفحص كان بيوقف بنود صح (كومبو مطعم «8 قطع + 4 عيش» · «600 مل - عبوة من 20»).
    if (!/\d/.test(arDigits(normName(q))) && new Set(group.map(stageOf)).size > 1) {
      return { action: 'ask', reason: 'stage_ambiguous', ratio, nameCov, stages: new Set(group.map(stageOf)).size };
    }
    const doses = new Set(group.map((x) => doseKey(x.c.name_ar)));
    // **عدد العبوة**: تخمين عبوة لمنتج صح آمن (العميل بيغيّر الكمية من السلة)، فتخمين منتج غلط.
    // فالبند بيدخل بأرخص سعر وحدة، ومش بنسأل — تعديل كيرلس ٢١ ديسمبر (١٠:٠٤).
    // لو العميل قال رقم (٥ مجم / ٢٤ قرص) يبقى اختار هو — الحارس مابيغيّرش اختياره.
    if (qHasCount) return { action: 'add', pick: matched, reason: 'q_has_count', ratio, nameCov };
    if (doses.size > 1) {
      // **خطوة ١٢ (جيمناي ٢١ ديسمبر):** لو البند **قال التركيز صراحة** («هيموجيت 100مجم»)،
      // بنفلتر المجموعة عليه قبل الحكم بالغموض. كان بيسأل «جرعتين» رغم إن العميل حدّد واحدة.
      const qH = [...doseSig(q)].filter((z) => !/^(count|range:count)/.test(z)).sort();
      const kOf = (x) => JSON.stringify([...doseSig(x.c.name_ar)].filter((z) => !/^(count|range:count)/.test(z)).sort());
      const g2 = qH.length ? group.filter((x) => kOf(x) === JSON.stringify(qH)) : [];
      if (!g2.length) return { action: 'ask', reason: 'dose_ambiguous', ratio, nameCov, doses: doses.size };
      const d2 = new Set(g2.map((x) => doseKey(x.c.name_ar)));
      if (d2.size > 1) return { action: 'ask', reason: 'dose_ambiguous', ratio, nameCov, doses: d2.size };
      const sz2 = g2.filter((x) => sizeOf(x.c.name_ar));
      if (sz2.length !== g2.length) return { action: 'ask', reason: 'pack_unknown', ratio, nameCov };
      const cl2 = sizeOf(sz2[0].c.name_ar).cls;
      if (!sz2.every((x) => sizeOf(x.c.name_ar).cls === cl2)) return { action: 'ask', reason: 'pack_unknown', ratio, nameCov };
      sz2.sort((a, b) => unitPrice(a.c, sizeOf(a.c.name_ar)) - unitPrice(b.c, sizeOf(b.c.name_ar)));
      return { action: 'add', pick: sz2[0].c, reason: 'pack_cheapest_qdose', ratio, nameCov, group: g2.length };
    }
    const sized = group.filter((x) => sizeOf(x.c.name_ar));
    if (sized.length !== group.length) return { action: 'ask', reason: 'pack_unknown', ratio, nameCov };
    const cls = sizeOf(sized[0].c.name_ar).cls;
    if (!sized.every((x) => sizeOf(x.c.name_ar).cls === cls)) return { action: 'ask', reason: 'pack_unknown', ratio, nameCov };
    sized.sort((a, b) => unitPrice(a.c, sizeOf(a.c.name_ar)) - unitPrice(b.c, sizeOf(b.c.name_ar)));
    return { action: 'add', pick: sized[0].c, reason: 'pack_cheapest', ratio, nameCov,
      size_cls: cls, size_n: sizeOf(sized[0].c.name_ar).n, group: group.length };
  }
  return { action: 'ask', reason: (nameCov < COVER && top.nt.some((n) => !qt.some((t) => n === t || n.includes(t) || t.includes(n))))
    ? 'coverage_extra_words' : (nameCov < COVER ? 'name_coverage' : 'low_score_ratio'), ratio, nameCov };
}

export function suggestOne(q, candidates, opts = {}) {
  const base = normName(q).split(' ').filter((t) => t.length > 1 && !UNITWORDS.has(t));
  if (!base.length) return null;
  const wantDose = JSON.stringify(doseSig(q));
  const rows = (candidates || []).filter((c) => c && (c.name_ar || c.name));
  const scored = [];
  for (const c of rows) {
    const name = String(c.name_ar || c.name);
    const m = matchItem(q, name, { noDose: true });
    // matchItem بيرجّع الزيادة في missing كمان — الشرط على السبب نفسه مش على missing.
    if (m.match || m.reason !== 'extra_words') continue;    // كل كلمة في البند لازم تكون موجودة
    const extra = (m.extra || []).filter((t) => !UNITWORDS.has(t)); // matchItem بيشيل المحايد أصلًا
    if (!extra.length) continue;
    if (extra.some((t) => HARD_IDENTITY.has(normName(t)))) continue;  // ماركة فرعية/مادة فعالة = ممنوع
    if (JSON.stringify(doseSig(name)) !== wantDose) continue;        // الجرعة بالحرف
    if (opts.merchantId && Number(c.merchant_id) !== Number(opts.merchantId)) continue;
    scored.push({ c, extra, cosmetic: extra.every((t) => COSMETIC.has(normName(t))) });
  }
  if (scored.length !== 1) return null;                              // مرشح واحد بس
  const pick = scored[0];
  const sectorOk = COSMETIC_SECTORS.test(String(pick.c.name_ar || pick.c.name));
  if (!pick.cosmetic && !sectorOk) return null;
  return { product_id: Number(pick.c.product_id || pick.c.id), merchant_id: Number(pick.c.merchant_id),
    name_ar: String(pick.c.name_ar || pick.c.name), price_cents: Number(pick.c.price_cents),
    diff: pick.extra.slice(0, 2).join(' و') };
}
