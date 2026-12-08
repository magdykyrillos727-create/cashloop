// Products the owner names by hand, merged into the shelf from data/additions/*.json.
//
// Runs inside the server at boot (not only in the shell boot script, so it cannot be skipped by a
// deploy that starts the app another way). Merges by sku and is idempotent: a row already there keeps
// its data, an empty field is filled, and nothing is invented. A row with no price is shelved as
// "price on request" rather than with a made-up number.
const fs = require('fs');
const path = require('path');

function applyAdditions(db, dir) {
  const folder = dir || path.join(__dirname, '..', 'data', 'additions');
  let files = [];
  try { files = fs.readdirSync(folder).filter(f => f.endsWith('.json')); } catch (e) { return { files: 0, created: 0, existed: 0, no_price: 0 }; }
  const st = { files: files.length, created: 0, existed: 0, no_price: 0, no_photo: 0 };
  const cols = new Set(db.prepare('PRAGMA table_info(products)').all().map(c => c.name));
  const getBySku = db.prepare('SELECT id FROM products WHERE sku = ?');
  // The category and the emoji are the row's own when it carries them: a hypermarket row is بقالة or
  // مشروبات, not the pharmacy's أدوية, and a wrong section is a wrong shelf.
  const ins = db.prepare(`INSERT INTO products(sku, name, name_ar, name_en, category, unit, price, image_url, emoji, active, rx, controlled${cols.has('form') ? ', form' : ''}${cols.has('image_source') ? ', image_source' : ''}${cols.has('image_kind') ? ', image_kind' : ''}${cols.has('manufacturer') ? ', manufacturer' : ''})
    VALUES(@sku, @name, @name_ar, @name_en, @category, @unit, @price, @image_url, @emoji, 1, 0, 0${cols.has('form') ? ', @form' : ''}${cols.has('image_source') ? ', @image_source' : ''}${cols.has('image_kind') ? ', @image_kind' : ''}${cols.has('manufacturer') ? ', @manufacturer' : ''})`);
  // The maker is part of the row the file describes: filled when the row has none, never overwritten.
  const setMaker = cols.has('manufacturer') ? db.prepare("UPDATE products SET manufacturer=? WHERE id=? AND (manufacturer IS NULL OR trim(manufacturer)='')") : null;
  const link = db.prepare('INSERT OR IGNORE INTO store_products(merchant_id, product_id, price, in_stock) VALUES(?,?,?,1)');
  const setShelfPrice = db.prepare('UPDATE store_products SET price=? WHERE merchant_id=? AND product_id=? AND (price IS NULL OR price<=1)');
  // A row whose price the file marks verified is the file's to correct, not only to fill: a name fixed
  // for a medicine and a price moved to the registry price have to reach a row that already exists.
  const updProd = db.prepare('UPDATE products SET name=?, name_ar=?, name_en=COALESCE(?,name_en), price=? WHERE id=?');
  const updShelf = db.prepare('UPDATE store_products SET price=? WHERE merchant_id=? AND product_id=?');
  const run = db.transaction(() => {
    for (const f of files) {
      let rows = [];
      try { rows = JSON.parse(fs.readFileSync(path.join(folder, f), 'utf8')); } catch (e) { console.log('additions: ' + f + ' unreadable: ' + e.message); continue; }
      for (const r of rows) {
        const sku = String(r.sku || '').trim(), nameAr = String(r.name_ar || '').trim();
        if (!sku || !nameAr) continue;
        const piastres = r.price_piastres != null && Number(r.price_piastres) > 0 ? Math.round(Number(r.price_piastres))
          : (r.price_egp != null && Number(r.price_egp) > 0 ? Math.round(Number(r.price_egp) * 100) : null);
        const img = /^https?:\/\//i.test(r.image_url || '') ? r.image_url.trim() : null;
        if (piastres == null) st.no_price++;
        if (!img) st.no_photo++;
        const merchant = Number(r.merchant_id || 3);
        const found = getBySku.get(sku);
        if (found) {
          st.existed++;
          if (r.price_verified === true && piastres != null) {
            updProd.run(nameAr, nameAr, String(r.name_en || '').trim() || null, piastres, found.id);
            updShelf.run(piastres, merchant, found.id);
            st.updated = (st.updated || 0) + 1;
          } else if (piastres != null) setShelfPrice.run(piastres, merchant, found.id);
          if (setMaker && String(r.manufacturer || '').trim()) setMaker.run(String(r.manufacturer).trim(), found.id);
          link.run(merchant, found.id, piastres);
          continue;
        }
        const id = ins.run({ sku, name: nameAr, name_ar: nameAr, name_en: String(r.name_en || '').trim() || null,
          category: String(r.category || '').trim() || 'أدوية', emoji: String(r.emoji || '').trim() || '💊',
          unit: String(r.unit || '').trim() || null, price: piastres != null ? piastres : 1, image_url: img,
          form: String(r.form || '').trim() || null, image_source: img ? 'manual' : null, image_kind: img ? 'real' : null,
          manufacturer: String(r.manufacturer || '').trim() || null }).lastInsertRowid;
        link.run(merchant, id, piastres);
        st.created++;
      }
    }
  });
  run();
  console.log('additions: ' + JSON.stringify(st));
  return st;
}
module.exports = { applyAdditions };
