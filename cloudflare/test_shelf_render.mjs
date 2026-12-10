// The shelf card is drawn by prodRow, and a card that throws takes the whole shelf down with it - which is
// what happened when a rename left a name the function never declared. This runs the real prodRow against
// three shapes of product with nothing but the helpers it needs, so an undeclared name is a failing test
// instead of a blank page in the shop.
//
//   node cloudflare/test_shelf_render.mjs
import { readFileSync } from 'node:fs';

let fail = 0;
const ok = (cond, msg) => { if (!cond) { fail++; console.log('FAIL ' + msg); } else console.log('ok   ' + msg); };

const html = readFileSync(new URL('./site/index.html', import.meta.url), 'utf8');
const from = html.indexOf('function coloursOf(vs){');
const start = html.indexOf('function prodRow(p,sub){', from);
let i = html.indexOf('{', start), depth = 0, end = -1;
for (; i < html.length; i++) {
  const ch = html[i];
  if (ch === '{') depth++;
  else if (ch === '}') { depth--; if (depth === 0) { end = i + 1; break; } }
}
ok(from > 0 && start > from && end > start, 'prodRow is in the page');
const src = html.slice(from, end);

const SB = {
  t: (ar) => ar, esc: (s) => String(s == null ? '' : s), fmt: (n) => (Number(n || 0) / 100).toFixed(2),
  thumb: () => '<img>', nameHtml: (a, b) => String(b || a || ''), mfrHtml: () => '', pHref: () => '#/p/1-1',
  keyOf: () => '1:1', qtyOf: () => 0, qtyCtl: () => '<qty>', priceTxt: () => 'price', pc: () => '3%',
  sortSizes: (a) => a, splitSize: () => ({}), splitName: (a) => ({ ar: a }), isW: () => false,
  num: (n) => String(n), AR: (n) => String(n), sv: () => '', cart: { i: {} }, SC: {}, SU: {}, SV: {}, MS: [],
  sizeLabel: (x) => String(x || ''), colourAr: (v) => String((v && v.colour) || ''), pickColour: () => '', pickSize: () => '', pickUnit: () => '', splitName: (a) => ({ ar: a }),
};
const prodRow = new Function('SB', `with(SB){ ${src}; return prodRow; }`)(SB);

const base = { id: 10918, merchant_id: 4, name_ar: 'تيشيرت رجالي قطن سادة', price: 29369, in_stock: 1, unit: 'قطعة' };

// 1. A garment: eight colours, nine sizes each, every row labelled "unit".
{
  const vs = [];
  let id = 1;
  for (const c of ['أزرق', 'أحمر', 'بيج', 'أسود', 'أصفر', 'بني فاتح', 'بني', 'أزرق فاتح'])
    for (const s of ['S', 'M', 'L', 'XL', 'XXL', '3XL', '4XL', '5XL', '6X-Large'])
      vs.push({ id: id++, kind: 'unit', colour: c, unit_label: s, size: s, price: 29369, stock: 3 });
  let out = '';
  try { out = prodRow({ ...base, variants: vs }, 'ملابس'); } catch (e) { ok(false, 'a garment card draws without throwing - ' + e.message); }
  const cols = (out.match(/class="chip col/g) || []).length;
  const sizes = (out.match(/class="chip sz/g) || []).length;
  ok(cols === 8, `a garment card offers its eight colours (${cols})`);
  ok(sizes === 9, `and nine sizes once, not nine under each of the eight colours (${sizes} of ${vs.length} variants)`);
  ok(!/الوحدة/.test(out), 'and it does not call a size a unit');
  ok(/اللون/.test(out), 'and it offers the colours');
}

// 2. The same shirt in one colour only: nine sizes labelled as units are still sizes.
{
  const vs = ['S', 'M', 'L', 'XL', 'XXL', '3XL', '4XL', '5XL', '6X-Large'].map((sz, k) =>
    ({ id: 500 + k, kind: 'unit', colour: 'أسود', unit_label: sz, size: sz, price: 27500, stock: 4 }));
  let out = '';
  try { out = prodRow({ ...base, id: 10919, name_ar: 'تيشيرت رجالي قطن سادة أسود', variants: vs }, 'ملابس'); }
  catch (e) { ok(false, 'a one-colour garment draws without throwing - ' + e.message); }
  ok(!/الوحدة/.test(out), 'a one-colour garment does not call its sizes a unit');
  ok((out.match(/class="chip sz/g) || []).length === 9, 'and it shows its nine sizes');
}

// 3. A medicine sold as a strip and as a box: two real units, each with its own price.
{
  const out = prodRow({ ...base, id: 316, variants: [
    { id: 6384, kind: 'unit', unit_label: 'شريط', price: 6300, stock: 5 },
    { id: 6385, kind: 'unit', unit_label: 'علبة', price: 6300, stock: 5 },
  ] }, 'صيدلية');
  ok(/الوحدة/.test(out), 'a strip-and-box medicine still shows its units');
  ok((out.match(/class="chip sz/g) || []).length === 2, 'and exactly two of them');
}

// 4. A plain product with no variants at all.
{
  let out = '';
  try { out = prodRow({ ...base, id: 9002, name_ar: 'سكر', price: 2600, variants: [] }, 'بقالة'); }
  catch (e) { ok(false, 'a product with no variants draws without throwing - ' + e.message); }
  ok(/سكر/.test(out), 'and it still shows the name');
}

console.log(fail ? `\n${fail} FAILED` : '\nALL PASS');
process.exit(fail ? 1 : 0);
