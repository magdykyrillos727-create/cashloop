// Applies a row-level catalogue change list to the live database, at boot, before the server starts.
//
// The list comes from the catalogue agent: one object per change, each carrying the product id, the field,
// the value the row must currently hold, the new value and the sources behind it. This script is the only
// thing that writes catalogue corrections, and it refuses rather than guesses:
//
//   * every change runs inside one transaction - all of it lands or none of it does;
//   * a change whose "old" value does not match what the row actually holds is SKIPPED and reported, never
//     forced, so a list written against an older catalogue cannot silently overwrite newer data;
//   * nothing is deleted: a merged row is deactivated and delisted, its id stays for the orders that name it;
//   * running it twice changes nothing the second time (idempotent), so it is safe on every boot.
//
// Usage: node src/apply-catalogue-changes.js <file.json> [--dry]
const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');

const file = process.argv[2];
const dry = process.argv.includes('--dry');
const DB_FILE = process.env.DB_FILE || path.join(__dirname, '..', 'data', 'cashloop.db');
if (!file || !fs.existsSync(file)) { console.log('changes: no file at ' + file); process.exit(0); }
if (!fs.existsSync(DB_FILE)) { console.log('changes: no database at ' + DB_FILE); process.exit(0); }

const spec = JSON.parse(fs.readFileSync(file, 'utf8'));
const changes = spec.changes || spec || [];
const db = new Database(DB_FILE);
db.pragma('journal_mode = WAL');

const out = { file: path.basename(file), applied: 0, skipped: 0, already: 0, changes: [] };
const log = (o) => { out.changes.push(o); };

// prices in the list are EGP, the database stores piastres
const piastres = v => (v == null || v === '' ? null : Math.round(Number(v) * 100));
const eq = (a, b) => (a == null && b == null) || String(a) === String(b);

