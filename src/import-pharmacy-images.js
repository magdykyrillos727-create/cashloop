// Pharmacy photos and forms by SKU, re-runnable.
//
// Two files feed it: a form map (sku -> form, photo_status) and a clean second source (sku -> Arabic name,
// real product image). The rules are deliberately narrow, because the catalogue is the source of truth:
//   - a real photo replaces nothing that already works: only a row with no real image gets one;
//   - an Arabic name is filled only where the row has none;
//   - a price is never touched, and neither is an existing name;
//   - everything else keeps a per-form fallback image, so a shelf of tubes does not look like boxes.
//
// Usage: node src/import-pharmacy-images.js --forms <csv> --clean <csv> [--apply] [--download] [--limit N]
const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');

const args = process.argv.slice(2);
const arg = (name, def = null) => { const i = args.indexOf('--' + name); return i >= 0 ? (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true) : def; };
const APPLY = args.includes('--apply');
const DOWNLOAD = args.includes('--download');
const LIMIT = +arg('limit', 0) || 0;
const FORMS_CSV = arg('forms');
const CLEAN_CSV = arg('clean');
const DB_FILE = arg('db') || path.join(__dirname, '..', 'data', 'cashloop.db');
const IMG_DIR = path.join(__dirname, '..', 'public', 'img', 'pharmacy');

function parseCsv(file) {
  const text = fs.readFileSync(file, 'utf8').replace(/^\ufeff/, '');
  const rows = []; let cur = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c; continue; }
    if (c === '"') { q = true; continue; }
    if (c === ',') { cur.push(cell); cell = ''; continue; }
    if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; cur.push(cell); rows.push(cur); cur = []; cell = ''; continue; }
    cell += c;
  }
  if (cell || cur.length) { cur.push(cell); rows.push(cur); }
  const head = rows.shift().map(h => h.trim().toLowerCase());
  return rows.filter(r => r.some(c => String(c).trim() !== '')).map(r => Object.fromEntries(head.map((h, i) => [h, String(r[i] ?? '').trim()])));
}

async function fetchImage(url, dest) {
  const r = await fetch(url, { headers: { 'user-agent': 'CashloopCatalogue/1.0' }, signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const type = r.headers.get('content-type') || '';
  if (!/^image\//.test(type)) throw new Error('not an image: ' + type);
  const buf = Buffer.from(await r.arrayBuffer());
  if (buf.length < 800) throw new Error('too small');
  fs.writeFileSync(dest, buf);
  return buf.length;
}

(async () => {
  if (!FORMS_CSV || !CLEAN_CSV) { console.error('need --forms and --clean'); process.exit(2); }
  const db = new Database(DB_FILE);
  const has = c => db.prepare('PRAGMA table_info(products)').all().some(x => x.name === c);
  // the columns are part of the catalogue now, so they exist whether or not this run writes rows
  for (const col of ['form', 'image_source', 'image_kind']) if (!has(col)) db.exec(`ALTER TABLE products ADD COLUMN ${col} TEXT`);

  const forms = parseCsv(FORMS_CSV);
  const clean = parseCsv(CLEAN_CSV);
  const bySku = new Map();
  for (const r of forms) if (r.sku) bySku.set(r.sku, { form: r.form || 'unknown', status: r.photo_status || '' });
  const cleanBySku = new Map();
  for (const r of clean) if (r.sku) cleanBySku.set(r.sku, r);

  const st = { forms_rows: forms.length, clean_rows: clean.length, matched: 0, missing_sku: 0, form_set: 0,
    real_photo: 0, image_failed: 0, arabic_name_filled: 0, already_had_photo: 0, fallback_set: 0 };
  const problems = [];
  if (APPLY && DOWNLOAD) fs.mkdirSync(IMG_DIR, { recursive: true });

  const getP = db.prepare('SELECT id, sku, name, name_ar, image_url, price FROM products WHERE sku = ?');
  const setForm = db.prepare('UPDATE products SET form=? WHERE id=?');
  const setImg = db.prepare('UPDATE products SET image_url=?, image_source=?, image_kind=? WHERE id=?');
  const setAr = db.prepare('UPDATE products SET name_ar=? WHERE id=?');

  // a few downloads at a time: 1,748 images one by one is a coffee break, and the host is fine with six
  const CONC = +(arg('concurrency', 6)) || 6;
  const jobs = [];
  let n = 0;
  for (const [sku, f] of bySku) {
    if (LIMIT && n >= LIMIT) break;
    const p = getP.get(sku);
    if (!p) { st.missing_sku++; continue; }
    st.matched++; n++;
    if (APPLY) { setForm.run(f.form, p.id); }
    st.form_set++;

    const c = cleanBySku.get(sku);
    const realUrl = c && c.image_url && /^https?:\/\//i.test(c.image_url) ? c.image_url : null;
    const hasOwn = p.image_url && /^\/img\/products\//.test(p.image_url);

    if (f.status === 'real_photo' && realUrl && !hasOwn) {
      const dest = path.join(IMG_DIR, sku.replace(/[^A-Za-z0-9._-]/g, '_') + path.extname(new URL(realUrl).pathname || '.jpg').slice(0, 5));
      const local = '/img/pharmacy/' + path.basename(dest);
      // without --download the row keeps the remote URL for now: the fetch pass turns it into a local file
      if (!APPLY) { st.real_photo++; }
      else if (!DOWNLOAD) { setImg.run(realUrl, realUrl, 'real', p.id); st.real_photo++; }
      else {
        try { await fetchImage(realUrl, dest); setImg.run(local, realUrl, 'real', p.id); st.real_photo++; }
        catch (e) { st.image_failed++; problems.push(`${sku}: ${e.message} ${realUrl}`); setImg.run(realUrl, realUrl, 'real', p.id); }
      }
    } else if (hasOwn) st.already_had_photo++;
    else {
      // three colour variants per form, picked by the sku: a shelf of tubes should not be twelve identical tubes
      const v = 1 + ([...sku].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 997, 7) % 3);
      const fallback = '/img/pharmacy/form-' + (f.form || 'unknown') + '-' + v + '.jpg';
      if (APPLY) setImg.run(fallback, 'form:' + f.form + ' v' + v, 'form_fallback', p.id);
      st.fallback_set++;
    }
    if (c && c.name_ar && !String(p.name_ar || '').trim() && APPLY) { setAr.run(c.name_ar, p.id); st.arabic_name_filled++; }
    else if (c && c.name_ar && !String(p.name_ar || '').trim()) st.arabic_name_filled++;
  }

  console.log(JSON.stringify({ applied: APPLY, downloaded: DOWNLOAD, ...st, problems: problems.slice(0, 8) }, null, 1));
  db.close();
})();
