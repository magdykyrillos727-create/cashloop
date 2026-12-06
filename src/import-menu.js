// Import a printed restaurant menu from data/menus/<file>.json.
// The printed section names become the store's sections, in printed order, and a product with
// several printed prices gets one variant per printed size. Re-running is safe: the merchant's
// previous rows for this menu (same SKU prefix) are replaced, nothing else is touched.
//
// Usage: node src/import-menu.js data/menus/zinger.json [--apply] [--db <file>]
const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');
const args = process.argv.slice(2);
const file = args.find(a => !a.startsWith('--'));
const APPLY = args.includes('--apply');
const di = args.indexOf('--db');
const DB_FILE = di >= 0 ? args[di + 1] : path.join(__dirname, '..', 'data', 'cashloop.db');
const menu = JSON.parse(fs.readFileSync(file, 'utf8'));
const P = menu.sku_prefix;
const piastres = n => Math.round(n * 100);

const db = new Database(DB_FILE);
db.pragma('journal_mode = WAL');
const tx = db.transaction(() => {
  const m = menu.merchant;
  let row = db.prepare('SELECT id FROM merchants WHERE name=?').get(m.name);
  if (row) {
    db.prepare(`UPDATE merchants SET name_en=?,sector=?,emoji=?,address=?,phone=?,phone2=?,commission_bp=?,cashback_bp=?,active=1,open=1 WHERE id=?`)
      .run(m.name_en || null, m.sector, m.emoji, m.address, m.phone, m.phone2, m.commission_bp, m.cashback_bp, row.id);
  } else {
    const info = db.prepare(`INSERT INTO merchants(name,name_en,sector,emoji,address,phone,phone2,commission_bp,cashback_bp,active,open,show_cashback,collection_mode,kind,fulfilment,is_demo)
      VALUES(?,?,?,?,?,?,?,?,?,1,1,1,'PLATFORM_COLLECTED','local','DELIVERED',1)`)
      .run(m.name, m.name_en || null, m.sector, m.emoji, m.address, m.phone, m.phone2, m.commission_bp, m.cashback_bp);
    row = { id: info.lastInsertRowid };
  }
  const mid = row.id;
  // clear this menu's previous rows only
  const old = db.prepare(`SELECT p.id FROM store_products sp JOIN products p ON p.id=sp.product_id WHERE sp.merchant_id=? AND p.sku LIKE ?`).all(mid, P + '-%');
  for (const o of old) {
    db.prepare('DELETE FROM product_variants WHERE product_id=?').run(o.id);
    db.prepare('DELETE FROM store_products WHERE product_id=?').run(o.id);
    db.prepare('DELETE FROM products WHERE id=?').run(o.id);
  }
  db.prepare('DELETE FROM store_sections WHERE merchant_id=?').run(mid);
  const insP = db.prepare(`INSERT INTO products(sku,name,name_ar,category,description,price,unit,active,emoji,image_source,image_kind)
    VALUES(?,?,?,?,?,?,?,1,?,?,?)`);
  const insV = db.prepare('INSERT INTO product_variants(product_id,size,stock,price,kind) VALUES(?,?,?,?,?)');
  const insS = db.prepare('INSERT OR REPLACE INTO store_products(merchant_id,product_id,price,in_stock) VALUES(?,?,?,1)');
  const insSec = db.prepare('INSERT OR REPLACE INTO store_sections(merchant_id,category,label,position,hidden) VALUES(?,?,?,?,0)');
  let n = 0;
  menu.sections.forEach((sec, si) => {
    insSec.run(mid, sec.name, sec.name, si);
    sec.items.forEach(it => {
      n += 1;
      const sizes = it.sizes && it.sizes.length ? it.sizes : [['عادي', 0]];
      const base = Math.min(...sizes.map(s => piastres(s[1])));
      const sku = `${P}-${String(n).padStart(4, '0')}`;
      const info = insP.run(sku, it.name, it.name, sec.name, it.desc || null, base, sizes[0][0], sec.emoji || menu.merchant.emoji || '🍽️', 'menu', 'text');
      const pid = info.lastInsertRowid;
      for (const [label, price] of sizes) insV.run(pid, label, 999, piastres(price), 'size');
      insS.run(mid, pid, base);
    });
  });
  return { mid, n };
});
const { mid, n } = APPLY ? tx() : { mid: 0, n: menu.sections.reduce((a, s) => a + s.items.length, 0) };
console.log(`${APPLY ? 'imported' : 'dry run'}: ${menu.merchant.name} merchant ${mid} — ${menu.sections.length} sections, ${n} items`);
db.close();
