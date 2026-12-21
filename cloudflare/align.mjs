// محاذاة الرد بالبنود — المستخرجة عشان اختبار الغرس يقيس **نفس** الدالة،
// مش نسخة تانية (المحاذاة كدبت ٤ مرات قبل كده، والنسخة التانية بتكدب لوحدها).
export function assignLines(c, multi, overlap) {
  // محاذاة بأفضل تطابق مش بالترتيب الأعمى: كل بند ياخد أفضل سطر متاح (overlap ≥0.5).
  // سطر زيادة (بند اتقسم) بيتبلع كجزء، ومايزحلقش اللي بعده. بند مالوش سطر = unaligned مش ضايع.
  // محاذاة بأعلى تطابق على مستوى الجملة كلها (مش جشع بالترتيب) — الجشع بالترتيب كان
  // بياخد سطر بند ويحرم بند تاني، فبنود كتير كانت بتطلع «بدون سطر» وهي متقطعة صح.
  // المفتاح مقطوعة الجملة اللي المستخدم قالها (it.line) لأن المحرك بينضّف q.
  const pairs = [];
  for (let k = 0; k < c.items.length; k++) {
    const it = c.items[k];
    for (let j = 0; j < multi.length; j++) {
      const sc = Math.max(overlap(it.name_ar, multi[j].q), it.line ? overlap(it.line, multi[j].q) : 0);
      if (sc >= 0.5) pairs.push([sc, k, j]);
    }
  }
  pairs.sort((a, b) => b[0] - a[0]);
  const assign = new Map();
  const used = new Set();
  for (const [, k, j] of pairs) { if (assign.has(k) || used.has(j)) continue; assign.set(k, multi[j]); used.add(j); }
  // لما عدد السطور = عدد البنود بالظبط، الترتيب هو المحاذاة الصح: التقطيع بيحافظ على
  // الترتيب، والتطابق بالنص بيفشل على البنود القصيرة اللي بتندمج في سطر جارها.
  // **الأولوية القصوى: مواضع الحروف (start/end) اللي الرد بيرجّعها.** بند المصفوفة له موضع
  // معروف في نص الجملة (بنلاقي سطره بالبحث المتتابع)، والسطر بيرجّع موضعه — فالمحاذاة تداخل
  // حرفي، قطعية حتى لو بند سقط أو بند اتقسم.
  const mspans = (() => { let cur = 0; return c.items.map((it) => {
    let i = c.text.indexOf(it.line, cur);
    if (i < 0) { const t2 = String(it.line).split(/\s+/).slice(0, 2).join(' '); if (t2) i = c.text.indexOf(t2, cur); }
    if (i < 0) return null;
    const e = i + String(it.line).length; cur = e; return { s: i, e };
  }); })();
  // **المحاذاة بالمواضع لما تتوفر، والباقي بالتداخل النصي — ممنوع الترتيب الأعمى.**
  // الترتيب الأعمى هو اللي كان بيزوّر «غلط» لما بند يسقط أو يتقسم.
  const offLines = multi.filter((m) => Number.isInteger(m.start) && Number.isInteger(m.end));
  let aligned = false;
  if (offLines.length && mspans.length && mspans.some(Boolean)) {
    aligned = true;
    assign.clear();
    const taken = new Set();
    for (const m of offLines) {
      let best = -1, bestOv = 0;
      for (let k = 0; k < mspans.length; k++) {
        if (!mspans[k] || taken.has(k)) continue;
        const ov = Math.min(m.end, mspans[k].e) - Math.max(m.start, mspans[k].s);
        if (ov > bestOv) { bestOv = ov; best = k; }
      }
      if (best >= 0) { assign.set(best, m); taken.add(best); }
    }
    // السطور اللي مالهاش موضع: تتداخل نصيًا مع بند لسه فاضي، بحد ٠.٣٤ (مش ٠.٥ — السطر بيبقى أطول).
    for (const m of multi) {
      if (assign.size && [...assign.values()].includes(m)) continue;
      let best = -1, bestSc = 0.34;
      for (let k = 0; k < c.items.length; k++) {
        if (taken.has(k)) continue;
        const sc = overlap(c.items[k].line || c.items[k].name_ar, m.q);
        if (sc > bestSc) { bestSc = sc; best = k; }
      }
      if (best >= 0) { assign.set(best, m); taken.add(best); }
    }
  }
  // **بعدها رقم البند اللي الرد نفسه بيرجعه** (item_index): محاذاة قطعية، صفر تشابه.
  // **مهم:** فرع المواضع الأولوية القصوى — `item_index` مايمسحوش. كان بيمسحه،
  // فالمحاذاة بترجع للترتيب وتنسب سطر منتج لبند تاني (١٥ «غلط» وهمي).
  if (!aligned && multi.some((m) => Number.isInteger(m.item_index))) {
    assign.clear();
    for (const m of multi) if (Number.isInteger(m.item_index)) assign.set(m.item_index, m);
  } else if (!aligned && multi.length === c.items.length) { assign.clear(); for (let k = 0; k < c.items.length; k++) assign.set(k, multi[k]); }
  return assign;
}
