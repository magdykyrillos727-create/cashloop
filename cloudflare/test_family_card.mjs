// كارت العيلة: الباندل بيرجّع `families` في كل رد بحث، والصفحة والمساعد لازم يرسموه.
//
// القاعدة اللي كيرلس طلبها: الكارت يظهر بس لما العيلة فيها أكتر من صنف فعلاً - كارت لصنف لوحده ضوضاء. والضغط
// عليه بيفتح أصناف العيلة. الفحص ده بيقرا الملفين اللي البناء بينشرهم ويتأكد إن الحقل بيترسم في الاتنين، وإن
// شرط «أكتر من صنف» مكتوب، وإن الكارت مش بيظهر لصنف مالوش عيلة.
//
//   node cloudflare/test_family_card.mjs
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const here = dirname(fileURLToPath(import.meta.url));
const OUT = join(here, 'site', 'out');
const page = readFileSync(join(here, 'site', 'index.html'), 'utf8');
const live = readFileSync(join(here, 'site', 'live.js'), 'utf8');

const out = [];
let failed = 0;
const check = (name, ok, extra = '') => { if (!ok) failed++; out.push(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ' - ' + extra : ''}`); };

// 1. الصفحة: بترسم `res.families`، وبس للعيل اللي فيها أكتر من صنف.
check('the storefront reads the families the bundle returns', /res\.families/.test(page) && /famList=/.test(page));
check('it draws a card only for a family with more than one item', /filter\(\(\[,v\]\)=>v&&Number\(v\.count\)>1\)/.test(page));
check('the card carries the name, the count, the price range and the sizes',
  /class="card fam"/.test(page) && /fmt\(from\)/.test(page) && /v\.sizes/.test(page));
check('tapping it opens the family\'s items through the page\'s own search', /onclick="doSearch\('\$\{esc\(k\)/.test(page));

// 2. المساعد: بيقرا نفس الحقل من نفس المسار، وبيحطه على البطاقة.
check('the assistant asks the page\'s own search for the same field', /API \+ '\/search\?q=' \+ encodeURIComponent\(requestQuery\)/.test(live) && /fj\.families/.test(live));
check('it keeps a family only when it has more than one item', /Number\(v\.count\) < 2\) continue;/.test(live));
check('the assistant batch carries the family to the renderer', /family:liveState\.family/.test(live));
check('and the renderer draws the same card, with a button that opens the items',
  /lv-family/.test(live) && /شوف الأصناف/.test(live) && /doSearch\?\.\(f\.name\)/.test(live));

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
