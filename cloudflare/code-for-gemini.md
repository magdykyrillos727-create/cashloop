# كود Cashloop اللي القرار والبحث بيحصل فيه

المسارات (من جذر الريبو `cloudflare/`):

- `src/index.js` — المسار الكامل للطلب `/assistant/voice` وبلوك البنود المتعددة (`mode: 'multi'`).
- `src/segment.mjs` — التقطيع + `matchItem` + `decidePick` + كل قوائم الكلمات.
- `src/assistant.js` — `searchProducts` (استعلام FTS5).
- `migrations/` — سكيما D1.

## ١) `matchItem` — `src/segment.mjs`
```js
export function matchItem(q, productName, opts = {}) {
  const name = normName(productName);
  // **mixed_script:** الاسم الإنجليزي بيتحسب في المطابقة لما البند فيه حروف لاتينية.
  // «record ١٧٥مل» كان بيرجع «ناقص كلمة» لأن record مش في الاسم العربي.
  const nameAll = (opts.nameEn && /[A-Za-z]/.test(String(q || '')))
    ? (name + ' ' + normName(opts.nameEn)).trim() : name;
  const toks = normName(q).split(' ').filter((t) => t.length > 1 && !UNITWORDS.has(t));
  if (!toks.length) return { match: false, missing: [], reason: 'empty' };
  const nameToks = name.split(' ');
  const missing = toks.filter((t) => {
    const alts = SYN[t] || [t];
    if (alts.some((a) => nameAll.includes(a))) return false;
    // تسامح حرف واحد للكلمات الطويلة بس (٤ حروف أو أكتر) — مش للوحدات ولا للأرقام.
    if (t.length >= 4 && !opts.noTypo) return !nameToks.some((n) => n.length >= 4 && lev1(t, n));
    return true;
  });
  // كلمة واحدة عامة («بيض») لازم تكون بداية الاسم، مش أي حتة فيه.
  if (toks.length === 1 && !missing.length && !name.startsWith(toks[0])) {
    const alts = SYN[toks[0]] || [toks[0]];
    if (!alts.some((a) => name.startsWith(a))) return { match: false, missing: [toks[0]], reason: 'generic_word' };
  }
  // خاصية سلبية: المنتج «بدون سكر» مش بديل عن اللي فيه سكر لو البند مالوش «بدون».
  if (/(^|\s)بدون\s+\S+/u.test(name) && !/(^|\s)بدون/u.test(normName(q))) {
    return { match: false, missing: ['بدون'], reason: 'negative_property' };
  }
  // الجرعة/الحجم/العدد: لو اتقالوا لازم يتطابقوا — بعد توحيد الوحدات. مفيش استثناء.
  if (!opts.noDose) {
    const wantDose = doseSig(q), gotDose = doseSig(productName);
    const doseMissing = doseCovered(wantDose, gotDose);
    if (doseMissing.length) return { match: false, missing: doseMissing, reason: 'dose_mismatch' };
  }
  if (missing.length) return { match: false, missing, reason: 'missing_words' };
  // أي رقم في البند لازم يكون في اسم المنتج: «باريكتوماب 4» مش «باريكتوماب 2 مجم».
  // **بالعدد مش بالعضوية**: «كوفابريندو 10/10» كان بيقبل «10/5 مجم» لأن ١٠ موجودة مرة واحدة
  // في الاسم (Set). الرقم اللي البند قاله لازم يتكرر في الاسم بنفس العدد.
  const reqNums = (normName(q).match(/\d+([.,]\d+)?/gu) || []);
  const gotCount = new Map();
  for (const n of (normName(productName).match(/\d+([.,]\d+)?/gu) || [])) gotCount.set(n, (gotCount.get(n) || 0) + 1);
  const numMissing = [];
  const need = new Map();
  for (const n of reqNums) need.set(n, (need.get(n) || 0) + 1);
  for (const [n, k] of need) if ((gotCount.get(n) || 0) < k) numMissing.push(n);
  if (numMissing.length) return { match: false, missing: numMissing, reason: 'number_mismatch' };
  // كل توكن مميّز في اسم المنتج لازم يكون مطلوب: «بيتاكلوتري **بلس**» و«اسود و**فضي**» مش اللي اتطلب.
  // كلمات وصفية مقفولة: مش بتغيّر هوية المنتج، فمسموح تزيد في اسم المنتج من غير ما يتطلبها البند.
  // جدول الكلمات المحايدة: شكل الدوا والوحدة والوصف العام — مسموح تزيد في اسم المنتج من غير ما البند يطلبها.
  // لازم تتطبّع بـnormName: «كبسولة» بـ«ة» مش هتلاقي «كبسوله» اللي في الاسم بعد التطبيع، وكانت بتتعدّ
  // كلمة زيادة فترفض المنتج الصح.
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
    if (t.length <= 1 || UNITWORDS.has(t) || GENERIC.has(t) || /^\d+([.,]\d+)?$/u.test(t)) return false;
    if (GLUED.test(t)) return false;
    const base = stripAffix(t);
    // **الغلطة الحرفية على الجهتين**: «عبية» في البند و«عباية» في الاسم. جانب النقص كان بيسامح
    // حرف واحد من زمان؛ جانب الزيادة ما كانش، فالبند كان يروح سؤال وهو مطابق. كلمة الهوية
    // (اكسترا/نايت/كافيين…) مستثناة: دي اللي بتفرّق الدوا عن الدوا، ومش بتتسامح.
    const levOk = (w) => t.length >= 4 && w.length >= 4 && !IDENTITY.has(t) && lev1(t, w);
    return !toks.some((w) => w === t || w === base || (SYN[w] || [w]).includes(t) || (SYN[w] || [w]).includes(base) || levOk(w));
  });
  if (extra.length && opts.ignoreExtra) return { match: true, missing: [], reason: 'ok_extra', extra: extra.slice(0, 4) };
  if (extra.length) {
    const idw = extra.filter((t) => IDENTITY.has(t));
    return { match: false, missing: extra.slice(0, 4), extra: extra.slice(0, 4),
      reason: idw.length ? 'identity_word' : 'extra_words', identity: idw.slice(0, 3) };
  }
  return { match: true, missing: [], reason: 'ok' };
}
```

