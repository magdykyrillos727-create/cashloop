// One pass for the sectors that have no photographs of their own yet: a drawn picture per kind of dish,
// per kind of lab service, in as many variants as it takes that a shelf does not repeat one picture.
//
// Same contract as the clothes importer: image_url is the key, image_kind says 'art' or 'photo', and a
// later pass replaces the file without touching the app.
//
//   node src/import-sector-images.js --sector restaurant --apply
//   node src/import-sector-images.js --sector lab --apply
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const C = require('./core');

const args = process.argv.slice(2);
const arg = (n, d = null) => { const i = args.indexOf('--' + n); return i >= 0 ? (args[i + 1] || true) : d; };
const APPLY = args.includes('--apply');
const SECTOR = String(arg('sector', 'restaurant'));
const ART = SECTOR === 'lab' ? require('./art-lab') : require('./art-food');
const MAGICK = fs.existsSync('/opt/instinct/media/bin/magick') ? '/opt/instinct/media/bin/magick' : 'magick';
const OUT = path.join(__dirname, '..', 'public', 'img', 'art');
const db = C.open(path.join(__dirname, '..', 'data', 'cashloop.db'));

const has = c => db.prepare('PRAGMA table_info(products)').all().some(x => x.name === c);
if (!has('image_prev')) db.exec('ALTER TABLE products ADD COLUMN image_prev TEXT');

const stores = db.prepare('SELECT id FROM merchants WHERE sector=?').all(SECTOR).map(m => m.id);
if (!stores.length) { console.log(`no ${SECTOR} store`); process.exit(0); }

const rows = db.prepare(`SELECT sp.merchant_id, p.id,p.name,p.name_ar,p.name_en,p.category,p.image_url,p.image_kind
  FROM store_products sp JOIN products p ON p.id=sp.product_id
  WHERE sp.merchant_id IN (${stores.map(() => '?').join(',')})
  ORDER BY sp.merchant_id, p.id`).all(...stores);

fs.mkdirSync(OUT, { recursive: true });
// A shop that sells one thing sells it under many names: a pizza place lists "مارجريتا" and "سوبريم",
// a burger place lists "تشيز" and "ميكس لحوم". So the store's own majority dish decides what an
// unrecognised name on its menu is, instead of one grey plate for every one of them.
// The shop's own section is the second half of the name: a "تشيكن تاور" sitting under سندوتشات is a
// sandwich, and the same words under بيتزا are a pizza. The dish word still wins when the name has one.
const nameOf = p => [p.name_ar, p.name, p.name_en].filter(Boolean).join(' ') + ' ' + (p.category || '');
const tally = new Map();
for (const p of rows) {
  const t = ART.typeOf(nameOf(p));
  if (t === 'plate') continue;
  tally.set(p.merchant_id, tally.get(p.merchant_id) || {});
  tally.get(p.merchant_id)[t] = (tally.get(p.merchant_id)[t] || 0) + 1;
}
// Only a shop that really sells one thing gets to name its own unknowns: one kind has to carry most of
// the menu. A mixed restaurant's unlisted name stays a plain plate, which is the honest picture for it.
const houseOf = m => {
  const t = tally.get(m);
  if (!t) return 'plate';
  const total = Object.values(t).reduce((a, b) => a + b, 0);
  const [top, n] = Object.entries(t).sort((a, b) => b[1] - a[1])[0];
  return n / total >= 0.6 ? top : 'plate';
};

const made = new Set(), seen = new Set(), seq = new Map(), plan = [];
for (const p of rows) {
  if (seen.has(p.id)) continue;
  seen.add(p.id);
  const raw = ART.typeOf(nameOf(p));
  const type = raw === 'plate' ? houseOf(p.merchant_id) : raw;
  const k = p.merchant_id + ':' + type;
  const n = seq.get(k) || 0; seq.set(k, n + 1);
  // render reads the product's own name, so the section goes in with it — otherwise the section
  // decides the count but the drawing is picked from the bare name.
  const art = ART.render({ ...p, name_ar: nameOf(p) }, p.id, n);
  const jpg = path.join(__dirname, '..', 'public', art.path.replace(/^\//, ''));
  if (!made.has(jpg) && !fs.existsSync(jpg)) {
    const svg = jpg.replace(/\.jpg$/, '.svg');
    fs.writeFileSync(svg, art.svg);
    if (APPLY) execFileSync(MAGICK, ['-background', 'none', svg, '-resize', '600x600', '-flatten', '-quality', '88', jpg]);
    made.add(jpg);
  }
  plan.push({ id: p.id, name: p.name_ar || p.name, type, art: art.path });
}

if (APPLY) {
  const up = db.prepare(`UPDATE products SET image_prev=COALESCE(image_prev,image_url), image_url=?, image_kind='art', image_source=? WHERE id=?`);
  db.transaction(() => { for (const r of plan) up.run(r.art, 'drawn:' + path.basename(r.art, '.jpg'), r.id); })();
}

const byType = {};
for (const r of plan) byType[r.type] = (byType[r.type] || 0) + 1;
console.log(`${SECTOR}: ${plan.length} rows in ${stores.length} store(s), ${made.size} new images`);
console.log(Object.entries(byType).map(([k, v]) => `${k} ${v}`).join(' · '));
if (!APPLY) console.log('(dry run — pass --apply to write)');
