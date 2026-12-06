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
  // The same spelling under two categories shows two tiles for one shelf (البان and ألبان). One list of
  // renames, applied to the rows already in the database, fixes the shelf without re-importing anything.
  let renamed = 0;
  const cf = path.join(__dirname, '..', 'data', 'category-fixes.json');
  if (fs.existsSync(cf)) {
    const fixes = JSON.parse(fs.readFileSync(cf, 'utf8'));
    const up = db.prepare('UPDATE products SET category=? WHERE category=?');
    db.transaction(() => { for (const f of fixes) renamed += up.run(f.to, f.from).changes; })();
  }
  console.log('replaced: ' + n + ' sample rows retired, ' + renamed + ' category rows renamed');
  return { retired: n, renamed };
}
module.exports = { applyReplaced };
