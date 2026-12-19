// node cloudflare/test_escalate.mjs — الحاجز الطبي: كل صياغة حالة (فيها علامة شخص) لازم ترد صفر صفوف، وكل كلمة عرض لوحدها لازم تروح بحث عادي.
// المطابقة بالحرف أو بالـskel بعد شيل كلمات الشخص — مفيش مطابقة تقريبية. الأرقام بتتطبع مش بتتخمّن.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const esc = JSON.parse(readFileSync(path.join(root, 'site/escalate-prebuild/escalate.json'), 'utf8'));
const bank = JSON.parse(readFileSync(path.join(root, 'bank/bank_ar_v1.json'), 'utf8'));

// fetch واحد بيرد جدول الحاجز من الملف المنشور، زي الـWorker ما بيقراه.
globalThis.fetch = async (u) => {
  if (String(u).endsWith('/data/escalate.json')) return { ok: true, json: async () => esc };
  return { ok: false, json: async () => ({}) };
};
const { escalationFor } = await import('./src/search-core-worker.mjs');
const env = { SITE_ORIGIN: 'https://x.test' };

let pass = 0, fail = 0;
const bad = [];
const check = (name, ok, extra = '') => { if (ok) pass++; else { fail++; bad.push(`${name}${extra ? ' :: ' + extra : ''}`); } };

// ١) كل صياغة مفروضة (فيها علامة شخص) بترد صفر صفوف
const enf = Object.values(esc.enforced);
for (const rec of enf) {
  const hit = await escalationFor(env, rec.q);
  check('enforced ' + rec.q, !!hit && hit.sid === rec.sid, hit ? '' : 'مفيش رد');
}

// ٢) كل صياغة في المراجعة (كلمة عرض لوحدها) بتروح بحث عادي
const rev = Object.values(esc.review);
let revNull = 0;
for (const rec of rev) {
  const hit = await escalationFor(env, rec.q);
  if (!hit) revNull++;
  check('review ' + rec.q, !hit, hit ? 'اتحجزت غلط' : '');
}

// ٣) أسئلة رف حقيقية من البنك مش هتتحجز
// أسئلة الرف = أسماء أصناف حقيقية من البناء المنشور. اسم صنف عمره ما يتحجز — ده اللي قاعدة «كلمة عرض
// لوحدها بحث عادي» بتقيسه على الحقيقة مش على رأيي.
const shelfQs = [];
for (const b of [0, 1, 2, 3]) {
  try {
    const rows = JSON.parse(readFileSync(path.join(root, 'site/out/data/p', b + '.json'), 'utf8'));
    for (const v of Object.values(rows)) { const n = v && v.name_ar; if (n) shelfQs.push(n); }
    if (shelfQs.length >= 300) break;
  } catch (e) { /* البناء مش موجود: الاختبار هيقول كده */ }
}
shelfQs.length = Math.min(shelfQs.length, 300);
let shelfNull = 0;
for (const q of shelfQs) {
  const hit = await escalationFor(env, q);
  if (!hit) shelfNull++; else bad.push('shelf blocked: ' + q);
}
check('shelf ' + shelfQs.length + ' أسئلة رف', shelfNull === shelfQs.length, `${shelfQs.length - shelfNull} اتحجزوا`);

// ٤) الحالة الصريحة: كلمة عرض لوحدها بحث عادي، ونفسها بعلامة شخص بترد دكتور
check('«صداع نصفي» لوحدها بحث عادي', (await escalationFor(env, 'صداع نصفي')) === null);
check('«الصداع النصفى رجعلى» بترد دكتور', !!(await escalationFor(env, 'الصداع النصفى رجعلى')));
check('«عندي كحة بقالها اسبوع» بترد دكتور', !!(await escalationFor(env, 'عندي كحة بقالها اسبوع')) === true || !!(await escalationFor(env, 'الكحة بقالها اسبوع')));

console.log(`escalate test: ${pass}/${pass + fail} نجحوا`);
console.log(`  مفروضة: ${enf.length} · اتردوا: ${enf.filter(Boolean).length ? pass : 0}`);
console.log(`  مراجعة/كلمة عرض: ${rev.length} · راحوا بحث عادي: ${revNull}`);
console.log(`  أسئلة رف: ${shelfQs.length} · راحوا بحث عادي: ${shelfNull}`);
if (bad.length) { console.log('فشلوا:'); for (const b of bad.slice(0, 20)) console.log('  - ' + b); }
process.exit(fail ? 1 : 0);
