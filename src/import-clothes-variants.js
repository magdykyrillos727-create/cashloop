// Sizes and colours from the catalogue files the owner already made, into product_variants.
// data/catalog/clothes.csv (CL-…) and shoes.csv (SH-…) each carry a sizes list and a colours list
// per product. Shoes also get the أحذية shelf instead of sitting only under رجالي / نسائي.
//
// Usage: node src/import-clothes-variants.js [--apply] [--db <file>]
const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');
const args = process.argv.slice(2);
const APPLY = args.includes('--apply');
const di = args.indexOf('--db');
const DB_FILE = di >= 0 ? args[di + 1] : path.join(__dirname, '..', 'data', 'cashloop.db');

const split = s => String(s || '').split(',').map(x => x.trim()).filter(Boolean);
const rows = [];
for (const f of ['clothes.csv', 'shoes.csv']) {
  const txt = fs.readFileSync(path.join(__dirname, '..', 'data', 'catalog', f), 'utf8').replace(/^\uFEFF/, '');
  const lines = txt.split(/\r?\n/).filter(Boolean);
  const head = lines[0].split(',');
  for (const line of lines.slice(1)) {
    const cells = [];
    let cur = '', q = false;
    for (const ch of line) {
      if (ch === '"') { q = !q; continue; }
      if (ch === ',' && !q) { cells.push(cur); cur = ''; continue; }
      cur += ch;
    }
    cells.push(cur);
    const o = {}; head.forEach((h, i) => o[h.trim()] = (cells[i] || '').trim());
    rows.push(o);
  }
}

const db = new Database(DB_FILE);
db.pragma('journal_mode = WAL');
const tx = db.transaction(() => {
  const getP = db.prepare('SELECT id, price, category, sku FROM products WHERE sku=?');
  const delV = db.prepare('DELETE FROM product_variants WHERE product_id=?');
  const insV = db.prepare('INSERT OR REPLACE INTO product_variants(product_id,colour,colour_ar,size,stock,price,kind) VALUES(?,?,?,?,?,?,?)');
  const updCat = db.prepare('UPDATE products SET category=? WHERE id=? AND sku LIKE ?');
  let products = 0, variants = 0, shoes = 0, missing = 0;
  for (const r of rows) {
    const p = getP.get(r.sku);
    if (!p) { missing++; continue; }
    const sizes = split(r.sizes), colours = split(r.colors);
    if (!sizes.length && !colours.length) continue;
    delV.run(p.id);
    const cs = colours.length ? colours : [null];
    const ss = sizes.length ? sizes : [null];
    for (const c of cs) for (const s of ss) {
      insV.run(p.id, c, c, s, 50, null, 'size');
      variants++;
    }
    products++;
    if (r.sku.startsWith('SH-') && p.category !== 'أحذية') { updCat.run('أحذية', p.id, 'SH-%'); shoes++; }
  }
  return { products, variants, shoes, missing };
});
const res = APPLY ? tx() : { products: rows.length, variants: 0, shoes: 0, missing: 0 };
console.log(`${APPLY ? 'imported' : 'dry run'}: ${res.products} products, ${res.variants} size/colour variants, ${res.shoes} shoes moved to أحذية, ${res.missing} sku not in db`);
db.close();
