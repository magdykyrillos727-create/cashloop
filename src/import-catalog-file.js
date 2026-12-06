// Any catalogue CSV in, rows merged into one merchant, re-runnable.
//
// Two shapes are handled: the hyper/fresh files (sku, name, category, subcategory, price, unit, in_stock,
// image_url) and the clothes/shoes files (sku, name_ar, name_en, category, subcategory, price, currency,
// colors, sizes, image_url, ...). A separate names file fills Arabic/Latin names by sku for the hyper rows.
//
// Same rules as the pharmacy load: merge by sku, never delete; no price means "price on request"; no photo
// keeps the app's fallback; nothing is invented.
//
// Usage: node src/import-catalog-file.js --file <csv[,csv]> --merchant 1 [--names <csv>] [--db <file>]
const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');
const args = process.argv.slice(2);
const arg = (n, d = null) => { const i = args.indexOf('--' + n); return i >= 0 ? (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true) : d; };
const FILES = String(arg('file', '')).split(',').filter(Boolean);
const MERCHANT = +(arg('merchant', 0)) || 0;
const NAMES = arg('names');
const DB_FILE = arg('db') || path.join(__dirname, '..', 'data', 'cashloop.db');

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

const db = new Database(DB_FILE);
const has = c => db.prepare('PRAGMA table_info(products)').all().some(x => x.name === c);
for (const col of ['form', 'image_source', 'image_kind']) if (!has(col)) db.exec(`ALTER TABLE products ADD COLUMN ${col} TEXT`);

const names = new Map();
if (NAMES) for (const r of parseCsv(NAMES)) if (r.sku) names.set(r.sku, r);

const st = { merchant: MERCHANT, files: FILES.length, rows: 0, created: 0, already: 0, shelved: 0, no_price: 0, no_photo: 0, junk: 0 };
const getBySku = db.prepare('SELECT id, name_ar, name_en, image_url FROM products WHERE sku = ?');
const ins = db.prepare(`INSERT INTO products(sku, name, name_ar, name_en, category, subcategory, unit, price, image_url, emoji, active, rx, controlled, image_source, image_kind)
  VALUES(@sku, @name, @name_ar, @name_en, @category, @subcategory, @unit, @price, @image_url, @emoji, 1, 0, 0, @image_source, @image_kind)`);
const upd = db.prepare(`UPDATE products SET name_ar=COALESCE(NULLIF(TRIM(COALESCE(name_ar,'')),''), @name_ar),
  name_en=COALESCE(NULLIF(TRIM(COALESCE(name_en,'')),''), @name_en),
  image_url=COALESCE(NULLIF(TRIM(COALESCE(image_url,'')),''), @image_url) WHERE id=@id`);
const link = db.prepare('INSERT OR IGNORE INTO store_products(merchant_id, product_id, price, in_stock) VALUES(?,?,?,1)');

const EMOJI = { 'خضار': '🥬', 'فاكهة': '🍎', 'فاكهه': '🍎', 'لحوم': '🥩', 'دواجن': '🍗', 'البان': '🥛', 'ألبان': '🥛', 'مخبوزات': '🥖',
  'مشروبات': '🥤', 'بقالة': '🛒', 'منظفات': '🧼', 'رجالي': '👕', 'نسائي': '👗', 'أحذية': '👟', 'احذية': '👟' };

const run = db.transaction(() => {
  for (const file of FILES) {
    for (const r of parseCsv(file)) {
      const sku = (r.sku || '').trim(); if (!sku) continue;
      st.rows++;
      const n = names.get(sku) || {};
      const nameAr = (r.name_ar || n.name_ar || '').trim();
      const nameEn = (r.name_en || n.name_en || '').trim();
      const name = nameAr || nameEn || (r.name || '').trim();
      if (junkName(name)) { st.junk++; continue; }
      const priceEgp = parseFloat(r.price || '0');
      const piastres = priceEgp > 0 ? Math.round(priceEgp * 100) : 0;
      if (!piastres) st.no_price++;
      const img = /^https?:\/\//i.test(r.image_url || '') ? r.image_url.trim() : null;
      if (!img) st.no_photo++;
      const cat = (r.category || '').trim() || null;
      const emoji = EMOJI[cat] || '🛍️';
      const existing = getBySku.get(sku);
      let id;
      if (existing) { st.already++; upd.run({ id: existing.id, name_ar: nameAr, name_en: nameEn, image_url: img }); id = existing.id; }
      else {
        id = ins.run({ sku, name, name_ar: nameAr || null, name_en: nameEn || null, category: cat, subcategory: (r.subcategory || '').trim() || null,
          unit: (r.unit || '').trim() || null, price: piastres > 0 ? piastres : 1, image_url: img, emoji,
          image_source: path.basename(file), image_kind: img ? 'real' : null }).lastInsertRowid;
        st.created++;
      }
      link.run(MERCHANT, id, piastres > 0 ? piastres : null);
      st.shelved++;
    }
  }
});
run();
const total = db.prepare('SELECT count(*) c FROM store_products WHERE merchant_id=?').get(MERCHANT).c;
console.log(JSON.stringify({ ...st, shelf_total: total }, null, 1));
db.close();
