// قواعد تنضيف name_search — كل قاعدة دالة باسمها واختبارها.
// اللي ميتشالش: % · أي رقم · «ايه آر» · «اكسترا/فورت/بلس/جونيور» · حرف واحد · «+» في وسط الاسم.
import assert from 'node:assert';
import { trimEdgePunct, collapseSpaces, stripHidden, cleanName, foldName } from './scripts/clean_name_search.mjs';

assert.strictEqual(trimEdgePunct('لانيتال بودره.'), 'لانيتال بودره');
assert.strictEqual(trimEdgePunct('..فورتازيديم 250مجم فيال.'), 'فورتازيديم 250مجم فيال');
assert.strictEqual(trimEdgePunct('+اسم'), 'اسم');
assert.strictEqual(trimEdgePunct('#اسم#'), 'اسم');
assert.strictEqual(trimEdgePunct('اسم-ثاني'), 'اسم-ثاني', 'a hyphen inside the name stays');
assert.strictEqual(trimEdgePunct('سويسلاك بريميوم+ ايه آر'), 'سويسلاك بريميوم+ ايه آر', 'a + inside the name stays');
assert.strictEqual(trimEdgePunct('محلول 0.9%'), 'محلول 0.9%', 'a percent sign stays');
assert.strictEqual(trimEdgePunct('صن سكرين لوشن 50+'), 'صن سكرين لوشن 50+', 'SPF 50+ keeps its plus');
assert.strictEqual(trimEdgePunct('اسم+'), 'اسم', 'a trailing plus after a letter goes');
assert.strictEqual(collapseSpaces('روستيفو  غسول   فم'), 'روستيفو غسول فم');
assert.strictEqual(stripHidden('اسم\u200B ثاني'), 'اسم ثاني');
assert.strictEqual(stripHidden('اسم\u00A0ثاني'), 'اسمثاني');
assert.strictEqual(cleanName('لانيتال بودره. '), 'لانيتال بودره');
assert.strictEqual(cleanName('سويسلاك بريميوم ايه آر لبن اطفال 400 جم'), 'سويسلاك بريميوم ايه آر لبن اطفال 400 جم', 'AR identity is untouched');
assert.strictEqual(cleanName('بنادول اكسترا 500 مجم'), 'بنادول اكسترا 500 مجم', 'extra is untouched');
assert.strictEqual(cleanName('فيتامين د 50000'), 'فيتامين د 50000', 'single letters and digits stay');
assert.strictEqual(foldName(cleanName('أرز مصري')), foldName('أرز مصري'));
console.log('PASS clean names: 15/15');
