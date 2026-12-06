// Clothing and shoes get a drawn picture of the garment the name actually says, in the colour it says,
// with three variants per type-and-colour so a shelf never repeats one picture.
//
// The row keeps the key and the kind:
//   image_url   /img/art/<type>-c<colour>-<variant>.jpg
//   image_kind  'art'  (a drawn picture)  |  'photo'  (a real photograph, when one arrives)
//   image_prev  whatever the row pointed at before, so a swap is reversible
//
// When real photographs are available one pass sets image_url to the photo and image_kind='photo';
// nothing in the app changes, because the app only ever reads image_url.
//
//   node src/import-clothes-images.js --dry
//   node src/import-clothes-images.js --apply
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const C = require('./core');
const A = require('./art-garments');

const args = process.argv.slice(2);
const APPLY = args.includes('--apply');
const MAGICK = fs.existsSync('/opt/instinct/media/bin/magick') ? '/opt/instinct/media/bin/magick' : 'magick';
const OUT = path.join(__dirname, '..', 'public', 'img', 'art');
const db = C.open(path.join(__dirname, '..', 'data', 'cashloop.db'));

const has = c => db.prepare('PRAGMA table_info(products)').all().some(x => x.name === c);
if (!has('image_prev')) db.exec('ALTER TABLE products ADD COLUMN image_prev TEXT');

const CLOTHES = db.prepare('SELECT id FROM merchants WHERE sector=?').all('clothes').map(m => m.id);
const rows = db.prepare(`SELECT sp.merchant_id, p.id,p.name,p.name_ar,p.name_en,p.image_url,p.image_kind,p.image_prev
  FROM store_products sp JOIN products p ON p.id=sp.product_id
  WHERE sp.merchant_id IN (${CLOTHES.map(() => '?').join(',')})
  ORDER BY sp.merchant_id, p.id`).all(...CLOTHES);

fs.mkdirSync(OUT, { recursive: true });
const made = new Set();
const plan = [];
const seen = new Set();
const seq = new Map();      // (store, type) -> how many of that type already placed, so neighbours differ
for (const p of rows) {
  if (seen.has(p.id)) continue;
  seen.add(p.id);
  const type = A.typeOf([p.name_ar, p.name, p.name_en].filter(Boolean).join(' '));
  const k = p.merchant_id + ':' + type;
  const n = seq.get(k) || 0; seq.set(k, n + 1);
  const art = A.render(p, p.id, n);
  const jpg = path.join(__dirname, '..', 'public', art.path.replace(/^\//, ''));
  if (!made.has(jpg) && !fs.existsSync(jpg)) {
    fs.writeFileSync(jpg.replace(/\.jpg$/, '.svg'), art.svg);
    if (APPLY) execFileSync(MAGICK, ['-background', 'none', jpg.replace(/\.jpg$/, '.svg'), '-resize', '600x600', '-flatten', '-quality', '88', jpg]);
    made.add(jpg);
  }
  plan.push({ id: p.id, name: p.name_ar || p.name, was: p.image_url, art: art.path, type: art.type, kind: p.image_kind });
}

if (APPLY) {
  const up = db.prepare(`UPDATE products SET image_prev=COALESCE(image_prev,image_url), image_url=?, image_kind='art', image_source=? WHERE id=?`);
  db.transaction(() => { for (const r of plan) up.run(r.art, 'drawn:' + path.basename(r.art, '.jpg'), r.id); })();
}

const byType = {};
for (const r of plan) byType[r.type] = (byType[r.type] || 0) + 1;
console.log(`${plan.length} rows in ${CLOTHES.length} clothing store(s)`);
console.log(Object.entries(byType).map(([k, v]) => `${k} ${v}`).join(' · '));
console.log('images written:', made.size);
for (const r of plan.slice(0, 6)) console.log(`  #${r.id} ${r.name} -> ${r.art}  (was ${r.was || 'nothing'})`);
if (!APPLY) console.log('\n(dry run — pass --apply to write)');
