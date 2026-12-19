// المساعد والمتجر لازم يقرّوا نفس جدول النية (`/data/sem`).
//
// العبارات دي من وكيل البحث (ملف sem90)، مش من كيرلس. الفحص بيسأل المساعد والمتجر عن نفس العبارة ويقارن
// الـids: لو الاتنين مش شايفين نفس الشريحة، يبقى واحد منهم بيقول حاجة والتاني بيقول حاجة تانية.
//
//   node cloudflare/test_sem_parity.mjs
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { semFix } from './src/index.js';

const here = dirname(fileURLToPath(import.meta.url));
let failed = 0;
const check = (name, ok, extra = '') => { if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ' - ' + extra : ''}`); };

const OUT = join(here, 'site', 'out');
if (!existsSync(OUT)) {
  console.log('needs a build — skipped: site/out is not here (run: python3 site/build.py && ./site/assemble.sh)');
  process.exit(0);
}

globalThis.fetch = async (url) => {
  const m = String(url).match(/\/data\/sem\/([0-9a-f]+)\.json$/);
  if (!m) return { ok: false, json: async () => ({}) };
  try {
    const body = JSON.parse(readFileSync(join(OUT, 'data', 'sem', `${m[1]}.json`), 'utf8'));
    return { ok: true, json: async () => body };
  } catch { return { ok: false, json: async () => ({}) }; }
};

// ١) المساعد
const PHRASES = [
  ['حاجة للصداع', 'مسكنات وخوافض حرارة'],
  ['مشروب ساقع', 'مشروبات غازية'],
  ['حفاضات', 'حفاضات'],
];
const asst = {};
for (const [q, section] of PHRASES) {
  const hit = await semFix({}, q);
  asst[q] = hit;
  check(`المساعد يفهم «${q}»`, !!hit && hit.section === section, hit ? `${hit.section} · ${hit.ids.length} id` : 'null');
}
const plain = await semFix({}, 'بنادول');
check('والصنف العادي مش عبارة نية', plain === null, JSON.stringify(plain));

// ٢) المتجر: نفس الباندل المنشور
const store = new Map();
const sb = {
  localStorage: { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) },
  fetch: async (u) => {
    const p = String(u).replace(/^https?:\/\/[^/]+/, '').split('?')[0];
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

// الشرط اللي المتجر بيشتغل بيه: الجدول بيرد لما الرف ملقاش غير صف واحد أو اتنين. العبارات التلاتة اللي
// وكيل البحث سمّاها الرف بيرد عليها بنفسه (٧ و١٠٨ و١٢٠ صف)، فالمتجر مبيدخّلش القسم - والفحص ده بيثبت كده.
for (const [q] of PHRASES) {
  const res = await (await sb.fetch('/api/search?q=' + encodeURIComponent(q))).json();
  const prods = (res.products || []).length;
  check(`المتجر بيرد على «${q}» بنفسه من غير تدخّل القسم`, prods > 2 && res.semantic === null, `${prods} صف · semantic ${JSON.stringify(res.semantic)}`);
}

// والاتنين لازم يتفقوا على العبارة اللي الرف مش لاقيها: نفس العبارة، نفس القسم، نفس الـids.
const THIN = ['عيش', 'جزمة'];
for (const q of THIN) {
  const res = await (await sb.fetch('/api/search?q=' + encodeURIComponent(q))).json();
  const storeIds = (res.semantic_ids || []).map(String).sort();
  const hit = await semFix({}, q);
  const asstIds = ((hit && hit.ids) || []).map(String).sort();
  check(`المتجر والمساعد نفس الـids لـ«${q}»`, storeIds.length > 0 && storeIds.join() === asstIds.join(), `متجر ${storeIds.length} · مساعد ${asstIds.length} · قسم ${(hit && hit.section) || (res.semantic && res.semantic.category) || '-'}`);
}
console.log(failed ? `\n${failed} checks failed` : '\nall checks passed');
process.exit(failed ? 1 : 0);
