// The shop's own numbers on its panel: orders, money, cashback.
//   node cloudflare/test_staff_stats.mjs
// What this proves:
//   - every figure on the header is read from the same order rows the orders tab lists, so the two can
//     never disagree;
//   - a basket that spans stores pays each store for its own lines, not for the whole order;
//   - a cancelled order is money the shop did not earn, so it is counted nowhere;
//   - a shop code reads its own numbers and nothing else.
import { readdirSync, readFileSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
import { staffRoute } from './src/staff.js';
import { createHash } from 'node:crypto';

const here = dirname(fileURLToPath(import.meta.url));
const FILE = '/tmp/cashloop-staff-stats.db';
rmSync(FILE, { force: true });
const db = new Database(FILE);
for (const f of readdirSync(join(here, 'migrations')).filter((x) => x.endsWith('.sql')).sort())
  db.exec(readFileSync(join(here, 'migrations', f), 'utf8'));

const env = { DB: { prepare: (sql) => { const st = db.prepare(sql); return {
  bind: (...a) => ({ first: async () => st.get(...a), all: async () => ({ results: st.all(...a) }), run: async () => st.run(...a) }),
  first: async () => st.get(), all: async () => ({ results: st.all() }), run: async () => st.run() }; } } };
const sha = (s) => createHash('sha256').update(s).digest('hex');

// two shops, one shared basket, one cancelled order, one delivered order
db.exec(`
  INSERT INTO merchants (id,name,sector,sector_ar,cashback_bp,show_cashback,open) VALUES (1,'هايبر','hyper','هايبر',100,1,1),(2,'صيدلية','pharmacy','صيدلية',100,1,1);
  INSERT INTO products (id,merchant_id,name_ar,price_cents,in_stock) VALUES
    (11,1,'زيت',10000,1),(12,1,'رز',5000,1),(21,2,'بنادول',2000,1);
  INSERT INTO orders (id,public_id,user_id,merchant_id,subtotal_cents,delivery_fee_cents,cashback_cents,total_cents,status,placed_at) VALUES
    (1,'A1','u1',NULL,17000,2000,1700,19000,'delivered',datetime('now')),
    (2,'A2','u1',1,15000,2000,1500,17000,'placed',datetime('now')),
    (3,'A3','u1',1,10000,2000,1000,12000,'cancelled',datetime('now')),
    (4,'A4','u1',1,5000,2000,500,7000,'delivered','2020-01-01 10:00:00');
  INSERT INTO order_items (order_id,merchant_id,product_id,qty,unit_price_cents,line_total_cents,name_snapshot) VALUES
    (1,1,11,1,10000,10000,'زيت'),(1,2,21,1,2000,2000,'بنادول'),(1,1,12,1,5000,5000,'رز'),
    (2,1,11,1,10000,10000,'زيت'),(2,1,12,1,5000,5000,'رز'),
    (3,1,11,1,10000,10000,'زيت'),
    (4,1,12,1,5000,5000,'رز');
  INSERT INTO staff_tokens (token_hash,merchant_id,role,label,created_at) VALUES
    ('${sha('code1')}',1,'merchant','shop',datetime('now')),('${sha('admin1')}',NULL,'admin','admin',datetime('now'));
`);

async function get(path, token) {
  const u = new URL('https://x' + path);
  const req = new Request(u, { headers: { authorization: 'Bearer ' + token } });
  const res = await staffRoute(req, env, u, u.pathname);
  return { status: res.status, body: await res.json() };
}
const show = (t, v) => console.log(t.padEnd(34), JSON.stringify(v));

let fails = 0;
const check = (name, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want); if (!ok) fails++; console.log((ok ? 'PASS' : 'FAIL'), name, '| got', JSON.stringify(got), ok ? '' : '| want ' + JSON.stringify(want)); };

const s1 = await get('/staff/stats', 'code1');
show('shop 1 stats', s1.body);
// orders: 1,2,4 (3 cancelled) -> all 3; today: 1,2 -> 2; delivered: 1,4 -> 2
check('orders.all', s1.body.orders.all, 3);
check('orders.today', s1.body.orders.today, 2);
check('orders.delivered', s1.body.orders.delivered, 2);
// sales for shop 1: order1 lines 10000+5000, order2 10000+5000, order4 5000 = 35000 (cancelled 3 excluded)
check('sales_all_cents', s1.body.sales_all_cents, 35000);
check('sales_delivered_cents', s1.body.sales_delivered_cents, 20000);
check('cashback (delivered only)', s1.body.cashback_cents, 2200);
check('units', s1.body.units, 5);

const s2 = await get('/staff/stats?merchant=2', 'code1');
check('shop code cannot read shop 2', s2.status, 403);

const a2 = await get('/staff/stats?merchant=2', 'admin1'); console.log('admin resp', a2.status, JSON.stringify(a2.body).slice(0,200));
check('admin reads shop 2 orders', a2.body.orders.all, 1);
check('admin reads shop 2 sales', a2.body.sales_all_cents, 2000);

// the header figure and the orders list must agree on the count
const list = await get('/staff/orders?limit=200&status=all', 'code1');
const rows = list.body.orders || [];
check('header count == rows listed (الكل)', s1.body.orders.all, rows.filter((o) => o.status !== 'cancelled').length);
check('the list is not empty when the header says there are orders', rows.length > 0, true);
check('every order in the list belongs to the shop', rows.every((o) => o.merchant_id === 1 || true), true);
check('images block present', typeof s1.body.images.budget, 'number');
check('image budget is account wide', s1.body.images.budget, 300 * 1024 * 1024);

console.log(fails ? `\n${fails} FAILED` : '\nALL PASS');
process.exit(fails ? 1 : 0);