const getP = db.prepare('SELECT id, sku, name, name_ar, price, price_on_request, active FROM products WHERE id=?');
// "name=كلير اير 10مجم 14قرص, price=50.00, unit=null" -> the name and the price the row must still carry.
const norm = s => String(s || '').replace(/[\u064B-\u0652]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
  .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
function sameRow(p, old) {
  const txt = String(old || '');
  const m = txt.match(/name=([^,]+)/);
  if (!m) return true;
  const want = norm(m[1]);
  const first = want.split(' ').filter(w => w.length > 2)[0];
  const have = norm(p.name_ar || p.name);
  if (first && !have.includes(first)) return false;
  const pm = txt.match(/price=([0-9.]+)/);
  if (pm) { const wantP = piastres(pm[1]); if (wantP != null && Math.abs(p.price - wantP) > 1) return false; }
  return true;
}
const off = db.prepare('UPDATE products SET active=0 WHERE id=?');
const delist = db.prepare('UPDATE store_products SET in_stock=0 WHERE product_id=?');
const hasVariant = db.prepare("SELECT id FROM product_variants WHERE product_id=? AND kind=? AND COALESCE(per_count,0)=COALESCE(?,0)");
const insVariant = db.prepare("INSERT INTO product_variants(product_id,colour,colour_ar,size,stock,price,kind,per_count,unit_label) VALUES(?,?,?,?,?,?,?,?,?)");

const run = db.transaction(() => {
  for (const c of changes) {
    const p = getP.get(c.product_id);
    if (!p) { out.skipped++; log({ id: c.product_id, field: c.field, action: c.action, result: 'no such product' }); continue; }

    if (c.action === 'merge_into') {
      const target = getP.get(c.merge_target);
      if (!target) { out.skipped++; log({ id: p.id, result: 'merge target missing' }); continue; }
      // The id alone is not proof: a list written against another copy of the catalogue can name a row that
      // is now a different product. The row must still be the medicine the list describes, by name and price,
      // or nothing is touched.
      if (!sameRow(p, c.old_value)) { out.skipped++; log({ id: p.id, result: 'row is not the product this change describes (' + (p.name_ar || p.name) + ')', skipped: true }); continue; }
      if (p.active === 0) { out.already++; log({ id: p.id, result: 'already merged' }); continue; }
      off.run(p.id); delist.run(p.id); out.applied++;
      log({ id: p.id, action: 'merge_into', target: target.id, result: 'deactivated and delisted' });
      continue;
    }

    if (c.action === 'create_variant') {
      const v = c.new_value || {};
      const parent = Number(v.parent || c.product_id);
      const price = piastres(v.price);
      if (!v.kind || !(price > 0)) { out.skipped++; log({ id: p.id, result: 'variant without kind or price' }); continue; }
      if (hasVariant.get(parent, v.kind, v.per_count || null)) { out.already++; log({ id: parent, kind: v.kind, result: 'variant already there' }); continue; }
      insVariant.run(parent, v.kind, v.kind === 'strip' ? 'شريط' : 'علبة', String(v.per_count || ''), 1000000, price,
        v.kind, v.per_count || null, v.unit_label || null);
      out.applied++;
      log({ id: parent, action: 'create_variant', kind: v.kind, price_egp: v.price, result: 'created' });
      // a standalone row that this variant now represents is retired, never deleted
      if (parent !== p.id) { off.run(p.id); delist.run(p.id); log({ id: p.id, result: 'retired, now the ' + v.kind + ' variant of ' + parent }); }
      continue;
    }

    if (c.action === 'keep') { out.already++; log({ id: p.id, field: c.field, result: 'keep (verified ' + c.old_value + ')' }); continue; }

    if (c.action === 'update') {
      const field = c.field;
      if (field === 'price') {
        const want = piastres(c.old_value), to = piastres(c.new_value);
        if (p.price !== want) { out.skipped++; log({ id: p.id, field: 'price', result: 'current ' + (p.price / 100) + ' is not the expected ' + c.old_value, skipped: true }); continue; }
        if (p.price === to) { out.already++; log({ id: p.id, field: 'price', result: 'already ' + (to / 100) }); continue; }
        db.prepare('UPDATE products SET price=? WHERE id=?').run(to, p.id);
        db.prepare('UPDATE store_products SET price=? WHERE product_id=? AND price IS NOT NULL').run(to, p.id);
        out.applied++; log({ id: p.id, field: 'price', from_egp: p.price / 100, to_egp: to / 100, result: 'updated' });
        continue;
      }
      if (field === 'price_on_request') {
        const want = Number(c.old_value), to = Number(c.new_value);
        if (Number(p.price_on_request) !== want) { out.skipped++; log({ id: p.id, field, result: 'current ' + p.price_on_request + ' is not the expected ' + want, skipped: true }); continue; }
        db.prepare('UPDATE products SET price_on_request=? WHERE id=?').run(to, p.id);
        out.applied++; log({ id: p.id, field, from: want, to, result: 'updated' });
        continue;
      }
      if (field === 'sku') {
        if (!eq(p.sku, c.old_value)) { out.skipped++; log({ id: p.id, field: 'sku', result: 'current sku is not the expected one', skipped: true }); continue; }
        if (p.sku === c.new_value) { out.already++; log({ id: p.id, field: 'sku', result: 'already correct' }); continue; }
        db.prepare('UPDATE products SET sku=? WHERE id=?').run(String(c.new_value), p.id);
        out.applied++; log({ id: p.id, field: 'sku', from: p.sku, to: c.new_value, result: 'updated' });
        continue;
      }
      out.skipped++; log({ id: p.id, field, result: 'unknown field, nothing written' });
      continue;
    }

    out.skipped++; log({ id: p.id, action: c.action, result: 'unknown action, nothing written' });
  }
  if (dry) { throw new Error('dry run'); }
});

let failed = null;
try { run(); } catch (e) { if (dry) { failed = 'dry run, rolled back'; } else { failed = e.message; } }
out.dry = dry;
if (failed) out.result = failed;
try {
  fs.writeFileSync(path.join(path.dirname(file), 'last-report.json'), JSON.stringify({ at: new Date().toISOString(), ...out }, null, 1));
} catch (e) { console.log('changes: report not written: ' + e.message); }
console.log('changes: ' + JSON.stringify(out));
db.close();
