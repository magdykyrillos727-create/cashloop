import Database from 'better-sqlite3';
const db = new Database('/tmp/cashloop-catalog-numbers.db', { readonly: true });
console.log('rows', db.prepare('SELECT count(*) n FROM products').get().n);
console.log(JSON.stringify(db.prepare('SELECT id,name_ar,in_stock,hidden,price_cents,price_on_request FROM products LIMIT 4').all(), null, 0));