## ٢) `decidePick` — `src/segment.mjs`
```js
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
    let hit = 0;
    for (const t of qt) { const alts = SYN[t] || [t]; if (alts.some((a) => nm.includes(a))) hit++; }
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
    const doses = new Set(group.map((x) => doseKey(x.c.name_ar)));
    // **عدد العبوة**: تخمين عبوة لمنتج صح آمن (العميل بيغيّر الكمية من السلة)، فتخمين منتج غلط.
    // فالبند بيدخل بأرخص سعر وحدة، ومش بنسأل — تعديل كيرلس ٢١ ديسمبر (١٠:٠٤).
    // لو العميل قال رقم (٥ مجم / ٢٤ قرص) يبقى اختار هو — الحارس مابيغيّرش اختياره.
    if (qHasCount) return { action: 'add', pick: matched, reason: 'q_has_count', ratio, nameCov };
    if (doses.size > 1) return { action: 'ask', reason: 'dose_ambiguous', ratio, nameCov, doses: doses.size };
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
```

## ٣) `okAdd` — `src/index.js` (بلوك القرار داخل مسار البنود المتعددة)
```js
let okAdd = !!(mi.match && row && Number(row.in_stock) !== 0 && Number(row.price_cents) > 0);
            if (okAdd) {
              let dec = f._pick || null;
              if (!dec) {
                const cs = [{ id: Number(row.id), merchant_id: Number(row.merchant_id),
                  name_ar: row.name_ar || (f.product && f.product.name_ar), price_cents: Number(row.price_cents) }];
                for (const r of (f.rows || [])) {
                  const id = Number(r.product_id || r.id);
                  if (id && !cs.some((x) => x.id === id)) cs.push({ id, merchant_id: Number(r.merchant_id),
                    name_ar: r.name_ar, name_en: r.name_en || null, price_cents: Number(r.price_cents) });
                }
                // **الاسم العام**: بند من كلمتين من غير مميّز، والصف اللي اتطابق اسمه بالحرف —
                // مفيش طريقة نعرف من `f.rows` لو تحته نسخ. سؤال واحد لـD1 بالعدد (صفوف قليلة) بيقول
                // كام صنف متاح فيه كل كلمات البند. ٣ أو أكتر = اسم عام → سؤال، مش منتج واحد.
                let total = 0, merchants0 = 0;
                const qt0 = toksOf(f.q);
                if (qt0.length <= 4 && !/\d/.test(String(f.q || ''))) {
                  try {
                    const mq0 = qt0.map((t) => '"' + t.replace(/"/g, '') + '"' + (t.length >= 3 ? '*' : '')).join(' AND ');
                    const c0 = await env.DB.prepare(
                      'SELECT count(*) c, count(DISTINCT p.merchant_id) m FROM products_fts JOIN products p ON p.id = products_fts.rowid WHERE products_fts MATCH ? AND p.in_stock = 1 AND p.price_cents > 0').bind(mq0).first();
                    total = c0 ? Number(c0.c) || 0 : 0;
                    if (c0) merchants0 = Number(c0.m) || 0;
                  } catch (e) { RETR_ERR.post++; }
                }
                try { dec = decidePick(f.q, cs[0], cs, { ratio: env.PICK_RATIO, cover: env.PICK_COVER, total, merchants: merchants0 }); } catch (e) { dec = null; }
                f._pick = dec;
              }
```

