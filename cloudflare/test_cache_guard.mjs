// The cache and the production guard: two things that keep a small mistake from becoming a big one.
//   node cloudflare/test_cache_guard.mjs
//
// The cache:
//   - the settings row is read once and then answered from memory, so a warm isolate does not pay a D1 read for
//     every sentence;
//   - it expires on its own, and the owner's flush lands the change immediately, on every isolate, by moving a
//     stamp they check;
//   - nothing chargeable is cached: a price that moved is read again on the very next search.
// The guard:
//   - every maintenance script that talks to the live D1 refuses to run without --prod, before any network call;
//   - --prod is a flag, never an output path.
import { readdirSync, readFileSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
import worker from './src/index.js';
import { searchProducts } from './src/assistant.js';

const here = dirname(fileURLToPath(import.meta.url));
const FILE = '/tmp/cashloop-cache-guard.db';
rmSync(FILE, { force: true });
const db = new Database(FILE);
for (const f of readdirSync(join(here, 'migrations')).filter((x) => x.endsWith('.sql')).sort()) {
  db.exec(readFileSync(join(here, 'migrations', f), 'utf8'));
}

const reads = [];
const stmt = (sql) => {
  let a = [];
  const st = {
    bind(...x) { a = x; return st; },
    async first() { const r = db.prepare(sql).get(...a) ?? null; reads.push({ sql, rows: r ? 1 : 0 }); return r; },
    async all() { const r = db.prepare(sql).all(...a); reads.push({ sql, rows: r.length }); return { results: r }; },
    async run() { reads.push({ sql, rows: 0, write: true }); return { success: true, meta: db.prepare(sql).run(...a) }; },
  };
  return st;
};
const DB = { prepare: stmt, async batch(l) { for (const s of l) await s.run(); return []; } };

db.prepare("INSERT INTO merchants(id,name,sector,sector_ar,cashback_bp,show_cashback) VALUES(1,'هايبر بني مزار','hyper','هايبر',300,1)").run();
db.prepare("INSERT INTO products(id,merchant_id,sku,name_ar,price_cents,unit,in_stock) VALUES(9001,1,'S','أرز أبيض 1 كجم',3850,'كيس',1)").run();

const out = [];
const check = (name, ok, extra = '') => { out.push(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ' - ' + extra : ''}`); return ok; };
const settingsReads = () => reads.filter((x) => /FROM settings\s*$/i.test(x.sql.trim())).length;
const call = async (path, body, env, headers = { 'x-device-id': 'phone-1' }) => {
  const res = await worker.fetch(new Request('https://cashloop.test' + path, {
    method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body),
  }), env);
  return { status: res.status, body: await res.json().catch(() => ({})) };
};

// 1. The settings row is read once for several requests.
const env = { DB, LIVE_OWNER_IDS: 'owner-1' };
{
  reads.length = 0;
  for (let i = 0; i < 3; i++) await call('/api/assistant', { q: 'أرز' }, env);
  const full = settingsReads();
  check('the settings row is read once for three requests', full <= 1, `full reads=${full} of ${reads.length} statements`);
}

// 2. A change lands immediately when the owner flushes, and the flush is not open to everyone.
{
  db.prepare("UPDATE settings SET value='2500' WHERE key='delivery_fee_cents'").run();
  const { orderContext } = await import('./src/assistant.js');
  const c0 = await orderContext(env, { deviceId: 'phone-1' });
  check('a cached setting keeps its old value until the flush', c0.delivery_fee === 2000, String(c0.delivery_fee));
  const denied = await call('/api/admin/cache/flush', {}, env);
  check('the flush is owner only', [401, 403].includes(denied.status), String(denied.status));
  const { flush } = await import('./src/cache.js');
  await flush(env);
  const c1 = await orderContext(env, { deviceId: 'phone-1' });
  check('a flush lands the change immediately', c1.delivery_fee === 2500, String(c1.delivery_fee));
  const stamp = db.prepare("SELECT value FROM settings WHERE key='cache_flush_at'").get();
  check('the flush moves a stamp other isolates check', !!stamp && !!stamp.value, JSON.stringify(stamp));
}

// 3. A price is never cached: the next search sees the shelf as it is now.
{
  db.prepare("UPDATE products SET price_cents=4200 WHERE id=9001").run();
  const rows = await searchProducts(env, 'أرز أبيض', 4);
  const row = rows.find((r) => Number(r.id) === 9001);
  check('a changed price is read again, never served from memory', !!row && Number(row.price_cents) === 4200, JSON.stringify(row && row.price_cents));
}

// 4. Every maintenance script that touches the live D1 refuses without --prod.
{
  const scripts = ['make_seed_live.py', 'export_catalogue.py', 'price_sanity.py', 'make_staff_token.py'];
  for (const s of scripts) {
    const r = spawnSync('python3', [join(here, 'scripts', s)], { encoding: 'utf8', timeout: 20000 });
    check(`${s} refuses production without --prod`, r.status === 3 && /--prod/.test(r.stderr || ''), `exit ${r.status}`);
  }
}

// 5. --prod is a flag, never an output path.
{
  const r = spawnSync('python3', ['-c',
    'import sys; sys.path.insert(0, "scripts"); from _prodguard import require_prod, strip_flags;'
    + 'print(require_prod(["x","--prod"],"t")); print(strip_flags(["x","seed.sql","--prod"]))'],
    { encoding: 'utf8', cwd: here });
  check('--prod is accepted and stripped from the positional arguments',
    r.status === 0 && /True/.test(r.stdout) && /seed\.sql/.test(r.stdout) && !/--prod/.test(r.stdout.replace(/True/g, '')),
    (r.stdout || r.stderr || '').replace(/\n/g, ' '));
}

console.log(out.join('\n'));
const fails = out.filter((l) => l.startsWith('FAIL')).length;
console.log(`\n${out.length - fails}/${out.length} checks passed`);
process.exit(fails ? 1 : 0);
