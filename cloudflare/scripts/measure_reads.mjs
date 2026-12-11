#!/usr/bin/env node
// What each action costs in D1 rows, measured on the live catalogue, offline.
//
//   node scripts/measure_reads.mjs /path/to/seed.sql
//
// It builds a throwaway SQLite database from the migrations and the catalogue snapshot, sends the real routes
// through the Worker with a counting D1 binding, and prints one line per action: how many statements it made,
// how many of them read, how many walked the whole catalogue (SCAN products in the plan) and how many rows
// that comes to. Those are the numbers the console shows live, produced here with no Cloudflare account and no
// network, so a change can be measured before it is deployed.
import { readdirSync, readFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';

const here = dirname(fileURLToPath(import.meta.url)) + '/..';
const seed = process.argv[2] || '/tmp/proof8/cloudflare/seed.sql';
const FILE = '/tmp/measure-actions.db';
rmSync(FILE, { force: true });
const db = new Database(FILE);
for (const f of readdirSync(join(here, 'migrations')).filter((x) => x.endsWith('.sql')).sort()) {
  db.exec(readFileSync(join(here, 'migrations', f), 'utf8'));
}
db.exec(readFileSync(seed, 'utf8'));
const products = db.prepare('SELECT COUNT(*) AS n FROM products').get().n;
console.log('catalogue: %d products, %d variants', products, db.prepare('SELECT COUNT(*) AS n FROM product_variants').get().n);

const worker = (await import(here + '/src/index.js')).default;

function makeDb() {
  const log = [];
  const api = {
    prepare(sql) {
      let a = [];
      const plan = (() => { try { return db.prepare('EXPLAIN QUERY PLAN ' + sql).all(...a).map((r) => r.detail).join(' | '); } catch (e) { return ''; } })();
      const scan = /\bSCAN (p|products)\b/.test(plan);
      const st = {
        bind(...x) { a = x; return st; },
        async first() {
          const r = db.prepare(sql).get(...a) ?? null;
          log.push({ sql, rows: r ? 1 : 0, scan: false });
          return r;
        },
        async all() {
          const res = db.prepare(sql).all(...a);
          log.push({ sql, rows: res.length, scan });
          return { results: res };
        },
        async run() {
          const m = db.prepare(sql).run(...a);
          log.push({ sql, rows: 0, scan: false, write: true });
          return { success: true, meta: m };
        },
      };
      return st;
    },
    async batch(list) { for (const s of list) await s.run(); return []; },
  };
  return { api, log };
}

const envBase = { LIVE_TEST: '1', LIVE_OWNER_IDS: 'u1', GEMINI_API_KEY: '' };
const results = [];
async function measure(label, fn) {
  const { api, log } = makeDb();
  const env = { ...envBase, DB: api };
  let status = null;
  try {
    const out = await fn(env, { waitUntil: () => {} });
    status = out && out.status;
  } catch (e) {
    status = 'threw: ' + String(e.message).slice(0, 60);
  }
  const reads = log.filter((x) => !x.write);
  const scans = reads.filter((x) => x.scan);
  const rows = reads.reduce((a, x) => a + (x.scan ? products : x.rows), 0);
  results.push({ label, statements: log.length, reads: reads.length, scans: scans.length, rows, status });
}

const call = (path, opts) => async (env, ctx) => {
  const res = await worker.fetch(new Request('https://cashloop.test' + path, {
    method: opts && opts.method ? opts.method : 'GET',
    headers: { 'content-type': 'application/json', 'x-device-id': 'measure-device',
      ...(opts && opts.token ? { authorization: 'Bearer ' + opts.token } : {}) },
    body: opts && opts.body ? JSON.stringify(opts.body) : undefined,
  }), env, ctx);
  return res;
};

// a signed-in customer, so the cart and the order paths are the real ones
const token = 'measure-token';
db.prepare("INSERT INTO users(id, phone, name, token, active) VALUES('u1','01000000001','قياس',?,1)").run(token);
const milk = db.prepare("SELECT id, merchant_id FROM products WHERE name_ar LIKE '%لبن%' AND in_stock=1 LIMIT 1").get();

await measure('مساعد: سؤال بيلاقي (لبن)', call('/api/assistant', { method: 'POST', token, body: { q: 'لبن' } }));
await measure('مساعد: اسم مش موجود', call('/api/assistant', { method: 'POST', token, body: { q: 'حاجة مش موجودة خالص' } }));
await measure('لايف: بحث (لبن)', call('/api/live/search?q=' + encodeURIComponent('لبن'), { token }));
await measure('تحميل الصفحة (/settings)', call('/api/settings', { token }));
await measure('الحساب (/me)', call('/api/me', { token }));
await measure('إضافة للسلة', call('/api/cart/items', { method: 'POST', token, body: { merchant_id: milk.merchant_id, product_id: milk.id, qty: 2 } }));
await measure('قراءة السلة', call('/api/cart', { token }));
await measure('الفاتورة (/quote)', call('/api/quote', { method: 'POST', token, body: { items: [{ product_id: milk.id, qty: 2 }] } }));
await measure('أوردر مباشر', call('/api/orders/direct', { method: 'POST', token, body: { merchant_id: milk.merchant_id, items: [{ product_id: milk.id, qty: 1 }], payment: 'cash', idem_key: 'measure-1' } }));

const pad = (s, n) => String(s).padEnd(n);
console.log('\n' + pad('action', 34) + pad('statements', 12) + pad('reads', 8) + pad('full scans', 12) + 'rows read');
for (const r of results) {
  console.log(pad(r.label, 34) + pad(r.statements, 12) + pad(r.reads, 8) + pad(r.scans, 12) + r.rows.toLocaleString('en-US'));
}
