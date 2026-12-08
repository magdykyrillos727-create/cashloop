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

  const getP = db.prepare('SELECT id, sku, name, name_ar, price, price_on_request, image_url, active FROM products WHERE id=?');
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
        // A rule that sweeps the catalogue names no single row, so it runs before the row lookup.
        // A price below one pound is not a price anyone can pay, so it stops publishing a number and the
        // shelf asks the pharmacist instead. It is a rule, not a one-off edit: it sweeps every row that
        // qualifies on each boot, so a later import cannot slip one back onto the shelf. Every id it
        // touches is logged.
        if (c.action === 'price_floor') {
          const floor = piastres(c.min_egp == null ? 1 : c.min_egp);
          const rows = db.prepare('SELECT id, name_ar, name, price FROM products WHERE active=1 AND price>0 AND price<? AND COALESCE(price_on_request,0)=0').all(floor);
          if (!rows.length) { out.already++; log({ file: f, action: 'price_floor', result: 'nothing under ' + (floor / 100) }); continue; }
          const set = db.prepare('UPDATE products SET price_on_request=1 WHERE id=?');
          for (const r of rows) set.run(r.id);
          out.applied++;
          log({ file: f, action: 'price_floor', count: rows.length, result: 'no number published for ' + rows.length + ' row(s) under ' + (floor / 100) + ': ' + rows.slice(0, 20).map(r => r.id + ' ' + (r.name_ar || r.name) + ' ' + (r.price / 100)).join(' | ') + (rows.length > 20 ? ' | +' + (rows.length - 20) + ' more' : '') });
          continue;
        }


        const p = getP.get(c.product_id);
        if (!p) { out.skipped++; log({ file: f, id: c.product_id, field: c.field, action: c.action, result: 'no such product' }); continue; }

        if (c.action === 'merge_into') {
          const target = getP.get(c.merge_target);
          if (!target) { out.skipped++; log({ file: f, id: p.id, result: 'merge target missing' }); continue; }
          if (p.active === 0) { out.already++; log({ file: f, id: p.id, result: 'already merged' }); continue; }
          if (!sameRow(p, c.old_value)) { out.skipped++; log({ file: f, id: p.id, result: 'row is not the product this change describes (' + (p.name_ar || p.name) + ')' }); continue; }
          if (!c.merge_target_check) { out.skipped++; log({ file: f, id: p.id, result: 'refused: merge target has no merge_target_check, so its identity cannot be verified' }); continue; }
          if (!sameRow(target, c.merge_target_check)) { out.skipped++; log({ file: f, id: target.id, result: 'merge target is not the product this change describes (' + (target.name_ar || target.name) + ')' }); continue; }
          off.run(p.id); delist.run(p.id); out.applied++;
          log({ file: f, id: p.id, action: 'merge_into', target: target.id, result: 'deactivated and delisted' });
          continue;
        }

        if (c.action === 'create_variant') {
          const v = c.new_value || {};
          const parent = Number(v.parent || c.product_id);
          const price = piastres(v.price);
          if (!v.kind || !(price > 0)) { out.skipped++; log({ file: f, id: p.id, result: 'variant without kind or price' }); continue; }
          // The row that RECEIVES the variant must be the medicine the list names, exactly as the row being
          // merged away is checked. A parent id from another catalogue snapshot is how Clear Air's box and
          // strip prices ended up on a gabapentin row, so a list that moves a variant to another row has to
          // carry the parent's own name and price and is refused when they do not match.
          if (parent !== p.id) {
            if (!v.parent_check) { out.skipped++; log({ file: f, id: parent, result: 'refused: variant parent has no parent_check, so its identity cannot be verified' }); continue; }
            const par = getP.get(parent);
            if (!par) { out.skipped++; log({ file: f, id: parent, result: 'variant parent missing' }); continue; }
            if (!sameRow(par, v.parent_check)) { out.skipped++; log({ file: f, id: parent, result: 'variant parent is not the product this change describes (' + (par.name_ar || par.name) + ')' }); continue; }
          }
          if (hasVariant.get(parent, v.kind, v.per_count || null)) { out.already++; log({ file: f, id: parent, kind: v.kind, result: 'variant already there' }); continue; }
          insVariant.run(parent, v.kind, v.kind === 'strip' ? 'شريط' : 'علبة', String(v.per_count || ''), 1000000, price,
            v.kind, v.per_count || null, v.unit_label || null);
          out.applied++;
          log({ file: f, id: parent, action: 'create_variant', kind: v.kind, price_egp: v.price, result: 'created' });
          if (parent !== p.id) { off.run(p.id); delist.run(p.id); log({ file: f, id: p.id, result: 'retired, now the ' + v.kind + ' variant of ' + parent }); }
          continue;
        }

        // Undo of a variant this applier itself wrote: the row it was attached to was not the medicine the
        // list described. It only removes a variant that still carries the product, kind and price the undo
        // names, and it never deletes a variant an order points at - that one is stopped instead.
        if (c.action === 'remove_variant') {
          const v = db.prepare('SELECT id, product_id, kind, price FROM product_variants WHERE id=?').get(c.variant_id);
          const want = c.old_value || {};
          if (!v) { out.already++; log({ file: f, id: c.variant_id, action: 'remove_variant', result: 'variant not there' }); continue; }
          const wantPrice = piastres(want.price);
          if (Number(v.product_id) !== Number(c.product_id) || (want.kind && v.kind !== want.kind) || (wantPrice != null && Math.abs(v.price - wantPrice) > 1)) {
            out.skipped++;
            log({ file: f, id: c.variant_id, result: 'variant is not the one this undo describes (product ' + v.product_id + ', ' + v.kind + ', ' + (v.price / 100) + ')' });
            continue;
          }
          const used = db.prepare('SELECT count(*) c FROM order_items WHERE variant_id=?').get(v.id).c;
          if (used > 0) {
            db.prepare('UPDATE product_variants SET stock=0 WHERE id=?').run(v.id);
            out.applied++; log({ file: f, id: v.id, action: 'remove_variant', product_id: v.product_id, kind: v.kind, result: 'stopped, ' + used + ' order line(s) name it' });
            continue;
          }
          db.prepare('DELETE FROM product_variants WHERE id=?').run(v.id);
          out.applied++; log({ file: f, id: v.id, action: 'remove_variant', product_id: v.product_id, kind: v.kind, price_egp: v.price / 100, result: 'removed' });
          continue;
        }

        // The other half of that undo: a row the bad run deactivated comes back, with the shelf links it
        // still had. It only touches a row that is actually off.
        if (c.action === 'restore_row') {
          if (p.active !== 0) { out.already++; log({ file: f, id: p.id, action: 'restore_row', result: 'already active (' + (p.name_ar || p.name) + ')' }); continue; }
          db.prepare('UPDATE products SET active=1 WHERE id=?').run(p.id);
          const relisted = db.prepare('UPDATE store_products SET in_stock=1 WHERE product_id=? AND in_stock=0').run(p.id).changes;
          out.applied++;
          log({ file: f, id: p.id, action: 'restore_row', name: p.name_ar || p.name, shelf_links: relisted, result: 'reactivated' });
          continue;
        }

        // A duplicate row goes off the shelf and stays in the table for the orders that name it. It is only
        // touched while it still holds the name and price the list read from live, so a duplicate list
        // cannot take down a row that has since changed.
        if (c.action === 'retire_row') {
          if (p.active === 0) { out.already++; log({ file: f, id: p.id, action: 'retire_row', result: 'already off (' + (p.name_ar || p.name) + ')' }); continue; }
          if (!sameRow(p, c.old_value)) { out.skipped++; log({ file: f, id: p.id, result: 'row is not the duplicate this change describes (' + (p.name_ar || p.name) + ', ' + (p.price / 100) + ')' }); continue; }
          off.run(p.id); delist.run(p.id);
          out.applied++;
          log({ file: f, id: p.id, action: 'retire_row', name: p.name_ar || p.name, price_egp: p.price / 100, kept: c.keep_id || null, result: 'retired, kept ' + (c.keep_id || 'none') });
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
          // A photo is only written when the row still carries the placeholder the change expects: the
          // same guard the other fields use, so a list written against another copy cannot overwrite a
          // photo someone has since replaced with a better one.
          if (field === 'image_url') {
            if (p.image_url === c.new_value) { out.already++; log({ file: f, id: p.id, field, result: 'already set' }); continue; }
            // "No photo yet" is written three ways in this catalogue - NULL, an empty string, and the
            // shipped placeholder - and which one a row carries depends on the importer that made it. The
            // list names all of them, so a photo lands on a row with no photo of its own, and still never
            // replaces one that does.
            const emptyOk = [c.old_value, ...(c.old_value_in || [])];
            if (!emptyOk.some((v) => eq(p.image_url, v))) { out.skipped++; log({ file: f, id: p.id, field, result: 'current photo is not the expected one (' + p.image_url + ')' }); continue; }
            // The image_source / image_kind columns are added by the importers, not by the base schema, so a
            // database that never ran one of them gets the photo and nothing else rather than a failed list.
            const pcols = new Set(db.prepare('PRAGMA table_info(products)').all().map(r => r.name));
            if (pcols.has('image_source') && pcols.has('image_kind'))
              db.prepare('UPDATE products SET image_url=?, image_source=?, image_kind=? WHERE id=?')
                .run(String(c.new_value), String(c.source || 'verified'), String(c.kind || 'photo'), p.id);
            else db.prepare('UPDATE products SET image_url=? WHERE id=?').run(String(c.new_value), p.id);
            out.applied++; log({ file: f, id: p.id, field, from: p.image_url, to: c.new_value, source: c.source || null, result: 'updated' });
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
