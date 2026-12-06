// A medicine the registry has withdrawn comes off the shelf, and the row stays.
//
// data/delisted.json names the SKU, why and when. The row is deactivated (so it cannot be ordered and
// no longer appears on the shelf) and the reason is written into its description, which is the only
// free text the product row has. Deleting it would erase the fact that we once sold it.
const fs = require('fs');
const path = require('path');

function applyDelisted(db, file) {
  const f = file || path.join(__dirname, '..', 'data', 'delisted.json');
  if (!fs.existsSync(f)) return { skipped: true };
  const rows = JSON.parse(fs.readFileSync(f, 'utf8'));
  const off = db.prepare('UPDATE products SET active=0, description=? WHERE sku=?');
  let n = 0;
  db.transaction(() => { for (const r of rows) if (r && r.sku) n += off.run(r.note || 'delisted', r.sku).changes; })();
  console.log('delisted: ' + n + ' rows off the shelf');
  return { delisted: n };
}
module.exports = { applyDelisted };
