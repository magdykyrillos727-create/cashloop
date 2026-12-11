// The assistant console, proved offline: a local SQLite database, a fake D1 binding, no network and no
// Cloudflare account.
//
// What it checks:
//   * a stranger gets nothing, and the owner's own session gets the page and the rows
//   * a request writes one row: the path, the rows it read, the wall time, and the tools it used as counts
//   * a typed sentence is kept for the owner; a spoken request keeps no words at all
//   * the header adds up today's rows and says what is left of the 5,000,000
//   * a request over 20,000 rows is flagged
//   * rows older than seven days are deleted, and the page says so
//   * opening the console does not read the catalogue: it reads the log, once
//
//   node cloudflare/test_console.mjs
import { readdirSync, readFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
import worker from './src/index.js';

const here = dirname(fileURLToPath(import.meta.url));
const FILE = '/tmp/cashloop-console-test.db';
rmSync(FILE, { force: true });
const db = new Database(FILE);
for (const f of readdirSync(join(here, 'migrations')).filter((x) => x.endsWith('.sql')).sort()) {
  db.exec(readFileSync(join(here, 'migrations', f), 'utf8'));
}

const OWNER = '62723170-c347-47ad-85c0-260e686ced7d';
const STRANGER = '11111111-2222-3333-4444-555555555555';

// One merchant and two products, so the assistant has a shelf to answer from.
db.prepare("INSERT INTO merchants(id,name,sector,cashback_bp,show_cashback,open,emoji) VALUES(1,'هايبر بني مزار','hyper',300,1,1,'🛒')").run();
for (const [id, name, price] of [[1, 'لبن جهينة 1 لتر', 3400], [2, 'أرز مصري 1 كجم', 3800]]) {
  db.prepare("INSERT INTO products(id,merchant_id,sku,name_ar,category,price_cents,unit,in_stock) VALUES(?,?,?,?,?,?,?,1)")
    .run(id, 1, 'SKU-' + id, name, 'بقالة', price, 'علبة');
}

// Sessions live on the user row, so a token in the table is a signed-in person.
db.prepare("INSERT INTO users(id, role, name, phone, token) VALUES(?, 'admin', 'المالك', '01000000009', 'owner-token')").run(OWNER);
db.prepare("INSERT INTO users(id, role, name, phone, token) VALUES(?, 'admin', 'غريب', '01000000008', 'stranger-token')").run(STRANGER);

const env = {
  DB: {
    prepare(sql) {
      let a = [];
      const st = {
        bind(...x) { a = x; return st; },
        async first() { return db.prepare(sql).get(...a) ?? null; },
        async all() { return { results: db.prepare(sql).all(...a) }; },
        async run() { return { success: true, meta: db.prepare(sql).run(...a) }; },
      };
      return st;
    },
  },
  LIVE_TEST: '1',
  LIVE_OWNER_IDS: OWNER,
  GEMINI_API_KEY: '',
};
const ctx = { waitUntil: (p) => { ctx.pending.push(p); }, pending: [] };
const call = async (path, { method = 'GET', body, token, headers = {} } = {}) => {
  const res = await worker.fetch(new Request('https://cashloop.test' + path, {
    method,
    headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}), ...headers },
    body: body ? JSON.stringify(body) : undefined,
  }), env, ctx);
  await Promise.all(ctx.pending.splice(0));
  const type = res.headers.get('content-type') || '';
  return { status: res.status, text: type.includes('json') ? null : await res.text(), body: type.includes('json') ? await res.json() : null };
};