## ٤) بناء استعلام FTS5 — `src/index.js` + `src/assistant.js`
```js
const mq0 = qt0.map((t) => '"' + t.replace(/"/g, '') + '"' + (t.length >= 3 ? '*' : '')).join(' AND ');

// كل استخدامات MATCH في index.js:
// products_fts MATCH ?').bind(qq(t)).first();
// products_fts MATCH ? AND p.in_stock = 1 AND p.price_cents > 0').bind(mq0).first();
```
## ٥) بناء استعلام FTS5 — `src/assistant.js`

### `searchProducts`
```js
async function searchProducts(env, q, limit = 6, opts = {}) {
  // One engine. The storefront's own search answers the assistant when SEARCH_CORE is on: the same file the page
  // runs, generated from the same bundle, so a question cannot be answered two ways. If the engine cannot start -
  // the site is unreachable, the data is not JSON, the build is mid-deploy - the code below is unchanged and
  // answers exactly as it did before. Nothing here can take the assistant down.
  if (env && env.SEARCH_CORE === '1' && !opts.__fromCore) {
    try {
      const core = await getCore(env);
      if (core) {
        const res = await core.search(q);
        let rows = (res && res.products) || [];
        // The spelling list answers a word the shelf does not carry: «كليرار» is «كلير اير». Those rows are the
        // answer to the word he already said, so they go first: the assistant shows the card and names the brand,
        // and never asks him what he meant. The page keeps its «هل تقصد؟» chip - that is the written path.
        const dym = (res && res.did_you_mean && res.did_you_mean.brand) ? res.did_you_mean : null;
        if (dym) {
          const ids = new Set((((res.variant_brand || {}).ids) || []).map(String));
          const named = rows.filter((r) => ids.has(String(r.id)));
          if (named.length) rows = [...named, ...rows.filter((r) => !ids.has(String(r.id)))];
        }
        if (opts && opts.brandOut) opts.brandOut.brand = dym;
        // جدول النية بيرجع مع نفس المحرك: العبارة اللي مش اسم صنف («حاجة للصداع») والقسم اللي بيرد عليها.
        // المساعد بيوصّلها زي ما هي، وبيسيب الصفوف للمتجر: مفيش دوا بيتوصّف لحالة.
        if (opts && opts.semOut) { opts.semOut.ids = (res && res.semantic_ids) || null; opts.semOut.section = (res && res.semantic && res.semantic.category) || null; }
        if (rows.length) return rows.slice(0, limit);
      }
    } catch (e) { /* the engine is a shortcut, never a dependency */ }
  }
  if (opts.cheap) { CHEAP_SEARCH = true; env.__cheap = true; }
  try {
    const rows = await searchProductsInner(env, q, limit, opts);
    // The retry that re-worded the question is gone. What is left is one fallback on the name key, where the units and
    // pack counters are already out (migration 0029): «قطرة هاي فريش 10 مل» is answered there when the passes above
    // came back empty, and nothing that already found a row is touched.
    // A strength ask never takes this fallback: the key drops the unit, and «فيزرت 100 مجم» minus its dose word found
    // the 50 mg row - a substitute for a dose he named. A dose is the drug, not a pack.
    const asksStrength = /[0-9\u0660-\u0669]\s*(?:مجم|ملجم|مليجرام|ملىجرام)/u.test(String(q || ''));
    if (!(rows && rows.length) && !opts.__keyRetry && !asksStrength && keySaysSize(q)) {
      const k = await nameKeyIds(env, q, 300);
      if (k) {
```

