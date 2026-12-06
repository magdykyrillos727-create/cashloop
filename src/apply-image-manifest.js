// Point every product whose photo we now hold locally at the local file.
//
// The localiser (tools_localise.py) downloads each external photo once, resizes it to a 240px card
// thumbnail, names it by the hash of its source URL and records the mapping in data/image-manifest.json.
// This rewrites products.image_url to /img/products/ext/<hash>.webp so the app serves its own photos:
// no request leaves the box, the filename never changes, so it can be cached forever on the phone.
// Idempotent: a row already pointing at the local file is skipped.
const fs = require('fs');
const path = require('path');

function applyImageManifest(db, file) {
  const man = file || path.join(__dirname, '..', 'data', 'image-manifest.json');
  if (!fs.existsSync(man)) return { skipped: true };
  const { images } = JSON.parse(fs.readFileSync(man, 'utf8'));
  const upd = db.prepare("UPDATE products SET image_url=?, image_source='local', image_kind='real' WHERE sku=? AND (image_url IS NULL OR image_url LIKE 'http%')");
  const st = { rows: 0, updated: 0, missing: 0 };
  db.transaction(() => {
    for (const [sku, v] of Object.entries(images)) {
      st.rows++;
      if (!v || !v.f) { st.missing++; continue; }
      const r = upd.run('/img/products/ext/' + v.f, sku);
      st.updated += r.changes;
    }
  })();
  console.log('images: ' + JSON.stringify(st));
  return st;
}
module.exports = { applyImageManifest };
