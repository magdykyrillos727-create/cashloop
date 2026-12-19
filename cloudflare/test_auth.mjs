// Local test for accounts and sessions, run against the real Worker handler.
//
// The point of this file is the restart: D1 is durable, so a session must survive the Worker going
// away and coming back. The shim below keeps the same D1 API (prepare/bind/first/all/run) on top of a
// local SQLite file, so the test exercises the deployed code path, not a copy of it.
//
//   node cloudflare/test_auth.mjs
import { readdirSync, readFileSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
import worker from './src/index.js';

const here = dirname(fileURLToPath(import.meta.url));
const FILE = '/tmp/cashloop-auth-test.db';
rmSync(FILE, { force: true });

function openDb() {
  const db = new Database(FILE);
  const stmt = (sql) => {
    let args = [];
    const st = {
      bind(...a) { args = a; return st; },
      async first() { return db.prepare(sql).get(...args) ?? null; },
      async all() { return { results: db.prepare(sql).all(...args) }; },
      async run() { const r = db.prepare(sql).run(...args); return { success: true, meta: r }; },
    };
    return st;
  };
  // D1 has batch, and the worker uses it (one round trip for several writes). A stub without it turns a real
  // code path into a TypeError, so the harness answers the same way the platform does.
  const batch = async (list) => { const out = []; for (const st of list) out.push(await st.run()); return out; };
  return { db, DB: { prepare: stmt, batch }, close: () => db.close() };
}

function migrate(db) {
  const dir = join(here, 'migrations');
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.sql')).sort()) db.exec(readFileSync(join(dir, f), 'utf8'));
}

let handle = openDb();
migrate(handle.db);
// one shop and one product, so the cart path has something real to answer about
handle.db.prepare("INSERT INTO merchants(id,name,sector,sector_ar,emoji) VALUES(1,'هايبر بني مزار','hyper','هايبر','🛒')").run();
handle.db.prepare("INSERT INTO products(id,merchant_id,sku,name_ar,price_cents,in_stock) VALUES(9001,1,'SKU-1','أرز أبيض',3850,1)").run();
const call = async (method, path, { body, headers = {} } = {}) => {
  const req = new Request('https://cashloop.test' + path, {
    method,
    headers: { 'content-type': 'application/json', ...headers },
    body: body ? JSON.stringify(body) : undefined,
  });
  const res = await worker.fetch(req, { DB: handle.DB });
  return { status: res.status, body: await res.json() };
};

const out = [];
const check = (name, ok, extra = '') => { out.push(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ' - ' + extra : ''}`); return ok; };

const DEVICE = 'device-test-1';
const reg = await call('POST', '/api/auth/register', { body: { phone: '01099990001', name: 'TEST - delete me', password: 'Test-cust-2026' }, headers: { 'x-device-id': DEVICE } });
check('register returns a session token', reg.status === 200 && !!reg.body.token, `status ${reg.status}`);
const token = reg.body.token;

const me1 = await call('GET', '/api/auth/me', { headers: { authorization: 'Bearer ' + token } });
check('me works with the token', me1.status === 200 && me1.body.user.phone === '01099990001', JSON.stringify(me1.body));

const noToken = await call('GET', '/api/auth/me');
check('me without a token is 401', noToken.status === 401);

const badPw = await call('POST', '/api/auth/login', { body: { identifier: '01099990001', password: 'wrong-pass' } });
check('wrong password is refused', badPw.status === 400);

const dup = await call('POST', '/api/auth/register', { body: { phone: '01099990001', name: 'x y', password: 'Test-cust-2026' } });
check('second sign-up on the same phone is refused', dup.status === 409);

// --- the restart: the Worker goes away, the database stays ---
handle.close();
handle = openDb();
const meAfter = await call('GET', '/api/auth/me', { headers: { 'x-token': token } });
check('SESSION SURVIVES A RESTART', meAfter.status === 200 && meAfter.body.user.phone === '01099990001', JSON.stringify(meAfter.body));

const login = await call('POST', '/api/auth/login', { body: { identifier: '01099990001', password: 'Test-cust-2026' } });
check('login after restart works', login.status === 200 && !!login.body.token);
const me2 = await call('GET', '/api/auth/me', { headers: { authorization: 'Bearer ' + login.body.token } });
check('the new token works', me2.status === 200);

const out2 = await call('POST', '/api/auth/logout', { headers: { authorization: 'Bearer ' + login.body.token } });
const me3 = await call('GET', '/api/auth/me', { headers: { authorization: 'Bearer ' + login.body.token } });
check('logout kills that session', out2.status === 200 && me3.status === 401);

// the basket a guest built follows him into the account he signs in to
const guestCart = await call('GET', '/api/cart?merchant_id=1', { headers: { 'x-device-id': DEVICE } });
check('the guest cart answers', guestCart.status === 200, `status ${guestCart.status}`);
const added = await call('POST', '/api/cart/items', { body: { merchant_id: 1, product_id: 9001, qty: 2 }, headers: { 'x-device-id': DEVICE } });
check('a guest can add to the basket', added.status === 200, `status ${added.status}`);
const login2 = await call('POST', '/api/auth/login', { body: { identifier: '01099990001', password: 'Test-cust-2026' }, headers: { 'x-device-id': DEVICE } });
check('sign-in with the device id returns a token', login2.status === 200 && !!login2.body.token);
const userCart = await call('GET', '/api/cart?merchant_id=1', { headers: { authorization: 'Bearer ' + login2.body.token } });
const lines = (userCart.body && userCart.body.items) || [];
check('the guest basket was adopted on sign-in', userCart.status === 200 && lines.length > 0, `status ${userCart.status} items ${lines.length}`);
const spoof = await call('GET', '/api/auth/me', { headers: { 'x-user-id': 'someone-else' } });
check('a claimed user id header is not a session', spoof.status === 401);
await call('POST', '/api/auth/logout', { headers: { authorization: 'Bearer ' + login2.body.token } });

// No session and no device id is not a crash: every route that names a caller has to say so. /quote used
// to answer 500 here because it read the caller before checking that one existed.
for (const [method, path, body] of [
  ['POST', '/api/quote', { items: [{ merchant_id: 1, product_id: 1, qty: 1 }] }],
  ['GET', '/api/orders', undefined],
  ['GET', '/api/wallet', undefined],
  ['GET', '/api/pass', undefined],
  ['POST', '/api/orders', { cart_id: 'x' }],
]) {
  const r = await call(method, path, { body });
  check(`${method} ${path} with no caller answers 401, not a crash`, r.status === 401, `status ${r.status}`);
}
// A staff route has no customer caller at all: it must still reach its own token check, not this one.
const staff = await call('GET', '/api/staff/sheet?merchant=1');
check('a staff route with no token answers 401 from its own check', staff.status === 401, `status ${staff.status}`);
// The build and health answers are public: a live check has no session, and neither does a monitor.
const ver = await call('GET', '/api/version');
check('the build answer needs no caller', ver.status === 200 && !!ver.body.build, `status ${ver.status}`);
const health = await call('GET', '/api/health');
check('the health answer needs no caller', health.status === 200 && health.body.ok === true, `status ${health.status}`);

handle.close();
console.log(out.join('\n'));
const failed = out.filter((l) => l.startsWith('FAIL')).length;
console.log(failed ? `${failed} FAILED` : 'ALL PASS');
process.exit(failed ? 1 : 0);
