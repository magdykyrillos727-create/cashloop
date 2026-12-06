// Give every pharmacy SKU the shelf group the registry file gives it.
//
// data/atc-map.json is built once from shelf_atc_map.csv (high and medium confidence rows only, the
// low-confidence ones were dropped rather than guessed) and holds one group per SKU. This writes that
// group to products.category_grid so the store grid can be the drug shelf groups instead of the twelve
// retail categories. A row the map does not name keeps a retail category (hair, supplies) and is only
// moved into "أخرى" when it was sitting in a drug tile. Idempotent: writing the same group twice changes
// nothing.
const fs = require('fs');
const path = require('path');

const DRUG_KEYS = ['other_med', 'vitamins', 'analgesic', 'antibiotic', 'latin_only'];

function applyAtcMap(db, file) {
  const f = file || path.join(__dirname, '..', 'data', 'atc-map.json');
  if (!fs.existsSync(f)) return { skipped: true };
  const map = JSON.parse(fs.readFileSync(f, 'utf8'));
  const tiles = map.tiles || [];
  const keys = new Set(tiles.map(t => t.key));
  const otherKey = (tiles.find(t => t.key === 'atc-other') || {}).key || 'atc-other';
  const upd = db.prepare('UPDATE products SET category_grid=? WHERE sku=? AND COALESCE(category_grid,\'\')<>?');
  const setOther = db.prepare('UPDATE products SET category_grid=? WHERE id=?');
  const st = { mapped: 0, other: 0 };
  db.transaction(() => {
    for (const [sku, key] of Object.entries(map.bySku || {})) {
      if (!key) continue;
      st.mapped += upd.run(key, sku, key).changes;
    }
    const rows = db.prepare(`SELECT p.id, p.category_grid FROM products p
      JOIN store_products sp ON sp.product_id = p.id
      JOIN merchants m ON m.id = sp.merchant_id
      WHERE m.sector = 'pharmacy'`).all();
    for (const r of rows) {
      if (keys.has(r.category_grid)) continue;
      if (r.category_grid && !DRUG_KEYS.includes(r.category_grid) && !/^atc-/.test(r.category_grid)) continue;  // a retail tile keeps its own
      if (setOther.run(otherKey, r.id).changes) st.other++;
    }
  })();
  console.log('atc: ' + JSON.stringify(st));
  return st;
}

module.exports = { applyAtcMap };
