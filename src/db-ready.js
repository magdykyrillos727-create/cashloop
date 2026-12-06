// What the database already holds, so the boot stops redoing work it has already done.
// It also creates the schema on a brand-new file: a fresh host must import, not crash on ALTER TABLE.
//   node src/db-ready.js          -> {"products":n,"pharmacy":n,"hyper":n,"fresh":n,"clothes":n,"classified":n}
//   node src/db-ready.js pharmacy -> just that number
const path = require('path');
const fs = require('fs');
const C = require('./core');

const file = process.env.DB_FILE || path.join(__dirname, '..', 'data', 'cashloop.db');
fs.mkdirSync(path.dirname(file), { recursive: true });
const db = C.open(file); // creates and migrates the schema when the file is empty

const count = sql => { try { return db.prepare(sql).get().c; } catch (e) { return 0; } };
const shelved = m => count(`SELECT count(*) c FROM store_products WHERE merchant_id=${m}`);
const state = {
  products: count('SELECT count(*) c FROM products'),
  pharmacy: shelved(3),
  hyper: shelved(1),
  fresh: shelved(2),
  clothes: shelved(4),
  classified: count('SELECT count(*) c FROM products WHERE category_grid IS NOT NULL'),
};
const only = process.argv[2];
if (only) console.log(String(state[only] || 0));
else console.log(JSON.stringify(state));
db.close();
