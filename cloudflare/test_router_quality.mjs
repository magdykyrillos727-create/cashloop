// ٢٠٠ رسالة: صفر رفض · ≤ ١٠٪ بحث على كلام · ≥ ٩٥٪ خدمة صح.
//
//   node cloudflare/test_router_quality.mjs
//
// الرسايل هنا مكتوبة بالمصري على نمط اللي بيتقال في الشات/الصوت، مش مسجّلة من عملاء حقيقيين — ده مذكور
// في التقرير. الشرط الأول اللي مبيتاوش: **صفر رفض** — مفيش رسالة ترجع خطأ أو 4xx/5xx.
import { readdirSync, readFileSync, rmSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
import worker from './src/index.js';

const here = dirname(fileURLToPath(import.meta.url));
const OUT = join(here, 'site', 'out');
if (!existsSync(join(OUT, 'static-api.js'))) {
  console.log('needs a build — skipped: site/out is not here (run: python3 site/build.py && ./site/assemble.sh)');
  process.exit(0);
}
globalThis.fetch = async (url) => {
  const p = String(url).replace(/^https?:\/\/[^/]+/, '').split('?')[0];
  try { return new Response(readFileSync(join(OUT, p), 'utf8'), { status: 200, headers: { 'content-type': 'application/json' } }); }
  catch { return new Response('{}', { status: 404, headers: { 'content-type': 'application/json' } }); }
};

const FILE = '/tmp/cashloop-router.db';
rmSync(FILE, { force: true });
const db = new Database(FILE);
for (const f of readdirSync(join(here, 'migrations')).filter((x) => x.endsWith('.sql')).sort()) db.exec(readFileSync(join(here, 'migrations', f), 'utf8'));
const stmt = (sql) => { let a = []; const st = { bind(...x) { a = x; return st; }, async first() { return db.prepare(sql).get(...a) ?? null; }, async all() { return { results: db.prepare(sql).all(...a) }; }, async run() { return { success: true, meta: db.prepare(sql).run(...a) }; } }; return st; };
const env = { DB: { prepare: stmt }, SEARCH_CORE: '1', SITE_ORIGIN: 'https://cashloop.test', LIVE_TEST: '1' };
const call = async (method, path, body, headers = {}) => {
  const res = await worker.fetch(new Request('https://cashloop.test' + path, { method, headers: { 'content-type': 'application/json', ...headers }, body: body ? JSON.stringify(body) : undefined }), env);
  return { status: res.status, body: await res.json().catch(() => ({})) };
};
const reg = await call('POST', '/api/auth/register', { phone: '01000000004', name: 'اختبار', password: 'pass1234' });
const H = { authorization: 'Bearer ' + reg.body.token };
const ask = async (q) => (await call('GET', '/live/search?q=' + encodeURIComponent(q), null, H)).body;

const TALK = ['ازيك', 'صباح الخير', 'مساء الخير', 'شكرا', 'متشكر جدا', 'تسلم', 'مين انت', 'اسمك ايه', 'بتعمل ايه',
  'فاهم عربي', 'مش سامعك', 'قول تاني', 'وضحلي', 'كرر', 'ايوه', 'تمام', 'ماشي', 'خلاص', 'استنى لحظة', 'ثانية',
  'الجو حر', 'الدنيا برد', 'اخبارك ايه', 'عامل ايه', 'بخير الحمد لله', 'كلامك حلو', 'انت كويس', 'معلش', 'اسف',
  'عايز اشكرك', 'ربنا يخليك', 'باي', 'سلام', 'حد معايا', 'انت مين', 'ازيك يا صاحبي', 'صباح الفل', 'تصبح على خير',
  'انا مستعجل', 'مش فاهم', 'ايه ده', 'ليه كده', 'ازاي', 'فين انا', 'بتسمعني', 'الصوت واصل', 'كلامي واضح',
  'تجربة', 'حلو', 'سيئة', 'هشتكي', 'مدير فين', 'مسؤول', 'بسرعة', 'دلوقتي', 'بكرة', 'امتى', 'ليه'];
const SERVICE = ['التوصيل بكام', 'التوصيل كام', 'الشحن بكام', 'الباقة الشهرية بكام', 'الباقة فيها ايه', 'الفاتورة فين',
  'فاتورتي', 'المحفظة فيها كام', 'رصيد المحفظة', 'الكاش باك كام', 'الكاش باك فين', 'الاوردر وصل امتى', 'طلبي فين',
  'طلبي اتأخر', 'عايز ارجع المنتج', 'الارجاع ازاي', 'الاسترجاع امتى', 'الفرع فين', 'مواعيد العمل', 'بتفتحوا امتى',
  'واتساب نمبركم', 'رقم التليفون', 'عايز اشتكي', 'الشكوى', 'الخصم', 'الكوبون', 'كود الخصم', 'العنوان بتاعكم',
  'موقعكم', 'التطبيق', 'الباسورد', 'حسابي', 'التوصيل مجاني', 'التوصيل لحد فين', 'مناطق التوصيل', 'وقت التوصيل',
  'الدفع كاش', 'فيزا', 'فودافون كاش', 'انستا باي', 'تحويل', 'استلام من الفرع', 'البيك اب', 'شحن مجاني',
  'الباقة بتخلص امتى', 'الاشتراك', 'الغاء الطلب', 'تعديل الطلب', 'الطلب اتلغي', 'المندوب فين', 'المندوب اتأخر',
  'الشكوى بتاعت امبارح', 'فاتورة الشهر', 'المحفظة اتقفلت', 'الكاش باك اتأخر', 'العرض', 'اوفر', 'كوبون خصم'];
const NEED = ['حاجة للصداع', 'حاجة للبرد', 'حاجة للكحة', 'حاجة للمعدة', 'حاجة للاسنان', 'عايز دوا', 'محتاج حاجة',
  'عايز حاجة للزور', 'حاجة للسخونية', 'حاجة للاسهال', 'حاجة للامساك', 'حاجة للحموضة', 'حاجة للحساسية', 'حاجة للنوم',
  'حاجة للضغط', 'حاجة للسكر', 'حاجة للعين', 'حاجة للاذن', 'حاجة للجلد', 'حاجة للشعر', 'محتاج حاجة للاطفال',
  'حاجة للفيتامينات', 'حاجة للعضم', 'حاجة للركبة', 'حاجة للظهر', 'عايز حاجة للصداع النصفي', 'عندك حاجة للبرد',
  'فين حاجة للكحة', 'محتاج دوا للصداع', 'عايز حاجة تنيمني', 'حاجة توقف الاسهال', 'حاجة للحرقان', 'حاجة للزكام',
  'حاجة للالتهاب', 'حاجة للفطريات', 'حاجة للقشرة', 'حاجة للثة', 'حاجة للبواسير', 'حاجة للدوخة', 'حاجة للارق'];

const products = [];
for (const b of readdirSync(join(OUT, 'data', 'p')).filter((f) => f.endsWith('.json')).sort()) {
  const rows = JSON.parse(readFileSync(join(OUT, 'data', 'p', b), 'utf8'));
  for (const id of Object.keys(rows)) {
    const n = String(rows[id].name_ar || '').trim();
    if (n.split(/\s+/).length >= 2 && !/\d/.test(n)) products.push(n.split(/\s+/).slice(0, 2).join(' '));
    if (products.length >= 300) break;
  }
  if (products.length >= 300) break;
}
const PRODUCT = products.slice(0, 40);

const MSGS = [
  ...TALK.map((q) => ({ q, kind: 'talk' })),
  ...SERVICE.map((q) => ({ q, kind: 'service' })),
  ...PRODUCT.map((q) => ({ q, kind: 'product' })),
  ...NEED.map((q) => ({ q, kind: 'need' })),
];

const SERVICE_WORDS = /توصيل|باقة|فاتورة|فاتورتي|محفظة|رصيد|كاش\s*باك|اوردر|أوردر|طلبي|ارجاع|إرجاع|استرجاع|فرع|مواعيد|واتساب|تليفون|شكوى|شكوت|خصم|كوبون|عنوان|موقع|تطبيق|باسورد|حساب|فيزا|فودافون|انستا|تحويل|استلام|بيك|شحن|اشتراك|الغاء|إلغاء|مندوب|عرض|اوفر|أوفر/;

let refused = 0;
let talkSearched = 0;
let serviceOk = 0;
let productOk = 0;
const badTalk = [];
const badService = [];
for (const m of MSGS) {
  const r = await ask(m.q);
  if (!r || r.error || r.count === undefined) { refused++; continue; }
  const route = r.route || '';
  if (m.kind === 'talk') {
    if (route === 'search' || route === 'search_weak') { talkSearched++; badTalk.push(`${m.q} → ${route}`); }
  }
  if (m.kind === 'service') {
    const line = String(r.say || r.ask || '');
    const ok = route === 'talk' && SERVICE_WORDS.test(line);
    if (ok) serviceOk++; else badService.push(`${m.q} → ${route} · ${line.slice(0, 40) || '(بدون رد)'}`);
  }
  if (m.kind === 'product' && (r.items || []).length > 0) productOk++;
}

const talkPct = Math.round((talkSearched / TALK.length) * 1000) / 10;
const servicePct = Math.round((serviceOk / SERVICE.length) * 1000) / 10;
console.log(`\nرسايل: ${MSGS.length} (كلام ${TALK.length} · خدمة ${SERVICE.length} · منتج ${PRODUCT.length} · نية ${NEED.length})`);
console.log(`رفض: ${refused}`);
console.log(`بحث على كلام: ${talkSearched}/${TALK.length} = ${talkPct}% (المطلوب ≤ 10%)`);
console.log(`خدمة صح: ${serviceOk}/${SERVICE.length} = ${servicePct}% (المطلوب ≥ 95%)`);
console.log(`منتج لقى صفوف: ${productOk}/${PRODUCT.length}`);
if (badTalk.length) console.log('كلام راح بحث:\n  ' + badTalk.slice(0, 8).join('\n  '));
if (badService.length) console.log('خدمة غلط:\n  ' + badService.slice(0, 8).join('\n  '));
let failed = 0;
if (refused > 0) failed++;
if (talkPct > 10) failed++;
if (servicePct < 95) failed++;
console.log(failed ? `\n${failed} شرط مش متحقق` : '\nall checks passed');
process.exit(failed ? 1 : 0);
