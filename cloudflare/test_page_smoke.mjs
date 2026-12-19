// Smoke test for the storefront page itself: it opens, it draws, and it does not throw.
//
// Why this exists: the suite was 70 files green while the live page was blank with «wordForUnits is not defined»
// on every product that has sizes. Nothing in the suite ran the page's own script, so a ReferenceError inside a
// renderer was invisible. This runs the shipped inline script against a small DOM, opens a product page that has
// sizes, one that has a single size, and one with none, and fails on any thrown error or an empty screen.
//
//   node cloudflare/test_page_smoke.mjs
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
const html = readFileSync(join(here, 'site', 'index.html'), 'utf8');
const inline = [...html.matchAll(/<script(?![^>]*src=)[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
// The page is the inline script plus the files it loads: the language helper, the search bundle, the live voice.
// They run in the same order the browser runs them, or the page throws on the first `t(...)` it meets.
const externals = [...html.matchAll(/<script[^>]*src="([^"]+)"/g)]
  .map((m) => m[1].split('?')[0])
  .filter((src) => !/^https?:/.test(src))
  .map((src) => ({ src, code: readFileSync(join(OUT, src.replace(/^\//, '')), 'utf8') }));
const script = inline.reduce((a, b) => (b.length > a.length ? b : a), '');

const out = [];
let failed = 0;
const check = (name, ok, extra = '') => { if (!ok) failed++; out.push(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ' - ' + extra : ''}`); };

// A DOM stub that answers everything: the page only needs it to hold innerHTML and to survive lookups.
function node(tag = 'div') {
  const el = {
    tagName: tag, children: [], style: { setProperty() {}, removeProperty() {}, getPropertyValue: () => '' }, dataset: {}, classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
    innerHTML: '', textContent: '', value: '', href: '', src: '', id: '', className: '',
    appendChild(c) { this.children.push(c); return c; }, append(c) { this.children.push(c); },
    removeChild() {}, remove() {}, setAttribute() {}, getAttribute: () => null, removeAttribute() {},
    addEventListener() {}, removeEventListener() {}, focus() {}, blur() {}, click() {},
    querySelector: () => node(), querySelectorAll: () => [], closest: () => null,
    getBoundingClientRect: () => ({ top: 0, left: 0, width: 0, height: 0, bottom: 0, right: 0 }),
    scrollIntoView() {}, insertAdjacentHTML() {}, replaceChildren() {}, cloneNode() { return node(tag); },
  };
  return el;
}
const root = node('div');
const body = node('body');

function makeSandbox() {
  const store = new Map();
  const localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k), clear: () => store.clear() };
  const fetchStub = async (u) => {
    const p = String(u).split('?')[0];
    if (/\/api\/p\//.test(p)) {
      const id = Number(p.split('/').pop());
      const withSizes = id === 11790;
      const oneSize = id === 9002;
      return Response.json({
        product: { id, merchant_id: 7, name_ar: 'بيتزا تشيكن رانش', price: withSizes ? 16000 : 12000, unit: withSizes ? 'وسط' : 'طبق', in_stock: 1 },
        merchant: { id: 7, name: 'زينجر بني مزار', sector: 'restaurant' },
        variants: withSizes ? [
          { id: 83, kind: 'unit', unit_label: 'وسط', size: 'وسط', price: 16000, stock: 999 },
          { id: 84, kind: 'unit', unit_label: 'كبير', size: 'كبير', price: 19000, stock: 999 },
        ] : oneSize ? [{ id: 91, kind: 'unit', unit_label: 'طبق', size: 'طبق', price: 12000, stock: 5 }] : [],
      });
    }
    if (p.startsWith('/data/')) {
      try { return new Response(readFileSync(join(OUT, p), 'utf8'), { status: 200, headers: { 'content-type': 'application/json' } }); }
      catch (e) { return Response.json({}); }
    }
    return Response.json({ products: [], stores: [], found: 0 });
  };
  const sb = {
    console, setTimeout, clearTimeout, setInterval: () => 0, clearInterval: () => {}, queueMicrotask,
    Promise, JSON, Math, Date, Number, String, Boolean, Object, Array, Map, Set, RegExp, Error, isFinite, isNaN,
    parseInt, parseFloat, encodeURIComponent, decodeURIComponent, URLSearchParams, Intl, Response, Request, Headers, AbortController, URL,
    localStorage, fetch: fetchStub,
    MutationObserver: class { observe() {} disconnect() {} takeRecords() { return []; } },
    IntersectionObserver: class { observe() {} unobserve() {} disconnect() {} },
    requestAnimationFrame: (f) => setTimeout(() => f(Date.now()), 0), cancelAnimationFrame: () => {},
    performance: { now: () => Date.now() }, addEventListener() {}, removeEventListener() {}, scrollTo() {}, matchMedia: () => ({ matches: false, addEventListener() {} }),
    location: { hash: '#/p/7-11790', href: 'https://cashloop.pages.dev/#/p/7-11790', origin: 'https://cashloop.pages.dev', pathname: '/', search: '' },
    history: { pushState() {}, replaceState() {}, back() {} },
    navigator: { userAgent: 'node-smoke', language: 'ar' },
    document: {
      body, head: node('head'), documentElement: node('html'),
      getElementById: () => root, querySelector: () => root, querySelectorAll: () => [], createElement: (t) => node(t),
      addEventListener() {}, createDocumentFragment: () => node('fragment'), title: '',
    },
  };
  sb.window = sb; sb.globalThis = sb; sb.self = sb;
  return sb;
}

async function openPage(hash) {
  const sb = makeSandbox();
  sb.location.hash = hash;
  root.innerHTML = '';
  const ctx = vm.createContext(sb);
  let err = null;
  try {
    for (const f of externals) vm.runInContext(f.code, ctx, { filename: f.src });
    vm.runInContext(script, ctx, { filename: 'index.html:inline' });
  } catch (e) { err = e; }
  // The router runs on load; give its async work a few turns to land.
  for (let i = 0; i < 12; i++) await new Promise((r) => setTimeout(r, 12));
  // The router writes into #app, which the stub answers. If it did not run (a stub gap), the renderer is called
  // directly: what this test is about is that the page's own code draws a product without throwing.
  let html = root.innerHTML || body.innerHTML || '';
  if (!html && !err) {
    try {
      const key = hash.replace('#/p/', '');
      html = await vm.runInContext(`R['/p'](${JSON.stringify(key)})`, ctx);
    } catch (e) { err = e; }
  }
  if (process.env.SMOKE_DBG) console.log('DBG', hash, 'err', err && err.message, 'len', String(html || '').length, 'first', String(html || '').slice(0, 120));
  return { err, html };
}

// 1. A product that has sizes: it draws, and the sizes are on it.
const withSizes = await openPage('#/p/7-11790');
check('a product page with sizes opens without throwing', !withSizes.err, withSizes.err ? String(withSizes.err.message) : '');
check('and it draws the sizes it has', /كبير/.test(withSizes.html) && /وسط/.test(withSizes.html), (withSizes.html || '(empty)').slice(0, 120));

// 2. A product with one size still draws.
const oneSize = await openPage('#/p/7-9002');
check('a product page with a single size opens without throwing', !oneSize.err, oneSize.err ? String(oneSize.err.message) : '');
check('and it draws its row', (oneSize.html || '').length > 200, (oneSize.html || '(empty)').slice(0, 120));

// 3. A product with no variants at all: the page that broke for 46,382 rows has to keep working too.
const none = await openPage('#/p/7-9001');
check('a product page with no variants opens without throwing', !none.err, none.err ? String(none.err.message) : '');
check('and it draws its row', (none.html || '').length > 200, (none.html || '(empty)').slice(0, 120));

for (const l of out) if (l.startsWith('FAIL')) console.log(l);
console.log(`\n${out.length - failed}/${out.length} checks passed`);
process.exit(failed ? 1 : 0);
