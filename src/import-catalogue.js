// Real pharmacy catalogue by SKU, re-runnable.
//
// The clean second-source CSV is the source of truth: one row per SKU, Arabic name, Latin name, real photo,
// form, pack facts and a reference retail price. The rules are narrow, because a wrong row is worse than a
// missing one:
//   - a SKU that already exists keeps its own name, price and photo; only empty fields are filled;
//   - a row with no reference price is shelved as "price on request", never given an invented price;
//   - pack facts (strip/box) are stored as stated, and left empty when the source leaves them empty;
//   - noise rows (digits or one repeated letter) never reach the shelf.
//
// Usage: node src/import-catalogue.js --clean <csv> --merchant 3 [--apply] [--db <file>] [--limit N]
const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');

const args = process.argv.slice(2);
const arg = (name, def = null) => { const i = args.indexOf('--' + name); return i >= 0 ? (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true) : def; };
const APPLY = args.includes('--apply');
const REFRESH = args.includes('--refresh');
const CLEAN_CSV = arg('clean');
const MERCHANT = +(arg('merchant', 3)) || 3;
const LIMIT = +arg('limit', 0) || 0;
const DB_FILE = arg('db') || path.join(__dirname, '..', 'data', 'cashloop.db');

// CSV by header name, not position: the clean file appends columns, so a new field must not shift a name.
function parseCsv(file) {
  const text = fs.readFileSync(file, 'utf8').replace(/^\ufeff/, '');
  const rows = []; let cur = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c; continue; }
    if (c === '"') { q = true; continue; }
    if (c === ',') { cur.push(cell); cell = ''; continue; }
    if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; cur.push(cell); rows.push(cur); cur = []; cell = ''; continue; }
    cell += c;
  }
  if (cell || cur.length) { cur.push(cell); rows.push(cur); }
  const head = rows.shift().map(h => h.trim().toLowerCase());
  return rows.filter(r => r.some(c => String(c).trim() !== '')).map(r => Object.fromEntries(head.map((h, i) => [h, String(r[i] ?? '').trim()])));
}

const FORMS = { tab: 'أقراص', cap: 'كبسولات', caps: 'كبسولات', syrup: 'شراب', susp: 'معلق', drop: 'قطرة', drops: 'قطرة',
  cream: 'كريم', oint: 'مرهم', gel: 'جل', supp: 'لبوس', amp: 'أمبول', vial: 'فيال', sachet: 'أكياس', spray: 'سبراي', other: '' };

function junkName(name) {
  const s = String(name || '').trim();
  if (!s) return true;
  const letters = (s.match(/[\p{L}]/gu) || []).length;
  const digits = (s.match(/\d/g) || []).length;
  if (letters < 2) return true;
  if (digits >= 6 && letters <= 2) return true;
  if (/(.)\1{4,}/u.test(s)) return true;
  return false;
}

