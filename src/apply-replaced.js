// A generic sample row that a real catalogue row replaces comes off the shelf.
//
// data/hyper-replaced.json lists the sample SKUs the real hypermarket wave covers (أرز مصري, سكر, لبن
// كامل الدسم ...). The real row is added normally; this only switches the sample off, so a customer
// stops seeing two of the same thing. Idempotent: deactivating an inactive row changes nothing.
const fs = require('fs');
const path = require('path');

function applyReplaced(db, file) {
  const f = file || path.join(__dirname, '..', 'data', 'hyper-replaced.json');
  if (!fs.existsSync(f)) return { skipped: true };
  const { replaced } = JSON.parse(fs.readFileSync(f, 'utf8'));
  const off = db.prepare('UPDATE products SET active=0 WHERE sku=? AND active=1');
  let n = 0;
  db.transaction(() => { for (const r of replaced || []) if (r && r.sku) n += off.run(r.sku).changes; })();
  console.log('replaced: ' + n + ' sample rows retired');
  return { retired: n };
}
module.exports = { applyReplaced };
