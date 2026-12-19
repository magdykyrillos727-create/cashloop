// المساعد والمتجر لازم يدّوا نفس نتيجة «سيفن».
//
// المتجر بيرجّع «هل تقصد سفن؟» من شرائح /data/promo، والمساعد كان بيروح يدوّر «سيفن» على طول فيلاقي كريم
// اسمه «ايجي سيفن». الفحص ده بيسأل الاتنين عن نفس الكلمة ويقارن: نفس التصحيح، ونفس عدد الصفوف.
//
//   node cloudflare/test_promo_parity.mjs
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { promoFix } from './src/index.js';

const here = dirname(fileURLToPath(import.meta.url));
const out = [];
let failed = 0;
const check = (name, ok, extra = '') => { if (!ok) failed++; out.push(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ' - ' + extra : ''}`); };

const OUT = join(here, 'site', 'out');
if (!existsSync(OUT)) {
  console.log('needs a build — skipped: site/out is not here (run: python3 site/build.py && ./site/assemble.sh)');
  process.exit(0);
}

// ١) المساعد: نفس الدالة اللي /live/search بينده عليها، والشرائح المنشورة.
globalThis.fetch = async (url) => {
  const p = String(url).replace(/^https:\/\/[^/]+/, '');
  try {
    const body = JSON.parse(readFileSync(join(OUT, p.split('?')[0]), 'utf8'));
    return { ok: true, json: async () => body };
  } catch { return { ok: false, json: async () => ({}) }; }
};
const assistant = await promoFix({}, 'سيفن');
check('the assistant corrects «سيفن» to «سفن»', assistant && assistant.to === 'سفن', JSON.stringify(assistant));
check('and it knows how many rows that brand has', assistant && assistant.count === 40, String(assistant && assistant.count));

// ٢) المتجر: نفس الباندل المنشور، في نفس بيئة الاختبار اللي بيسأله بيها فحص كارت العيلة.
const store = new Map();
const sb = {
  localStorage: { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) },
  fetch: async (u) => {
    const p = String(u).split('?')[0];
    try { return new Response(readFileSync(join(OUT, p), 'utf8'), { status: 200, headers: { 'content-type': 'application/json' } }); }
    catch { return Response.json({}); }
  },
  console, setTimeout, clearTimeout, URLSearchParams, Map, Set, Promise, JSON, Object, Array, String, Number, Error, Date, Math, RegExp, isFinite,
  encodeURIComponent, decodeURIComponent, Response, Request, Headers, AbortController,
  location: { href: 'https://cashloop.pages.dev/', hash: '', origin: 'https://cashloop.pages.dev' },
  document: { querySelector: () => null, querySelectorAll: () => [], addEventListener: () => {}, createElement: () => ({ style: {}, appendChild() {} }), body: { appendChild() {} }, head: { appendChild() {} } },
  navigator: { userAgent: 'node-test' }, addEventListener: () => {},
};
sb.window = sb; sb.globalThis = sb;
vm.runInContext(readFileSync(join(OUT, 'static-api.js'), 'utf8'), vm.createContext(sb), { filename: 'static-api.js' });
const storeRes = await (await sb.fetch('/api/search?q=' + encodeURIComponent('سيفن'))).json();
const dym = storeRes.did_you_mean || null;
check('the storefront offers the same correction', !!dym && (dym.brand === 'سفن' || dym.q === 'سفن'), JSON.stringify(dym));
check('with the same row count', !!dym && Number(dym.count) === assistant.count, `${dym && dym.count} vs ${assistant.count}`);
const rowsOut = storeRes.products || storeRes.rows || storeRes.results || [];
const names = rowsOut.map((r) => String(r.name_ar || r.name || ''));
check('the storefront rows include سفن', names.some((n) => n.includes('سفن')), `keys ${Object.keys(storeRes).join(',')} · ${names.slice(0, 3).join(' · ')}`);

// ٣) وحاجة مش متسمّعة متتصححش
const clean = await promoFix({}, 'بنادول');
check('a name that is already right is left alone', clean === null, JSON.stringify(clean));

// ٣) المساعد الحقيقي: المحرك اللي الـWorker بيشغّله (src/search-core-<bundle sha>.mjs، متولّد من نفس الباندل).
// ده المسار اللي الصفحة بتضرب فيه فعلاً (/api/assistant/voice)، ومش /live/search.
const { getCore } = await import('./src/search-core-worker.mjs');
const core = await getCore({ SITE_ORIGIN: 'https://core.test' });
const coreRes = core ? await core.search('سيفن') : null;
const coreNames = ((coreRes && coreRes.products) || []).map((r) => String(r.name_ar || r.name || ''));
check('محرك المساعد بيصحّح «سيفن» لنفس البراند', !!coreRes && !!coreRes.did_you_mean && coreRes.did_you_mean.brand === 'سفن', JSON.stringify(coreRes && coreRes.did_you_mean));
check('والصفوف اللي بيرجّعها سفن', coreNames.some((n) => n.includes('سفن')), coreNames.slice(0, 3).join(' · '));
// ونفس المحرك بيقرا جدول النية كمان: «عيش» الرف ملقاش غير صف واحد، فالقسم بيرد (خبز).
const semRes = core ? await core.search('عيش') : null;
check('محرك المساعد بيرجّع قسم «خبز» لعيش', !!(semRes && semRes.semantic && semRes.semantic.category === 'خبز' && (semRes.semantic_ids || []).length === 20), JSON.stringify(semRes && semRes.semantic && semRes.semantic.category));

for (const l of out) if (l.startsWith('FAIL')) console.log(l);
console.log(`\n${out.length - failed}/${out.length} checks passed`);
process.exit(failed ? 1 : 0);
