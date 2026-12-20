// node cloudflare/test_gate_paths.mjs — كل مسار بيرد على العميل باقتراح منتج لازم يعدّي على الحاجز الطبي.
//
// الحاجة اللي ده بيمنعها: الحاجز كان في /live/search وlive.js بس، والصفحة الرئيسية بتدور جوه المتصفح
// (site/static-api.js)، فالحالة الخطرة كانت بترجع «لقيت ابو قوس لبن مبخر عدني» — صفر حاجز.
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const site = path.join(root, 'site');
let pass = 0; const bad = [];
const ok = (n, c, x = '') => { if (c) pass++; else bad.push(n + (x ? ' :: ' + x : '')); };
const src = (f) => readFileSync(path.join(site, f), 'utf8');

// ١) المسارات اللي بترد على العميل بمنتج: لازم كلها تنادي الحاجز
// المسارات اللي بتعرّف بحث وترجّع صفوف منتج. الملفات القديمة (static-api-light/nofold/v111) مش محمّلة
// في index.html، وstaff.js شيت التاجر مش بيرد على عميل، فبيتسجلوا مستثنيين بالسبب مش بالسكوت.
const OLD = /^static-api-(light|nofold|v111)\.js$/;
const NOT_CUSTOMER = { 'staff.js': 'شيت التاجر — مش بيرد على عميل' };
const responders = readdirSync(site).filter((f) => /\.(js|html)$/.test(f)).filter((f) => {
  if (OLD.test(f) || NOT_CUSTOMER[f]) return false;
  const s = src(f);
  return /async function doSearch|function searchOnce|live\/search/.test(s) && /products\s*:|items\s*:|\.products\b/.test(s);
});
ok('فيه مسارات رد على الأقل', responders.length > 0, responders.join(','));
for (const f of responders) ok(`${f} بيعدّي على الحاجز`, /escalate/.test(src(f)));

// ٢) صفحة المساعد الرئيسية: الحاجز قبل أول مطابقة
const sa = src('static-api.js');
ok('static-api.js: gateCheck معرّفة', /async function gateCheck/.test(sa));
ok('static-api.js: gateCheck بتسأل /live/gate', /\/live\/gate\?raw=/.test(sa));
const ds = sa.indexOf('async function doSearch');
const call = sa.indexOf('await gateCheck(qRaw)', ds);
const firstMatch = sa.indexOf('searchIds(', ds);
ok('static-api.js: الحاجز جوه doSearch', ds > 0 && call > ds, `doSearch=${ds} call=${call}`);
ok('static-api.js: الحاجز قبل أول مطابقة', call > 0 && firstMatch > 0 && call < firstMatch, `call=${call} firstMatch=${firstMatch}`);
ok('static-api.js: الحاجز بيرجع صفر منتجات', /_gate && _gate\.escalate\) return \{products: \[\]/.test(sa));
ok('static-api.js: تعذّر الشبكة = صفر أدوية', /_gate\.unknown/.test(sa));

// ٣) الـworker: مسار الحاجز العام موجود وبيقرا الجملة
const wrk = readFileSync(path.join(root, 'src/index.js'), 'utf8');
ok('worker: /live/gate موجود', wrk.includes("path === '/live/gate'"));
ok('worker: /live/gate بيقرا raw الأول', /live\/gate[\s\S]{0,400}searchParams\.get\('raw'\)\s*\|\|/.test(wrk));
ok('worker: /live/gate مابيرجّعش منتجات', /live\/gate[\s\S]{0,900}items/.test(wrk) === false);


// ٤) مسار المساعد الصوتي: /assistant/voice هو اللي صفحة voice2.js بتسأله فعلاً، والحاجز لازم يقف قبله.
ok('worker: /assistant/voice فيه الحاجز', /assistant\/voice[\s\S]{0,2500}escalationFor\(env, gateSaid\)/.test(wrk));
ok('worker: حاجز الصوت على نص التسجيل', /escalationFor\(env, String\(ex\.transcript/.test(wrk));
ok('worker: رد الحاجز صفر اقتراحات', /suggestions: \[\], results: \[\], items: \[\], held: \[\], recommendations: \[\]/.test(wrk));

// ٥) قرار كريم (٢٠ ديسمبر): المساعد يرشّح عادي وميقولش «استشير دكتور» كمنع. البوابة متغير بيئة:
//    off (افتراضي) = ترشيح عادي · warn = ترشيح + سطر · block = صفر اقتراحات.
ok('worker: GATE_MODE موجود', /GATE_MODE\s*=\s*String\(env\.GATE_MODE/.test(wrk));
ok('worker: الافتراضي off (ترشيح عادي)', /env\.GATE_MODE \|\| 'off'/.test(wrk));
ok('worker: block لسه متاح', /GATE_MODE === 'block'/.test(wrk));
ok('worker: warn بيضيف سطر مش بيمنع', /gateWarn && r && !r\.error/.test(wrk));

// ٦) جملة مفيهاش اسم منتج: الرد مايقولش «لقيت». القاعدة حتمية في الـworker، مش في الـprompt.
ok('worker: قاعدة «مفيش اسم = مفيش لقيت»', /reason === 'name' \|\| h\.reason === 'not_available'/.test(wrk));
ok('worker: الصفوف بتتشال في الحالة دي', /r\.held = \[\];/.test(wrk));

// ٧) طبقة الأعراض متوصلة بمسار المساعد: العَرَض بيرشح من قسمه، واللي مالوش قسم مايخترعش قسم.
ok('worker: symptomFor متوصلة', /symptomFor\(env, said\)/.test(wrk));
ok('worker: صفوف القسم من الكتالوج', /async function symptomRows/.test(wrk));
ok('worker: قسم الأعراض = ?1', /WHERE category = \?1 AND in_stock = 1/.test(wrk));
ok('worker: «مفيش قسم محدد» موجودة', /مفيش قسم محدد للحالة دي/.test(wrk));
ok('worker: سطر التحذير للأربع بس', /const FOUR = new Set\(\['S037', 'S039', 'S043', 'S044'\]\)/.test(wrk));
if (bad.length) { console.log(bad.length + ' فشل'); for (const b of bad) console.log('  ' + b); process.exit(1); }
console.log(pass + ' فحص نجحوا — ALL PASS');
