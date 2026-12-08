// The reference band's readings, loaded inside the server at boot while the band is still empty.
//
// The shell boot script loads them too, but a deploy that starts the app another way (the panel's own
// start command, a host that runs package.json's start) never runs that script, and the tab would open
// blank with nothing to approve. The app does it itself for the same reason the hand-named additions are
// merged here rather than only in the script. Idempotent: once a reading is in, this does nothing.
const fs = require('fs');
const path = require('path');

function applyIfEmpty(db) {
  let have = 0;
  try { have = db.prepare('SELECT COUNT(*) c FROM reference_prices').get().c; } catch (e) { return { skipped: true, rows: 0 }; }
  if (have > 0) return { skipped: true, rows: have };
  const dir = path.join(__dirname, '..', 'data', 'reference');
  let files = [];
  try { files = fs.readdirSync(dir).filter(f => f.endsWith('.json')).sort(); } catch (e) { return { skipped: true, rows: 0 }; }
  const C = require('./core');
  let rows = [], retire = [];
  for (const f of files) {
    try {
      const doc = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
      rows = rows.concat(Array.isArray(doc) ? doc : (doc.rows || []));
      retire = retire.concat(Array.isArray(doc) ? [] : (doc.retire || []));
    } catch (e) { console.log('reference: ' + f + ' unreadable: ' + e.message); }
  }
  if (!rows.length) return { skipped: true, rows: 0 };
  const res = C.upsertReference(db, rows);
  const del = db.prepare('DELETE FROM reference_prices WHERE item_key=?');
  for (const k of retire) del.run(String(k));
  return { skipped: false, files: files.length, loaded: res.loaded, refused: (res.refused || []).length };
}

module.exports = { applyIfEmpty };
