// The ten-second window is not a stack trace: a customer asking while D1 is overloaded gets a sentence he can act
// on, in JSON, with a retry hint - not Cloudflare's "Worker threw exception" page.
import worker from './src/index.js';

const overload = () => { const e = new Error('D1_ERROR: D1 DB is overloaded. Too many resources consumed within a 10 second window.'); throw e; };
const USER = { id: 'u-owner', phone: '01000000001', name: 'owner', role: 'customer', active: 1 };
const DB = { prepare(sql) {
  const st = { bind() { return st; },
    async first() { if (/FROM users/i.test(sql)) return USER; overload(); },
    async all() { if (/FROM users/i.test(sql)) return { results: [USER] }; overload(); },
    async run() { if (/FROM users/i.test(sql)) return { success: true, meta: {} }; overload(); } };
  return st;
} };
const out = []; let failed = 0;
const check = (n, ok, x = '') => { if (!ok) failed++; out.push(`${ok ? 'PASS' : 'FAIL'} ${n}${x ? ' - ' + x : ''}`); };
const env = { DB, LIVE_TEST: '1', GEMINI_API_KEY: 'test-key' };
// The assistant route is the same handler behind the same catch; with no catalogue behind it the fake database never
// gets a statement, so the route that proves the catch is the search one.

for (const [path, body] of [['/api/live/search?q=بنادول&sector=صيدلية', null]]) {
  const r = await worker.fetch(new Request('https://cashloop.test' + path, body ? { method: 'POST', headers: { 'content-type': 'application/json', 'x-device-id': 'd1' }, body: JSON.stringify(body) } : { headers: { authorization: 'Bearer tok-owner' } }), env);
  const t = await r.text();
  let b = {}; try { b = JSON.parse(t); } catch { /* not json */ }
  check(`${path} answers JSON, not an exception page`, r.status === 503 && b.code === 'D1_OVERLOADED', `${r.status} ${t.slice(0, 60)}`);
  check(`${path} tells the customer to try again`, /جرّب تاني/.test(String(b.error || '')), String(b.error || ''));
}
for (const l of out) if (l.startsWith('FAIL')) console.log(l);
console.log(`\n${out.length - failed}/${out.length} checks passed`);
process.exit(failed ? 1 : 0);
