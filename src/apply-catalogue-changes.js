// CLI wrapper: apply one change list to a database file and print what it did.
//   node src/apply-catalogue-changes.js data/catalogue-changes/<file>.json [--db path]
// The same code runs inside the server at boot (src/catalogue-changes.js), which is the path that matters
// on a deploy; this is for running it by hand against a copy.
const path = require('path');
const fs = require('fs');
const Database = require('better-sqlite3');
const { applyChanges } = require('./catalogue-changes');

const file = process.argv[2];
const dbArg = process.argv.indexOf('--db');
const DB_FILE = (dbArg > 0 && process.argv[dbArg + 1]) || process.env.DB_FILE || path.join(__dirname, '..', 'data', 'cashloop.db');
if (!file || !fs.existsSync(file)) { console.log('changes: no file at ' + file); process.exit(0); }
if (!fs.existsSync(DB_FILE)) { console.log('changes: no database at ' + DB_FILE); process.exit(0); }

const db = new Database(DB_FILE);
const one = fs.mkdtempSync(path.join(require('os').tmpdir(), 'chg-'));
fs.copyFileSync(file, path.join(one, 'one.json'));
const out = applyChanges(db, one);
console.log('changes: ' + JSON.stringify(out));
db.close();
