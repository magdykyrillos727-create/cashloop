#!/usr/bin/env node
// حاجز الأعراض الخطرة: بيحوّل صياغات العَرَض اللي escalate:true في البنك لملف ثابت بيتنشر مع الموقع.
//
//   node scripts/build_escalate.mjs
//
// القاعدة (قرار ١٩ ديسمبر): المطابقة **بالحرف أو بالـskel** بعد شيل كلمات الشخص (عندي/حاسس/بقالي/بقالها/
// من/في/رجعلي/معايا)، ومفيش مطابقة تقريبية. وكلمة عرض لوحدها من غير علامة شخص = بحث عادي، فالصياغات
// اللي مفيهاش علامة شخص بتتحفظ في الملف بـenforced:false للمراجعة، ومش بتوقف بحث.
//
// المخرج: site/escalate-prebuild/escalate.json → assemble.sh بينسخه لـ out/data/escalate.json.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const bank = JSON.parse(readFileSync(join(root, 'bank', 'bank_ar_v1.json'), 'utf8'));

const fold = (s) => String(s || '')
  .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, '')
  .replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/[ىئ]/g, 'ي').replace(/ؤ/g, 'و')
  .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
  .replace(/\s+/g, ' ').trim();
// كلمات الشخص: بتتشال من السؤال والمرشح قبل المقارنة
const PERSONAL = ['عندي', 'عندى', 'حاسس', 'حاسه', 'بقالي', 'بقالى', 'بقالها', 'بقاله', 'بقى لي', 'بقى لى', 'رجعلي', 'رجعلى', 'معايا', 'فيا', 'فيني', 'من', 'في', 'بكح', 'بوجعني', 'بيوجعني', 'وجعني'];
// علامات الشخص اللي بتخلي الصياغة «حالة» مش «كلمة عرض»: ضمير/فعل شخصي. «من» و«في» لوحدهم مش علامة —
// «صداع نصفي» فيها «في» جوه الكلمة، ومش حالة شخصية.
const STRONG = ['عندي', 'عندى', 'حاسس', 'حاسه', 'بقالي', 'بقالى', 'بقالها', 'بقاله', 'رجعلي', 'رجعلى', 'معايا', 'فيني', 'فيا', 'بكح', 'بوجعني', 'بيوجعني', 'وجعني', 'بقى لي', 'بقى لى'];
const MARKER = new RegExp('(?:^|\\s)(?:' + STRONG.join('|') + ')(?:\\s|$)');
const skel = (s) => fold(s).split(' ').filter((w) => w && !PERSONAL.includes(w)).join(' ');

const enforced = {};
const review = {};
let escTotal = 0;
for (const s of bank.symptoms || []) {
  if (!s.escalate) continue;
  escTotal++;
  const q = String(s.q || '').trim();
  if (!q) continue;
  const k = skel(q);
  if (!k) continue;
  const rec = { q, sid: s.sid, symptom: s.symptom || '', red_flag: s.red_flag || '', targets: s.targets || [] };
  const words = k.split(' ').filter(Boolean);
  // الحاجز بيتفعل لو فيه علامة شخص بكلمة كاملة، والـskel فيه كلمة محتوى (مش كلمة عامة زي «اسبوع» لوحدها).
  const strong = MARKER.test(fold(q));
  const contentful = words.length >= 2 || (words.length === 1 && words[0].length >= 5 && !['اسبوع', 'شهر', 'يومين', 'تلات', 'ايام'].includes(words[0]));
  // المفتاح بيتخزن بالشكل اللي العميل بيقوله: مرة بالـ«ال» ومرة من غيرها. «الصداع النصفي» في الجدول،
  // والعميل بيقول «عندي صداع نصفي» — نفس الحالة، لازم يتقفلوا بنفس المفتاح.
  if (strong && contentful) {
    enforced[k] = rec;
    const bare = k.split(' ').map((w) => w.replace(/^ال/, '')).join(' ');
    if (bare && bare !== k) enforced[bare] = rec;
  }
  else review[k] = { ...rec, enforced: false };
}

const out = {
  version: bank.version,
  needs_marker: true,
  markers: STRONG,
  note: 'حاجز طبي: صياغات عَرَض escalate:true فيها علامة شخص. enforced = بتوقف البحث وترد «استشير دكتور» بصفر صفوف. review = للمراجعة بس ومش بتوقف بحث (كلمة عرض لوحدها = بحث عادي).',
  enforced,
  review,
};
mkdirSync(join(root, 'site', 'escalate-prebuild'), { recursive: true });
writeFileSync(join(root, 'site', 'escalate-prebuild', 'escalate.json'), JSON.stringify(out, null, 1));
console.log(`escalate: ${escTotal} عَرَض · enforced ${Object.keys(enforced).length} · للمراجعة ${Object.keys(review).length}`);
