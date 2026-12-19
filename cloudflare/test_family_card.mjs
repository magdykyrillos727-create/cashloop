// كارت العيلة: الباندل بيرجّع `families` في كل رد بحث، والـWorker بقى بيرجّعها في رد البحث الصوتي كمان،
// والصفحة والمساعد لازم يرسموه.
//
// القاعدة اللي كيرلس طلبها: الكارت يظهر بس لما العيلة فيها أكتر من صنف فعلاً - كارت لصنف لوحده ضوضاء. والضغط
// عليه بيفتح أصناف العيلة. الفحص ده بيقرا الملفين اللي البناء بينشرهم ويتأكد إن الحقل بيترسم في الاتنين، وإن
// شرط «أكتر من صنف» مكتوب، وإن الكارت مش بيظهر لصنف مالوش عيلة.
//
//   node cloudflare/test_family_card.mjs
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const here = dirname(fileURLToPath(import.meta.url));
// حزمة التسليم بتتشحن من غير site/out (مستثنى في .gitignore، وده صح): من غير بناء، الفحص بيقول اللي ناقص
// ويمشي بدل ما يقع. سويت أحمر على حزمة نضيفة بيعلّم الناس يتجاهلوا الأحمر.
if (!existsSync(join(here, 'site', 'out'))) {
  console.log('needs a build — skipped: site/out is not here (run: python3 site/build.py && ./site/assemble.sh)');
  process.exit(0);
}

const OUT = join(here, 'site', 'out');
const page = readFileSync(join(here, 'site', 'index.html'), 'utf8');
const live = readFileSync(join(here, 'site', 'live.js'), 'utf8');

const out = [];
let failed = 0;
const check = (name, ok, extra = '') => { if (!ok) failed++; out.push(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ' - ' + extra : ''}`); };

// 1. الصفحة: بترسم `res.families`، وبس للعيل اللي فيها أكتر من صنف.
check('the storefront reads the families the bundle returns', /res\.families/.test(page) && /famList=/.test(page));
check('it draws a card only for a family with more than one item', /filter\(\(\[,v\]\)=>v&&Number\(v\.count\)>1\)/.test(page));
check('the card carries the name, the count and the price range',
  /class="card fam"/.test(page) && /fmt\(from\)/.test(page) && /famhd/.test(page));
// الكارت بقى صف أصناف: صورة + تصنيف + سعر + «+». زرار «شوف الأصناف» اتشال لأنه مكان بيفتح حاجة.
check('the card is a strip of the family\'s items with a + on each', /famstrip/.test(page) && /famplus/.test(page) && /famAdd/.test(page));
check('there is no «see the items» button on the family card', !/شوف الأصناف'/.test(page) && !/onclick="doSearch\('\$\{esc\(k\)/.test(page));

// 2. المساعد: الكارت من نفس رد البحث، من غير أي طلب زيادة. الـWorker بيحسب العيل من ملف العيل نفسه
// (data/families.json) وبيحطها على الرد، والصفحة بترسمها. الطلب الزياد لكل كلمة هو اللي كسر عدّ الكروت قبل كده.
const worker = readFileSync(join(here, 'src', 'index.js'), 'utf8');
check('the assistant draws the same strip', /lv-family-strip/.test(live) && /lv-family-plus/.test(live) && /batch\.family/.test(live));
check('it reads the families off the search answer itself', /result\.families/.test(live) && /families: j\.families/.test(live));
check('and it asks for nothing extra to get them', !/\/search\?q=/.test(live.replace(/\/live\/search\?q=/g, '')));
check('the Worker puts families on /live/search', /familyCardsFor\(await loadFamilies\(env\), outItems\)/.test(worker));
check('the Worker builds them from the family file the page uses', /\/data\/families\.json/.test(worker) && /function familyCardsFor/.test(worker));
check('a family with one row on screen gets no card', /arr\.length < 2\) continue/.test(worker) && /Number\(v\.count\) < 2/.test(live));

// 3. Runtime: the real bundle returns families for a name that has siblings, and none for a lone row.
const store = new Map();
const localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
const fetchStub = async (u) => {
  const p = String(u).split('?')[0];
  try { return new Response(readFileSync(join(OUT, p), 'utf8'), { status: 200, headers: { 'content-type': 'application/json' } }); }
  catch (e) { return Response.json({}); }
};
const sb = {
  localStorage, fetch: fetchStub, console, setTimeout, clearTimeout, URLSearchParams, Map, Set, Promise, JSON, Object, Array, String, Number, Error, Date, Math, RegExp, isFinite,
  encodeURIComponent, decodeURIComponent, Response, Request, Headers, AbortController,
  location: { href: 'https://cashloop.pages.dev/', hash: '', origin: 'https://cashloop.pages.dev' },
  document: { querySelector: () => null, querySelectorAll: () => [], addEventListener: () => {}, createElement: () => ({ style: {}, appendChild() {} }), body: { appendChild() {} }, head: { appendChild() {} } },
  navigator: { userAgent: 'node-test' }, addEventListener: () => {},
};
sb.window = sb; sb.globalThis = sb;
vm.runInContext(readFileSync(join(OUT, 'static-api.js'), 'utf8'), vm.createContext(sb), { filename: 'static-api.js' });

const fam = async (q) => {
  const r = await sb.fetch('/api/search?q=' + encodeURIComponent(q));
  const b = await r.json();
  return b.families || {};
};
const banadol = await fam('بنادول');
const multi = Object.values(banadol).filter((v) => Number(v.count) > 1);
check('the live bundle returns families for «بنادول»', Object.keys(banadol).length >= 5, `${Object.keys(banadol).length} cards`);
check('and the ones it returns carry more than one item', multi.length >= 1, `${multi.length} of ${Object.keys(banadol).length} have siblings`);

const lone = await fam('بيتزا زنجر');
const loneMulti = Object.values(lone).filter((v) => Number(v.count) > 1);
check('a row with no siblings has no card to draw', loneMulti.length === 0, `${loneMulti.length} multi cards`);

for (const l of out) if (l.startsWith('FAIL')) console.log(l);
console.log(`\n${out.length - failed}/${out.length} checks passed`);
process.exit(failed ? 1 : 0);