### `searchProductsInner` (أول ١٦٠ سطر)
```js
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
  for (let i = 0; i < parts.length; i++) {
    // A question that names a unit asks the name key first, where the unit is already out, so the row he named is
    // found by the words he used and not by the pack size the shelf writes it with. It is a first pass, not a gate:
    // when it finds nothing the search falls through to the same index and the same full read as before.
    const keyIds = opts.__keyIds || null;
    const siteIds = keyIds ? null : await siteIdsFor(parts[i]);
    // The candidate ids belong to the ask they came from: one sentence's words must not narrow another
    // sentence's shelf. «وحاجة ساقعة للعيال» is answered by the drinks shelf, and the milk and the eggs it
    // was said with are in no drink's name.
    const found = keyIds ? { ids: keyIds, exact: false } : siteIds ? { ids: siteIds, exact: false } : await ftsIds(env, parts[i]);
    const ids = found.ids;
    const want = quantityOf(parts[i]);
    let res = await searchSegment(env, parts[i], limit, null, sectorFor(parts[i]), null, want, false, false, ids, found.exact);
    // The index is a shortcut, never a gate: if it narrowed the search to nothing, the full scan answers.
    // That is only true of an index that can miss a word - the trigram one answers the same question the
    // LIKE does, so an empty result from it is the answer, not a reason to read the catalogue again.
    // The two whole-catalogue fallbacks below are the same call; it runs once per ask, not once per reason.
    let fullRes = null;
    // A whole-catalogue read costs a second and a half on a miss. The voice route asks for a cheap search instead and
    // answers a miss from the consonant index, which is a lookup; the assistant's own path keeps the full read.
    const fullRead = async () => (opts.cheap ? [] : (fullRes = fullRes || await searchSegment(env, parts[i], limit, null, sectorFor(parts[i]), null, want, false, false, null)));
    if (!res.length && ids && !found.exact) res = await fullRead();
    // A strength said without its unit is decided by the rows, and the index can narrow the search to another
    // strength before the rows are seen: "ارموويك 50" came back as the 150 mg row that way. When no row in
    // hand carries the number he said, the part is searched again without the index, so the strength he named
    // is looked for instead of a different one being accepted in its place.
    const bareWant = bareStrengthIn(parts[i]);
    if (ids && !found.exact && bareWant && !res.some((r) => strengthIsTheName(r, bareWant.value))) {
      const full = await fullRead();
      if (full.length) res = full;
    }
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
```

## ٦) السكيما والفهارس — `migrations/`

