import fs from 'node:fs';
import path from 'node:path';
const ROOT = process.env.CL_ROOT || '/tmp/cl/cloudflare';
const DATA = ROOT + '/site/out/data';
const DB = process.env.CL_DB || '/tmp/bench.db';
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, opts) => {
  const u = String(url && url.url ? url.url : url);
  const m = /\/data\/([^?#]+)/.exec(u);
  if (m) { const p = path.join(DATA, decodeURIComponent(m[1])); if (fs.existsSync(p)) return new Response(fs.readFileSync(p), { status: 200, headers: { 'content-type': 'application/json' } }); return new Response('{}', { status: 404 }); }
  return realFetch(url, opts);
};
const { default: worker } = await import(ROOT + '/src/index.js');
const { DatabaseSync } = await import('node:sqlite');
const sqlite = new DatabaseSync(DB, { readOnly: true });
const stmt = (sql) => { let a = []; const st = { bind(...x) { a = x; return st; }, async first() { return sqlite.prepare(sql).get(...a) ?? null; }, async all() { return { results: sqlite.prepare(sql).all(...a) }; }, async run() { return { success: true, meta: { changes: 0 } }; } }; return st; };
const kv = () => ({ get: async () => null, put: async () => {}, delete: async () => {}, list: async () => ({ keys: [] }) });
const env = { DB: { prepare: stmt, batch: async () => [], exec: async () => {} }, SEARCH_CORE: '1', AI_SEARCH_INDEX: '1', MULTI_ITEMS: '1', SITE_ORIGIN: 'https://cashloop.pages.dev', TTS_ENABLED: '1', LIVE_TEST: '1', CACHE: kv(), KV: kv(), SESSIONS: kv(), CASHLOOP_BANK: kv(), BANK: kv(), BUCKET: kv(), ASSETS: kv() };
const qs = process.argv.slice(2);
let i = 0;
for (const q of qs) {
  i++;
  const req = new Request('https://x/api/assistant/voice', { method: 'POST', headers: { 'content-type': 'application/json', 'x-device-id': 'bench-1' }, body: JSON.stringify({ q }) });
  let status = 0, headers = {}, body = null;
  try { const res = await worker.fetch(req, env, { waitUntil() {}, passThroughOnException() {} }); status = res.status; headers = Object.fromEntries(res.headers); body = await res.json(); }
  catch (e) { body = { error: String(e && e.message || e) }; }
  const out = '/downloads/voice-dump-' + i + '.json';
  fs.writeFileSync(out, JSON.stringify({ q, status, headers, body }, null, 1), 'utf8');
  console.log(out, q, 'status', status, 'keys', body && typeof body === 'object' ? Object.keys(body).join(',') : typeof body);
}
