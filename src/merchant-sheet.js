// The merchant's own price sheet. A pharmacist or a shop owner fills a spreadsheet with a barcode, a
// price and whether the item is in stock; this module turns that file into price and stock changes and
// nothing else. It cannot rename a product and it cannot change a photo: those columns are never read,
// even when the file carries them, and a test proves it.
//
// Matching is barcode first, then our own sku. The first upload from a store is also the barcode
// registration: a row that carries our sku and the shop's barcode stores that pairing, and every later
// upload matches on the barcode alone. A barcode that appears twice in one file, or two barcodes on one
// sku, is refused and reported rather than resolved by picking a winner.
const fs = require('fs');

function ensureSchema(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS store_barcodes(
    merchant_id INTEGER NOT NULL,
    product_id INTEGER NOT NULL,
    barcode TEXT NOT NULL,
    created_at TEXT NOT NULL,
    PRIMARY KEY (merchant_id, barcode))`);
  db.exec(`CREATE UNIQUE INDEX IF NOT EXISTS store_barcodes_one_per_product
    ON store_barcodes(merchant_id, product_id)`);
  // Every price a sheet changes is logged with what it was, what it became, the file it came from and
  // when: a merchant asking "why is this 12 pounds" gets an answer, and a wrong upload can be undone.
  db.exec(`CREATE TABLE IF NOT EXISTS store_price_log(
    id INTEGER PRIMARY KEY, merchant_id INTEGER NOT NULL, product_id INTEGER NOT NULL,
    old_price INTEGER, new_price INTEGER NOT NULL, source TEXT NOT NULL, ts TEXT NOT NULL)`);
}

// ---------- reading the sheet ----------
const HEAD = {
  sku: ['sku', 'our sku', 'الكود', 'كود', 'كود الصنف'],
  barcode: ['barcode', 'ean', 'باركود', 'الباركود', 'بار كود'],
  price: ['price', 'price_egp', 'سعر', 'السعر', 'سعر البيع'],
  in_stock: ['in_stock', 'stock', 'متوفر', 'التوفر', 'الكمية'],
  name: ['name', 'name_ar', 'الاسم', 'اسم الصنف'],
  photo: ['image_url', 'photo', 'صورة', 'الصورة'],
};
function splitCsvLine(line) {
  const out = []; let cur = '', q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) { if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c; }
    else if (c === '"') q = true;
    else if (c === ',' || c === ';' || c === '\t') { out.push(cur); cur = ''; }
    else cur += c;
  }
  out.push(cur);
  return out.map(x => x.trim());
}
const cleanBarcode = v => String(v || '').replace(/[\s'’-]/g, '').replace(/\.0+$/, '');
function parseSheet(text) {
  const lines = String(text || '').replace(/^\uFEFF/, '').split(/\r?\n/).filter(l => l.trim());
  if (!lines.length) return [];
  const head = splitCsvLine(lines[0]).map(h => h.toLowerCase().replace(/\s+/g, ' ').trim());
  const at = {};
  for (const [key, names] of Object.entries(HEAD)) {
    const i = head.findIndex(h => names.includes(h));
    if (i >= 0) at[key] = i;
  }
  if (at.price == null) throw new Error('الشيت مفيهوش عمود سعر');
  const rows = [];
  for (let n = 1; n < lines.length; n++) {
    const cells = splitCsvLine(lines[n]);
    const cell = k => (at[k] == null ? '' : (cells[at[k]] || ''));
    rows.push({
      line: n + 1,
      sku: String(cell('sku')).trim(),
      barcode: cleanBarcode(cell('barcode')),
      price_text: String(cell('price')).trim(),
      stock_text: String(cell('in_stock')).trim(),
    });
  }
  return rows;
}
// A price the shop cannot state, or a zero, is refused: writing it would silently wipe the shelf price.
function readPrice(text) {
  const raw = String(text || '').replace(/[^\d.,-]/g, '').replace(/,/g, '.');
  if (!raw) return { ok: false, reason: 'السعر فاضي' };
  const n = Number(raw);
  if (!Number.isFinite(n)) return { ok: false, reason: 'السعر مش رقم' };
  if (n <= 0) return { ok: false, reason: 'السعر صفر' };
  if (n > 100000) return { ok: false, reason: 'السعر كبير بشكل غير معقول' };
  return { ok: true, piastres: Math.round(n * 100) };
}
function readStock(text) {
  const s = String(text || '').trim().toLowerCase();
  if (!s) return null;
  if (['1', 'yes', 'y', 'true', 'متوفر', 'موجود', 'فيه'].includes(s)) return 1;
  if (['0', 'no', 'n', 'false', 'غير متوفر', 'مش موجود', 'خلص', 'ناقص'].includes(s)) return 0;
  return null;
}

// ---------- the sheet we hand the shop ----------
// Pre-filled with our sku, the name the customer sees, the current price and stock, and an empty
// barcode column. They never type a sku: they add a barcode beside a row that already names the item.
function sheetForStore(db, merchant_id) {
  ensureSchema(db);
  const rows = db.prepare(`SELECT p.sku, COALESCE(p.name_ar,p.name) name, COALESCE(sp.price,p.price) price, sp.in_stock,
      (SELECT b.barcode FROM store_barcodes b WHERE b.merchant_id=sp.merchant_id AND b.product_id=p.id) barcode
    FROM products p JOIN store_products sp ON sp.product_id=p.id
    WHERE sp.merchant_id=? AND p.active=1 AND p.controlled=0 ORDER BY COALESCE(p.name_ar,p.name)`).all(merchant_id);
  const esc = v => {
    const s = v == null ? '' : String(v);
    return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  const out = ['sku,barcode,name_ar,price,in_stock'];
  for (const r of rows) out.push([esc(r.sku), esc(r.barcode || ''), esc(r.name), esc((r.price || 0) / 100), r.in_stock ? 1 : 0].join(','));
  return { rows: rows.length, csv: out.join('\n') + '\n' };
}

// ---------- applying it ----------
const now = () => new Date().toISOString();
function applySheet(db, merchant_id, text, { dryRun = true, source = 'merchant sheet' } = {}) {
  ensureSchema(db);
  const rows = parseSheet(text);
  const report = { merchant_id, dry_run: !!dryRun, rows: [], counts: { matched_barcode: 0, matched_sku: 0, registered: 0, refused: 0, unchanged: 0 } };
  const bySku = db.prepare(`SELECT p.id, p.sku, COALESCE(p.name_ar,p.name) name FROM products p WHERE p.sku=?`);
  const stocked = db.prepare('SELECT 1 x FROM store_products WHERE merchant_id=? AND product_id=?');
  const barcodeOf = db.prepare('SELECT product_id FROM store_barcodes WHERE merchant_id=? AND barcode=?');
  const skuOfBarcode = db.prepare('SELECT barcode FROM store_barcodes WHERE merchant_id=? AND product_id=?');
  const shelf = db.prepare('SELECT COALESCE(price, (SELECT price FROM products WHERE id=?)) price, in_stock FROM store_products WHERE merchant_id=? AND product_id=?');

  // conflicts first: the same barcode twice, or two barcodes on one sku, are refused in the report
  const barcodeCount = new Map(), barcodeSku = new Map(), skuBarcodes = new Map();
  for (const r of rows) {
    if (r.barcode) {
      barcodeCount.set(r.barcode, (barcodeCount.get(r.barcode) || 0) + 1);
      if (r.sku) {
        if (!barcodeSku.has(r.barcode)) barcodeSku.set(r.barcode, new Set());
        barcodeSku.get(r.barcode).add(r.sku);
        if (!skuBarcodes.has(r.sku)) skuBarcodes.set(r.sku, new Set());
        skuBarcodes.get(r.sku).add(r.barcode);
      }
    }
  }
  const conflictFor = r => {
    if (r.barcode && barcodeCount.get(r.barcode) > 1) return 'الباركود متكرر في نفس الشيت';
    if (r.barcode && barcodeSku.get(r.barcode) && barcodeSku.get(r.barcode).size > 1) return 'الباركود على أكتر من صنف';
    if (r.sku && skuBarcodes.get(r.sku) && skuBarcodes.get(r.sku).size > 1) return 'الصنف عليه أكتر من باركود';
    return null;
  };

  const write = [];
  for (const r of rows) {
    const out = { line: r.line, sku: r.sku, barcode: r.barcode, action: '', old_price: null, new_price: null, reason: '' };
    const conflict = conflictFor(r);
    if (conflict) { out.action = 'refused'; out.reason = conflict; report.counts.refused++; report.rows.push(out); continue; }

    // 1. the barcode we already know for this store
    let product = null;
    if (r.barcode) {
      const hit = barcodeOf.get(merchant_id, r.barcode);
      if (hit) { product = db.prepare('SELECT id, sku, COALESCE(name_ar,name) name FROM products WHERE id=?').get(hit.product_id); out.action = 'matched_barcode'; }
    }
    // 2. our sku, which is how the first upload registers the barcode
    if (!product && r.sku) {
      const hit = bySku.get(r.sku);
      if (hit) { product = hit; out.action = r.barcode ? 'registered' : 'matched_sku'; }
    }
    if (!product) {
      out.action = 'refused';
      out.reason = r.sku ? 'الصنف مش موجود في الكتالوج' : 'مفيش باركود معروف ومفيش كود';
      report.counts.refused++; report.rows.push(out); continue;
    }
    if (!stocked.get(merchant_id, product.id)) {
      out.action = 'refused'; out.reason = 'الصنف مش على رف المتجر ده';
      report.counts.refused++; report.rows.push(out); continue;
    }
    // a second barcode for a product that already has one is a conflict, not a replacement
    const existing = skuOfBarcode.get(merchant_id, product.id);
    if (r.barcode && existing && existing.barcode !== r.barcode) {
      out.action = 'refused'; out.reason = 'الصنف مسجل بباركود تاني (' + existing.barcode + ')';
      report.counts.refused++; report.rows.push(out); continue;
    }
    const price = readPrice(r.price_text);
    if (!price.ok) { out.action = 'refused'; out.reason = price.reason; report.counts.refused++; report.rows.push(out); continue; }
    const cur = shelf.get(product.id, merchant_id, product.id);
    out.old_price = cur ? cur.price : null;
    out.new_price = price.piastres;
    out.product_id = product.id;
    out.name = product.name;
    const stock = readStock(r.stock_text);
    out.new_in_stock = stock == null ? (cur ? cur.in_stock : 1) : stock;
    if (out.action === 'registered') report.counts.registered++;
    else if (out.action === 'matched_barcode') report.counts.matched_barcode++;
    else report.counts.matched_sku++;
    if (out.old_price === out.new_price && (cur ? cur.in_stock : 1) === out.new_in_stock) report.counts.unchanged++;
    report.rows.push(out);
    if (r.barcode && !existing) write.push({ product_id: product.id, barcode: r.barcode });
    write.push({ price: out.new_price, in_stock: out.new_in_stock, old_price: out.old_price, product_id: product.id });
  }

  if (!dryRun) {
    const setBarcode = db.prepare('INSERT OR IGNORE INTO store_barcodes(merchant_id,product_id,barcode,created_at) VALUES(?,?,?,?)');
    const setPrice = db.prepare('UPDATE store_products SET price=?, in_stock=? WHERE merchant_id=? AND product_id=?');
    const logPrice = db.prepare('INSERT INTO store_price_log(merchant_id,product_id,old_price,new_price,source,ts) VALUES(?,?,?,?,?,?)');
    const ts = now();
    db.transaction(() => {
      for (const w of write) {
        if (w.barcode) setBarcode.run(merchant_id, w.product_id, w.barcode, ts);
        else {
          setPrice.run(w.price, w.in_stock, merchant_id, w.product_id);
          if (w.old_price !== w.price) logPrice.run(merchant_id, w.product_id, w.old_price, w.price, source, ts);
        }
      }
    })();
  }
  return report;
}

module.exports = { ensureSchema, parseSheet, readPrice, readStock, sheetForStore, applySheet };
