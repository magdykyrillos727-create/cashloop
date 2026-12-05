#!/usr/bin/env node
// Loads Arabic/English product names by SKU. Idempotent and cumulative: run it again with a new
// batch and it overrides only the SKUs in that file, leaving every other row untouched.
//   node tools/load-names.js <csv> [--dry]
// CSV columns: sku,name_ar,name_en  (header required, UTF-8, commas inside quotes are handled)
const fs = require('fs');
const path = require('path');
const C = require('../src/core');

const file = process.argv[2];
const dry = process.argv.includes('--dry');
if (!file) { console.error('usage: node tools/load-names.js <csv> [--dry]'); process.exit(1); }

// Minimal CSV reader: quotes, escaped quotes, commas and newlines inside quotes.
function readCsv(text) {
  const rows = []; let row = [], cell = '', q = false;
  text = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (ch === '"') q = false; else cell += ch; }
    else if (ch === '"') q = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else if (ch === '\r') { /* skip */ }
    else cell += ch;
  }
  if (cell.length || row.length) { row.push(cell); rows.push(row); }
  return rows.filter(r => r.some(c => String(c).trim() !== ''));
}

const db = C.open(process.env.DB_FILE || path.join(__dirname, '..', 'data', 'cashloop.db'));
const rows = readCsv(fs.readFileSync(file, 'utf8'));
const head = rows.shift().map(h => h.trim().toLowerCase());
const iSku = head.indexOf('sku'), iAr = head.indexOf('name_ar'), iEn = head.indexOf('name_en');
if (iSku < 0 || iAr < 0) { console.error('CSV needs sku and name_ar columns, found: ' + head.join(',')); process.exit(1); }

const get = db.prepare('SELECT id, name_ar, name_en FROM products WHERE sku=?');
const upd = db.prepare('UPDATE products SET name_ar=?, name_en=COALESCE(?, name_en) WHERE sku=?');
let updated = 0, missing = [], unchanged = 0;
const work = () => {
  for (const r of rows) {
    const sku = String(r[iSku] || '').trim(); const ar = String(r[iAr] || '').trim(); const en = iEn >= 0 ? String(r[iEn] || '').trim() : '';
    if (!sku || !ar) continue;
    const p = get.get(sku);
    if (!p) { missing.push(sku); continue; }
    if (p.name_ar === ar && (!en || p.name_en === en)) { unchanged++; continue; }
    if (!dry) upd.run(ar, en || null, sku);
    updated++;
  }
};
db.transaction(work)();
console.log(JSON.stringify({ file: path.basename(file), rows: rows.length, updated, unchanged, not_in_catalog: missing.length, dry, sample_missing: missing.slice(0, 5) }, null, 0));
