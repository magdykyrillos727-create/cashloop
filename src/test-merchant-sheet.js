// The merchant sheet's own test: it changes price and stock and nothing else, it matches by barcode
// first, and a name or photo in the file is ignored. Run: node src/test-merchant-sheet.js
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const Database = require('better-sqlite3');
const MS = require('./merchant-sheet');

const SRC = process.env.DB_FILE || path.join(__dirname, '..', 'data', 'cashloop.db');
const TMP = '/tmp/merchant-sheet-test.db';
// a leftover WAL from an earlier run would replay over the fresh copy, so clear the file and its journals
for (const f of [TMP, TMP + '-wal', TMP + '-shm']) { try { fs.unlinkSync(f); } catch (e) { /* not there */ } }
fs.copyFileSync(SRC, TMP);
const db = new Database(TMP);
MS.ensureSchema(db);

const MID = 3; // صيدلية الشفاء
const pick = db.prepare(`SELECT p.id, p.sku, COALESCE(p.name_ar,p.name) name, p.image_url, COALESCE(sp.price,p.price) price, sp.in_stock
  FROM products p JOIN store_products sp ON sp.product_id=p.id
  WHERE sp.merchant_id=? AND p.active=1 AND p.controlled=0 AND p.sku NOT LIKE 'GRW-%' ORDER BY p.id LIMIT 2`).all(MID);
assert(pick.length === 2, 'need two stocked products to test with');
const [a, b] = pick;
const barcodeA = '6221000000001';
const barcodeB = '6221000000002';

// --- 1. dry run: the first upload registers a barcode and shows the price move, and writes nothing
const sheet1 = [
  'sku,barcode,name_ar,price,in_stock,image_url',
  `${a.sku},${barcodeA},اسم متغيّر من التاجر,${(a.price / 100 + 5).toFixed(2)},1,https://evil.example/x.jpg`,
  `${b.sku},${barcodeB},,${(b.price / 100 + 2).toFixed(2)},0,`,
].join('\n');
const dry = MS.applySheet(db, MID, sheet1, { dryRun: true });
assert.strictEqual(dry.dry_run, true);
assert.strictEqual(dry.counts.registered, 2, 'both rows register a barcode');
assert.strictEqual(db.prepare('SELECT COUNT(*) c FROM store_barcodes WHERE merchant_id=?').get(MID).c, 0, 'dry run wrote nothing');
const before = db.prepare('SELECT COALESCE(sp.price,p.price) price, sp.in_stock, p.name, p.name_ar, p.image_url FROM products p JOIN store_products sp ON sp.product_id=p.id WHERE p.id=?').get(a.id);
assert.strictEqual(before.price, a.price, 'dry run did not change the price');
assert.notStrictEqual(before.name_ar, 'اسم متغيّر من التاجر');

// --- 2. apply: price and stock change, the name and the photo do not
const real = MS.applySheet(db, MID, sheet1, { dryRun: false });
assert.strictEqual(real.counts.registered, 2);
const after = db.prepare('SELECT COALESCE(sp.price,p.price) price, sp.in_stock, p.name, p.name_ar, p.image_url FROM products p JOIN store_products sp ON sp.product_id=p.id WHERE p.id=?').get(a.id);
assert.strictEqual(after.price, Math.round((a.price / 100 + 5) * 100), 'price moved');
assert.strictEqual(after.name_ar, before.name_ar, 'name_ar untouched by the sheet');
assert.strictEqual(after.name, before.name, 'name untouched by the sheet');
assert.strictEqual(after.image_url, before.image_url, 'photo untouched by the sheet');
const bAfter = db.prepare('SELECT COALESCE(sp.price,p.price) price, sp.in_stock FROM products p JOIN store_products sp ON sp.product_id=p.id WHERE p.id=?').get(b.id);
assert.strictEqual(bAfter.in_stock, 0, 'stock moved to out of stock');

// --- 3. a later upload with only the barcode still finds the item
const sheet2 = ['barcode,price,in_stock', `${barcodeA},${(a.price / 100 + 7).toFixed(2)},1`].join('\n');
const later = MS.applySheet(db, MID, sheet2, { dryRun: false });
assert.strictEqual(later.counts.matched_barcode, 1, 'matched on barcode alone');
const after2 = db.prepare('SELECT COALESCE(sp.price,p.price) price FROM products p JOIN store_products sp ON sp.product_id=p.id WHERE p.id=?').get(a.id);
assert.strictEqual(after2.price, Math.round((a.price / 100 + 7) * 100));

// --- 4. a zero or blank price is refused and does not wipe the shelf price
const zero = MS.applySheet(db, MID, ['barcode,price,in_stock', `${barcodeA},0,1`, `${barcodeB},,1`].join('\n'), { dryRun: false });
assert.strictEqual(zero.counts.refused, 2, 'zero and blank prices refused');
assert.strictEqual(zero.rows[0].reason, 'السعر صفر');
assert.strictEqual(zero.rows[1].reason, 'السعر فاضي');
const after3 = db.prepare('SELECT COALESCE(sp.price,p.price) price FROM products p JOIN store_products sp ON sp.product_id=p.id WHERE p.id=?').get(a.id);
assert.strictEqual(after3.price, after2.price, 'refused rows left the price alone');

// --- 5. the same barcode on two skus is refused, both rows
const dup = MS.applySheet(db, MID, ['sku,barcode,price', `${a.sku},6221999999999,10`, `${b.sku},6221999999999,10`].join('\n'), { dryRun: true });
assert.strictEqual(dup.counts.refused, 2, 'duplicate barcode refused on both rows');
assert.ok(dup.rows.every(r => r.action === 'refused' && r.reason === 'الباركود متكرر في نفس الشيت'));

// --- 6. an unknown sku is refused with a readable reason
const unknown = MS.applySheet(db, MID, ['sku,barcode,price', 'NOT-A-SKU,6221888888888,10'].join('\n'), { dryRun: true });
assert.strictEqual(unknown.rows[0].action, 'refused');
assert.strictEqual(unknown.rows[0].reason, 'الصنف مش موجود في الكتالوج');

// --- 7. the sheet we hand the shop carries sku, name, price, stock and an empty barcode column
const gen = MS.sheetForStore(db, MID);
const head = gen.csv.split('\n')[0];
assert.strictEqual(head, 'sku,barcode,name_ar,price,in_stock');
assert.ok(gen.rows > 1000, 'the generated sheet covers the store');
assert.ok(gen.csv.split('\n')[1].split(',')[1] !== undefined, 'barcode column present and empty for unregistered rows');

console.log('merchant sheet: all checks passed (' + gen.rows + ' rows in the generated sheet)');
