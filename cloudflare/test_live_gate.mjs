// Who may open a live voice session, and that nothing of ours caps how many.
//   node cloudflare/test_live_gate.mjs
//
// The rule: any signed-in customer may open a session - not only the owner's account - an anonymous request is
// still refused, and there is no daily or per-customer ceiling of ours on top: Google's own free-tier quota is
// the only limit, and the count is kept only so usage can be read back.
import { readdirSync, readFileSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
import worker from './src/index.js';

const here = dirname(fileURLToPath(import.meta.url));
const FILE = '/tmp/cashloop-live-gate.db';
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

const now = new Date().toISOString();
const addUser = (id, phone, token) => db.prepare('INSERT INTO users(id,phone,name,created_at,active,token,token_issued_at) VALUES(?,?,?,?,1,?,?)')
  .run(id, phone, 'test', now, token, now);
addUser('u-owner', '01000000001', 'tok-owner');
addUser('u-customer', '01000000002', 'tok-customer');

const realFetch = globalThis.fetch;
let minted = 0;
globalThis.fetch = async (url, init) => {
  const u = String(url);
  if (!u.includes('generativelanguage')) return realFetch(url, init);
  minted++;
  return { ok: true, status: 200, text: async () => JSON.stringify({ name: 'auth_tokens/' + minted }) };
};

const env = {
  DB, LIVE_TEST: '1', GEMINI_API_KEY: 'test-key',
  LIVE_OWNER_IDS: 'u-owner',
};
const ask = async (token, body = { model: 'gemini-3.8-live' }) => {
  const headers = { 'content-type': 'application/json' };
  if (token) headers.authorization = 'Bearer ' + token;
  const res = await worker.fetch(new Request('https://cashloop.test/api/live/token', { method: 'POST', headers, body: JSON.stringify(body) }), env);
  return { status: res.status, body: await res.json().catch(() => ({})) };
};

const out = [];
const check = (name, ok, extra = '') => { out.push(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ' - ' + extra : ''}`); return ok; };

try {
  const anon = await ask(null);
  check('an anonymous request is refused', anon.status === 401, JSON.stringify(anon.body));

  const bogus = await ask('not-a-token');
  check('a made-up token is refused', bogus.status === 401, JSON.stringify(bogus.body));

  const owner = await ask('tok-owner');
  check('the owner still gets a session', owner.status === 200 && !!owner.body.token, JSON.stringify(owner.body).slice(0, 90));

  const other = await ask('tok-customer');
  check('a customer who is not on the owner list gets one too', other.status === 200 && !!other.body.token, JSON.stringify(other.body).slice(0, 90));

  // No ceiling of ours on the owner's account: many sessions in a row all mint, and the counters are only
  // there to read usage back. Google's own quota is the only limit.
  const many = [];
  for (let i = 0; i < 8; i++) many.push((await ask('tok-customer')).status);
  check('eight sessions in a row are all allowed', many.every((c) => c === 200), many.join(','));
  const ownerMany = [];
  for (let i = 0; i < 8; i++) ownerMany.push((await ask('tok-owner')).status);
  check('the owner is not capped either', ownerMany.every((c) => c === 200), ownerMany.join(','));
  const used = (await DB.prepare("SELECT value FROM settings WHERE key LIKE 'live_sessions_%'").all()).results;
  check('usage is still counted for reading back', used.length >= 1 && Number(used[0].value) >= 8, JSON.stringify(used).slice(0, 120));
} finally {
  globalThis.fetch = realFetch;
}

console.log(out.join('\n'));
const fails = out.filter((l) => l.startsWith('FAIL')).length;
console.log(`\n${out.length - fails}/${out.length} checks passed`);
process.exit(fails ? 1 : 0);
