// الاقتراح الواحد: سبعة شروط، وأي واحد يفشل = مفيش اقتراح (سؤال مفتوح بدون منتج معروض).
// الاقتراح عمره ما بيضيف للسلة — الدالة دي بترجّع بيانات للعرض بس.
import assert from 'node:assert';
import { suggestOne } from './src/segment.mjs';

const p = (id, merchant, name, price = 1500) => ({ product_id: id, merchant_id: merchant, name_ar: name, price_cents: price });

const one = suggestOne('صابون 120 جم', [p(1, 1, 'صابون ياسمين 120 جم')], { merchantId: 1 });
assert.ok(one && one.product_id === 1 && one.diff === 'ياسمين', 'single cosmetic candidate must be suggested with its difference');
assert.strictEqual(suggestOne('صابون 120 جم', [p(1, 1, 'صابون ياسمين 120 جم'), p(2, 1, 'صابون لافندر 120 جم')], { merchantId: 1 }), null, 'two candidates must not produce a suggestion');
assert.strictEqual(suggestOne('بنادول 500 مجم', [p(3, 1, 'بنادول اكسترا 500 مجم', 2000)], { merchantId: 1 }), null, 'a sub-brand must never be suggested');
assert.strictEqual(suggestOne('صابون 120 جم', [p(4, 1, 'صابون ياسمين 250 جم')], { merchantId: 1 }), null, 'a different dose must never be suggested');
assert.strictEqual(suggestOne('صابون 120 جم', [p(5, 2, 'صابون ياسمين 120 جم')], { merchantId: 1 }), null, 'a different merchant must never be suggested');
assert.strictEqual(suggestOne('صابون ياسمين كبير 120 جم', [p(1, 1, 'صابون ياسمين 120 جم')], { merchantId: 1 }), null, 'a candidate missing a word must not be suggested');

console.log('PASS suggest: 6/6 conditions hold');