### `migrations/0001_schema.sql` (جزء `products`)
```sql
CREATE TABLE IF NOT EXISTS products (
  id           INTEGER PRIMARY KEY,
  merchant_id  INTEGER NOT NULL REFERENCES merchants(id),
  sku          TEXT,
  name_ar      TEXT NOT NULL,
  name_en      TEXT,
  category     TEXT,
  subcategory  TEXT,
  unit         TEXT,
  price_cents  INTEGER NOT NULL,
  image_url    TEXT,
  emoji        TEXT,
  in_stock     INTEGER NOT NULL DEFAULT 1,
  rx           INTEGER NOT NULL DEFAULT 0,
  price_on_request INTEGER NOT NULL DEFAULT 0,
  updated_at   TEXT NOT NULL DEFAULT (datetime('now'))
);
```

```sql
CREATE INDEX IF NOT EXISTS idx_products_merchant ON products(merchant_id, category);
CREATE INDEX IF NOT EXISTS idx_products_sku ON products(sku);
```

### `migrations/0008_products_fts.sql`
```sql
-- 0008: search without reading the whole catalogue.
--
-- Every product search today is a LIKE '%word%' over products joined to merchants. That cannot use an
-- index, so SQLite reads all 16,163 rows every time, and one spoken sentence runs that scan once per word
-- plus once for the search itself. On the free tier (5M rows a day) that is what took the app down.
--
-- This adds a normalised name column and an FTS5 index over it. The normalisation mirrors norm() in the
-- Worker: أ إ آ -> ا, ى -> ي, ة -> ه, ؤ -> و, ئ -> ي, tashkeel removed by the tokenizer. That is the whole
-- point of the index - «أرز» and «ارز» must be the same word, and «جل» must still find «جل» inside
-- «جل شعر». The tokenizer splits on everything that is not a letter or a digit, so a word is a word.
--
-- Reversible: DROP the triggers, DROP TABLE products_fts, then (optionally) drop the column.
-- The search falls back to the LIKE path on any error, so this migration is safe to apply and to undo.

ALTER TABLE products ADD COLUMN name_search TEXT;

UPDATE products SET name_search =
  replace(replace(replace(replace(replace(replace(
  replace(replace(replace(replace(
    lower(COALESCE(name_ar, '') || ' ' || COALESCE(name_en, '')),
  'أ', 'ا'), 'إ', 'ا'), 'آ', 'ا'), 'ٱ', 'ا'), 'ى', 'ي'),
  'ئ', 'ي'), 'ؤ', 'و'), 'ة', 'ه'), 'ـ', ''), '  ', ' ');

CREATE VIRTUAL TABLE IF NOT EXISTS products_fts USING fts5(
  name_search,
  content='products',
  content_rowid='id',
  tokenize='unicode61 remove_diacritics 2'
);

INSERT INTO products_fts(products_fts) VALUES('rebuild');

CREATE TRIGGER IF NOT EXISTS products_fts_ai AFTER INSERT ON products BEGIN
  INSERT INTO products_fts(rowid, name_search) VALUES (new.id, new.name_search);
END;

CREATE TRIGGER IF NOT EXISTS products_fts_ad AFTER DELETE ON products BEGIN
  INSERT INTO products_fts(products_fts, rowid, name_search) VALUES ('delete', old.id, old.name_search);
END;

CREATE TRIGGER IF NOT EXISTS products_fts_au AFTER UPDATE OF name_ar, name_en ON products BEGIN
  INSERT INTO products_fts(products_fts, rowid, name_search) VALUES ('delete', old.id, old.name_search);
  INSERT INTO products_fts(rowid, name_search) VALUES (new.id,
    replace(replace(replace(replace(replace(replace(
    replace(replace(replace(replace(
      lower(COALESCE(new.name_ar, '') || ' ' || COALESCE(new.name_en, '')),
    'أ', 'ا'), 'إ', 'ا'), 'آ', 'ا'), 'ٱ', 'ا'), 'ى', 'ي'),
    'ئ', 'ي'), 'ؤ', 'و'), 'ة', 'ه'), 'ـ', ''), '  ', ' '));
END;
```

