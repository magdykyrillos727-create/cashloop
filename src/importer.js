// Bulk import from CSV or Excel into the master catalog, and optionally select the rows for one store.
// Columns (Arabic or English headers): sku, name, category, subcategory, price, unit, in_stock, image_url
const XLSX = require('xlsx');
const { isControlled, splitName } = require('./core');
const HEAD = { sku: ['sku', 'barcode', 'الباركود', 'كود', 'sku/barcode'], name: ['name', 'الاسم', 'اسم المنتج', 'اسم'],
  name_en: ['name_en', 'english', 'الاسم الانجليزي', 'الاسم الإنجليزي'], description: ['description', 'الوصف', 'وصف', 'المكونات', 'ملاحظات'], category: ['category', 'القسم', 'الفئة'],
  subcategory: ['subcategory', 'القسم الفرعي', 'فئة فرعية'], price: ['price', 'السعر'], unit: ['unit', 'الوحدة'], in_stock: ['in_stock', 'stock', 'متوفر', 'المخزون', 'الحالة'], ingredient_ar: ['ingredient_ar', 'المادة العلمية', 'المادة الفعالة'], image_url: ['image_url', 'image', 'الصورة', 'رابط الصورة'] };
const norm = s => String(s ?? '').trim().toLowerCase();
const arDigits = s => String(s).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/٫/g, '.').replace(/٬/g, '');

function parseTable(buffer, filename = '') {
  const isCsv = /\.csv$/i.test(filename) || !/\.(xlsx|xls)$/i.test(filename);
  const wb = isCsv ? XLSX.read(buffer.toString('utf8').replace(/^\ufeff/, ''), { type: 'string' }) : XLSX.read(buffer, { type: 'buffer' });
  return XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '', raw: false });
}
function parseStock(v) { const s = norm(v); if (s === '') return 1; return ['0', 'false', 'no', 'out', 'غير متوفر', 'نفذ', 'نافذ', 'خالص'].includes(s) ? 0 : 1; }

