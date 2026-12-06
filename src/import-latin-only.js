// The 133 EDA rows that only have a Latin name: a separate, clearly labelled set.
//
// They are real registered products with a reference price, but with no Arabic name and no photo they are
// not a full shelf entry. They get their own tile ("أسماء لاتينية فقط (سجل الدواء)") so nobody mistakes
// them for the main pharmacy rows.
//
// Usage: node src/import-latin-only.js --file <csv> --merchant 3 [--apply] [--db <file>]
const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');
const args = process.argv.slice(2);
const arg = (n, d = null) => { const i = args.indexOf('--' + n); return i >= 0 ? (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : d) : d; };
const FILE = arg('file');
const MERCHANT = +(arg('merchant', 3)) || 3;
const APPLY = args.includes('--apply');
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

const db = new Database(DB_FILE);
const has = c => db.prepare('PRAGMA table_info(products)').all().some(x => x.name === c);
if (!has('category_grid')) db.exec('ALTER TABLE products ADD COLUMN category_grid TEXT');
const rows = parseCsv(FILE);
if (!APPLY) { console.log(JSON.stringify({ dry_run: true, rows: rows.length })); process.exit(0); }

const get = db.prepare('SELECT id FROM products WHERE sku=?');
const ins = db.prepare(`INSERT INTO products(sku,name,name_ar,name_en,category,subcategory,unit,price,image_url,emoji,active,rx,controlled,category_grid)
  VALUES(@sku,@name,NULL,@name_en,@category,NULL,@unit,@price,NULL,'🔤',1,0,0,'latin_only')`);
const link = db.prepare('INSERT OR IGNORE INTO store_products(merchant_id,product_id,price,in_stock) VALUES(?,?,?,1)');
const setGrid = db.prepare("UPDATE products SET category_grid='latin_only' WHERE id=?");
let created = 0, already = 0;
db.transaction(() => {
  for (const r of rows) {
    const sku = (r.sku || '').trim(); const name = (r.name_latin || '').trim();
    if (!sku || !name) continue;
    const egp = parseFloat(r.pack_price || '0');
    const piastres = egp > 0 ? Math.round(egp * 100) : null;
    const ex = get.get(sku);
    if (ex) { already++; setGrid.run(ex.id); link.run(MERCHANT, ex.id, piastres); continue; }
    const id = ins.run({ sku, name, name_en: name, category: 'أسماء لاتينية فقط', unit: (r.pack_size || '').trim() || null, price: piastres || 1 }).lastInsertRowid;
    link.run(MERCHANT, id, piastres); created++;
  }
})();
const total = db.prepare('SELECT count(*) c FROM store_products WHERE merchant_id=?').get(MERCHANT).c;
console.log(JSON.stringify({ applied: true, rows: rows.length, created, already, shelf_total: total }));
db.close();
