// Load market readings into the reference band. Nothing is guessed: a row without its own source, its own
// read date and a real price is refused, vegetables and fruit are refused by category, and each row carries
// the life its own source earns (four days for poultry and eggs, ten for meat and fish).
//   node src/reference-load.js                          -> every file in data/reference, dry run
//   node src/reference-load.js --apply                  -> write them
//   node src/reference-load.js --file <path> --apply    -> just that reading
const path = require('path');
const fs = require('fs');
const C = require('./core');

const arg = name => { const i = process.argv.indexOf('--' + name); return i > -1 ? process.argv[i + 1] : null; };
const APPLY = process.argv.includes('--apply');
const DB_FILE = arg('db') || process.env.DB_FILE || path.join(__dirname, '..', 'data', 'cashloop.db');
const DIR = path.join(__dirname, '..', 'data', 'reference');

// One file per source and reading date, so a weekly meat reading and a twice-weekly poultry reading live
// side by side without overwriting each other.
function files() {
  const one = arg('file');
  if (one) return fs.existsSync(one) ? [one] : [];
  if (!fs.existsSync(DIR)) return [];
  return fs.readdirSync(DIR).filter(f => f.endsWith('.json')).sort().map(f => path.join(DIR, f));
}

const found = files();
if (!found.length) { console.error('no reading file found in ' + DIR); process.exit(2); }

const db = C.open(DB_FILE);
const report = [];
let allRows = [], allRetire = [];
for (const file of found) {
  const doc = JSON.parse(fs.readFileSync(file, 'utf8'));
  const rows = Array.isArray(doc) ? doc : (doc.rows || []);
  const retire = (Array.isArray(doc) ? [] : (doc.retire || []));
  allRows = allRows.concat(rows);
  allRetire = allRetire.concat(retire);
  report.push({
    file: path.basename(file),
    read_dates: [...new Set(rows.map(r => r.read_date).filter(Boolean))].sort(),
    rows_in_file: rows.length,
    retire,
  });
}

// the app's own opener: it creates the schema, so a fresh database has the table before the first load
const result = APPLY ? C.upsertReference(db, allRows) : { loaded: 0, refused: [], dry_run: allRows.length };
// A key the source stopped publishing is removed outright: leaving it would show a lapsed row forever.
let retired = [];
if (APPLY && allRetire.length) {
  const del = db.prepare('DELETE FROM reference_prices WHERE item_key=?');
  retired = allRetire.filter(k => del.run(String(k)).changes > 0);
}
const band = C.referenceItems(db, { includeExpired: true });
const inBand = band.items.filter(i => !i.expired).length;

console.log(JSON.stringify({
  files: report,
  applied: APPLY,
  ...result,
  retired,
  in_band_now: inBand,
  expired_now: band.expired_count,
  policy: band.policy,
}, null, 1));
db.close();
