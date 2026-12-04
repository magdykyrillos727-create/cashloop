// Bulk product import from CSV or Excel. Columns (Arabic or English headers):
// sku, name, category, subcategory, price, unit, in_stock, image_url
const XLSX = require('xlsx');
const C = require('./core');
const HEAD = { sku: ['sku', 'barcode', 'الباركود', 'كود', 'sku/barcode'], name: ['name', 'الاسم', 'اسم المنتج', 'اسم'], category: ['category', 'القسم', 'الفئة'],
  subcategory: ['subcategory', 'القسم الفرعي', 'فئة فرعية'], price: ['price', 'السعر'], unit: ['unit', 'الوحدة'], in_stock: ['in_stock', 'stock', 'متوفر', 'المخزون', 'الحالة'], image_url: ['image_url', 'image', 'الصورة', 'رابط الصورة'] };
const norm = s => String(s ?? '').trim().toLowerCase();
const arDigits = s => String(s).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/٫/g, '.').replace(/٬/g, '');

function parseTable(buffer, filename = '') {
  const isCsv = /\.csv$/i.test(filename) || !/\.(xlsx|xls)$/i.test(filename);
  const wb = isCsv ? XLSX.read(buffer.toString('utf8').replace(/^\ufeff/, ''), { type: 'string' }) : XLSX.read(buffer, { type: 'buffer' });
  return XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '', raw: false });
}
function parseStock(v) { const s = norm(v); if (s === '') return 1; return ['0', 'false', 'no', 'out', 'غير متوفر', 'نفذ', 'نافذ', 'خالص'].includes(s) ? 0 : 1; }

// Returns { rows, errors }; with dryRun=false also writes (upsert by merchant+sku) inside one transaction. Any error rejects the whole file.
function importProducts(db, merchant_id, buffer, filename, { dryRun = false } = {}) {
  const table = parseTable(buffer, filename);
  if (table.length < 2) return { rows: 0, errors: ['الملف فاضي'], created: 0, updated: 0 };
  const header = table[0].map(norm); const col = {};
  for (const [k, names] of Object.entries(HEAD)) { const i = header.findIndex(h => names.map(norm).includes(h)); if (i >= 0) col[k] = i; }
  const errors = [];
  for (const need of ['name', 'price']) if (col[need] === undefined) errors.push('عمود مطلوب غير موجود: ' + need);
  if (errors.length) return { rows: 0, errors, created: 0, updated: 0 };
  const recs = [];
  table.slice(1).forEach((r, i) => {
    if (r.every(c => String(c).trim() === '')) return;
    const line = i + 2, get = k => (col[k] === undefined ? '' : String(r[col[k]] ?? '').trim());
    const price = Math.round(parseFloat(arDigits(get('price'))) * 100);
    if (!get('name')) errors.push(`سطر ${line}: الاسم مطلوب`);
    if (!(price > 0)) errors.push(`سطر ${line}: السعر غير صالح`);
    const url = get('image_url'); if (url && !/^https?:\/\//i.test(url)) errors.push(`سطر ${line}: رابط الصورة غير صالح`);
    recs.push({ sku: get('sku') || null, name: get('name'), category: get('category') || null, subcategory: get('subcategory') || null, unit: get('unit') || null, price, in_stock: parseStock(get('in_stock')), image_url: url || null });
  });
  if (errors.length || dryRun) return { rows: recs.length, errors, created: 0, updated: 0, preview: recs.slice(0, 5) };
  let created = 0, updated = 0;
  db.transaction(() => {
    for (const p of recs) {
      const ex = p.sku && db.prepare('SELECT id FROM products WHERE merchant_id=? AND sku=?').get(merchant_id, p.sku);
      if (ex) { db.prepare('UPDATE products SET name=?,category=?,subcategory=?,unit=?,price=?,in_stock=?,image_url=? WHERE id=?').run(p.name, p.category, p.subcategory, p.unit, p.price, p.in_stock, p.image_url, ex.id); updated++; }
      else { C.addProduct(db, merchant_id, p.name, p.price, '📦', p); created++; }
    }
  })();
  return { rows: recs.length, errors: [], created, updated };
}
const TEMPLATE_CSV = '\ufeffsku,name,category,subcategory,price,unit,in_stock,image_url\r\n6221234567890,أرز مصري,بقالة,حبوب,38,كجم,1,\r\n';
module.exports = { importProducts, parseTable, TEMPLATE_CSV };
