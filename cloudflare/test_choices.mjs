import { pickThree, unitPrice, resolveChoice } from './src/choices.mjs';
let pass = 0, fail = 0;
const ok = (n, c, x = '') => { if (c) { pass++; console.log('  ok   ' + n); } else { fail++; console.log('  FAIL ' + n + (x ? '  -> ' + x : '')); } };
const cands = [
  { id: 1, name_ar: 'بنادول اكسترا اوبتيزورب 24 قرص', price_cents: 2900, score: 9 },
  { id: 2, name_ar: 'بنادول اكسترا اوبتيزورب 48 قرص', price_cents: 2900, score: 8 },
  { id: 3, name_ar: 'بنادول جوينت 24 قرص', price_cents: 9600, score: 6 },
  { id: 4, name_ar: 'بنادول اكسترا اوبتيزورب 24 قرص', price_cents: 2900, score: 3 },
];
const r = pickThree('بنادول', cands);
ok('choose مش فاضي', r.kind === 'choose' && r.options.length >= 2);
ok('٣ اختيارات أو أقل بتباين', r.options.length <= 3);
ok('مفيش تكرار product_id', new Set(r.options.map((o) => o.product_id)).size === r.options.length);
ok('الأول هو الأعلى سكور ومحدد مسبقًا', r.options[0].product_id === 1 && r.options[0].preselected === true);
ok('سعر الوحدة محسوب', r.options[0].unit_price && r.options[0].unit_price.cents === 121 && r.options[0].unit_price.per === 'قرص');
ok('الأرخص بسعر الوحدة موجود', r.options.some((o) => o.unit_price && o.unit_price.cents === 60));
ok('سعر الوحدة للكيلو', unitPrice(3500, 'أرز مصري 5 كجم').per === 'كجم');
ok('اختيار واحد بس → none', pickThree('x', [cands[0]]).kind === 'none');
const opts = r.options;
ok('«التاني» → الاختيار ٢', resolveChoice('التاني', opts).product_id === opts[1].product_id);
ok('«الأخير» → آخر اختيار', resolveChoice('الأخير', opts).product_id === opts[opts.length - 1].product_id);
ok('«أيوه» → الأول', resolveChoice('أيوه', opts).product_id === opts[0].product_id);
ok('«لأ» → إعادة سؤال', resolveChoice('لأ', opts).action === 'again');
ok('«اللي بـ٩٦ جنيه» → بالمطابقة السعرية', resolveChoice('اللي بـ٩٦ جنيه', opts).product_id === 3);
ok('«جوينت» → توكن الاسم', resolveChoice('جوينت', opts).product_id === 3);
ok('«اكسترا» (أكتر من واحد) → إعادة سؤال', resolveChoice('اكسترا', opts).action === 'again');
ok('كلام مش مفهوم → إعادة سؤال', resolveChoice('مش عارف', opts).action === 'again');
console.log(`${pass} passed · ${fail} failed`);
