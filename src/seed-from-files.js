// The catalogue lives in the repo, not in a database that a restart can wipe.
//
// data/seed/*.json holds every merchant with its products, prices, sections, sizes and colours, written
// straight from the working database. On a host with an empty database this loads the whole catalogue on
// boot, so a fresh deploy comes up with the shops the customer expects and no manual import step.
//
// Usage: node src/seed-from-files.js [--db <file>] [--force]
const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');
const C = require('./core');

const args = process.argv.slice(2);
const di = args.indexOf('--db');
const DB_FILE = di >= 0 ? args[di + 1] : (process.env.DB_FILE || path.join(__dirname, '..', 'data', 'cashloop.db'));
const FORCE = args.includes('--force');
const SEED_DIR = path.join(__dirname, '..', 'data', 'seed');

function loadInto(db, { force = false } = {}) {
  const have = db.prepare('SELECT count(*) c FROM products').get().c;
  if (have > 0 && !force) return { loaded: 0, skipped: true, products: have };
  const files = fs.readdirSync(SEED_DIR).filter(f => f.endsWith('.json')).sort();
  const insM = db.prepare(`INSERT INTO merchants(name,name_en,sector,emoji,address,phone,phone2,commission_bp,cashback_bp,active,open,show_cashback,collection_mode,kind,fulfilment,is_demo)
    VALUES(?,?,?,?,?,?,?,?,?,1,1,?,?,?,?,1)`);
  const insP = db.prepare(`INSERT INTO products(sku,name,name_ar,name_en,category,subcategory,unit,description,emoji,price,image_url,active)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,1)`);
  const insV = db.prepare('INSERT OR REPLACE INTO product_variants(product_id,size,colour_ar,stock,price,kind) VALUES(?,?,?,?,?,?)');
  const insS = db.prepare('INSERT OR REPLACE INTO store_products(merchant_id,product_id,price,in_stock) VALUES(?,?,?,1)');
  const insSec = db.prepare('INSERT OR REPLACE INTO store_sections(merchant_id,category,label,position,hidden) VALUES(?,?,?,?,?)');
  let products = 0, merchants = 0;
  const tx = db.transaction(() => {
    for (const f of files) {
      const doc = JSON.parse(fs.readFileSync(path.join(SEED_DIR, f), 'utf8'));
      const m = doc.merchant;
      let row = db.prepare('SELECT id FROM merchants WHERE name=?').get(m.name);
      if (!row) {
        const info = insM.run(m.name, m.name_en || null, m.sector, m.emoji, m.address || null, m.phone || null, m.phone2 || null,
          m.commission_bp, m.cashback_bp, m.show_cashback == null ? 1 : m.show_cashback, m.collection_mode || 'PLATFORM_COLLECTED',
          m.kind || 'local', m.fulfilment || 'DELIVERED');
        row = { id: info.lastInsertRowid };
        merchants++;
      }
      for (const s of doc.sections || []) insSec.run(row.id, s.category, s.label || s.category, s.position || 0, s.hidden ? 1 : 0);
      for (const p of doc.products || []) {
        const info = insP.run(p.sku || null, p.name, p.name_ar || p.name, p.name_en || null, p.category || null, p.subcategory || null,
          p.unit || null, p.description || null, p.emoji || null, p.price, p.image_url || null);
        const pid = info.lastInsertRowid;
        const vars = typeof p.variants === 'string' ? JSON.parse(p.variants) : (p.variants || []);
        for (const v of vars) {
          if (!v || (!v.size && !v.colour)) continue;
          insV.run(pid, v.size || null, v.colour || null, v.stock == null ? 50 : v.stock, v.price || null, 'size');
        }
        insS.run(row.id, pid, p.price);
        products++;
      }
    }
  });
  tx();
  return { loaded: files.length, merchants, products, skipped: false };
}

module.exports = { loadInto };
if (require.main === module) {
  const db = C.open(DB_FILE); // creates and migrates the schema when the file is new
  const r = loadInto(db, { force: FORCE });
  console.log(JSON.stringify(r));
  db.close();
}