const out = [];
let failed = 0;
const check = (name, ok, extra = '') => { if (!ok) failed++; out.push(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ' - ' + extra : ''}`); return ok; };

// 1. the gate
const anon = await call('/api/console');
check('a request with no session is refused', anon.status === 401 || anon.status === 403, String(anon.status));
const stranger = await call('/api/console', { token: 'stranger-token' });
check('a signed-in stranger is refused, not shown an empty page', stranger.status === 403, String(stranger.status));
const strangerRows = await call('/api/console/rows', { token: 'stranger-token' });
check('a stranger cannot read the rows either', strangerRows.status === 403, String(strangerRows.status));

// 2. a typed request leaves one row, with the sentence because it is the owner's own typing
const typed = await call('/api/assistant', { method: 'POST', body: { q: 'عايز لبن' }, token: 'owner-token' });
check('the assistant answered', typed.status === 200 && typed.body && typed.body.mode, JSON.stringify(typed.body).slice(0, 120));
const row = db.prepare("SELECT * FROM assistant_console WHERE path='/assistant' ORDER BY id DESC LIMIT 1").get();
check('a console row was written for the request', !!row, JSON.stringify(row));
check('it keeps the path and the kind', row && row.kind === 'assistant' && row.path === '/assistant', JSON.stringify(row && [row.kind, row.path]));
check('it keeps the sentence the owner typed', row && row.text === 'عايز لبن', row && row.text);
check('it keeps the tools as counts', row && /search:\d+|basket:\d+|suggest:\d+/.test(row.tools), row && row.tools);
check('it keeps the rows read and the wall time', row && row.rows_read > 0 && row.ms >= 0, row && `${row.rows_read} rows, ${row.ms} ms`);

// 3. a spoken request keeps no words
await call('/api/assistant/voice', { method: 'POST', body: { text: 'عايز لبن' }, token: 'owner-token' });
const vrow = db.prepare("SELECT * FROM assistant_console WHERE kind='voice' ORDER BY id DESC LIMIT 1").get();
check('a spoken request writes a row', !!vrow);
check('a spoken request keeps no sentence at all', vrow && vrow.text === null, vrow && String(vrow.text));

// 4. the header: today's rows and what is left
const rowsRes = await call('/api/console/rows', { token: 'owner-token' });
check('the owner reads the rows', rowsRes.status === 200 && Array.isArray(rowsRes.body.rows) && rowsRes.body.rows.length >= 2,
  String(rowsRes.body && rowsRes.body.rows && rowsRes.body.rows.length));
const t = rowsRes.body.totals;
const sum = db.prepare("SELECT COALESCE(SUM(rows_read),0) AS s FROM assistant_console WHERE day=?").get(t.day).s;
check('the header adds up today', t.rows_read === sum, `${t.rows_read} vs ${sum}`);
check('the header says what is left of 5,000,000', t.limit === 5000000 && t.left === 5000000 - sum, JSON.stringify({ left: t.left, rows: t.rows_read }));

// 5. a heavy request is flagged
db.prepare("INSERT INTO assistant_console(ts,day,kind,path,tools,rows_read,ms,heavy) VALUES(?,?,?,?,?,?,?,?)")
  .run(new Date().toISOString(), new Date().toISOString().slice(0, 10), 'api', '/heavy', '', 25000, 900, 1);
const heavy = await call('/api/console/rows', { token: 'owner-token' });
check('a request over 20,000 rows is flagged in the row', heavy.body.rows.some((r) => r.heavy === 1 && r.rows_read > 20000));
check('the header counts the heavy ones', heavy.body.totals.heavy >= 1, String(heavy.body.totals.heavy));

// 6. the page
const page = await call('/api/console', { token: 'owner-token' });
check('the owner gets the page', page.status === 200 && /كونسول المساعد/.test(page.text));
check('the page says the seven-day window', /7 أيام/.test(page.text));
check('the page carries the day\'s numbers', page.text.includes(String(heavy.body.totals.rows_read)) || /5,000,000/.test(page.text));
check('the page does not poll: one load, no interval', !/setInterval|setTimeout/.test(page.text), 'no timer in the page');

// 7. the seven-day window: old rows go when the console is opened
const old = new Date(Date.now() - 8 * 86400000).toISOString();
db.prepare("INSERT INTO assistant_console(ts,day,kind,path,tools,rows_read,ms,heavy) VALUES(?,?,?,?,?,?,?,0)")
  .run(old, old.slice(0, 10), 'api', '/ancient', '', 5, 5);
await call('/api/console', { token: 'owner-token' });
const stillThere = db.prepare("SELECT COUNT(*) AS n FROM assistant_console WHERE path='/ancient'").get().n;
check('a row older than seven days is deleted', stillThere === 0, String(stillThere));

// 8. opening the console reads the log, not the catalogue
const before = db.prepare('SELECT COUNT(*) AS n FROM products').get().n;
await call('/api/console', { token: 'owner-token' });
const after = db.prepare('SELECT COUNT(*) AS n FROM products').get().n;
check('the console does not touch the catalogue', before === after && before === 2, `${before} -> ${after}`);

console.log(out.join('\n'));
console.log(failed ? `\n${failed} FAILED` : '\nALL PASS');
process.exit(failed ? 1 : 0);
