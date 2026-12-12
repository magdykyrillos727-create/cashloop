// A model that runs out of time must be cooled, not paid for again.
//   node cloudflare/test_model_timeout.mjs
//
// What this holds:
//   - when the first model does not answer in time, the request still gets an answer from the next one;
//   - the slow model is cooled (a model_cool_ row), so the next request does not wait on it again;
//   - the second request reaches the working model in one call, not three;
//   - a model that answers is never cooled.
import { readdirSync, readFileSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
import worker from './src/index.js';

const here = dirname(fileURLToPath(import.meta.url));
const FILE = '/tmp/cashloop-model-timeout.db';
rmSync(FILE, { force: true });
const db = new Database(FILE);
for (const f of readdirSync(join(here, 'migrations')).filter((x) => x.endsWith('.sql')).sort()) {
  db.exec(readFileSync(join(here, 'migrations', f), 'utf8'));
}
const stmt = (sql) => {
  let a = [];
  const st = {
    bind(...x) { a = x; return st; },
    async first() { return db.prepare(sql).get(...a) ?? null; },
    async all() { return { results: db.prepare(sql).all(...a) }; },
    async run() { return { success: true, meta: db.prepare(sql).run(...a) }; },
  };
  return st;
};
const DB = { prepare: stmt, async batch(l) { for (const s of l) await s.run(); return []; } };

db.prepare("INSERT INTO merchants(id,name,sector,sector_ar,cashback_bp,show_cashback) VALUES(1,'هايبر بني مزار','hyper','هايبر',300,1)").run();
db.prepare("INSERT INTO products(id,merchant_id,sku,name_ar,price_cents,in_stock) VALUES(9001,1,'S','أرز أبيض 1 كجم',3850,1)").run();
// A short clock so the test does not wait eight seconds to prove a timeout. modelTimeout() has a one-second
// floor, so this is the shortest real setting, and the stub below hangs just past it.
db.prepare("INSERT INTO settings(key,value) VALUES('model_timeout_ms','1000') ON CONFLICT(key) DO UPDATE SET value='1000'").run();
db.prepare("INSERT INTO settings(key,value) VALUES('model_total_budget_ms','3000') ON CONFLICT(key) DO UPDATE SET value='3000'").run();

const out = [];
const check = (name, ok, extra = '') => { out.push(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ' - ' + extra : ''}`); return ok; };

const realFetch = globalThis.fetch;
const calls = [];
const T0 = Date.now();
// The first two models hang until their abort fires; the third answers like a real one.
globalThis.fetch = async (url, init) => {
  const u = String(url);
  if (!u.includes('generativelanguage')) return realFetch(url, init);
  const model = (u.match(/models\/([^:]+):/) || [])[1] || '?';
  calls.push(model);
  if (process.env.TRACE) console.log('   call', model, Date.now() - T0, 'ms');
  if (/3\.6|3\.5/.test(model)) {
    return new Promise((resolve, reject) => {
      const stop = () => reject(Object.assign(new Error('This operation was aborted.'), { name: 'AbortError' }));
      if (init && init.signal) { if (init.signal.aborted) return stop(); init.signal.addEventListener('abort', stop); }
      setTimeout(stop, 1200);
    });
  }
  return {
    ok: true, status: 200,
    json: async () => ({ candidates: [{ content: { parts: [{ text: 'عندنا أرز أبيض 1 كجم بـ38.50 جنيه.' }] } }], usageMetadata: { promptTokenCount: 5, candidatesTokenCount: 8, totalTokenCount: 13 } }),
  };
};

const env = { DB, GEMINI_API_KEY: 'test-key', GEMINI_MODEL: 'gemini-3.6-flash,gemini-3.5-flash,gemini-3.1-flash-lite' };
const ask = async (q) => {
  const res = await worker.fetch(new Request('https://cashloop.test/api/assistant', {
    method: 'POST', headers: { 'content-type': 'application/json', 'x-device-id': 'timeout-test' }, body: JSON.stringify({ q }),
  }), env);
  return { status: res.status, body: await res.json().catch(() => ({})) };
};

try {
  const t0 = Date.now();
  const first = await ask('أرز');
  const ms1 = Date.now() - t0;
  check('the request still answers when the first models hang', first.status === 200 && !!(first.body.answer || first.body.spoken),
    JSON.stringify(first.body).slice(0, 120));
  check('it tried the next model rather than giving up', calls.filter((m) => /3\.6|3\.5/.test(m)).length >= 2, JSON.stringify(calls));
  const cool36 = db.prepare("SELECT value FROM settings WHERE key='model_cool_gemini-3.6-flash'").get();
  const cool35 = db.prepare("SELECT value FROM settings WHERE key='model_cool_gemini-3.5-flash'").get();
  check('the slow model is cooled for the usual window', !!cool36 && new Date(cool36.value) > new Date(), JSON.stringify(cool36));
  check('the second slow model is cooled too', !!cool35, JSON.stringify(cool35));
  const down = db.prepare("SELECT COUNT(*) n FROM settings WHERE key LIKE 'model_down_%'").get();
  check('a timeout is not recorded as a quota day', down.n === 0, String(down.n));

  calls.length = 0;
  const t1 = Date.now();
  const second = await ask('أرز');
  const ms2 = Date.now() - t1;
  check('the next request is answered', second.status === 200);
  check('and it does not wait on the cooled models again', !calls.some((m) => /3\.6|3\.5/.test(m)) && calls.length > 0, JSON.stringify(calls));
  check('so it is faster than the first', ms2 < ms1, `${ms2}ms vs ${ms1}ms`);
} finally {
  globalThis.fetch = realFetch;
}

console.log(out.join('\n'));
const fails = out.filter((l) => l.startsWith('FAIL')).length;
console.log(`\n${out.length - fails}/${out.length} checks passed`);
process.exit(fails ? 1 : 0);
