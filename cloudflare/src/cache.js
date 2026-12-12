// A short-lived cache for the things read on every request that change rarely: the settings row, the shop list,
// the assistant's own name.
//
// Two rules make it safe:
//   - a value expires on its own, so a stale number can never outlive its TTL;
//   - the owner can flush it now through POST /api/admin/cache/flush. The flush writes a stamp into settings, and
//     every isolate checks that stamp (itself remembered for a few seconds, so the check costs one row per
//     isolate every five seconds instead of one per request). A flush therefore lands everywhere in seconds,
//     without a cache server and without a D1 read on every request.
//
// Nothing that can be charged is cached here: product rows, prices, stock, cart lines and the invoice are read
// from D1 every time, because a price that moved must never be served from memory.

const MEMO = new Map();
const VERSION_KEY = 'cache_flush_at';
const VERSION_TTL_MS = 5000;

export function flushLocal() {
  MEMO.clear();
}

async function version(env) {
  const hit = MEMO.get('__version');
  const now = Date.now();
  if (hit && hit.expires > now) return hit.value;
  let v = '';
  try {
    const r = await env.DB.prepare('SELECT value FROM settings WHERE key = ?').bind(VERSION_KEY).first();
    v = r && r.value != null ? String(r.value) : '';
  } catch (e) { v = ''; }
  MEMO.set('__version', { value: v, expires: now + VERSION_TTL_MS });
  return v;
}

// Load once, keep for `ttlMs`, and reload as soon as the flush stamp moves.
export async function memo(env, key, ttlMs, load) {
  const now = Date.now();
  const stamp = await version(env);
  const hit = MEMO.get(key);
  if (hit && hit.expires > now && hit.stamp === stamp) return hit.value;
  const value = await load();
  MEMO.set(key, { value, expires: now + ttlMs, stamp });
  return value;
}

// The owner's flush: this isolate forgets everything now, and the stamp tells the others to do the same.
export async function flush(env) {
  flushLocal();
  const stamp = new Date().toISOString();
  try {
    await env.DB.prepare(
      'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
    ).bind(VERSION_KEY, stamp).run();
  } catch (e) { /* a database that cannot answer leaves the TTL to expire the values on its own */ }
  MEMO.set('__version', { value: stamp, expires: Date.now() + VERSION_TTL_MS });
  return stamp;
}

export function __size() { return MEMO.size; }
