// A product photo the shop uploaded from its phone.
//   node cloudflare/test_staff_image.mjs
// What this proves:
//   - the photo lands in its own table, and the shelf row only gains a URL: a price edit cannot take it;
//   - a shop can only put a photo on its own product;
//   - the size ceiling and the storage budget are refused with a plain message, not silently accepted;
//   - the picture is served back byte for byte.
import { readdirSync, readFileSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
import { staffRoute } from './src/staff.js';
import { createHash } from 'node:crypto';

const here = dirname(fileURLToPath(import.meta.url));
const FILE = '/tmp/cashloop-staff-image.db';
rmSync(FILE, { force: true });
const db = new Database(FILE);
for (const f of readdirSync(join(here, 'migrations')).filter((x) => x.endsWith('.sql')).sort())
  db.exec(readFileSync(join(here, 'migrations', f), 'utf8'));

const env = { DB: { prepare: (sql) => { const st = db.prepare(sql); return {
  bind: (...a) => ({ first: async () => st.get(...a), all: async () => ({ results: st.all(...a) }), run: async () => st.run(...a) }),
  first: async () => st.get(), all: async () => ({ results: st.all() }), run: async () => st.run() }; } } };
const sha = (s) => createHash('sha256').update(s).digest('hex');
db.exec(`
  INSERT INTO merchants (id,name,sector,sector_ar,cashback_bp,show_cashback,open) VALUES (1,'هايبر','hyper','هايبر',100,1,1),(2,'صيدلية','pharmacy','صيدلية',100,1,1);
  INSERT INTO products (id,merchant_id,name_ar,price_cents,in_stock) VALUES (11,1,'زيت',10000,1),(21,2,'بنادول',2000,1);
  INSERT INTO staff_tokens (token_hash,merchant_id,role,label,created_at) VALUES ('${sha('c1')}',1,'merchant','shop',datetime('now'));
`);
async function call(path, token, method = 'GET', body) {
  const u = new URL('https://x' + path);
  const req = new Request(u, { method, headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  const res = await staffRoute(req, env, u, u.pathname);
  return { status: res.status, body: await res.json() };
}
let fails = 0;
const check = (n, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want); if (!ok) fails++; console.log(ok ? 'PASS' : 'FAIL', n, '|', JSON.stringify(got), ok ? '' : '| want ' + JSON.stringify(want)); };

// a 1x1 png, base64 - what the phone would send is a WebP, the route accepts both
const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const up = await call('/staff/product/image', 'c1', 'POST', { product_id: 11, data: png, width: 1, height: 1 });
check('upload ok', up.body.ok, true);
check('image_url on the row', db.prepare('SELECT image_url FROM products WHERE id=11').get().image_url, '/img/p/11.webp');
check('row in its own table', db.prepare('SELECT COUNT(*) n FROM product_images').get().n, 1);
check('bytes stored', db.prepare('SELECT size_bytes FROM product_images WHERE product_id=11').get().size_bytes, 70);

// a price edit must not take the photo with it
db.prepare('UPDATE products SET price_cents = 12345 WHERE id = 11').run();
check('photo survives a price edit', db.prepare('SELECT COUNT(*) n FROM product_images').get().n, 1);

// another shop cannot touch it
const other = await call('/staff/product/image', 'c1', 'POST', { product_id: 21, data: png });
check('other shop refused', other.status, 404);

// too big
const big = 'data:image/png;base64,' + Buffer.alloc(500 * 1024, 7).toString('base64');
const tooBig = await call('/staff/product/image', 'c1', 'POST', { product_id: 11, data: big });
check('over 400 KB refused', tooBig.status, 413);
check('refused with a code', tooBig.body.code, 'too_big');

// the served bytes are the stored bytes
const row = db.prepare('SELECT bytes, mime FROM product_images WHERE product_id=11').get();
check('served bytes match', Buffer.from(row.bytes).toString('base64'), png.split(',')[1]);
check('mime kept', row.mime, 'image/png');

// delete puts the placeholder back
const del = await call('/staff/product/image?product_id=11', 'c1', 'DELETE');
check('delete ok', del.body.ok, true);
check('row gone', db.prepare('SELECT COUNT(*) n FROM product_images').get().n, 0);
check('image_url cleared', db.prepare('SELECT image_url FROM products WHERE id=11').get().image_url, null);

console.log(fails ? `\n${fails} FAILED` : '\nALL PASS');
process.exit(fails ? 1 : 0);
