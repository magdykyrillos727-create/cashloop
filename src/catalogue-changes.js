// Corrections to catalogue rows that already exist, applied inside the server at boot.
//
// The lists live in data/catalogue-changes/*.json: one object per change with the product id, the field, the
// value the row must currently hold, the new value and the sources behind it. This is the only writer of
// catalogue corrections, and it refuses rather than guesses:
//
//   * every list runs inside one transaction - all of it lands or none of it does;
//   * a change whose "old" value does not match what the row actually holds is SKIPPED and reported, never
//     forced, so a list written against another copy of the catalogue cannot overwrite newer data;
//   * nothing is deleted: a merged row is deactivated and delisted, its id stays for the orders that name it;
//   * running it twice changes nothing the second time (idempotent), so it is safe on every boot.
//
// It runs from the server, not only from the shell boot script, because a deploy that starts the app another
// way must still apply the corrections - the same reason the additions importer lives here.
const fs = require('fs');
const path = require('path');

const norm = s => String(s || '').replace(/[\u064B-\u0652]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
  .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const piastres = v => (v == null || v === '' ? null : Math.round(Number(v) * 100));
const eq = (a, b) => (a == null && b == null) || String(a) === String(b);

function applyChanges(db, dir) {
  const folder = dir || path.join(__dirname, '..', 'data', 'catalogue-changes');
  let files = [];
  try { files = fs.readdirSync(folder).filter(f => f.endsWith('.json') && f !== 'last-report.json').sort(); } catch (e) { return { files: 0, applied: 0, skipped: 0, already: 0, changes: [] }; }

  const out = { files: files.length, applied: 0, skipped: 0, already: 0, changes: [] };
  const log = o => out.changes.push(o);

  const getP = db.prepare('SELECT id, sku, name, name_ar, price, price_on_request, active FROM products WHERE id=?');
  const off = db.prepare('UPDATE products SET active=0 WHERE id=?');
  const delist = db.prepare('UPDATE store_products SET in_stock=0 WHERE product_id=?');
  const hasVariant = db.prepare('SELECT id FROM product_variants WHERE product_id=? AND kind=? AND COALESCE(per_count,0)=COALESCE(?,0)');
  const insVariant = db.prepare('INSERT INTO product_variants(product_id,colour,colour_ar,size,stock,price,kind,per_count,unit_label) VALUES(?,?,?,?,?,?,?,?,?)');

  // "name=كلير اير 10مجم 14قرص, price=50.00, unit=null" -> the name and price the row must still carry.
  function sameRow(p, old) {
    const txt = String(old || '');
    const m = txt.match(/name=([^,]+)/);
    if (!m) return true;
    const first = norm(m[1]).split(' ').filter(w => w.length > 2)[0];
    const have = norm(p.name_ar || p.name);
    if (first && !have.includes(first)) return false;
    const pm = txt.match(/price=([0-9.]+)/);
    if (pm) { const want = piastres(pm[1]); if (want != null && Math.abs(p.price - want) > 1) return false; }
    return true;
  }

  const run = db.transaction(() => {
    for (const f of files) {
      let spec;
      try { spec = JSON.parse(fs.readFileSync(path.join(folder, f), 'utf8')); } catch (e) { log({ file: f, result: 'unreadable: ' + e.message }); continue; }
      const list = spec.changes || (Array.isArray(spec) ? spec : []);
      for (const c of list) {
        const p = getP.get(c.product_id);
        if (!p) { out.skipped++; log({ file: f, id: c.product_id, field: c.field, action: c.action, result: 'no such product' }); continue; }

        if (c.action === 'merge_into') {
          const target = getP.get(c.merge_target);
          if (!target) { out.skipped++; log({ file: f, id: p.id, result: 'merge target missing' }); continue; }
          if (p.active === 0) { out.already++; log({ file: f, id: p.id, result: 'already merged' }); continue; }
          if (!sameRow(p, c.old_value)) { out.skipped++; log({ file: f, id: p.id, result: 'row is not the product this change describes (' + (p.name_ar || p.name) + ')' }); continue; }
          off.run(p.id); delist.run(p.id); out.applied++;
          log({ file: f, id: p.id, action: 'merge_into', target: target.id, result: 'deactivated and delisted' });
          continue;
        }

        if (c.action === 'create_variant') {
          const v = c.new_value || {};
          const parent = Number(v.parent || c.product_id);
          const price = piastres(v.price);
          if (!v.kind || !(price > 0)) { out.skipped++; log({ file: f, id: p.id, result: 'variant without kind or price' }); continue; }
          if (hasVariant.get(parent, v.kind, v.per_count || null)) { out.already++; log({ file: f, id: parent, kind: v.kind, result: 'variant already there' }); continue; }
          insVariant.run(parent, v.kind, v.kind === 'strip' ? 'شريط' : 'علبة', String(v.per_count || ''), 1000000, price,
            v.kind, v.per_count || null, v.unit_label || null);
          out.applied++;
          log({ file: f, id: parent, action: 'create_variant', kind: v.kind, price_egp: v.price, result: 'created' });
          if (parent !== p.id) { off.run(p.id); delist.run(p.id); log({ file: f, id: p.id, result: 'retired, now the ' + v.kind + ' variant of ' + parent }); }
          continue;
        }

        if (c.action === 'keep') { out.already++; log({ file: f, id: p.id, field: c.field, result: 'keep' }); continue; }

        if (c.action === 'update') {
          const field = c.field;
          if (field === 'price') {
            const want = piastres(c.old_value), to = piastres(c.new_value);
            if (p.price !== want) { out.skipped++; log({ file: f, id: p.id, field: 'price', result: 'current ' + (p.price / 100) + ' is not the expected ' + c.old_value }); continue; }
            if (p.price === to) { out.already++; log({ file: f, id: p.id, field: 'price', result: 'already ' + (to / 100) }); continue; }
            db.prepare('UPDATE products SET price=? WHERE id=?').run(to, p.id);
            db.prepare('UPDATE store_products SET price=? WHERE product_id=? AND price IS NOT NULL').run(to, p.id);
            out.applied++; log({ file: f, id: p.id, field: 'price', from_egp: p.price / 100, to_egp: to / 100, result: 'updated' });
            continue;
          }
          if (field === 'price_on_request') {
            const want = Number(c.old_value), to = Number(c.new_value);
            if (Number(p.price_on_request) !== want) { out.skipped++; log({ file: f, id: p.id, field, result: 'current ' + p.price_on_request + ' is not the expected ' + want }); continue; }
            db.prepare('UPDATE products SET price_on_request=? WHERE id=?').run(to, p.id);
            out.applied++; log({ file: f, id: p.id, field, from: want, to, result: 'updated' });
            continue;
          }
          if (field === 'sku') {
            if (!eq(p.sku, c.old_value)) { out.skipped++; log({ file: f, id: p.id, field: 'sku', result: 'current sku is not the expected one (' + p.sku + ')' }); continue; }
            if (p.sku === c.new_value) { out.already++; log({ file: f, id: p.id, field: 'sku', result: 'already correct' }); continue; }
            db.prepare('UPDATE products SET sku=? WHERE id=?').run(String(c.new_value), p.id);
            out.applied++; log({ file: f, id: p.id, field: 'sku', from: p.sku, to: c.new_value, result: 'updated' });
            continue;
          }
          out.skipped++; log({ file: f, id: p.id, field, result: 'unknown field, nothing written' });
          continue;
        }

        out.skipped++; log({ file: f, id: p.id, action: c.action, result: 'unknown action, nothing written' });
      }
    }
  });

  try { run(); out.result = 'applied'; } catch (e) { out.result = 'failed, rolled back: ' + e.message; }
  out.at = new Date().toISOString();
  try { fs.writeFileSync(path.join(folder, 'last-report.json'), JSON.stringify(out, null, 1)); } catch (e) { /* a report that cannot be written must not stop the server */ }
  return out;
}

module.exports = { applyChanges };
