// Products the owner names by hand, added to the shelf without inventing anything.
//
// One file, data/additions/<anything>.json, a list of rows. Every boot merges it by sku: a row that is
// already there keeps its data and only has empty fields filled, so running this a hundred times changes
// nothing. A list of twenty medicines he names is one file and one deploy, not twenty manual passes.
//
// A row carries: sku, name_ar, name_en, form, unit, price_egp (optional - omit rather than guess),
// image_url (optional), source, source_date, merchant_id (default 3 = the pharmacy), note.
// With no price the product is on the shelf as "price on request": the app never invents a number.
const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');

const file = process.argv[2] || path.join(__dirname, '..', 'data', 'additions', 'pharmacy.json');
const DB_FILE = process.env.DB_FILE || path.join(__dirname, '..', 'data', 'cashloop.db');
if (!fs.existsSync(file)) { console.log('additions: no file at ' + file); process.exit(0); }
if (!fs.existsSync(DB_FILE)) { console.log('additions: no database at ' + DB_FILE); process.exit(0); }
const rows = JSON.parse(fs.readFileSync(file, 'utf8'));
const db = new Database(DB_FILE);
const cols = new Set(db.prepare('PRAGMA table_info(products)').all().map(c => c.name));
for (const c of ['form', 'image_source', 'image_kind', 'note', 'manufacturer', 'source_url']) if (!cols.has(c)) { try { db.exec(`ALTER TABLE products ADD COLUMN ${c} TEXT`); } catch (e) {} }

const getBySku = db.prepare('SELECT id, price FROM products WHERE sku = ?');
const ins = db.prepare(`INSERT INTO products(sku, name, name_ar, name_en, category, unit, price, image_url, emoji, active, rx, controlled, form, image_source, image_kind, manufacturer, source_url)
  VALUES(@sku, @name, @name_ar, @name_en, 'أدوية', @unit, @price, @image_url, '💊', 1, 0, @rx, @form, @image_source, @image_kind, @manufacturer, @source_url)`);
const link = db.prepare('INSERT OR IGNORE INTO store_products(merchant_id, product_id, price, in_stock) VALUES(?,?,?,1)');
const setShelfPrice = db.prepare('UPDATE store_products SET price=? WHERE merchant_id=? AND product_id=? AND (price IS NULL OR price<=1)');

const st = { file: path.basename(file), rows: rows.length, created: 0, existed: 0, no_price: 0, no_photo: 0 };
db.transaction(() => {
  for (const r of rows) {
    const sku = String(r.sku || '').trim();
    const nameAr = String(r.name_ar || '').trim();
    if (!sku || !nameAr) continue;
    const piastres = r.price_egp != null && Number(r.price_egp) > 0 ? Math.round(Number(r.price_egp) * 100) : null;
    const img = /^https?:\/\//i.test(r.image_url || '') ? r.image_url.trim() : null;
    if (piastres == null) st.no_price++;
    if (!img) st.no_photo++;
    const merchant = Number(r.merchant_id || 3);
    const found = getBySku.get(sku);
    if (found) {
      st.existed++;
      if (piastres != null) setShelfPrice.run(piastres, merchant, found.id);
      link.run(merchant, found.id, piastres);
      continue;
    }
    const id = ins.run({ sku, name: nameAr, name_ar: nameAr, name_en: String(r.name_en || '').trim() || null,
      unit: String(r.unit || '').trim() || null, price: piastres != null ? piastres : 1, image_url: img,
      form: String(r.form || '').trim() || null, image_source: img ? 'manual' : null, image_kind: img ? 'real' : null,
      rx: r.rx ? 1 : 0, manufacturer: String(r.manufacturer || '').trim() || null,
      source_url: /^https?:\/\//i.test(r.source || '') ? String(r.source).trim() : null }).lastInsertRowid;
    link.run(merchant, id, piastres);
    st.created++;
  }
})();
console.log('additions: ' + JSON.stringify(st));