// Reads and validates every row. Returns { rows, errors, recs }.
function readRows(buffer, filename) {
  const table = parseTable(buffer, filename);
  if (table.length < 2) return { rows: 0, errors: ['الملف فاضي'], recs: [] };
  const header = table[0].map(norm); const col = {};
  for (const [k, names] of Object.entries(HEAD)) { const i = header.findIndex(h => names.map(norm).includes(h)); if (i >= 0) col[k] = i; }
  const errors = [];
  for (const need of ['name', 'price']) if (col[need] === undefined) errors.push('عمود مطلوب غير موجود: ' + need);
  if (errors.length) return { rows: 0, errors, recs: [] };
  const recs = []; const seen = new Set(); const blocked = [];
  table.slice(1).forEach((r, i) => {
    if (r.every(c => String(c).trim() === '')) return;
    const line = i + 2, get = k => (col[k] === undefined ? '' : String(r[col[k]] ?? '').trim());
    const price = Math.round(parseFloat(arDigits(get('price'))) * 100);
    if (!get('name')) errors.push(`سطر ${line}: الاسم مطلوب`);
    if (!(price > 0)) errors.push(`سطر ${line}: السعر غير صالح`);
    const url = get('image_url'); if (url && !/^https?:\/\//i.test(url)) errors.push(`سطر ${line}: رابط الصورة غير صالح`);
    const sku = get('sku') || null;
    if (sku) { if (seen.has(sku)) errors.push(`سطر ${line}: SKU مكرر في نفس الملف (${sku})`); seen.add(sku); }
    const rec = { sku, name: get('name'), name_en: get('name_en') || null, description: get('description') || null, category: get('category') || null, subcategory: get('subcategory') || null, unit: get('unit') || null, price, in_stock: parseStock(get('in_stock')), ingredient_ar: get('ingredient_ar') || null, image_url: url || null };
    if (isControlled(rec)) { blocked.push({ line, sku, name: rec.name, category: rec.category }); return; }
    recs.push(rec);
  });
  return { rows: recs.length, errors, recs, blocked };
}

// Writes the rows into the master catalog. With merchant_id, also selects them for that store
// (a price that differs from the catalog price is kept as that store's own price).
function writeRows(db, merchant_id, recs, { overwritePrice = true } = {}) {
  const sel = db.prepare('SELECT id, price FROM products WHERE sku=?');
  const upd = db.prepare('UPDATE products SET name=?, name_ar=COALESCE(?,name_ar), name_en=COALESCE(?,name_en), ingredient_ar=COALESCE(?,ingredient_ar), description=COALESCE(?,description), category=?, subcategory=?, unit=?, image_url=?, price=? WHERE id=?');
  const updNoPrice = db.prepare('UPDATE products SET name=?, name_ar=COALESCE(?,name_ar), name_en=COALESCE(?,name_en), ingredient_ar=COALESCE(?,ingredient_ar), description=COALESCE(?,description), category=?, subcategory=?, unit=?, image_url=? WHERE id=?');
  const ins = db.prepare('INSERT INTO products(sku,name,name_ar,name_en,ingredient_ar,description,category,subcategory,unit,price,image_url) VALUES(?,?,?,?,?,?,?,?,?,?,?)');
  const link = db.prepare(`INSERT INTO store_products(merchant_id,product_id,price,in_stock) VALUES(?,?,?,?)
    ON CONFLICT(merchant_id,product_id) DO UPDATE SET in_stock=excluded.in_stock, price=COALESCE(excluded.price, store_products.price)`);
  let created = 0, updated = 0, linked = 0;
  db.transaction(() => {
    for (const p of recs) {
      const ex = p.sku ? sel.get(p.sku) : null;
      let id, override = null;
      const nm = splitName(p.name);
      const en = p.name_en || nm.en || null;
      if (ex) {
        id = ex.id;
        if (overwritePrice) upd.run(p.name, nm.ar || null, en, p.ingredient_ar, p.description ?? null, p.category, p.subcategory, p.unit, p.image_url, p.price, id);
        else { updNoPrice.run(p.name, nm.ar || null, en, p.ingredient_ar, p.description ?? null, p.category, p.subcategory, p.unit, p.image_url, id); if (ex.price !== p.price) override = p.price; }
        updated++;
      } else {
        id = ins.run(p.sku, p.name, nm.ar || null, en, p.ingredient_ar, p.description ?? null, p.category, p.subcategory, p.unit, p.price, p.image_url).lastInsertRowid; created++;
      }
      if (merchant_id) { link.run(merchant_id, id, override, p.in_stock); linked++; }
    }
  })();
  return { created, updated, linked };
}

// Store import: catalog upsert (catalog prices are left alone) + select for the store.
// Any error rejects the whole file.
function importProducts(db, merchant_id, buffer, filename, { dryRun = false } = {}) {
  const { rows, errors, recs, blocked } = readRows(buffer, filename);
  if (errors.length || dryRun) return { rows, errors, created: 0, updated: 0, linked: 0, preview: recs.slice(0, 5), blocked };
  const r = writeRows(db, merchant_id, recs, { overwritePrice: false });
  return { rows, errors: [], ...r, blocked };
}
// Catalog import: writes the master catalog only, nothing is selected for any store.
function importCatalog(db, buffer, filename, { dryRun = false } = {}) {
  const { rows, errors, recs, blocked } = readRows(buffer, filename);
  if (errors.length || dryRun) return { rows, errors, created: 0, updated: 0, linked: 0, preview: recs.slice(0, 5), blocked };
  const r = writeRows(db, null, recs, { overwritePrice: true });
  return { rows, errors: [], ...r, blocked };
}
// Prescription flags: sku,requires_prescription -> products.rx. Unknown SKUs are reported, not created.
function importRxFlags(db, buffer, filename = '', { dryRun = false } = {}) {
  const table = parseTable(buffer, filename);
  if (table.length < 2) return { rows: 0, errors: ['الملف فاضي'], rx: 0, not_rx: 0, unknown: [] };
  const header = table[0].map(norm);
  const si = header.indexOf('sku'), ri = header.findIndex(h => ['requires_prescription', 'rx', 'prescription', 'روشتة'].includes(h));
  if (si < 0 || ri < 0) return { rows: 0, errors: ['الملف لازم يكون فيه sku و requires_prescription'], rx: 0, not_rx: 0, unknown: [] };
  const errors = [], unknown = [], recs = [];
  table.slice(1).forEach((r, i) => {
    if (r.every(c => String(c).trim() === '')) return;
    const sku = String(r[si] ?? '').trim(), v = String(r[ri] ?? '').trim().toLowerCase();
    if (!sku) { errors.push(`سطر ${i + 2}: SKU ناقص`); return; }
    if (!['0', '1', 'true', 'false', 'yes', 'no'].includes(v)) { errors.push(`سطر ${i + 2}: قيمة غير مفهومة ${v}`); return; }
    recs.push({ sku, rx: ['1', 'true', 'yes'].includes(v) ? 1 : 0 });
  });
  const sel = db.prepare('SELECT id FROM products WHERE sku=?'), upd = db.prepare('UPDATE products SET rx=? WHERE id=?');
  let rx = 0, not_rx = 0, changed = 0;
  if (!errors.length && !dryRun) db.transaction(() => {
    for (const r of recs) {
      const ex = sel.get(r.sku);
      if (!ex) { unknown.push(r.sku); continue; }
      changed += upd.run(r.rx, ex.id).changes; if (r.rx) rx++; else not_rx++;
    }
  })();
  if (dryRun) for (const r of recs) { if (!sel.get(r.sku)) unknown.push(r.sku); else if (r.rx) rx++; else not_rx++; }
  return { rows: recs.length, errors, rx, not_rx, changed, unknown: unknown.slice(0, 20), unknown_count: unknown.length };
}
// Names-only file: sku,name_ar,name_en -> fills both name columns and rebuilds the combined fallback.
function importNames(db, buffer, filename = '', { dryRun = false } = {}) {
  const table = parseTable(buffer, filename);
  if (table.length < 2) return { rows: 0, errors: ['الملف فاضي'], updated: 0, unknown: 0 };
  const header = table[0].map(norm);
  const si = header.indexOf('sku');
  const ai = header.findIndex(h => ['name_ar', 'name arabic', 'الاسم العربي', 'الاسم'].includes(h));
  const ei = header.findIndex(h => ['name_en', 'name english', 'الاسم الانجليزي', 'الاسم الإنجليزي', 'english'].includes(h));
  if (si < 0 || (ai < 0 && ei < 0)) return { rows: 0, errors: ['الملف لازم يكون فيه sku و name_ar و/أو name_en'], updated: 0, unknown: 0 };
  const recs = []; const errors = [];
  table.slice(1).forEach((r, i) => {
    if (r.every(c => String(c).trim() === '')) return;
    const sku = String(r[si] ?? '').trim();
    if (!sku) { errors.push(`سطر ${i + 2}: SKU ناقص`); return; }
    recs.push({ sku, ar: ai >= 0 ? String(r[ai] ?? '').trim() : null, en: ei >= 0 ? String(r[ei] ?? '').trim() : null });
  });
  if (errors.length || dryRun) return { rows: recs.length, errors, updated: 0, unknown: 0 };
  const sel = db.prepare('SELECT id,name,name_ar,name_en FROM products WHERE sku=?');
  const upd = db.prepare('UPDATE products SET name=?, name_ar=?, name_en=? WHERE id=?');
  let updated = 0, unknown = 0;
  db.transaction(() => {
    for (const r of recs) {
      const ex = sel.get(r.sku);
      if (!ex) { unknown++; continue; }
      const ar = r.ar ?? ex.name_ar, en = r.en ?? ex.name_en;
      upd.run(ar || en || ex.name, ar || null, en || null, ex.id); updated++;
    }
  })();
  return { rows: recs.length, errors: [], updated, unknown };
}
const TEMPLATE_CSV = '\ufeffsku,name,name_en,description,category,subcategory,price,unit,in_stock,image_url\r\n6221234567890,أرز مصري,Egyptian Rice,أرز حبة طويلة,بقالة,حبوب,38,كجم,1,\r\n';
module.exports = { importProducts, importCatalog, importRxFlags, importNames, readRows, parseTable, TEMPLATE_CSV };
