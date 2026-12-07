// Load a market reading into the reference band. Nothing is guessed: a row without its own source, its own
// read date and a real price is refused, and vegetables and fruit are refused by category.
//   node src/reference-load.js                          -> the newest file in data/reference, dry run
//   node src/reference-load.js --apply                  -> write it
//   node src/reference-load.js --file <path> --apply
const path = require('path');
const fs = require('fs');
const C = require('./core');

const arg = name => { const i = process.argv.indexOf('--' + name); return i > -1 ? process.argv[i + 1] : null; };
const APPLY = process.argv.includes('--apply');
const DB_FILE = arg('db') || process.env.DB_FILE || path.join(__dirname, '..', 'data', 'cashloop.db');
const DIR = path.join(__dirname, '..', 'data', 'reference');

function newestFile() {
  if (!fs.existsSync(DIR)) return null;
  const files = fs.readdirSync(DIR).filter(f => f.endsWith('.json')).sort();
  return files.length ? path.join(DIR, files[files.length - 1]) : null;
}

const file = arg('file') || newestFile();
if (!file || !fs.existsSync(file)) { console.error('no reading file found in ' + DIR); process.exit(2); }

const doc = JSON.parse(fs.readFileSync(file, 'utf8'));
const rows = Array.isArray(doc) ? doc : (doc.rows || []);
const dates = [...new Set(rows.map(r => r.read_date).filter(Boolean))].sort();

// the app's own opener: it creates the schema, so a fresh database has the table before the first load
const db = C.open(DB_FILE);

const result = APPLY ? C.upsertReference(db, rows) : { loaded: 0, refused: [], dry_run: rows.length };
const band = C.referenceItems(db, { includeExpired: true });
const inBand = band.items.filter(i => !i.expired).length;

console.log(JSON.stringify({
  file: path.basename(file),
  read_dates: dates,
  rows_in_file: rows.length,
  applied: APPLY,
  ...result,
  in_band_now: inBand,
  expired_now: band.expired_count,
  policy: band.policy,
}, null, 1));
db.close();
