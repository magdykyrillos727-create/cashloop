import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
const here = dirname(fileURLToPath(import.meta.url));
const OUT = join(here, 'site', 'out');
if (!existsSync(join(OUT, 'static-api.js'))) {
  console.log('needs a build — skipped: site/out is not here (run: python3 site/build.py && ./site/assemble.sh)');
  process.exit(0);
}
const store = new Map();
const sb = {
  localStorage: { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) },
  fetch: async (u) => { const p = String(u).split('?')[0]; try { return new Response(readFileSync(join(OUT, p), 'utf8'), { status: 200, headers: { 'content-type': 'application/json' } }); } catch { return Response.json({}); } },
  console, setTimeout, clearTimeout, URLSearchParams, Map, Set, Promise, JSON, Object, Array, String, Number, Error, Date, Math, RegExp, isFinite,
  encodeURIComponent, decodeURIComponent, Response, Request, Headers, AbortController,
  location: { href: 'https://cashloop.pages.dev/', hash: '', origin: 'https://cashloop.pages.dev' },
  document: { querySelector: () => null, querySelectorAll: () => [], addEventListener: () => {}, createElement: () => ({ style: {}, appendChild() {} }), body: { appendChild() {} }, head: { appendChild() {} } },
  navigator: { userAgent: 'node-test' }, addEventListener: () => {},
};
sb.window = sb; sb.globalThis = sb;
vm.runInContext(readFileSync(join(OUT, 'static-api.js'), 'utf8'), vm.createContext(sb), { filename: 'static-api.js' });
const phrases = JSON.parse(readFileSync(join(here, 'data', 'sem90-agent-queries.json'), 'utf8'));
let fired = 0;
for (const [q] of phrases) {
  const res = await (await sb.fetch('/api/search?q=' + encodeURIComponent(q))).json();
  if (res.semantic) { fired++; console.log('FIRED', q, '|', res.semantic.category, '| ids', res.semantic.ids.length, '| prods', (res.products || []).length); }
}
console.log(`fired ${fired}/${phrases.length}`);