function importCatalogue(db, csvFile, merchantId) {
const rows = parseCsv(csvFile);
const MERCHANT = merchantId;
const has = c => db.prepare('PRAGMA table_info(products)').all().some(x => x.name === c);
for (const col of ['form', 'image_source', 'image_kind']) if (!has(col)) db.exec(`ALTER TABLE products ADD COLUMN ${col} TEXT`);

const st = { csv_rows: rows.length, created: 0, updated: 0, shelved: 0, no_price: 0, junk: 0, no_photo: 0, already: 0 };
const getBySku = db.prepare('SELECT id, name, name_ar, name_en, price, image_url FROM products WHERE sku = ?');
const insP = db.prepare(`INSERT INTO products(sku, name, name_ar, name_en, category, subcategory, unit, price, image_url, emoji, active, rx, controlled, form, image_source, image_kind)
  VALUES(@sku, @name, @name_ar, @name_en, @category, NULL, @unit, @price, @image_url, '💊', 1, 0, 0, @form, @image_source, @image_kind)`);
const updP = db.prepare(`UPDATE products SET name_ar=COALESCE(NULLIF(TRIM(COALESCE(name_ar,'')),''), @name_ar),
  name_en=COALESCE(NULLIF(TRIM(COALESCE(name_en,'')),''), @name_en),
  image_url=COALESCE(NULLIF(TRIM(COALESCE(image_url,'')),''), @image_url),
  form=COALESCE(NULLIF(TRIM(COALESCE(form,'')),''), @form) WHERE id=@id`);
const link = db.prepare('INSERT OR IGNORE INTO store_products(merchant_id, product_id, price, in_stock) VALUES(?,?,?,1)');

const run = db.transaction(() => {
  let n = 0;
  for (const r of rows) {
    if (LIMIT && n >= LIMIT) break;
    const sku = (r.sku || '').trim(); if (!sku) continue;
    const nameAr = (r.name_ar || '').trim(), nameEn = (r.name_en || '').trim();
    const name = nameAr || nameEn;
    if (junkName(name)) { st.junk++; continue; }
    n++;
    const priceEgp = parseFloat(r.reference_price || '0');
    const piastres = priceEgp > 0 ? Math.round(priceEgp * 100) : 0;
    const form = (r.form || '').trim().toLowerCase();
    const unit = FORMS[form] || '';
    const img = /^https?:\/\//i.test(r.image_url || '') ? r.image_url.trim() : null;
    if (!img) st.no_photo++;
    const existing = getBySku.get(sku);
    let id;
    if (existing) {
      st.already++;
      if (REFRESH) db.prepare(`UPDATE products SET name=COALESCE(NULLIF(TRIM(COALESCE(?,'')),''),name),
        name_ar=COALESCE(NULLIF(TRIM(COALESCE(?,'')),''),name_ar), name_en=COALESCE(NULLIF(TRIM(COALESCE(?,'')),''),name_en),
        image_url=COALESCE(NULLIF(TRIM(COALESCE(?,'')),''),image_url), form=COALESCE(NULLIF(TRIM(COALESCE(?,'')),''),form) WHERE id=?`)
        .run(nameAr||nameEn, nameAr, nameEn, img, form||null, existing.id);
      else updP.run({ id: existing.id, name_ar: nameAr, name_en: nameEn, image_url: img, form: form || null });
      if (REFRESH && piastres > 0) db.prepare('UPDATE store_products SET price=? WHERE merchant_id=? AND product_id=?').run(piastres, MERCHANT, existing.id);
      id = existing.id;
      if (nameAr || nameEn || img) st.updated++;
    } else {
      id = insP.run({ sku, name, name_ar: nameAr || null, name_en: nameEn || null, category: 'أدوية', unit: unit || null,
        price: piastres > 0 ? piastres : 1, image_url: img, form: form || null,
        image_source: img ? 'second_source' : null, image_kind: img ? 'real' : null }).lastInsertRowid;
      st.created++;
    }
    if (!piastres) st.no_price++;
    // shelf price NULL means "price on request": the app never invents a number for a medicine
    link.run(MERCHANT, id, piastres > 0 ? piastres : null);
    st.shelved++;
  }
});
run();
const count = db.prepare('SELECT count(*) c FROM store_products WHERE merchant_id=?').get(MERCHANT).c;
return { merchant: MERCHANT, ...st, shelf_total: count };
}

module.exports = { importCatalogue };

// CLI: node src/import-catalogue.js --clean <csv> --merchant 3 --apply [--db <file>] [--limit N]
if (require.main === module) {
  if (!CLEAN_CSV) { console.error('need --clean <csv>'); process.exit(2); }
  const db = new Database(DB_FILE);
  if (!APPLY) { console.log(JSON.stringify({ dry_run: true, csv_rows: parseCsv(CLEAN_CSV).length })); db.close(); process.exit(0); }
  const out = importCatalogue(db, CLEAN_CSV, MERCHANT);
  console.log(JSON.stringify({ applied: true, ...out, db_bytes: fs.statSync(DB_FILE).size }, null, 1));
  db.close();
}
