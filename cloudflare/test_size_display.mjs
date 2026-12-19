// What the page shows when a dish has sizes: the price at the top is the size he picked, the details line names
// that size, and the cart and the invoice say which size the line is.
//
// The three were broken on the live page: the top showed the cheapest size (160) while the basket took the chosen
// one (190), the details line kept saying «وسط» after «كبير» was picked, and two sizes of one pizza looked
// identical in the drawer. This is a source guard: it reads the page the build ships and fails if any of the three
// goes back. The behaviour itself is proven on the link by ops/verify-live.sh and by the product page the
// independent checker screenshots.
//
//   node cloudflare/test_size_display.mjs
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const page = readFileSync(join(here, 'site', 'index.html'), 'utf8');

const out = [];
let failed = 0;
const check = (name, ok, extra = '') => { if (!ok) failed++; out.push(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ' - ' + extra : ''}`); };

// 1. The price at the top of the page follows the chosen size.
check('the top price is the chosen size\'s price, not the cheapest one',
  /const chosenNow=\(units\.find\(x=>x\.id===SU\[p\.id\]\)\|\|null\)\|\|\(sizes\.find\(x=>x\.id===SV\[p\.id\]\)\|\|null\);/.test(page)
  && /const basePrice=\(chosenNow&&chosenNow\.price>0\)\?chosenNow\.price:\(cheapest\?cheapest\.price:p\.price\);/.test(page));
check('the cheapest size is only the fallback when nothing is chosen',
  (page.match(/const basePrice=/g) || []).length === 1);

// 2. The details line names the size that is chosen.
check('the details line takes the chosen size\'s label',
  /add\(t\('الحجم','Size'\),chosenLabel\|\|arUnit\(p\.unit\)/.test(page));

// 3. The cart line and the invoice line carry the size.
check('a cart line says which size it is', /l\.vlabel\?` — \$\{esc\(l\.vlabel\)\}`:''/.test(page));
check('an invoice line says which size it is', /\(l\.variant_label\|\|l\.vlabel\)\?` — \$\{esc\(l\.variant_label\|\|l\.vlabel\)\}`:''/.test(page));
check('the size travels with the line the page keeps for itself', /const vlabel=uv\?String\(uv\.unit_label\|\|uv\.size\|\|''\):'';/.test(page));

// 4. One word for it: «الحجم» on every size row, never «الوحدة» over a size and «المقاس» over another.
// One word for a size row, and the pharmacy's pack words keep «الوحدة»: a strip and a box are units, not sizes.
const hardcoded = (page.match(/chiplabel">\$\{t\('(الوحدة|المقاس)','(Unit|Size)'\)\}/g) || []).length;
check('no size row is hardcoded to «المقاس» or «الوحدة»', hardcoded === 0, `${hardcoded} hardcoded labels`);
check('the row word is chosen by what the chips are', /const wordForUnits=\(labels\)=>/.test(page)
  && /wordForUnits\(labels\)/.test(page) && /wordForUnits\(units\.map/.test(page));
check('the product page details line follows the chosen size', /add\(t\('الحجم','Size'\),chosenLabel/.test(page));

for (const l of out) if (l.startsWith('FAIL')) console.log(l);
console.log(`\n${out.length - failed}/${out.length} checks passed`);
process.exit(failed ? 1 : 0);