### `migrations/0029_product_name_key.sql`
```sql
-- The unit is how the shelf writes a product, not what the customer asks for: «قطرة هاي فريش 10 مل» found
-- nothing while «قطرة هاي فريش» found row 4006, and «PANADOL JOINT 24 TAB» missed while «PANADOL JOINT 24» hit. The
-- index now holds a key with the units, sizes, pack counters and dosage-form abbreviations taken out, and the
-- question is keyed the same way before it is searched. The retry that repeated a search after an empty answer is
-- gone. A dosage form is NOT a unit: «قطرة» and «جل» are what he asked for, so they stay in the key.
-- The stripping runs as staged UPDATEs because one nested replace() per word overflows SQLite's parser.
-- Reversible: DROP the triggers, DROP TABLE products_name_key.
CREATE VIRTUAL TABLE IF NOT EXISTS products_name_key USING fts5(name_key, tokenize='unicode61');

CREATE TABLE IF NOT EXISTS _name_key(rowid INTEGER PRIMARY KEY, k TEXT);
DELETE FROM _name_key;
INSERT INTO _name_key(rowid, k)
SELECT id, lower(replace(replace(replace(replace(replace(replace(replace(COALESCE(name_ar,'') || ' ' || COALESCE(name_en,''), 'أ', 'ا'), 'إ', 'ا'), 'آ', 'ا'), 'ٱ', 'ا'), 'ى', 'ي'), 'ة', 'ه'), 'ـ', '')) FROM products;
UPDATE _name_key SET k = replace(' ' || k || ' ', ' مل ', ' ');
UPDATE _name_key SET k = replace(' ' || k || ' ', ' ملي ', ' ');
UPDATE _name_key SET k = replace(' ' || k || ' ', ' مجم ', ' ');
UPDATE _name_key SET k = replace(' ' || k || ' ', ' ملجم ', ' ');
UPDATE _name_key SET k = replace(' ' || k || ' ', ' جم ', ' ');
UPDATE _name_key SET k = replace(' ' || k || ' ', ' جرام ', ' ');
UPDATE _name_key SET k = replace(' ' || k || ' ', ' كجم ', ' ');
UPDATE _name_key SET k = replace(' ' || k || ' ', ' كيلو ', ' ');
UPDATE _name_key SET k = replace(' ' || k || ' ', ' لتر ', ' ');
UPDATE _name_key SET k = replace(' ' || k || ' ', ' قرص ', ' ');
UPDATE _name_key SET k = replace(' ' || k || ' ', ' اقراص ', ' ');
UPDATE _name_key SET k = replace(' ' || k || ' ', ' أقراص ', ' ');
UPDATE _name_key SET k = replace(' ' || k || ' ', ' كبسوله ', ' ');
UPDATE _name_key SET k = replace(' ' || k || ' ', ' كبسولة ', ' ');
UPDATE _name_key SET k = replace(' ' || k || ' ', ' كبسولات ', ' ');
UPDATE _name_key SET k = replace(' ' || k || ' ', ' امبول ', ' ');
UPDATE _name_key SET k = replace(' ' || k || ' ', ' امبولات ', ' ');
UPDATE _name_key SET k = replace(' ' || k || ' ', ' أمبول ', ' ');
UPDATE _name_key SET k = replace(' ' || k || ' ', ' اكياس ', ' ');
UPDATE _name_key SET k = replace(' ' || k || ' ', ' أكياس ', ' ');
UPDATE _name_key SET k = replace(' ' || k || ' ', ' كيس ', ' ');
UPDATE _name_key SET k = replace(' ' || k || ' ', ' عبوه ', ' ');
UPDATE _name_key SET k = replace(' ' || k || ' ', ' عبوة ', ' ');
UPDATE _name_key SET k = replace(' ' || k || ' ', ' عبوات ', ' ');
UPDATE _name_key SET k = replace(' ' || k || ' ', ' علبه ', ' ');
UPDATE _name_key SET k = replace(' ' || k || ' ', ' علبة ', ' ');
UPDATE _name_key SET k = replace(' ' || k || ' ', ' علب ', ' ');
UPDATE _name_key SET k = replace(' ' || k || ' ', ' زجاجه ', ' ');
UPDATE _name_key SET k = replace(' ' || k || ' ', ' زجاجة ', ' ');
UPDATE _name_key SET k = replace(' ' || k || ' ', ' شريط ', ' ');
UPDATE _name_key SET k = replace(' ' || k || ' ', ' شرايط ', ' ');
UPDATE _name_key SET k = replace(' ' || k || ' ', ' شرائط ', ' ');
UPDATE _name_key SET k = replace(' ' || k || ' ', ' tab ', ' ');
UPDATE _name_key SET k = replace(' ' || k || ' ', ' tabs ', ' ');
UPDATE _name_key SET k = replace(' ' || k || ' ', ' tablet ', ' ');
UPDATE _name_key SET k = replace(' ' || k || ' ', ' tablets ', ' ');
UPDATE _name_key SET k = replace(' ' || k || ' ', ' cap ', ' ');
UPDATE _name_key SET k = replace(' ' || k || ' ', ' caps ', ' ');
UPDATE _name_key SET k = replace(' ' || k || ' ', ' capsule ', ' ');
UPDATE _name_key SET k = replace(' ' || k || ' ', ' capsules ', ' ');
UPDATE _name_key SET k = replace(' ' || k || ' ', ' ml ', ' ');
UPDATE _name_key SET k = replace(' ' || k || ' ', ' mg ', ' ');
UPDATE _name_key SET k = replace(' ' || k || ' ', ' gm ', ' ');
UPDATE _name_key SET k = replace(' ' || k || ' ', ' kg ', ' ');
UPDATE _name_key SET k = replace(' ' || k || ' ', ' supp ', ' ');
UPDATE _name_key SET k = replace(' ' || k || ' ', ' susp ', ' ');
INSERT INTO products_name_key(rowid, name_key)
SELECT rowid, trim(replace(replace(replace(k, '  ', ' '), '  ', ' '), '  ', ' ')) FROM _name_key;
DROP TABLE _name_key;

-- A row written after this migration gets the folded name in the key. Its units stay in the document, which is fine:
-- the question is keyed without them, and a query's words only have to be present in the row.
CREATE TRIGGER IF NOT EXISTS products_name_key_ai AFTER INSERT ON products BEGIN
  INSERT INTO products_name_key(rowid, name_key) VALUES (new.id, lower(replace(replace(replace(replace(replace(replace(replace(COALESCE(new.name_ar,'') || ' ' || COALESCE(new.name_en,''), 'أ', 'ا'), 'إ', 'ا'), 'آ', 'ا'), 'ٱ', 'ا'), 'ى', 'ي'), 'ة', 'ه'), 'ـ', '')));
END;
CREATE TRIGGER IF NOT EXISTS products_name_key_au AFTER UPDATE OF name_ar, name_en ON products BEGIN
  DELETE FROM products_name_key WHERE rowid = old.id;
  INSERT INTO products_name_key(rowid, name_key) VALUES (new.id, lower(replace(replace(replace(replace(replace(replace(replace(COALESCE(new.name_ar,'') || ' ' || COALESCE(new.name_en,''), 'أ', 'ا'), 'إ', 'ا'), 'آ', 'ا'), 'ٱ', 'ا'), 'ى', 'ي'), 'ة', 'ه'), 'ـ', '')));
END;
CREATE TRIGGER IF NOT EXISTS products_name_key_ad AFTER DELETE ON products BEGIN
  DELETE FROM products_name_key WHERE rowid = old.id;
END;
```

