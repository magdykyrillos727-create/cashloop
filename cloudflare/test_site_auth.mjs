// Local test for the storefront's sign-in wiring.
//
// static-api.js is a browser file: it patches window.fetch and keeps the session in localStorage.
// This loads it in a sandbox with those two things faked, and points the network at the real Worker
// handler over a local D1 shim, so what is tested is the file the Pages build ships.
//
//   node cloudflare/test_site_auth.mjs
import { readdirSync, readFileSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import Database from 'better-sqlite3';
import worker from './src/index.js';

const here = dirname(fileURLToPath(import.meta.url));
const FILE = '/tmp/cashloop-site-test.db';
rmSync(FILE, { force: true });
const db = new Database(FILE);
for (const f of readdirSync(join(here, 'migrations')).filter((x) => x.endsWith('.sql')).sort()) {
  db.exec(readFileSync(join(here, 'migrations', f), 'utf8'));
}
const stmt = (sql) => {
  let a = [];
  const st = {
    bind(...x) { a = x; return st; },
    sql, args: () => a,
    async first() { return db.prepare(sql).get(...a) ?? null; },
    async all() { return { results: db.prepare(sql).all(...a) }; },
    async run() { return { success: true, meta: db.prepare(sql).run(...a) }; },
  };
  return st;
};
// D1's batch is one transaction: every statement lands or none does. The sign-up path adopts a guest wallet in
// a batch, so a shim without one fails the storefront's own sign-in - which is what this test is here to catch.
const batch = async (list) => {
  const tx = db.transaction(() => list.map((s) => ({ success: true, meta: db.prepare(s.sql).run(...s.args()) })));
  return tx();
};
const env = { DB: { prepare: stmt, batch } };
db.prepare("INSERT INTO merchants(id,name,sector,sector_ar,emoji) VALUES(1,'هايبر بني مزار','hyper','هايبر','🛒')").run();
db.prepare("INSERT INTO products(id,merchant_id,sku,name_ar,price_cents,in_stock) VALUES(9001,1,'S-1','أرز أبيض',3850,1)").run();

const store = new Map();
const localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
};
// every call the storefront makes goes to the real Worker handler
const toWorker = async (u, o = {}) => worker.fetch(new Request('https://cashloop.test' + u, o), env);
// the storefront also reads its static data files; the test answers those with an empty manifest
const MANIFEST = { merchants: [], settings: {}, imgBase: '' };
const fakeFetch = async (u, o = {}) => {
  const raw = String(u);
  const path = raw.startsWith('http') ? new URL(raw).pathname + new URL(raw).search : raw;
  return path.startsWith('/api/')
    ? toWorker(path, o)
    : new Response(JSON.stringify(MANIFEST), { status: 200, headers: { 'content-type': 'application/json' } });
};

const sandbox = {
  localStorage,
  console,
  setTimeout,
  clearTimeout,
  URLSearchParams,
  Map, Set, Promise, JSON, Object, Array, String, Number, Error, Date, Math, RegExp,
  atob, btoa, TextEncoder, TextDecoder, AbortController, Request, Response, Headers, crypto,
};
sandbox.window = sandbox;
sandbox.globalThis = sandbox;
sandbox.fetch = fakeFetch;
sandbox.location = { href: 'https://cashloop.pages.dev/', hash: '', origin: 'https://cashloop.pages.dev' };
sandbox.document = { querySelector: () => null, querySelectorAll: () => [], addEventListener: () => {}, createElement: () => ({ style: {}, appendChild() {} }), body: { appendChild() {} }, head: { appendChild() {} } };
sandbox.navigator = { userAgent: 'node-test' };
sandbox.addEventListener = () => {};

const src = readFileSync(join(here, 'site', 'static-api.js'), 'utf8');
// the file expects a browser fetch to wrap; give it one before it runs
sandbox.fetch = fakeFetch;
const context = vm.createContext(sandbox);
vm.runInContext(src, context, { filename: 'static-api.js' });

const out = [];
const check = (name, ok, extra = '') => { out.push(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ' - ' + extra : ''}`); return ok; };
const api = async (path, body) => {
  const r = await context.fetch('/api/' + path, body ? { method: 'POST', body: JSON.stringify(body) } : {});
  return r.json();
};

const guest = await api('me');
check('a guest is not signed in', guest.signed_in === false, JSON.stringify(guest).slice(0, 80));

const signup = await context.window.__auth.signUp('01099990003', 'TEST - delete me', 'Test-cust-2026');
check('sign-up from the storefront returns a user', !!(signup && signup.user && signup.user.phone === '01099990003'), JSON.stringify(signup).slice(0, 90));
check('the token is kept in the browser', !!localStorage.getItem('cl_token'));

const me = await api('me');
check('me is the real account once signed in', me.signed_in === true && me.phone === '01099990003', JSON.stringify(me).slice(0, 90));

// the basket itself stays in the browser; what must reach the Worker is the customer's own orders
const orders = await api('orders');
check('the orders call goes to the Worker, not the fallback', Array.isArray(orders), JSON.stringify(orders).slice(0, 60));

await context.window.__auth.signOut();
check('sign-out clears the token', !localStorage.getItem('cl_token'));
const after = await api('me');
check('me is a guest again after sign-out', after.signed_in === false);

const back = await context.window.__auth.signIn('01099990003', 'Test-cust-2026');
check('sign-in from the storefront works', !!(back && back.user), JSON.stringify(back).slice(0, 80));

db.close();
console.log(out.join('\n'));
const failed = out.filter((l) => l.startsWith('FAIL')).length;
console.log(failed ? `${failed} FAILED` : 'ALL PASS');
process.exit(failed ? 1 : 0);
