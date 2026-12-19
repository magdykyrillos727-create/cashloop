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

// the size helpers are the real ones, not stubs: the card calls normSize and sizeLabel, and a stub that
// says "return the label unchanged" would pass while the shop printed "2X" beside "XXL".
const common = readFileSync(new URL('./site/common.js', import.meta.url), 'utf8');

// arUnit is the page's own unit speaker and prodRow calls it, so it is taken from the page rather than stubbed:
// a stub that returns the unit unchanged would pass while the card printed "12 piece" beside "12 قطعة".
const unitEnd = "return ar?d+' '+ar:m;});";
const unitSrc = html.slice(html.indexOf('const arUnit='), html.indexOf(unitEnd) + unitEnd.length);
const arUnit = new Function(`${unitSrc}; return arUnit;`)();
const sizeSrc = common.slice(common.indexOf('const SIZE_ONE='), common.indexOf('function colourAr'));
const SZH = new Function(`${sizeSrc}; return { normSize, sizeLabel, sizeRank, sortSizes, isSizeLabel, sizeYearsCtx, sizeInSet, nameColour };`)();

const SB = {
  normSize: SZH.normSize, sizeLabel: SZH.sizeLabel, sizeRank: SZH.sizeRank, sortSizes: SZH.sortSizes, isSizeLabel: SZH.isSizeLabel, sizeYearsCtx: SZH.sizeYearsCtx, sizeInSet: SZH.sizeInSet, nameColour: SZH.nameColour,
  t: (ar) => ar, esc: (s) => String(s == null ? '' : s), fmt: (n) => (Number(n || 0) / 100).toFixed(2),
  thumb: () => '<img>', nameHtml: (a, b) => String(b || a || ''), mfrHtml: () => '', pHref: () => '#/p/1-1',
  keyOf: () => '1:1', qtyOf: () => 0, qtyCtl: () => '<qty>', priceTxt: () => 'price', pc: () => '3%',
  splitSize: () => ({}), splitName: (a) => ({ ar: a }), isW: () => false,
  num: (n) => String(n), AR: (n) => String(n), sv: () => '', cart: { i: {} }, SC: {}, SU: {}, SV: {}, MS: [],
  colourAr: (v) => String((v && v.colour) || ''), pickColour: () => '', pickSize: () => '', pickUnit: () => '', splitName: (a) => ({ ar: a }),
  arUnit,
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

// 5. The supplier feeds write one size a dozen ways. Every one of them has to come out as one short
// label, or the chip row reads like a broken export: 'Medium' next to 'M', '9-12 Months' next to
// '6-9 months', 'One Size' next to 'وان سايز'.
{
  const cases = [['Medium','M'],['Large','L'],['SMALL','S'],['US XXL','XXL'],['X Large','XL'],
    ['2X','2XL'],['6X-Large','6XL'],['XXXXL','4XL'],['XXXL','3XL'],['4 اكس لارج','4XL'],['M cm','M'],
    ['9-12 Months','9-12 شهر'],['3 - 4 Years','3-4 سنوات'],['16 YEARS سنوات','16 سنوات'],['12Y سنوات','12 سنوات'],
    ['One Size','مقاس واحد'],['وان سايز','مقاس واحد'],['FREE','مقاس واحد'],['M (Pack of 2)','M ×2'],
    ['Blue-M','M'],['XL-70KG','XL'],['2-XXL','2XL'],['2-3XL','2XL-3XL'],['M/L','M-L'],['38','38']];
  const bad = cases.filter(([raw, want]) => SZH.normSize(raw) !== want).map(([raw, want]) => `${raw} -> ${SZH.normSize(raw)} (want ${want})`);
  ok(!bad.length, 'every feed spelling folds into one label' + (bad.length ? ' - ' + bad.join(', ') : ''));
}

// 6. A knit that comes in eight colours and one size: one size is not eight chips, and the size row
// must not appear at all - the colour row carries the choice.
{
  const vs = ['بيج','أسود','أخضر','رمادي','كحلي','أوف وايت','أبيض','زهري'].map((c, k) =>
    ({ id: 700 + k, kind: 'unit', colour: c, unit_label: 'مقاس واحد', size: 'مقاس واحد', price: 29900, stock: 50 }));
  let out = '';
  try { out = prodRow({ ...base, id: 11208, name_ar: 'تريكو نسائي', variants: vs }, 'نسائي'); }
  catch (e) { ok(false, 'a one-size knit draws without throwing - ' + e.message); }
  ok((out.match(/class="chip sz/g) || []).length === 0, 'a one-size knit shows no size chips');
  ok((out.match(/class="chip col/g) || []).length === 8, 'and its eight colours');
  ok(/مقاس واحد/.test(out), 'and says مقاس واحد instead of leaving the size out');
}

// 7. Kids sizes sort by age, not alphabetically, and months come before years.
{
  const vs = ['8-10 سنوات','3-4 سنوات','6-9 Months','12-18 Months','6-7 سنوات'].map((sz, k) =>
    ({ id: 800 + k, kind: 'unit', colour: 'أبيض', unit_label: sz, size: sz, price: 15000, stock: 3 }));
  const out = prodRow({ ...base, id: 11250, name_ar: 'طقم أطفال', variants: vs }, 'أطفال');
  const chips = [...out.matchAll(/class="chip sz[^"]*"[^>]*>([^<]+)</g)].map((m) => m[1].split(' · ')[0].trim());
  ok(JSON.stringify(chips) === JSON.stringify(['6-9 شهر','12-18 شهر','3-4 سنوات','6-7 سنوات','8-10 سنوات']),
    'kids sizes run months then years, in order - got ' + chips.join(' / '));
}


// 9. One kids' product carries "6" and "6 سنوات" for the same age. The chips must read 4, 6, 8, 10 and
// run in age order, not put the bare numbers after every years label.
{
  const labs = ['4','6','6 سنوات','8','8 سنوات','10','12','12 سنة','14','14 سنة','16','16 سنوات'];
  const vs = labs.map((sz, k) => ({ id: 900 + k, kind: 'unit', colour: 'بيج', unit_label: sz, size: sz, price: 44900, stock: 3 }));
  const out = prodRow({ ...base, id: 11293, name_ar: 'جاكيت أطفال بسحاب - بيج', category: 'أطفال', variants: vs }, 'أطفال');
  const chips = [...out.matchAll(/class="chip sz[^"]*"[^>]*>([^<]+)</g)].map((m) => m[1].split(' · ')[0].trim());
  ok(JSON.stringify(chips) === JSON.stringify(['4 سنوات','6 سنوات','8 سنوات','10 سنوات','12 سنوات','14 سنوات','16 سنوات']),
    'kids sizes read once each, in age order - got ' + chips.join(' / '));
}

console.log(fail ? `\n${fail} FAILED` : '\nALL PASS');
process.exit(fail ? 1 : 0);