## ٧) قوائم الكلمات الحيادية كما هي في الكود — `src/segment.mjs`
```js
const UNITWORDS = new Set(['علبه','علب','كيس','اكياس','شريط','شرايط','زجاجه','زجاجتين','برطمان',
  'كرتونه','قرص','اقراص','كيلو','كجم','جرام','جم','لتر','ليتر','قطعه','قطع','نص','ربع','نصف']);

const GENERIC = new Set(NEUTRAL_RAW.map((t) => normName(t)));

const SUFFIX_NEUTRAL = new Set(["100مجم", "10مجم", "120مل", "500مجم", "5مجم", "5مل", "caesar", "decathlon", "defacto", "diadora", "waikiki", "ابيض", "اتش", "اجيال", "احمر", "اخضر", "ازرق", "اسود", "اشقر", "اصفر", "اظرف", "اقراص", "اكس", "الوان", "امبولات", "اندورا", "اوف وايت", "ايجل", "ايه", "بالفم", "برتقالي", "بكره", "بلس", "بلسم", "بني", "بيج", "تركواز", "ترينديول", "تصميم", "جرام", "حفاضه", "خمري", "داكن", "درجه", "ذائب", "ذهبي", "رمادي", "زيتوني", "سبراي", "سكري", "سيمون", "شامبو", "شراب", "شفرات", "عود", "غامق", "غسول", "فاتح", "فضي", "فواتح", "فوشيا", "فوطه", "كافيه", "كاكي", "كبير", "كحلي", "كير", "لبني", "للفم", "لوشن", "متعدد", "متنوعه", "متوسط", "محلول", "مرهم", "مستورد", "مضغ", "معلق", "مغلف", "مهبلي", "موديل", "موف", "ناي", "نبيتي", "نسيج", "نقط", "نيلي", "وات", "وايت", "وايكيكي", "وحده", "وردي"]);

const IDENTITY = new Set(['اكسترا','كافيين','سودوافيدرين','فورت','جونيور','ادفانس','بلص','بلس','نايت','كولد',
    'خوخ','فراوله','مانجا','ليمون','برتقال','شوكولاته','فانيلا','كراميل','عسل','تفاح','بسمتي','هندي'].map((t) => normName(t)));

const WAW_STOP = new Set(['واحد','ولو','والله','وجع','ورق','وش','ودن','واقف','وصل','وسخ','وقف','وحش','ولا','واخد','وفيه','وكان','واحدة','ويفر','وصلت','وقت','وسط','وزن','وضع','وجه','وسادة','وجبة','ويفي','وحدات','وحدة',
  'وريدي','وريد','وصفة','وصفه','وظيفة','وظيفه','وقاية','وقايه','وصف','وجنة','والد','وادي','واد','واقية','واقيه','وباء','وتد','وحمة','وسطي','وسطى','وضح','وطن','وعد','وعاء','وفير','وقود','وكيل','ولادة','ولاده','وميض','ونش','وهج','ويل','وهم']);

const FORM_WORDS = new Set(['قرص','اقراص','كبسوله','كبسولات','فيال','امبول','امبولات','شراب','مرهم',
  'قطره','قطرات','لبوس','كريم','جيل','بخاخ','سبراي','ساشيه','اكياس','شيكاره','امبوله']);

const HARD_IDENTITY = new Set(['اكسترا','فورت','ماكس','جونيور','بلص','بلس','كافيين','سودوافيدرين','سودوإيفيدرين','اطفال','رضع','ادفانس'].map((t) => normName(t)));

const COSMETIC = new Set(['ريحه','رائحه','عطر','لافندر','ياسمين','روز','ورد','ليمون','برتقال','تفاح','فانيلا','فانيليا','شوكولاته','كراميل','عسل','نعناع','بابونج','صندل','مسك','فواكه','خوخ','فراوله','مانجا','جوز','هند','بندق','لوز','زيتون','مدخن','حار','حلو','مالح'].map((t) => normName(t)));

```