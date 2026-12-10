import { readdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { searchProducts } from './src/assistant.js';
const FILE = '/tmp/dbg.db'; rmSync(FILE, { force: true });
const db = new Database(FILE);
for (const f of readdirSync('/downloads/cfw/cloudflare/migrations').filter((x) => x.endsWith('.sql')).sort()) db.exec(readFileSync(join('/downloads/cfw/cloudflare/migrations', f), 'utf8'));
const stmt = (sql) => { let a = []; const st = { bind(...x) { a = x; return st; }, async first() { return db.prepare(sql).get(...a) ?? null; }, async all() { return { results: db.prepare(sql).all(...a) }; }, async run() { return { success: true, meta: db.prepare(sql).run(...a) }; } }; return st; };
const env = { DB: { prepare: stmt } };
db.prepare("INSERT INTO merchants(id,name,sector,sector_ar,cashback_bp,show_cashback,emoji) VALUES(3,'صيدلية الشفاء','pharmacy','صيدلية',300,1,'💊')").run();
for (const [id, name, price, unit] of [[58,'ارموويك 150مجم 10 اقراص',3200,'أقراص'],[59,'ارموويك 50مجم 20 قرص',4300,'شريط · 10']]) {
  db.prepare('INSERT INTO products(id,merchant_id,sku,name_ar,category,price_cents,unit,in_stock) VALUES(?,?,?,?,?,?,?,1)').run(id,3,'SKU-'+id,name,'أدوية',price,unit);
}
const rows = await searchProducts(env, 'عايز ارموويك 50', 8);
console.log('hits:', rows.map((r) => r.name_ar));
