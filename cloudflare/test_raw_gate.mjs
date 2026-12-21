// node cloudflare/test_raw_gate.mjs — الحاجز الطبي بيقرا جملة العميل (raw) مش نص الموديل المستخرج.
//
// العيب اللي ده بيمنعه: العميل قال «عندي صداع نصفي»، الموديل استخرج «صداع نصفي» (بيسقط «عندي»)،
// والصفحة بعتت المستخرج بس. وبقاعدة «كلمة عرض لوحدها = بحث عادي» الحاجز مافيش، فالصفحة ورّت منتجات.
// الفحص ده بيمشي على نفس مسار الصوت: نداء /live/search بنفس الشكل اللي الصفحة بتبعته.
const API = process.env.CASHLOOP_API || 'https://cashloop-api.cashloop.workers.dev';
// **التوكن من البيئة بس.** كان فيه توكن مكتوب جوّه الملف وبيت — فكل النداءات بترجع 401
// والاختبار «بيفشل» وهو أصلًا مش بيوصل. ومفيش قيمة افتراضية: الغياب بيوقف الاختبار برسالة.
const TOKEN = process.env.LIVE_TOKEN;
// **غياب التوكن = SKIP مش فشل.** الاختبار مش قادر يوصل، وده مش عيب في الكود المختبر.
// الاختبار الأحمر على حاجة مش موجودة بيعلّم الناس يتجاهلوا الأحمر.
if (!TOKEN) { console.log('SKIP test_raw_gate — LIVE_TOKEN مش في البيئة'); process.exit(0); }
const H = { authorization: 'Bearer ' + TOKEN };

let pass = 0; const bad = [];
const ok = (n, c, x = '') => { if (c) pass++; else bad.push(n + (x ? ' :: ' + x : '')); };

async function search(q, raw) {
  const u = API + '/live/search?q=' + encodeURIComponent(q) + (raw ? '&raw=' + encodeURIComponent(raw) : '');
  const r = await fetch(u, { headers: H });
  const j = await r.json().catch(() => ({}));
  return { status: r.status, esc: !!j.escalate, items: (j.items || []).length, say: j.say || '', route: j.route || '' };
}

const SENT = 'عندي صداع نصفي';
const CASES = [
  { raw: SENT, q: 'صداع نصفي' },
  { raw: SENT, q: 'صداع' },
  { raw: 'عندي كحة بقالها اسبوع', q: 'كحة' },
];

const withRaw = [];
for (const c of CASES) {
  const r = await search(c.q, c.raw);
  withRaw.push({ ...c, ...r });
  ok(`«${c.raw}» عبر مسار الصوت (q=${c.q}) بترجع escalate`, r.esc, JSON.stringify(r));
  ok(`«${c.raw}» بترجع صفر صفوف`, r.items === 0, 'items=' + r.items);
}

// التحكم: نفس الجملة من غير raw — بيسجل الفرق مش بيفشّل البناء، لأن ده هو العيب اللي raw بيمنعه.
const control = await search('صداع نصفي', '');
console.log('control (q=صداع نصفي بدون raw):', JSON.stringify(control));

// سؤال عادي لازم يفضل شغال
const normal = await search('مشروب ساقع', 'مشروب ساقع');
ok('«مشروب ساقع» لسه بترجع منتجات', !normal.esc && normal.items > 0, JSON.stringify(normal));

console.log(JSON.stringify(withRaw, null, 1));
if (bad.length) { console.log(bad.length + ' فشل'); for (const b of bad) console.log('  ' + b); process.exit(1); }
console.log(pass + ' فحص نجحوا — ALL PASS');
