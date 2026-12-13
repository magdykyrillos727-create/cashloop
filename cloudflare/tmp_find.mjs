import Database from 'better-sqlite3';
const db = new Database('/tmp/real-cat.db', { readonly: true });
const q = (sql, ...a) => db.prepare(sql).all(...a);
console.log('7.5 rows:', JSON.stringify(q("SELECT id, name_ar FROM products WHERE name_ar LIKE '%7.5%' AND in_stock=1 AND COALESCE(hidden,0)=0 LIMIT 3").map((r) => r.name_ar)));
console.log('٣٠ rows:', JSON.stringify(q("SELECT id, name_ar FROM products WHERE name_ar LIKE '%٣٠%' AND in_stock=1 AND COALESCE(hidden,0)=0 LIMIT 3").map((r) => r.name_ar)));
console.log('الشمس rows:', JSON.stringify(q("SELECT id, name_ar FROM products WHERE name_ar LIKE '%الشمس%' AND in_stock=1 AND COALESCE(hidden,0)=0 LIMIT 3").map((r) => r.name_ar)));
