// A copy of the database before any catalogue load. WAL-safe: better-sqlite3's backup takes a consistent
// snapshot even while the server is writing. Keeps the last five, so a bad import can always be undone.
const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');
const dir = path.join(__dirname, '..', 'data', 'backups');
const src = process.argv[2] || path.join(__dirname, '..', 'data', 'cashloop.db');
if (!fs.existsSync(src)) { console.log('backup: no database yet, nothing to copy'); process.exit(0); }
fs.mkdirSync(dir, { recursive: true });
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const dest = path.join(dir, `cashloop-${stamp}.db`);
const db = new Database(src, { readonly: true });
db.backup(dest).then(() => {
  db.close();
  const all = fs.readdirSync(dir).filter(f => f.endsWith('.db')).sort();
  for (const f of all.slice(0, Math.max(0, all.length - 5))) { try { fs.unlinkSync(path.join(dir, f)); } catch (e) {} }
  console.log('backup: ' + dest + ' (' + fs.statSync(dest).size + ' bytes)');
}).catch(e => { console.error('backup failed: ' + e.message); process.exit(0); });
