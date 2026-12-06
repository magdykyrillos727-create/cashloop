// Write one merchant's shelf out as a seed file, so a fresh deploy comes up with the same catalogue.
//
// Usage: node src/seed-dump.js --merchant 3 [--db <file>]
const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');
const args = process.argv.slice(2);
const arg = (n, d = null) => { const i = args.indexOf('--' + n); return i >= 0 ? (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : d) : d; };
const MERCHANT = +(arg('merchant', 0)) || 0;
const DB_FILE = arg('db') || path.join(__dirname, '..', 'data', 'cashloop.db');
const SEED_DIR = path.join(__dirname, '..', 'data', 'seed');
const db = new Database(DB_FILE, { readonly: true });

const m = db.prepare('SELECT * FROM merchants WHERE id=?').get(MERCHANT);
if (!m) { console.error('no merchant ' + MERCHANT); process.exit(2); }
const products = db.prepare(`SELECT p.sku,p.name,p.name_ar,p.name_en,p.category,p.subcategory,p.unit,p.description,p.emoji,
  p.price,p.image_url,p.form,p.category_grid FROM products p JOIN store_products sp ON sp.product_id=p.id
  WHERE sp.merchant_id=? AND p.active=1 ORDER BY p.id`).all(MERCHANT);
const variants = db.prepare(`SELECT pv.product_id,pv.size,pv.colour_ar,pv.stock,pv.price FROM product_variants pv
  JOIN store_products sp ON sp.product_id=pv.product_id WHERE sp.merchant_id=?`).all(MERCHANT);
const byPid = new Map();
for (const v of variants) { if (!byPid.has(v.product_id)) byPid.set(v.product_id, []); byPid.get(v.product_id).push({ size: v.size, colour: v.colour_ar, stock: v.stock, price: v.price }); }
const sections = db.prepare('SELECT category,label,position,hidden FROM store_sections WHERE merchant_id=? ORDER BY position').all(MERCHANT);

const doc = {
  merchant: {
    name: m.name, name_en: m.name_en, sector: m.sector, emoji: m.emoji, address: m.address, phone: m.phone, phone2: m.phone2,
    commission_bp: m.commission_bp, cashback_bp: m.cashback_bp, show_cashback: m.show_cashback,
    collection_mode: m.collection_mode, kind: m.kind, fulfilment: m.fulfilment,
  },
  sections,
  products: products.map(p => ({ ...p, variants: byPid.get(p.id) || undefined })),
};
const file = path.join(SEED_DIR, `${MERCHANT}-${m.sector}.json`);
fs.writeFileSync(file, JSON.stringify(doc));
console.log(JSON.stringify({ file, merchant: m.name, products: products.length, with_photo: products.filter(p => p.image_url).length,
  variants: variants.length, bytes: fs.statSync(file).size }));
