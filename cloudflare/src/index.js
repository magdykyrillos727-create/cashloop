import { placeOrder, markDelivered, cancelOrder, returnOrder, adoptGuestWallet, deliverGuard, lineCashbackCents } from './orders.js';
import { loadIndexB64 } from './skel_data.js';
import { staffRoute, staffWho } from './staff.js';
import { registerUser, loginUser, userForToken, logoutUser, tokenFrom, publicUser } from './auth.js';
import { synthesize, TTS_VOICE, TTS_STYLE, noteTtsCall } from './tts.js';
import { fixConfusions, setSuggester, setPharmacyMatch, respond as assistantRespond, transcribeAudio, extractVoice, extractText, searchProducts, priceOnRequestMatches, orderContext, runVoiceFlow, voiceOrder, fullScanAllowed, reserveFullScan, noteFullScanMiss, dailyScanCap, looseSearch, words, norm, asksOf } from './assistant.js';
import { passLeft, passesFor, PASS_PRICE_CENTS } from './passes.js';
import { logRequest, toolsFrom, prune, totals, ready as consoleReady, rows as consoleRows, page as consolePage } from './console.js';
// المصنّف بيلفّ على نفس محرك المتجر، فبيتقري من نفس الملف اللي المحرك بيتولّد فيه.
import { classifyQuery, getCore, escalationFor, medGateFor, symptomFor } from './search-core-worker.mjs';
import { serviceAnswer } from './service.mjs';
import { flush as cacheFlush } from './cache.js';
import { bankProbe } from './bank.js';
import { segmentSentence, matchItem, suggestOne, decidePick, repairParts, hasName, isNeutralWord, CATALOG_TOKENS, normName, STOP, doseSig } from './segment.mjs';
import { pickThree } from './choices.mjs';
import { isGroceryStapleAsk, staplePenalty, stapleToken, bestStaple } from './hybrid-search.mjs';

// Cashloop cart API on Cloudflare Workers + D1.
// Scope of this file: the cart only. Order and wallet live in src/orders.js and
// src/wallet.js. No handler here writes money or order state.

const DELIVERY_FEE = 2000;   // the 20 EGP delivery line, same number the order charges
const ALLOWED = ['https://cashloop.pages.dev', 'https://cashloop-checkout.pages.dev', 'http://localhost:8787', 'http://127.0.0.1:8787'];
// Note: posting table availability is tracked per item/request to avoid cross-request races.
const CATALOG_TOKENS_SET = new Set((CATALOG_TOKENS || '').split('\n'));

const cors = (req) => {
  const o = req.headers.get('origin') || '';
  const ok = ALLOWED.includes(o) || /^https:\/\/[a-z0-9-]+\.cashloop\.pages\.dev$/.test(o);
  return {
    'access-control-allow-origin': ok ? o : ALLOWED[0],
    'access-control-allow-methods': 'GET,POST,PATCH,DELETE,OPTIONS',
    'access-control-allow-headers': 'content-type,x-device-id,authorization,x-staff-token',
    'access-control-max-age': '86400',
    vary: 'origin',
  };
};

// Cloudflare sets this header itself; a client cannot forge it, which is what makes it worth counting.
const clientIp = (req) => {
  try { return String(req.headers.get('cf-connecting-ip') || '').slice(0, 64); } catch { return ''; }
};

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });

const bad = (msg, status = 400) => json({ error: msg }, status);

// Who is asking. A signed-in customer sends the session token the sign-in handed out; a guest sends
// a device id. The token is the only thing trusted to name a user - a header that simply claims a
// user id is not accepted, because anyone can type one. The cart is keyed by whichever is present,
// and the device cart is adopted on sign-in, so nothing is lost by signing in later.
// One request asks who is calling more than once (the route, the cart, the tool), and each ask was a separate
// SELECT on users: three of the nine statements a search spends. The request object is the key, so the answer is
// cached for that one request and never across two.
const identityCache = new WeakMap();
async function identity(req, env) {
  const cached = identityCache.get(req);
  if (cached !== undefined) return cached;
  const token = tokenFrom(req);
  const session = token ? await userForToken(env, token) : null;
  const userId = session ? session.id : null;
  const deviceId = req.headers.get('x-device-id') || null;
  const who = (!userId && !deviceId) ? null : { userId, deviceId, session };
  identityCache.set(req, who);
  return who;
}

// A confirmation belongs to the basket it was read back from. Any change to the basket - a line added, a
// quantity changed, a line removed, a cart adopted after sign-in - expires every prepared order that customer
// has, so an old token cannot place an order the screen is no longer showing.
async function expireIntents(env, who) {
  const userId = who.userId || ('guest:' + who.deviceId);
  try {
    await env.DB.prepare("UPDATE order_intents SET status='expired' WHERE user_id=? AND status='prepared'").bind(userId).run();
  } catch (e) { /* a database that cannot answer leaves the token to its own 15-minute expiry */ }
}

async function openCart(env, who, merchantId) {
  // One open basket per customer, whatever the store. The basket belongs to the customer and can
  // hold lines from several stores; the order path charges one delivery fee for the whole basket.
  const row = who.userId
    ? await env.DB.prepare(
        "SELECT * FROM carts WHERE user_id=? AND status='open' ORDER BY created_at DESC LIMIT 1"
      ).bind(who.userId).first()
    : await env.DB.prepare(
        "SELECT * FROM carts WHERE device_id=? AND status='open' ORDER BY created_at DESC LIMIT 1"
      ).bind(who.deviceId).first();
  if (row) return row;
  const id = crypto.randomUUID();
  await env.DB.prepare(
    'INSERT INTO carts (id,user_id,device_id,merchant_id) VALUES (?,?,?,?)'
  ).bind(id, who.userId, who.deviceId, merchantId).run();
  return await env.DB.prepare('SELECT * FROM carts WHERE id=?').bind(id).first();
}

async function cartView(env, cartId) {
  const items = await env.DB.prepare(
    `SELECT ci.id, ci.product_id, ci.variant_id, ci.qty, ci.unit_price_cents,
            p.merchant_id, m.name AS merchant_name, m.emoji AS merchant_emoji,
            p.name_ar, p.name_en, p.image_url, p.emoji, p.unit,
            p.price_cents AS current_price_cents, p.in_stock
       FROM cart_items ci JOIN products p ON p.id = ci.product_id
       JOIN merchants m ON m.id = p.merchant_id
      WHERE ci.cart_id=? ORDER BY m.name, ci.added_at`
  ).bind(cartId).all();
  const rows = items.results || [];
  let subtotal = 0;
  let repriced = false;
  for (const r of rows) {
    subtotal += r.qty * r.unit_price_cents;
    if (r.current_price_cents !== r.unit_price_cents) repriced = true;
  }
  return { cart_id: cartId, items: rows, subtotal_cents: subtotal, repriced, count: rows.length };
}

// POST /api/cart/items { merchant_id, product_id, variant_id?, qty? }
// The unique index on (cart_id, product_id, variant_id) is what makes a double
// tap harmless: the second insert adds to the same row instead of a new one.
async function addItem(req, env, who) {
  const b = await req.json().catch(() => null);
  if (!b || !b.merchant_id || !b.product_id) return bad('merchant_id و product_id مطلوبين');
  const qty = Math.max(1, Math.min(99, Number(b.qty) || 1));
  const p = await env.DB.prepare(
    'SELECT id, merchant_id, price_cents, in_stock, COALESCE(hidden,0) AS hidden FROM products WHERE id=?'
  ).bind(b.product_id).first();
  if (!p) return bad('المنتج مش موجود', 404);
  // A hidden row is a duplicate the owner took off the shelf: it is not a product the buyer can add.
  if (p.hidden) return bad('المنتج مش موجود', 404);
  if (p.merchant_id !== Number(b.merchant_id)) return bad('المنتج مش تابع للمحل ده');
  if (!p.in_stock) return bad('المنتج مش متوفر دلوقتي', 409);

  const cart = await openCart(env, who, p.merchant_id);
  let unit = p.price_cents;
  if (b.variant_id) {
    const v = await env.DB.prepare(
      'SELECT id, price_cents, stock FROM product_variants WHERE id=? AND product_id=?'
    ).bind(b.variant_id, p.id).first();
    if (!v) return bad('المقاس مش موجود', 404);
    if (v.stock < qty) return bad('الكمية المطلوبة مش متوفرة', 409);
    unit = v.price_cents;
  }
  await env.DB.prepare(
    `INSERT INTO cart_items (cart_id, product_id, variant_id, qty, unit_price_cents)
     VALUES (?,?,?,?,?)
     ON CONFLICT(cart_id, product_id, IFNULL(variant_id,0))
     DO UPDATE SET qty = MIN(99, cart_items.qty + excluded.qty), updated_at = datetime('now')`
  ).bind(cart.id, p.id, b.variant_id || null, qty, unit).run();
  await env.DB.prepare("UPDATE carts SET updated_at=datetime('now') WHERE id=?").bind(cart.id).run();
  return json(await cartView(env, cart.id));
}

// PATCH /api/cart/items/:id { qty }  — qty 0 removes the line.
// A line is only the caller's line if the cart it sits in is the caller's cart: the id is a small
// number anyone can count up to, so the line is looked up through its cart and the caller, and
// anything else answers 404 exactly like a line that does not exist.
async function setQty(req, env, itemId, who) {
  const b = await req.json().catch(() => null);
  if (!b || b.qty === undefined) return bad('qty مطلوب');
  const qty = Number(b.qty);
  if (!Number.isInteger(qty) || qty < 0 || qty > 99) return bad('qty غير صالح');
  const item = await env.DB.prepare(
    `SELECT ci.cart_id, c.user_id, c.device_id
       FROM cart_items ci JOIN carts c ON c.id = ci.cart_id
      WHERE ci.id=?`
  ).bind(itemId).first();
  if (!item) return bad('السطر مش موجود', 404);
  const mine = who.userId
    ? String(item.user_id) === String(who.userId)
    : (!!who.deviceId && !!item.device_id && String(item.device_id) === String(who.deviceId) && !item.user_id);
  if (!mine) return bad('السطر مش موجود', 404);
  if (qty === 0) {
    await env.DB.prepare('DELETE FROM cart_items WHERE id=?').bind(itemId).run();
  } else {
    await env.DB.prepare("UPDATE cart_items SET qty=?, updated_at=datetime('now') WHERE id=?")
      .bind(qty, itemId).run();
  }
  return json(await cartView(env, item.cart_id));
}

// GET /api/cart?merchant_id=N
async function getCart(url, env, who) {
  const merchantId = Number(url.searchParams.get('merchant_id'));
  if (!merchantId) return bad('merchant_id مطلوب');
  const cart = await openCart(env, who, merchantId);
  return json(await cartView(env, cart.id));
}

// POST /api/cart/adopt — called after sign-in: the guest cart becomes the user's.
async function adopt(req, env, who) {
  if (!who.userId || !who.deviceId) return bad('user و device مطلوبين');
  const guest = await env.DB.prepare(
    "SELECT * FROM carts WHERE device_id=? AND status='open'"
  ).bind(who.deviceId).all();
  for (const g of guest.results || []) {
    const mine = await env.DB.prepare(
      "SELECT * FROM carts WHERE user_id=? AND merchant_id=? AND status='open'"
    ).bind(who.userId, g.merchant_id).first();
    if (mine) {
      await env.DB.prepare(
        `INSERT INTO cart_items (cart_id, product_id, variant_id, qty, unit_price_cents)
         SELECT ?, product_id, variant_id, qty, unit_price_cents FROM cart_items WHERE cart_id=?
         ON CONFLICT(cart_id, product_id, IFNULL(variant_id,0))
         DO UPDATE SET qty = MIN(99, cart_items.qty + excluded.qty)`
      ).bind(mine.id, g.id).run();
      await env.DB.prepare("UPDATE carts SET status='abandoned' WHERE id=?").bind(g.id).run();
    } else {
      await env.DB.prepare('UPDATE carts SET user_id=? WHERE id=?').bind(who.userId, g.id).run();
    }
  }
  // The money the guest earned on this device follows them into the account (orders.js keeps the ledger rules).
  const me = await env.DB.prepare('SELECT phone FROM users WHERE id=?').bind(who.userId).first();
  const moved = await adoptGuestWallet(env, { userId: who.userId, deviceId: who.deviceId, phone: me && me.phone });
  return json({ adopted: true, ...moved });
}

// **الكمية اللي الاكستراكشن سمعها لازم توصل لـwant_qty (٢٤ ديسمبر).** نص التسجيل بيروح للمساعد، والكمية
// بتتحسب جوه البحث (`want_qty`) من رقم مكتوب في الجملة. الموديل بيرجّع الكمية في `ex.items`، والجملة
// ممكن تكون من غير الرقم (أو برقم الموديل ماقراهوش)، فـ«اتنين لبن» بترجع بسطر واحد. الرقم بيتحط في الجملة
// اللي المحرك بيقراها: نفس المسار، نفس حساب الفاتورة والسلة، مفيش حساب تاني.
// `ex.transcript` بيفضل زي ما اتسمع — اللي بيتعرض للعميل هو كلامه، والرقم بيتحط في نسخة المحرك بس.
const QTY_WORDS = {
  2: ['اتنين', 'اثنين', 'إتنين', '٢', '2'], 3: ['تلاته', 'تلاتة', 'ثلاثه', 'ثلاثة', 'تلات', '٣', '3'],
  4: ['اربعه', 'اربعة', 'أربعة', 'اربع', '٤', '4'], 5: ['خمسه', 'خمسة', 'خمس', '٥', '5'],
  6: ['سته', 'ستة', 'ست', '٦', '6'], 7: ['سبعه', 'سبعة', 'سبع', '٧', '7'],
  8: ['تمانيه', 'تمانية', 'ثمانيه', 'ثمانية', '٨', '8'], 9: ['تسعه', 'تسعة', 'تسع', '٩', '9'],
  10: ['عشره', 'عشرة', '١٠', '10'],
};
function withSpokenQty(ex) {
  const said = String((ex && ex.transcript) || '');
  const items = Array.isArray(ex && ex.items) ? ex.items : [];
  if (!said || !items.length) return said;
  const flat = norm(said);
  let out = said;
  for (const it of items) {
    const q = Number(it && it.qty);
    const nm = String((it && it.spoken_name) || '').trim();
    if (!nm || !Number.isInteger(q) || q < 2 || q > 20) continue;
    // الجملة فيها الرقم أصلًا: مفيش حاجة تتحقن، والمحرك هيقراه بنفسه
    if ((QTY_WORDS[q] || []).some((w) => flat.includes(norm(w)))) continue;
    const tok = norm(nm).split(' ').filter((w) => w.length > 1)[0];
    if (!tok) continue;
    // الرقم بيتحط قبل أول كلمة من اسم الصنف زي ما اتقالت في الجملة. المطابقة كلمة بكلمة بعد التطبيع،
    // لأن «جبنة» في الجملة و«جبنه» بعد التطبيع — مطابقة نصية خام كانت بتسيب الحالة دي من غير رقم.
    const words = out.split(/\s+/);
    const at = words.findIndex((w) => {
      const n = norm(w);
      return n && (n === tok || (tok.length >= 4 && n.startsWith(tok.slice(0, 4))));
    });
    if (at < 0) continue;
    words.splice(at, 0, String(q));
    out = words.join(' ');
  }
  return out;
}
// A preview Worker version can be given a canned model answer (VOICE_MOCK_JSON) so the whole client path can be
// run without a model request. Production has no such variable, so the real model is always used there.
const voiceCallerOf = (env) => env.__voiceCaller || (env.VOICE_MOCK_JSON ? async () => ({ text: env.VOICE_MOCK_JSON, usage: { prompt: 0, output: 0 } }) : undefined);
// What one request costs the database, in the units D1 bills: statements run and rows read. The free
// allowance is rows per day and the number was invisible - a turn could read the whole catalogue three
// times and nobody could tell. The count rides back on the response so a conversation can be measured
// instead of guessed. first() returns a row rather than a result, so it counts as the one row it asked for.
function countingDb(env, c) {
  if (!env || !env.DB) return env;
  // Which statement spent the rows, for the one request that asks (x-d1-debug). Off by default: the plain
  // two headers are the contract, the log is for measuring a turn while the cost is being worked on.
  const rec = (sql, rows) => { if (c.debug) (c.log || (c.log = [])).push([String(sql || '').replace(/\s+/g, ' ').slice(0, 90), rows]); };
  const note = (r, sql) => {
    const m = r && r.meta;
    if (m && typeof m.rows_read === 'number') { c.rows += m.rows_read; rec(sql, m.rows_read); } else rec(sql, 0);
    return r;
  };
  const wrap = (s, sql) => ({
    bind: (...a) => wrap(s.bind(...a), sql),
    first: (...a) => { c.st++; return s.first(...a).then((r) => { if (r) { c.rows += 1; rec(sql, 1); } else rec(sql, 0); return r; }); },
    all: (...a) => { c.st++; return s.all(...a).then((r) => note(r, sql)); },
    run: (...a) => { c.st++; c.wr = (c.wr || 0) + 1; return s.run(...a).then((r) => note(r, sql)); },
    raw: (...a) => { c.st++; rec(sql, 0); return s.raw(...a); },
    // The statement underneath, so batch() can hand D1 the real prepared statements it expects.
    stmt: s,
    sql,
  });
  const DB = {
    prepare: (sql) => wrap(env.DB.prepare(sql), sql),
    exec: (sql) => { c.st++; return env.DB.exec(sql); },
    dump: () => env.DB.dump(),
  };
  // Only offer batch when the binding underneath has one: a harness on plain SQLite has no batch, and a wrapper that
  // pretended to would turn every caller's "is batch available" into a crash.
  if (typeof env.DB.batch === 'function') {
    DB.batch = (stmts) => {
      const list = (stmts || []).map((x) => (x && x.stmt) || x);
      const sqls = (stmts || []).map((x) => (x && x.sql) || '');
      c.st += list.length;
      return env.DB.batch(list).then((rs) => (rs || []).map((r, i) => note(r, sqls[i])));
    };
  }
  return { ...env, DB };
}

// One sentence for "the shop cannot take anything right now", and one place it is written. It used to be three
// different answers - «خطأ في السيرفر» with the database's own words, «مش متاحة» with a UTC date in the body, and
// «فيه ضغط» - so the same situation read as a crash, a policy and a slowdown. The customer gets one sentence, no
// internal detail, and a number of seconds he can act on.
// A product with no photo names the drawn tile, and the database still holds the old white square's path: the swap
// was made in the published data, so the shelf, the cart and the invoice would each show a different picture for the
// same product. One function, applied wherever a row leaves the server.
// The photos collected for a product by its barcode live in one small file the storefront also reads. The cart and
// the invoice take their picture from the same map, so a product looks the same in the shelf, the basket and the
// order. Read once a minute per isolate: it changes only when a build publishes a new collection.
let IMG_MAP = null;
let IMG_MAP_AT = 0;
async function imageMap(env) {
  if (IMG_MAP && Date.now() - IMG_MAP_AT < 60000) return IMG_MAP;
  const origin = String((env && env.SITE_ORIGIN) || 'https://cashloop.pages.dev').replace(/\/$/, '');
  try {
    const r = await fetch(origin + '/data/image_map.json');
    if (r && r.ok) {
      const m = await r.json();
      if (m && typeof m === 'object') { IMG_MAP = m; IMG_MAP_AT = Date.now(); }
    }
  } catch (e) { /* the tile is the fallback, never a broken picture */ }
  return IMG_MAP || {};
}

const tile = (u) => (String(u || '') === '/img/placeholder.svg' ? '/img/placeholder.webp' : (u || null));

// سجل البحث: كتابة واحدة، صفر قراءات. كل صف بيستهلك صف كتابة (وصف لكل index) ومفيش SELECT هنا خالص،
// والمسار بيتنفذ قبل أي قراءة جلسة — عشان تسجيل حدث ما ياكلش من كوتة القراءة اللي التطبيق عايش عليها.
// أي فشل في السجل بيرجع {ok:false} ومش بيرجّع خطأ للصفحة: سطر مش متسجل مش سبب يفشل عميل.
const LOG_COLS = ['id', 'ts', 'session', 'event', 'q', 'skel', 'matched', 'score', 'filter_json', 'category', 'shown', 'top1', 'top1_in_category', 'product_id'];
async function logEvent(req, env) {
  let b = null;
  try { b = await req.json(); } catch (e) { b = null; }
  if (!b || typeof b !== 'object') return bad('البيانات ناقصة', 400);
  const txt = (v, n) => (v == null || v === '' ? null : String(v).slice(0, n));
  const num = (v) => (v == null || v === '' || Number.isNaN(Number(v)) ? null : Number(v));
  const id = txt(b.id, 60) || (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : 'log-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8));
  const row = [
    id,
    num(b.ts) || Date.now(),
    txt(b.session, 80),
    txt(b.event, 20) || 'search',
    txt(b.q, 300),
    txt(b.skel, 300),
    b.matched == null ? null : (b.matched ? 1 : 0),
    num(b.score),
    typeof b.filter_json === 'string' ? b.filter_json.slice(0, 1000) : (b.filter ? JSON.stringify(b.filter).slice(0, 1000) : null),
    txt(b.category, 120),
    num(b.shown),
    txt(b.top1, 300),
    b.top1_in_category == null ? null : (b.top1_in_category ? 1 : 0),
    txt(b.product_id, 40),
  ];
  try {
    await env.DB.prepare(`INSERT OR REPLACE INTO search_log (${LOG_COLS.join(', ')}) VALUES (${LOG_COLS.map(() => '?').join(',')})`).bind(...row).run();
  } catch (e) {
    try { console.error('[log]', String((e && e.message) || e).slice(0, 200)); } catch (x) {}
    return json({ ok: false });
  }
  return json({ ok: true, id });
}

const BUSY_BODY = { error: 'الخدمة مشغولة دلوقتي، جرّب تاني بعد شوية', code: 'busy', retry_after_seconds: 600 };
const busyResponse = () => new Response(JSON.stringify(BUSY_BODY), {
  status: 503, headers: { 'content-type': 'application/json', 'retry-after': '600' },
});
// The ten-second window is a different wait from the daily allowance: it clears in seconds, and the screen
// tells the customer to try again now rather than tomorrow. Same shape, its own code.
const OVERLOADED_BODY = { error: 'الخدمة عليها ضغط دلوقتي، جرّب تاني بعد شوية', code: 'D1_OVERLOADED', retry_after_seconds: 10 };
const overloadedResponse = () => new Response(JSON.stringify(OVERLOADED_BODY), {
  status: 503, headers: { 'content-type': 'application/json', 'retry-after': '10' },
});

export default {
  async fetch(req, env, ctx) {
    const started = Date.now();
    const url = new URL(req.url);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(req) });
    const cost = { st: 0, rows: 0, debug: req.headers.get('x-d1-debug') === '1' };
    let res, dbEnv = env;
    try {
      dbEnv = countingDb(env, cost);
      res = await handle(req, dbEnv, url);
    } catch (e) {
      // The free row allowance is the one failure the app cannot fix by asking again in a second: D1 refuses
      // every statement until midnight UTC, so the answer is a 503 the screen can read, not a stack trace
      // that looks like a broken login. Everything else is still a real bug and is rethrown.
      const msg = String((e && e.message) || e);
      // The error is recorded, not swallowed: Workers Logs keeps it with the request that hit it, so a 503 the
      // customer saw can be read back later instead of guessed at from a counter.
      try { console.error('[error]', url.pathname, msg.slice(0, 300), (e && e.stack ? String(e.stack).split('\n').slice(0, 3).join(' | ') : '')); } catch (x) { /* a log that throws is worse than no log */ }
      // The ten-second window: «D1_ERROR: D1 DB is overloaded. Too many resources consumed within a 10 second
      // window.» It clears on its own, so the answer is the same shape as the daily allowance and a different
      // sentence: the customer is told there is pressure and to try again, never shown a stack trace. This was
      // the 500 that took the assistant down on 15 Dec: 11 of 15 natural asks, all of them this error, all of
      // them rethrown because only the daily-allowance message was recognised here.
      if (/D1 DB is overloaded|Too many resources consumed within a 10 second window/i.test(msg)
          || /exceeded D1's free tier|row write limit|database is locked|SQLITE_BUSY/i.test(msg)) {
        res = /D1 DB is overloaded|Too many resources consumed within a 10 second window/i.test(msg) ? overloadedResponse() : busyResponse();
      } else {
        throw e;
      }
    }
    const h = cors(req);
    for (const k in h) res.headers.set(k, h[k]);
    if (res.headers.has('server-timing')) {
      res.headers.append('server-timing', `worker;dur=${Date.now() - started}`);
      if (req.headers.get('origin') === h['access-control-allow-origin']) res.headers.set('timing-allow-origin', h['access-control-allow-origin']);
    }
    res.headers.set('x-d1-statements', String(cost.st));
    res.headers.set('x-d1-rows', String(cost.rows));
    // One ask that reads 50,000 rows is a sixth of the day's allowance. The header makes it visible on the
    // request that spent it instead of in tomorrow's analytics.
    if (cost.rows > 20000) res.headers.set('x-d1-heavy', '1');
    // One row per request in the console, written after the answer: what it read, how long it took, and which
    // tools it used. The sentence is kept only when the owner typed it; a spoken request keeps the tool names
    // and the counts, never the words. waitUntil keeps the write off the response path.
    try {
      const kind = url.pathname === '/api/assistant' ? 'assistant'
        : url.pathname.startsWith('/api/live/') ? 'live'
        : url.pathname === '/api/assistant/voice' ? 'voice' : 'api';
      const c = (dbEnv && dbEnv.__console) || {};
      const entry = { kind, path: url.pathname.replace(/^\/api/, ''), rows: cost.rows, ms: Date.now() - started,
        // Rows read alone say what a request cost to answer; the writes say what it cost the day's other budget.
        writes: cost.wr || 0, statements: cost.st || 0,
        tools: c.tools || '', text: c.text == null ? null : c.text, userId: c.userId || null };
      // Every request is logged, not only the assistant's: the owner asked to see what a search, a browse and a
      // cart action each cost, and that answer needs one row per action. It is one row written and no read, so
      // the log cannot become the cost it is measuring; the console's own pages are the one exception.
      // The search log is not an app action and must cost one write: a console row for it would double the
      // price of every event the browser sends.
      if (!url.pathname.startsWith('/api/console') && url.pathname !== '/api/log') {
        const write = logRequest(env, entry);
        if (ctx && ctx.waitUntil) ctx.waitUntil(write); else await write;
      }
    } catch (e) {
      // the console never costs a caller an answer
    }
    if (cost.debug && cost.log) {
      res.headers.set('x-d1-log', Buffer.from(JSON.stringify(cost.log)).toString('base64'));
      res.headers.set('access-control-expose-headers', 'x-d1-statements, x-d1-rows, x-d1-log');
    }
    return res;
  },
};

async function quoteCart(env, who, items, useWallet) {
  const ids = [...new Set(items.map(i => Number(i.product_id)).filter(Boolean))];
  const productsSql =
    `SELECT p.id, p.merchant_id, p.name_ar, p.name_en, p.unit, p.image_url, p.price_cents, p.price_on_request, p.in_stock,
            p.cashback_kind, p.cashback_value,
            cr.kind AS cat_cashback_kind, cr.value AS cat_cashback_value,
            COALESCE(p.hidden,0) AS hidden,
            m.name AS merchant_name, m.emoji AS merchant_emoji, m.sector, m.pickup, m.cashback_bp, m.show_cashback
       FROM products p JOIN merchants m ON m.id = p.merchant_id
       LEFT JOIN cashback_rules cr ON cr.merchant_id = p.merchant_id AND cr.category = COALESCE(p.category, '')
      WHERE p.id IN (${ids.map(() => '?').join(',')})`;
  const vids = [...new Set(items.map(i => Number(i.variant_id)).filter(Boolean))];
  const variantsSql = vids.length
    ? `SELECT id, product_id, price_cents, stock, size FROM product_variants WHERE id IN (${vids.map(() => '?').join(',')})`
    : null;
  // The balances are one row of two scalar subqueries and the shelf rows are the list: two statements, one round trip.
  // This quote sits on the path of every cart open, and the second D1 hop was half of its server time.
  const balancesSql = `SELECT
    CASE WHEN ? THEN 0 ELSE (SELECT COALESCE(SUM(deliveries_left),0) FROM delivery_passes WHERE user_id=?) END AS left,
    (SELECT COALESCE(SUM(amount_cents),0) FROM wallet_entries WHERE user_id=?) AS balance`;
  const uid = who.userId || ('guest:' + who.deviceId);
  // Whether a pass is read at all depends on the stores, which need the shelf rows first. The batch reads it either way
  // and the figure is settled from the priced stores below. Where the binding has no batch (a test harness on SQLite),
  // the same statements run one at a time.
  const imap = await imageMap(env);
  let rows = { results: [] }, vrows = [], balances = null, batched = false;
  if (typeof env.DB.batch === 'function') {
    try {
      const answers = await env.DB.batch([
        env.DB.prepare(productsSql).bind(...ids),
        variantsSql ? env.DB.prepare(variantsSql).bind(...vids) : env.DB.prepare('SELECT NULL AS id WHERE 0'),
        env.DB.prepare(balancesSql).bind(0, uid, uid),
      ]);
      // Only a batch that answers reads with rows is used: one that reports write metadata, or refuses the statements,
      // would silently empty the basket, so the same statements are run one at a time instead.
      if (answers && answers[0] && Array.isArray(answers[0].results)) {
        rows = answers[0];
        vrows = (answers[1] && answers[1].results) || [];
        const bal = answers[2] || null;
        balances = bal && (bal.results ? bal.results[0] : bal);
        batched = true;
      }
    } catch (e) { batched = false; }
  }
  if (!batched) {
    rows = await env.DB.prepare(productsSql).bind(...ids).all();
    if (variantsSql) vrows = ((await env.DB.prepare(variantsSql).bind(...vids).all()).results) || [];
    balances = await env.DB.prepare(balancesSql).bind(0, uid, uid).first();
  }
  const by = new Map((rows.results || []).map(r => [r.id, r]));
  // A card can sell the same dish as سنجل and as دابل, each with its own price. The quote charges the
  // unit on the chip the customer picked, and says which unit that is, or the basket and the card
  // disagree by the price of the difference.
  const vby = new Map(vrows.map(v => [Number(v.id), v]));
  const groups = new Map();
  let por = 0;
  // A line the quote cannot price is named in the answer, never dropped: a smaller total with no word about
  // it is how a customer pays for a basket he did not build. The order path refuses the same lines outright,
  // so the quote tells that truth before he gets that far.
  const missing = [];
  for (const it of items) {
    const p = by.get(Number(it.product_id));
    if (!p) { missing.push({ product_id: Number(it.product_id), reason: 'not_found' }); continue; }
    if (p.hidden) { missing.push({ product_id: p.id, name: p.name_ar, reason: 'hidden' }); continue; }
    if (!p.in_stock) { missing.push({ product_id: p.id, name: p.name_ar, reason: 'out_of_stock' }); continue; }
    const qty = Math.max(0.05, Math.min(99, Number(it.qty) || 1));
    if (p.price_on_request) por = 1;
    const g = groups.get(p.merchant_id) || {
      id: p.merchant_id, name: p.merchant_name, emoji: p.merchant_emoji, sector: p.sector,
      pickup: p.pickup, cashback_bp: p.cashback_bp || 0, lines: [], gross: 0,
    };
    const v = it.variant_id ? vby.get(Number(it.variant_id)) : null;
    if (it.variant_id && (!v || Number(v.product_id) !== Number(p.id) || Number(v.stock) < qty)) {
      missing.push({ product_id: p.id, name: p.name_ar, reason: 'variant_unavailable' }); continue;
    }
    const unitPrice = (v && Number(v.product_id) === Number(p.id) && v.price_cents > 0) ? v.price_cents : p.price_cents;
    const line = Math.round(unitPrice * Math.round(qty * 1000) / 1000);
    g.gross += line;
    g.lines.push({ product_id: p.id, variant_id: v ? Number(v.id) : null, cashback_kind: p.cashback_kind || null, cashback_value: p.cashback_value == null ? null : Number(p.cashback_value),
      cat_cashback_kind: p.cat_cashback_kind || null, cat_cashback_value: p.cat_cashback_value == null ? null : Number(p.cat_cashback_value),
      name: (v && v.size) ? `${p.name_ar} ${v.size}` : p.name_ar,
      name_en: p.name_en || '', image_url: (imap[String(p.id)] || tile(p.image_url)), cashback: p.price_on_request ? null : cashbackInfo(p, line, qty, true), price: unitPrice, qty, line, unit: (v && v.size) || p.unit, price_on_request: !!p.price_on_request });
    groups.set(p.merchant_id, g);
  }
  const stores = [...groups.values()].map(g => ({
    id: g.id, name: g.name, emoji: g.emoji, sector: g.sector, pickup: g.pickup,
    lines: g.lines, gross: g.gross, cash: g.gross,
    cashback: Math.floor((g.lines.filter((l) => !l.cashback_kind && !l.cat_cashback_kind).reduce((a, l) => a + l.line, 0) * g.cashback_bp) / 10000)
      + g.lines.filter((l) => l.cashback_kind || l.cat_cashback_kind).reduce((a, l) => a + lineCashbackCents({ ...l, line_total_cents: l.line }, g.cashback_bp), 0),
  }));
  const subtotal = stores.reduce((a, s) => a + s.gross, 0);
  const allCollectOnly = stores.length > 0 && stores.every(s => s.sector === 'lab' || s.pickup === 1);
  // A collection-only basket has no delivery, so its pass is not used: the batch could not know that before pricing, so
  // the figure is settled here from the stores it just priced.
  const left = allCollectOnly ? 0 : (balances?.left || 0);
  const passActive = !allCollectOnly && left > 0;
  const delivery = allCollectOnly ? 0 : (passActive ? 0 : DELIVERY_FEE);
  const cashback = stores.reduce((a, s) => a + s.cashback, 0);
  const total = subtotal + delivery;
  const balance = balances?.balance || 0;
  const walletAllowed = balance >= total && total > 0 ? 1 : 0;
  const walletUsed = (useWallet && walletAllowed) ? total : 0;
  return {
    stores, subtotal,
    delivery_fee: allCollectOnly ? 0 : DELIVERY_FEE, delivery_due: delivery, pass_active: passActive, remaining_deliveries: left,
    wallet_allowed: walletAllowed, wallet_balance: balance, wallet_used: walletUsed,
    cash_to_pay: total - walletUsed,
    new_cashback: walletUsed > 0 ? Math.floor(cashback * (total - walletUsed) / total) : cashback, delivery_saving: passActive ? DELIVERY_FEE : 0,
    has_price_on_request: !!por,
    missing,
  };
}

// The consonants of a name, for a word the transcriber spelled the way it sounded: the vowels, the hamza forms and the
// doubled letters are dropped, so «كيلر اي ار» and «كلير اير» are the same «كلرر». Suggestions only - a row found this
// way is never a candidate the page can add.
// The same folding scripts/build_skeleton.mjs writes into product_skel, so the query and the index agree letter for
// letter: short vowels and hamza forms folded away, anything that is not an Arabic letter or a digit dropped.
function skelOf(x) {
  return String(x || '').normalize('NFKC').toLowerCase()
    .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
    .replace(/[اوي]/g, '')
    // The Latin letters stay: the catalogue carries an English name for 95% of its rows, and a name heard in either
    // script has to find its row.
    .replace(/[^\u0621-\u064A0-9a-z]/g, '');
}
// The same two extra levels the build writes: the last two letters of a word (a mistake in its first letters), and
// the sound-alike form of a short word (ق↔ك، ث↔س، ذ↔ز، ض↔د، ط↔ت).
const mergePhon = (k) => String(k || '').replace(/[قثذضط]/g, (c) => ({ 'ق': 'ك', 'ث': 'س', 'ذ': 'ز', 'ض': 'د', 'ط': 'ت' }[c]));
const suffixKey = (k) => (String(k || '').length >= 3 ? '#' + String(k).slice(-2) : '');
// The first three letters of the brand: the mirror of the suffix, for a mistake at the end of the word.
const prefixKey = (k) => (String(k || '').length >= 4 ? '$' + String(k).slice(0, 3) : '');
// How far a candidate's name is from what he said, in letters. Used only to rank the candidates of a weak key: a
// suffix key is common, and the row he meant is the one whose whole name is closest.
function skelDistance(a, b) {
  const s1 = String(a || ''), s2 = String(b || '');
  if (!s1.length || !s2.length) return Math.max(s1.length, s2.length);
  let prev = Array.from({ length: s2.length + 1 }, (_, i) => i);
  for (let i = 1; i <= s1.length; i++) {
    const cur = [i];
    for (let j = 1; j <= s2.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (s1[i - 1] === s2[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[s2.length];
}
// One letter more, fewer or different, and nothing more: two names that differ by a whole syllable are not the same
// name, and a medicine is never offered for another because it looked close.
function withinOneEdit(a, b) {
  if (a === b) return true;
  const la = a.length, lb = b.length;
  if (Math.abs(la - lb) > 1) return false;
  let i = 0, j = 0, diff = 0;
  while (i < la && j < lb) {
    if (a[i] === b[j]) { i++; j++; continue; }
    if (++diff > 1) return false;
    if (la > lb) i++;
    else if (lb > la) j++;
    else { i++; j++; }
  }
  return true;
}
// The shelf, by the consonants of its names. Exact skeleton first (confidence 1), then one edit away (0.8). The
// candidate set for the second step is the index prefix of the ask's first two consonants, so it never walks the
// catalogue: 18,000 products answer in single-digit milliseconds.
// The keys of what he said: every run of one to three words, so the extra words of a name («226 جم», «شراب») do not
// have to be in his sentence for the consonants to agree.
function skeletonKeys(q) {
  const ws = String(q || '').toLowerCase().split(/[^\u0621-\u064A0-9a-z]+/u).map(skelOf);
  const keys = [];
  for (let i = 0; i < ws.length; i++) {
    let acc = '';
    for (let k = 0; k < 3 && i + k < ws.length; k++) {
      acc += ws[i + k];
      if (acc.length >= 4 && !keys.includes(acc)) keys.push(acc);
    }
  }
  // The whole sentence with its spaces gone is the strongest key: «نيزا بكس» is one word of the shelf's «نيزابكس».
  const joined = skelOf(String(q || '').replace(/\s+/g, ''));
  if (joined.length >= 4 && !keys.includes(joined)) keys.unshift(joined);
  return keys.slice(0, 10);
}
// A dose is a medicine, whatever shelf it lands on: «امكسيسيلين 500 مجم» was answered with coffee capsules and
// dishwasher tablets. An ask that carries a number and a unit is not offered a consonant guess at all.
const DOSE_ASK = /\d[\d.,]*\s*(?:مجم|ملجم|ملغم|مج|mg|مل|ml|جم|g|%|٪|قرص|اقراص|أقراص|كبسول|شريط|امبول|أمبول|فيال|لبوس|نقط|بخاخ)/iu;
// A word that says the form or the unit is on half the shelf. A consonant match on «كبسول» alone offered
// «ايجي فيرون» for «جاافيرونا 300مجم 30 كبسولة»; a key has to carry something that names the product.
const GENERIC_SKELS = new Set(['كبسوله', 'كبسولات', 'اقراص', 'قرص', 'شراب', 'كريم', 'مرهم', 'بخاخ', 'قطره', 'نقط',
  'حقن', 'امبول', 'فيال', 'لبوس', 'فوار', 'جرعه', 'محلول', 'جل', 'حبوب', 'دوا', 'دواء', 'علاج', 'سبراي', 'مجم',
  'ملجم', 'مل', 'جرام', 'جم', 'اكياس', 'كيس', 'شامبو', 'صابون', 'بودره', 'لوشن', 'غسول', 'زيت', 'ماء', 'مياه']
  .map((w) => skelOf(w)));
// A key made only of form and unit words - «15مجم 20 قرص» - is on every shelf and names nothing: for
// «انوريفابان 15مجم 20 قرص» it offered four unrelated drugs that share the dose. What is left of a key after its
// generic parts are taken out has to be at least three letters of a name.
const stripGeneric = (k) => {
  let x = String(k || '').replace(/\d+/gu, '');
  for (const g of GENERIC_SKELS) if (g.length >= 2) x = x.split(g).join('');
  return x;
};
// The index in memory. 270,494 pairs are more than the free plan's 100,000 rows written per day, so production
// carries them packed (one gzipped row today) and the Worker builds this map on the first search of an isolate and
// keeps it. A database that has the rows instead - every test, and any local run - is read once the same way.
let SKEL_IDX = null;
let SKEL_LOADING = null;
let SKEL_FAIL_AT = 0;
// One line per product: [id, brand skeleton, whole-name skeleton, first letter, last letter of the brand]. The fuzzy
// scan walks these 18k lines instead of the 600k keys: a name heard wrong is one edit from its own name, whichever
// part of it was damaged.
let SKEL_NAMES = null;
// token -> product ids, and the same tokens grouped by their first letter, so a word heard with one letter wrong is
// found by looking at a thousand keys instead of eighteen thousand names. Built once, with the names.
let SKEL_TOK = null;
let SKEL_TOK_BY_FIRST = null;
let SKEL_TOK_BY_LAST = null;
let SKEL_BY_ID = null;
function buildTokIndex(names) {
  const tok = new Map(), byId = new Map(), byFirst = new Map(), byLast = new Map();
  for (const n of names) {
    const id = n[0];
    byId.set(id, n);
    const seen = new Set(String(n[3] || '').split(' ').filter((t) => t.length >= 2));
    for (const t of seen) {
      const a = tok.get(t);
      if (a) a.push(id); else tok.set(t, [id]);
    }
  }
  for (const k of tok.keys()) {
    const c = k[0];
    const a = byFirst.get(c);
    if (a) a.push(k); else byFirst.set(c, [k]);
    // And by their last letter: a word heard with its first letter lost («انسو» for «سانسو») is not in the bucket of
    // the letter he said, but it is in the bucket of the letter it ends with.
    const e = k[k.length - 1];
    const b = byLast.get(e);
    if (b) b.push(k); else byLast.set(e, [k]);
  }
  SKEL_TOK = tok; SKEL_TOK_BY_FIRST = byFirst; SKEL_TOK_BY_LAST = byLast; SKEL_BY_ID = byId;
}
async function gunzipText(b64) {
  const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  const stream = new Blob([bin]).stream().pipeThrough(new DecompressionStream('gzip'));
  return await new Response(stream).text();
}
function skelPush(map, skel, pid) {
  const k = String(skel || '');
  if (!k) return;
  const id = Number(pid);
  const a = map.get(k);
  if (a) { if (!a.includes(id)) a.push(id); } else map.set(k, [id]);
}
function namesFromLines(text) {
  const out = [];
  for (const line of String(text || '').split('\n')) {
    if (!line) continue;
    const parts = line.split('\t');
    if (parts.length < 3) continue;
    const id = Number(parts[0]);
    const brand = parts[1] || '';
    const brandEn = parts[2] || '';
    const full = parts[3] || '';
    const shop = Number(parts[4]) || 0;
    if (!Number.isFinite(id) || (!brand && !brandEn)) continue;
    const key = brand || brandEn;
    out.push([id, brand, brandEn, full, key[0] || '', key[key.length - 1] || '', shop]);
  }
  return out;
}
async function buildSkelIndex(env) {
  const map = new Map();
  let text = null;
  let names = null;
  try {
    const pack = await env.DB.prepare('SELECT part, kind, payload FROM product_skel_pack ORDER BY part').all();
    const rows = (pack && pack.results) || [];
    const keyRows = rows.filter((r) => (r.kind || 'skel') === 'skel');
    const nameRows = rows.filter((r) => r.kind === 'names');
    if (keyRows.length) text = await gunzipText(keyRows.map((r) => r.payload).join(''));
    if (nameRows.length) names = namesFromLines(await gunzipText(nameRows.map((r) => r.payload).join('')));
  } catch (e) { text = null; names = null; }
  if (text != null) {
    for (const line of text.split('\n')) {
      const t = line.indexOf('\t');
      if (t > 0) skelPush(map, line.slice(0, t), line.slice(t + 1));
    }
  } else {
    try {
      const t = await env.DB.prepare('SELECT skel, product_id FROM product_skel').all();
      for (const r of (t && t.results) || []) skelPush(map, r.skel, r.product_id);
    } catch (e) { return null; }
  }
  if (!names || !names.length) {
    // A database with the rows but no packed names: the names are read once and kept the same way.
    try {
      const t = await env.DB.prepare("SELECT id, name_ar, name_en, merchant_id FROM products WHERE in_stock = 1 AND COALESCE(hidden,0) = 0").all();
      names = ((t && t.results) || []).map((r) => {
        const brand = skelOf(String(r.name_ar || '').trim().split(/\s+/u)[0] || '');
        const brandEn = skelOf(String(r.name_en || '').trim().split(/\s+/u)[0] || '');
        const key = brand || brandEn;
        const words = `${r.name_ar || ''} ${r.name_en || ''}`.toLowerCase().split(/[^\u0621-\u064A0-9a-z]+/u).map(skelOf).filter(Boolean).join(' ');
        return [r.id, brand, brandEn, words, key[0] || '', key[key.length - 1] || '', Number(r.merchant_id) || 0];
      });
    } catch (e) { names = []; }
  }
  if (!map.size) return null;
  SKEL_IDX = map;
  SKEL_NAMES = names || [];
  if (SKEL_NAMES.length) buildTokIndex(SKEL_NAMES);
  return map;
}
// The index as ready-made shards, one file per leading letter(s), built at deploy time by scripts/build_shards.mjs and
// served as Worker static assets. A request JSON.parses only the shard for the first letters of what he said, and the
// shard stays in memory for the rest of the isolate's life, so the second ask pays nothing. The wrapper keeps the same
// two operations the search uses - get(key) and iteration - so nothing downstream changes.
const SHARD_CACHE = new Map();
async function loadShard(env, letters) {
  const key = String(letters || '').slice(0, 2) || '?';
  if (SHARD_CACHE.has(key)) return SHARD_CACHE.get(key);
  const at = String((env && env.SITE_ORIGIN) || '') || 'https://cashloop.pages.dev';
  let obj = {};
  try {
    const url = `${at.replace(/\/$/, '')}/shards/keys-${encodeURIComponent(key)}.json`;
    const r = await fetch(url);
    if (r.ok) obj = await r.json();
  } catch (e) { obj = {}; }
  SHARD_CACHE.set(key, obj);
  return obj;
}
async function loadShardNames(env, letters) {
  const key = `names:${String(letters || '').slice(0, 2)}`;
  if (SHARD_CACHE.has(key)) return SHARD_CACHE.get(key);
  const at = String((env && env.SITE_ORIGIN) || '') || 'https://cashloop.pages.dev';
  let rows = [];
  try {
    const url = `${at.replace(/\/$/, '')}/shards/names-${encodeURIComponent(String(letters || '').slice(0, 2))}.json`;
    const r = await fetch(url);
    if (r.ok) rows = await r.json();
  } catch (e) { rows = []; }
  SHARD_CACHE.set(key, rows);
  return rows;
}
async function loadShardIndex(env, q) {
  const said = skelOf(String(q || '').replace(/\s+/g, ''));
  // The keys the search looks up do not all start where the ask does: the tail of a brand is «#xx», the sound-alike
  // form is «~…», so those two shards come along. The names of the same letters come too, or the whole-name pass -
  // which is what finds «انان سى» for «انكان سى» - would see no names at all.
  // A key is looked up by its own first letters, not the ask's: «شامبو نيزابكس» is searched by «نيزابكس» too, which
  // lives under «ني». So one shard per key the search will look up, and the two the tail and sound-alike forms use.
  const wq = String(q || '').toLowerCase().split(/[^\u0621-\u064A0-9a-z]+/u).map(skelOf).filter(Boolean);
  const brand = wq.find((w) => stripGeneric(w).length >= 3) || wq[0] || '';
  const wanted = [...skeletonKeys(q), suffixKey(brand), prefixKey(brand), brand.length >= 2 && brand.length < 5 ? '~' + mergePhon(brand) : '', said]
    .filter(Boolean).map((k) => k.slice(0, 2));
  const letters = [...new Set([...wanted, '#', '~'])].slice(0, 10);
  const [parts, names] = await Promise.all([
    Promise.all(letters.map((l) => loadShard(env, l))),
    Promise.all([...new Set(wanted)].slice(0, 4).map((l) => loadShardNames(env, l))),
  ]);
  const get = (k) => { for (const p of parts) { const a = p[k]; if (a) return a; } return []; };
  return {
    get,
    names: names.flat(),
    *[Symbol.iterator]() { for (const p of parts) for (const k of Object.keys(p)) yield [k, p[k]]; },
  };
}
// The index arrives with the module: the deploy builds it (scripts/build_index_module.mjs) and the Worker parses it
// while the file is being imported, which is startup - a full second on the free plan - instead of a request, which
// has ten milliseconds. Everything below sees the same two structures it built from D1 before.
function indexFromModule(keysText, namesText) {
  const map = new Map();
  for (const line of String(keysText || '').split('\n')) {
    const t = line.indexOf('\t');
    if (t > 0) map.set(line.slice(0, t), line.slice(t + 1).split(',').map(Number));
  }
  const names = [];
  for (const line of String(namesText || '').split('\n')) {
    if (!line) continue;
    const p = line.split('\t');
    if (p.length < 4) continue;
    const brand = p[1] || '';
    const brandEn = p[2] || '';
    const key = brand || brandEn;
    names.push([Number(p[0]), brand, brandEn, p[3] || '', key[0] || '', key[key.length - 1] || '', Number(p[4]) || 0]);
  }
  return { map, names };
}
// The index arrives as one binary blob, and loading it is a base64 decode plus two typed-array views: no JavaScript
// text is parsed, which is what made the text module cost 625 ms of startup. The keys stay UTF-8 bytes and a lookup
// compares bytes, so a key string is built only for a row that is actually shown.
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const B64_LUT = (() => { const t = new Uint8Array(256).fill(255); for (let i = 0; i < B64.length; i++) t[B64.charCodeAt(i)] = i; return t; })();
function b64Bytes(str) {
  const s = String(str || '');
  const n = s.length;
  let pad = 0;
  if (n && s.charCodeAt(n - 1) === 61) pad++;
  if (n > 1 && s.charCodeAt(n - 2) === 61) pad++;
  const out = new Uint8Array(((n >> 2) * 3) - pad);
  let o = 0;
  for (let i = 0; i < n; i += 4) {
    const a = B64_LUT[s.charCodeAt(i)], b = B64_LUT[s.charCodeAt(i + 1)];
    const c = B64_LUT[s.charCodeAt(i + 2)], d = B64_LUT[s.charCodeAt(i + 3)];
    out[o++] = (a << 2) | (b >> 4);
    if (o < out.length) out[o++] = ((b & 15) << 4) | (c >> 2);
    if (o < out.length) out[o++] = ((c & 3) << 6) | d;
  }
  return out;
}
// The two operations the search uses on the key map, over the sorted key bytes: get, and a walk for the rare pass
// that has to look at every key. Everything else downstream is the same code it always was.
function byteKeyIndex(bin, nKeys, keyOff, idOff, ids, keyBase) {
  const enc = new TextEncoder();
  const dec = new TextDecoder();
  const idsFor = (mid) => Array.from(ids.subarray(idOff[mid], idOff[mid + 1]));
  const get = (k) => {
    const target = enc.encode(String(k || ''));
    let lo = 0, hi = nKeys - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      const a = keyBase + keyOff[mid], b = keyBase + keyOff[mid + 1];
      const len = Math.min(b - a, target.length);
      let cmp = 0;
      for (let i = 0; i < len; i++) { const d = bin[a + i] - target[i]; if (d) { cmp = d; break; } }
      if (!cmp) cmp = (b - a) - target.length;
      if (cmp === 0) return idsFor(mid);
      if (cmp < 0) lo = mid + 1; else hi = mid - 1;
    }
    return [];
  };
  return {
    get,
    names: [],
    *[Symbol.iterator]() {
      for (let i = 0; i < nKeys; i++) yield [dec.decode(bin.subarray(keyBase + keyOff[i], keyBase + keyOff[i + 1])), idsFor(i)];
    },
  };
}
function indexFromBinary(b64) {
  const bin = b64Bytes(b64);
  if (bin.length < 12) return null;
  const magic = String.fromCharCode(bin[0], bin[1], bin[2], bin[3]);
  if (magic !== 'CLK1') return null;
  const dv = new DataView(bin.buffer, bin.byteOffset, bin.byteLength);
  const nKeys = dv.getUint32(4, true);
  const nameLen = dv.getUint32(8, true);
  let at = 12;
  const keyOff = new Uint32Array(bin.buffer.slice(bin.byteOffset + at, bin.byteOffset + at + (nKeys + 1) * 4)); at += (nKeys + 1) * 4;
  const idOff = new Uint32Array(bin.buffer.slice(bin.byteOffset + at, bin.byteOffset + at + (nKeys + 1) * 4)); at += (nKeys + 1) * 4;
  const ids = new Uint32Array(bin.buffer.slice(bin.byteOffset + at, bin.byteOffset + at + idOff[nKeys] * 4)); at += idOff[nKeys] * 4;
  const keyBase = at;
  at += keyOff[nKeys];
  const namesText = new TextDecoder().decode(bin.subarray(at, at + nameLen));
  const map = byteKeyIndex(bin, nKeys, keyOff, idOff, ids, keyBase);
  const names = [];
  for (const line of namesText.split('\n')) {
    if (!line) continue;
    const p = line.split('\t');
    if (p.length < 4) continue;
    const brand = p[1] || '';
    const brandEn = p[2] || '';
    const key = brand || brandEn;
    names.push([Number(p[0]), brand, brandEn, p[3] || '', key[0] || '', key[key.length - 1] || '', Number(p[4]) || 0]);
  }
  // The map is deliberately left without a `names` field: the name pass has two implementations, and the token index
  // one (built here from these names) is the accurate one. Handing it the names instead switched it to the weaker
  // substring scan, which cost cases like «جبة رومي» its own row.
  return { map, names };
}
let MODULE_INDEX = undefined;
async function adoptModuleIndex() {
  if (MODULE_INDEX === undefined) {
    const b64 = await loadIndexB64();
    MODULE_INDEX = b64 ? indexFromBinary(b64) : null;
  }
  if (!MODULE_INDEX) return null;
  SKEL_IDX = MODULE_INDEX.map;
  SKEL_NAMES = MODULE_INDEX.names;
  buildTokIndex(SKEL_NAMES);
  return SKEL_IDX;
}
// The family file: one name per group of rows that are the same product in different sizes, with the ids it holds.
// The page already fetches it (69 KB) the first time a search has a family; the voice page cannot fetch it per word,
// so the Worker keeps it and puts the cards on the search answer itself. Nothing new is stored and nothing is guessed:
// a row whose id is not in the file simply has no card.
// التصحيح الإملائي: نفس شرائح المتجر (`/data/promo/<hex>.json`، أول حرف من الكلمة). المتجر بيعرض
// «هل تقصد سفن؟» والمساعد كان بيروح يدوّر «سيفن» على طول فيلاقي كريم اسمه «ايجي سيفن» ويقوله. القراءة
// واحدة لكل حرف ومتخزّنة في الـisolate، فمش طلب لكل كلمة.
const PROMO_CACHE = new Map();
async function promoShard(env, ch) {
  if (PROMO_CACHE.has(ch)) return PROMO_CACHE.get(ch);
  const p = (async () => {
    try {
      const origin = String((env && env.SITE_ORIGIN) || 'https://cashloop.pages.dev').replace(/\/$/, '');
      const r = await fetch(origin + '/data/promo/' + ch + '.json', { cf: { cacheTtl: 3600, cacheEverything: true } });
      return r && r.ok ? await r.json() : null;
    } catch (_) { return null; }
  })();
  PROMO_CACHE.set(ch, p);
  return p;
}
// كلمة متسمّعة ← الكلمة الصح، ومنها البراند وعدد صفوفه. مفيش تخمين: الشريحة هي اللي بتقول.
async function promoFix(env, q) {
  const said = String(q || '').trim();
  if (!said) return null;
  const first = said.split(/\s+/)[0];
  if (!first) return null;
  const ch = first.codePointAt(0).toString(16);
  const sh = await promoShard(env, ch);
  if (!sh) return null;
  const v = (sh.v || {})[said];
  const x = (sh.x || {})[said];
  const to = v || (Array.isArray(x) ? x[0] : null);
  if (!to || to === said) return null;
  const rows = ((sh.b || {})[to] || []).length;
  return { from: said, to, count: rows || null };
}
// جدول النية (`/data/sem/<hex>.json`): «حاجة للصداع» مش اسم صنف، والشريحة بتقول القسم اللي بيرد عليها.
// نفس تجزئة المتجر بالحرف (pkFold): ق←ك، ض/ذ/ظ←ز، ة←ه، ى/ئ←ي، ؤ←و، ط←ت، ث←س، چ/گ←ج. القراءة واحدة
// لكل حرف ومتخزّنة في الـisolate. اللي بيرجع: العبارة اللي اتفهمت + القسم + الـids — مش صفوف جوه إجابة
// الصيدلية، عشان قاعدة كيرلس: المساعد مبيوصّفش دوا لحالة.
const SEM_CACHE = new Map();
const semFold = (w) => String(w || '')
  .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, '')
  .replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/[ىئ]/g, 'ي').replace(/ؤ/g, 'و')
  .replace(/[چگ]/g, 'ج').replace(/ق/g, 'ك').replace(/ط/g, 'ت').replace(/ث/g, 'س').replace(/[ذظض]/g, 'ز')
  // «للعيش» و«العيش» و«بالعيش» نفس الكلمة: السابقة بتتشال قبل البحث في الجدول.
  .replace(/^(?:وبال|وال|بال|كال|فال|لل|ال|و|ب|ل|ف)/, '')
  .replace(/\s+/g, '');
function semShard(env, ch) {
  if (SEM_CACHE.has(ch)) return SEM_CACHE.get(ch);
  const p = (async () => {
    try {
      const origin = String((env && env.SITE_ORIGIN) || 'https://cashloop.pages.dev').replace(/\/$/, '');
      const r = await fetch(origin + '/data/sem/' + ch + '.json', { cf: { cacheTtl: 3600, cacheEverything: true } });
      return r && r.ok ? await r.json() : null;
    } catch (_) { return null; }
  })();
  SEM_CACHE.set(ch, p);
  return p;
}
async function semFix(env, q) {
  const toks = String(q || '').trim().split(/\s+/).filter(Boolean);
  if (!toks.length) return null;
  const folded = toks.map(semFold);
  const seen = new Set();
  const maps = {};
  for (const f of folded) {
    const ch = f ? f.codePointAt(0).toString(16) : '';
    if (!ch || seen.has(ch)) continue;
    seen.add(ch);
    const sh = await semShard(env, ch);
    if (sh && sh.v) maps[ch] = sh;
  }
  for (let n = Math.min(3, folded.length); n >= 1; n--) {
    for (let i = 0; i + n <= folded.length; i++) {
      const key = folded.slice(i, i + n).join('');
      if (!key) continue;
      const sh = maps[key.codePointAt(0).toString(16)];
      const ids = sh && sh.v ? sh.v[key] : null;
      if (Array.isArray(ids) && ids.length) {
        return { phrase: toks.slice(i, i + n).join(' '), section: (sh.m && sh.m[key]) || null, ids: ids.map(String) };
      }
    }
  }
  return null;
}
// الشكل الدوائي والعبوة من ملفات البناء المنشورة (`/data/df/<id%24>.json`) — نفس الملف اللي صفحة المنتج
// بتقراه: [form, manufacturer, strength, active_ingredient, pack_count, subcategory, strength_alt].
// الموديل بيقرر «تقصد أنهي نوع» بالشكل والعبوة، وكانوا مش واصلين له أصلًا.
const DF_BUCKETS = 24;
const DF_CACHE = new Map();
async function dfRow(env, id) {
  const n = Number(id) % DF_BUCKETS;
  if (!DF_CACHE.has(n)) {
    DF_CACHE.set(n, (async () => {
      try {
        const origin = String((env && env.SITE_ORIGIN) || 'https://cashloop.pages.dev').replace(/\/$/, '');
        const r = await fetch(origin + '/data/df/' + n + '.json', { cf: { cacheTtl: 3600, cacheEverything: true } });
        return r && r.ok ? await r.json() : {};
      } catch (_) { return {}; }
    })());
  }
  const m = await DF_CACHE.get(n);
  return (m && m[String(id)]) || null;
}
// الحقول اللي الموديل محتاجها في السؤال: التصنيف والتصنيف الفرعي والمادة الفعالة من D1، والشكل والعبوة من
// الملف المنشور. صف واحد في السؤال ده، مرة واحدة لكل رد (٦ صفوف كحد أقصى)، والفشل بيسيب الحقول غايبة مش بيوقف البحث.
async function enrichItems(env, items) {
  if (!items || !items.length) return items;
  const ids = items.map((i) => Number(i.product_id)).filter(Boolean);
  if (!ids.length) return items;
  let meta = new Map();
  try {
    const ph = ids.map(() => '?').join(',');
    const r = await env.DB.prepare(`SELECT id, category, subcategory, active_ingredient FROM products WHERE id IN (${ph})`).bind(...ids).all();
    meta = new Map(((r && r.results) || []).map((x) => [String(x.id), x]));
  } catch (_) { meta = new Map(); }
  for (const it of items) {
    const m = meta.get(String(it.product_id));
    if (m) {
      it.category = m.category || null;
      it.subcategory = m.subcategory || null;
      it.active_ingredient = m.active_ingredient || null;
    }
    const df = await dfRow(env, it.product_id);
    if (df) {
      it.form = df[0] || null;
      it.strength = df[2] || null;
      it.pack = df[4] != null ? df[4] : null;
      if (!it.subcategory && df[5]) it.subcategory = df[5];
      if (!it.active_ingredient && df[3]) it.active_ingredient = df[3];
    }
  }
  return items;
}
let FAM_FILE = null;
let FAM_AT = 0;
let FAM_LOADING = null;
async function loadFamilies(env) {
  if (FAM_FILE && Date.now() - FAM_AT < 6 * 3600 * 1000) return FAM_FILE;
  if (FAM_LOADING) return await FAM_LOADING;
  FAM_LOADING = (async () => {
    try {
      const origin = String((env && env.SITE_ORIGIN) || 'https://cashloop.pages.dev').replace(/\/$/, '');
      const r = await fetch(origin + '/data/families.json', { cf: { cacheTtl: 3600, cacheEverything: true } });
      if (!r || !r.ok) return FAM_FILE;
      const m = await r.json();
      if (m && typeof m === 'object') { FAM_FILE = m; FAM_AT = Date.now(); }
      return FAM_FILE;
    } catch (_) { return FAM_FILE; } finally { FAM_LOADING = null; }
  })();
  return await FAM_LOADING;
}
// The cards for the rows this answer is showing, in the shape the page already draws: name, how many of the rows on
// screen are in it, the price range and the sizes. A family with one row on screen gets no card - a card for a lone
// row is noise, and the row itself already says everything the card would.
function familyCardsFor(file, items) {
  if (!file || !Array.isArray(items) || items.length < 2) return null;
  const famOf = new Map();
  for (const k in file) {
    const v = file[k];
    for (const id of (v && v.ids) || []) famOf.set(String(id), k);
  }
  if (!famOf.size) return null;
  const by = new Map();
  for (const p of items) {
    const id = String(p && (p.product_id != null ? p.product_id : p.id != null ? p.id : ''));
    const k = famOf.get(id);
    if (!k) continue;
    // The row says which family it belongs to, so the page can draw the family's strip from the rows it already
    // has instead of asking for them again.
    p.family = k;
    const a = by.get(k);
    if (a) a.push(p); else by.set(k, [p]);
  }
  const out = {};
  for (const [k, arr] of by) {
    if (arr.length < 2) continue;
    const cents = arr.map((p) => Math.round(Number(p.price_egp || 0) * 100)).filter((n) => n > 0);
    out[k] = {
      count: arr.length,
      sizes: arr.map((p) => String(p.name || p.name_ar || '')).slice(0, 4),
      from: cents.length ? Math.min(...cents) : 0,
      to: cents.length ? Math.max(...cents) : 0,
    };
  }
  return Object.keys(out).length ? out : null;
}
async function loadSkelIndex(env) {
  if (SKEL_IDX) return SKEL_IDX;
  if (String((env && env.SKEL_FROM_DB) || '') !== '1') {
    const adopted = await adoptModuleIndex();
    if (adopted) return adopted;
  }
  // فشل التحميل مايقفلش العزل للأبد: الوعد الفاشل كان بيفضل محفوظ فكل طلب بعد كده
  // بياخد null على طول. بنصفّره عند الفشل، ومهلة دقيقة قبل إعادة المحاولة.
  if (!SKEL_LOADING) {
    SKEL_LOADING = buildSkelIndex(env)
      .then((r) => { if (!r) { SKEL_LOADING = null; SKEL_FAIL_AT = Date.now(); } return r; })
      .catch(() => { SKEL_LOADING = null; SKEL_FAIL_AT = Date.now(); return null; });
  }
  if (!SKEL_IDX && SKEL_FAIL_AT && Date.now() - SKEL_FAIL_AT < 60000) return null;
  return await SKEL_LOADING;
}
// Damerau-Levenshtein with an early cut: one transposition counts as one edit, because a transcriber swaps letters
// as often as it drops them. Stops as soon as the row minimum passes the limit, so a name that is nothing like his
// costs almost nothing.
function damerau(a, b, maxD) {
  const s1 = String(a || ''), s2 = String(b || '');
  if (!s1.length || !s2.length) return Math.max(s1.length, s2.length);
  if (Math.abs(s1.length - s2.length) > maxD) return maxD + 1;
  let prev2 = null;
  let prev = Array.from({ length: s2.length + 1 }, (_, i) => i);
  for (let i = 1; i <= s1.length; i++) {
    const cur = [i];
    let rowMin = i;
    for (let j = 1; j <= s2.length; j++) {
      const cost = s1[i - 1] === s2[j - 1] ? 0 : 1;
      let v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      if (prev2 && i > 1 && j > 1 && s1[i - 1] === s2[j - 2] && s1[i - 2] === s2[j - 1]) v = Math.min(v, prev2[j - 2] + 1);
      cur[j] = v;
      if (v < rowMin) rowMin = v;
    }
    if (rowMin > maxD) return maxD + 1;
    prev2 = prev; prev = cur;
  }
  return prev[s2.length];
}
// The fuzzy scan: the brand word he said against the brand word of every product, one or two edits apart, bucketed by
// the first or the last letter of the brand so a damaged first letter still lands in a bucket that is searched.
function fuzzyBrandHits(q, limit) {
  const names = SKEL_NAMES || [];
  if (!names.length) return [];
  const words = String(q || '').toLowerCase().split(/[^\u0621-\u064A0-9a-z]+/u).map(skelOf).filter(Boolean);
  const said = words.find((w) => stripGeneric(w).length >= 3) || words[0] || '';
  if (!said) return [];
  const maxD = said.length <= 6 ? 1 : 2;
  const first = said[0], last = said[said.length - 1];
  const out = [];
  for (let i = 0; i < names.length; i++) {
    const n = names[i];
    const ar = n[1], en = n[2];
    const inBucket = (ar && (ar[0] === first || ar[ar.length - 1] === last))
      || (en && (en[0] === first || en[en.length - 1] === last));
    if (!inBucket) continue;
    let d = maxD + 1;
    if (ar) d = Math.min(d, damerau(said, ar, maxD));
    if (en) d = Math.min(d, damerau(said, en, maxD));
    if (d <= maxD) out.push([d, n[0], n[3] ? skelDistance(skelOf(q), n[3].slice(0, 40)) : 99]);
  }
  out.sort((a, b) => (a[0] - b[0]) || (a[2] - b[2]));
  return out.slice(0, Math.max(limit * 6, 24)).map(([d, id]) => [d, id]);
}
// The whole name, word by word. The brand alone misses a name whose words are all there in another order, and misses
// a Latin name whose first word is not the one he said. Every word he said is compared to the closest word in the
// name: coverage first (how many of his words the shelf has), then how far they are, then the dose he said.
function fuzzyNameHits(q, limit, shop = 0, namesIn = null) {
  const names = namesIn || SKEL_NAMES || [];
  if (!names.length) return [];
  const toks = String(q || '').toLowerCase().split(/[^\u0621-\u064A0-9a-z]+/u).map(skelOf)
    .filter((t) => t.length >= 2 && stripGeneric(t).length >= 2);
  if (!toks.length) return [];
  const asked = digitsOf(doseExpanded(q));
  // One pass with the longest word he said: it is the most selective, and it keeps the scan to a single substring
  // test per name instead of one per word. The rest of the words are counted only on the names that survive it.
  // The token index, when it is there: a lookup per word instead of a walk over every name.
  if (SKEL_TOK && !namesIn) {
    const allToks = String(q || '').toLowerCase().split(/[^\u0621-\u064A0-9a-z]+/u).map(skelOf).filter((t) => t.length >= 2);
    // Two passes: the words that carry meaning, then - only when those find nothing - every word he said. A name heard
    // one letter wrong can lose the only word that survived the first pass: «انسو 315مل» kept «نس» alone, and the six
    // rows that word found were dropped by the size filter, so the shelf answered nothing at all.
    const passes = [toks];
    const relaxed = allToks.filter((t) => !toks.includes(t));
    if (relaxed.length) passes.push(relaxed);
    const saidBrand = skelOf(String(q).trim().split(/\s+/u)[0] || '');
    const sizes = sizeAsks(q);
    for (const pass of passes) {
      // The second pass is looser on words, so it is held tight on the brand: the first word he said has to be one
      // letter from the row's brand. Without that, «زغزغزغ 30 قرص» found a shelf of 30-count boxes and stopped
      // answering «مش لاقي» at all.
      const maxBd = pass === toks ? 99 : 1;
      const counts = new Map();
      for (const t of pass) {
        const direct = SKEL_TOK.get(t);
        if (direct) { for (const id of direct.slice(0, 3000)) counts.set(id, (counts.get(id) || 0) + 1); continue; }
        const maxT = t.length <= 6 ? 1 : 2;
        const bucket = [...(SKEL_TOK_BY_FIRST.get(t[0]) || []), ...(SKEL_TOK_BY_LAST.get(t[t.length - 1]) || [])];
        for (const k of bucket) {
          if (Math.abs(k.length - t.length) > maxT) continue;
          if (damerau(t, k, maxT) > maxT) continue;
          for (const id of (SKEL_TOK.get(k) || []).slice(0, 600)) counts.set(id, (counts.get(id) || 0) + 0.8);
        }
      }
      if (globalThis.__SKEL_DEBUG) console.error('[name-in]', q, 'pass=' + JSON.stringify(pass), 'counts=' + counts.size);
      const out2 = [];
      for (const [id, cov] of counts) {
        const n = SKEL_BY_ID.get(id);
        if (!n) continue;
        if (shop && Number(n[6]) !== shop) continue;
        const full = n[3] || '';
        if (!sizeOk(sizes, full)) continue;
        const bd = n[1] ? damerau(saidBrand, n[1], 3) : (n[2] ? damerau(saidBrand, n[2], 3) : 3);
        if (bd > maxBd) continue;
        // The length of the name is the tie-breaker after the distance: of two brands one letter away, the one whose
        // whole name is closest in size to what he said is the better guess.
        out2.push([bd, -cov, Math.abs(full.length - skelOf(q).length), id]);
      }
      out2.sort((a, b) => (a[0] - b[0]) || (a[1] - b[1]) || (a[2] - b[2]));
      if (globalThis.__SKEL_DEBUG) console.error('[name]', q, 'out2=' + out2.length, 'sizes=' + JSON.stringify(sizes));
      if (!out2.length) continue;
      // Everything at the best distance and the best coverage is one answer, not a ranking: he is asked «تقصد كذا ولا
      // كذا؟» and the page shows them together. Picking one of them would be a guess dressed as a match. And one edit
      // further is kept too: «انان سى 30 كبسولة» matched one wrong row at the best distance and came back alone, so the
      // row he meant - one letter away - was never offered at all. A near tie is a question, not a silence.
      const [bestBd, bestCov] = [out2[0][0], out2[0][1]];
      const tied = out2.filter(([bd, cov]) => bd === bestBd && cov === bestCov).map(([, , , id]) => id);
      const wider = out2.filter(([bd]) => bd <= bestBd + 1).map(([, , , id]) => id);
      return (tied.length >= 2 ? tied : wider.length ? wider : tied.length ? tied : out2.map(([, , , id]) => id))
        .slice(0, Math.max(limit, 3));
    }
    return [];
  }
  const byLen = toks.slice().sort((a, b) => b.length - a.length);
  const scored = [];
  for (let i = 0; i < names.length; i++) {
    const n = names[i];
    const full = n[3] || '';
    // The longest word is the most selective probe; a name that does not carry it may still carry the next one, so a
    // name is a candidate when it has any of his words that is long enough to mean something.
    if (!full || !byLen.some((t) => t.length >= 3 && full.includes(t))) continue;
    let cov = 0;
    for (const t of toks) if (full.includes(t)) cov++;
    if (!cov) continue;                       // nothing of what he said is in this name: not a candidate
    let dist = 0;
    if (cov < toks.length) {
      const words = full.split(' ');
      for (const t of toks) {
        if (full.includes(t)) continue;
        let best = 9;
        for (const w of words) { const d = damerau(t, w, t.length <= 6 ? 1 : 2); if (d < best) best = d; if (!best) break; }
        if (best <= 2) dist += best;
        else { cov -= 0.5; break; }            // a word the shelf does not have costs the row, not the whole ask
      }
    }
    // The dose he said has to be in the name, and a row that carries it is ahead of one that does not.
    const nums = digitsOf(`${full}`);
    const doseMiss = asked.filter((x) => !nums.includes(x)).length;
    if (asked.length && doseMiss) continue;
    // How far his first word is from the first word of the name: two names can share every other word, and the brand
    // is what tells «بيتزا فاهيتا» from «بيتزا مارجريتا».
    const bd = n[1] ? damerau(skelOf(String(q).trim().split(/\s+/u)[0] || ''), n[1], 3) : 3;
    // The brand decides first: two rows can share every other word, and «بيتزا فاهيتا» is not «بيتزا مارجريتا».
    // Coverage breaks the tie, then the distance of the words that did not match.
    scored.push([bd, cov, dist, n[0]]);
  }
  scored.sort((a, b) => (a[0] - b[0]) || (b[1] - a[1]) || (a[2] - b[2]));
  return scored.slice(0, Math.max(limit * 4, 20)).map(([, , , id]) => id);
}
// The size he said, as a number and a unit: «315 مل», «500 مجم», «20 قرص».
const SIZE_UNITS = /(مل|ملي|لتر|مجم|ملجم|جرام|جم|كجم|كيلو|قرص|اقراص|أقراص|كبسولة|كبسولات|كيس|اكياس|أكياس|فيال|امبول|شريط)/u;
function sizeAsks(q) {
  const out = [];
  const re = new RegExp('(\\d+(?:[.,]\\d+)?)\\s*' + SIZE_UNITS.source, 'gu');
  let m;
  while ((m = re.exec(String(q || '')))) out.push([m[1].replace(/[.,]/g, ''), m[2]]);
  return out;
}
function sizeOk(sizes, full) {
  if (!sizes.length) return true;
  const nums = digitsOf(full);
  return sizes.every(([n, u]) => nums.includes(n) && String(full).includes(skelOf(u)));
}
// Shop scoping, behind a flag that is OFF until the owner says otherwise: when it is on, only the shop he is standing
// in is a candidate. Off, nothing changes.
const merchantScopeOn = (env) => String((env && env.MERCHANT_SCOPE) || '') === '1';
async function skeletonSuggest(env, q, limit = 6, sector = '', merchantId = 0) {
  const shop = merchantScopeOn(env) ? Number(merchantId) || 0 : 0;
  const keys = skeletonKeys(q).filter((k) => stripGeneric(k).length >= 3);
  const joined = skelOf(String(q || '').replace(/\s+/g, ''));
  // A Latin ask is a name too: the catalogue carries an English name for 95% of its rows.
  if (!joined || (!/[\u0621-\u064A]/.test(joined) && !/[a-z]/.test(joined))) return [];
  const map = String((env && env.SHARD_INDEX) || '') === '1' ? await loadShardIndex(env, q) : await loadSkelIndex(env);
  if (!map) return [];
  // The brand word he said: the first word with something in it that is not a form or a unit.
  const wq = String(q || '').toLowerCase().split(/[^\u0621-\u064A0-9a-z]+/u).map(skelOf).filter(Boolean);
  const brand = wq.find((w) => stripGeneric(w).length >= 3) || wq[0] || '';
  const COLS = `p.*, m.name AS merchant_name, m.sector AS merchant_sector, m.cashback_bp, m.show_cashback`;
  // The rarest key he said is the most specific: «برجدرف» hits one row, «كبسول» hits half the pharmacy.
  let ids = [];
  let conf = 1;
  let level = 'exact';
  const best = (list) => list.map((k) => [k, map.get(k) || []]).filter(([, a]) => a.length)
    .sort((a, b) => (a[1].length - b[1].length) || (b[0].length - a[0].length))[0];
  const exact = best(keys);
  // Nothing exact: the whole name is compared word by word before the key levels, because a name heard wrong rarely
  // keeps a whole key but usually keeps most of its words.
  const byName = exact ? [] : fuzzyNameHits(q, limit, shop, map.names || null);
  const close = (exact || byName.length) ? [] : fuzzyBrandHits(q, limit).filter(([d]) => d <= 1);
  if (exact) ids = exact[1];
  else if (byName.length) { ids = byName; conf = 0.7; level = 'name'; }
  else if (close.length) { ids = close.map(([, id]) => id); conf = 0.7; level = 'fuzzy'; }
  else {
    // A mistake in the first letters still leaves the tail of the word: «نتزابكس» is «نيزابكس». The tail of the
    // brand word, not of every word: the tail of «قرص» is on half the pharmacy.
    const sfx = best([suffixKey(brand), prefixKey(brand)].filter(Boolean));
    if (sfx) { ids = sfx[1]; conf = 0.65; level = 'suffix'; }
    else if (joined.length >= 5 && joined.length <= 24) {
      // One edit of a 200-character sentence is nobody's shelf: the near pass is for short spoken names.
      const pre = joined.slice(0, 2);
      for (const [k, a] of map) if (k.startsWith(pre) && withinOneEdit(joined, k)) ids.push(...a);
      conf = 0.8; level = 'near';
    }
    if (!ids.length) {
      // The third level, for short words only: letters that sound alike are the same letter. It is a question, and
      // the pharmacy never gets it - a sound-alike drug is not a drug.
      const ph = best(brand.length >= 2 && brand.length < 5 ? ['~' + mergePhon(brand)] : []);
      if (ph) { ids = ph[1]; conf = 0.5; level = 'phonetic'; }
    }
    if (!ids.length) {
      // Nothing the keys carry. The brand word is compared to every product's brand word, one or two edits apart:
      // no key has to survive the damage.
      const fuzzy = fuzzyBrandHits(q, limit);
      if (fuzzy.length) { ids = fuzzy.map(([, id]) => id); conf = fuzzy[0][0] <= 1 ? 0.6 : 0.5; level = 'fuzzy'; }
    }
  }
  globalThis.__SKEL_DEBUG = String((env && env.SKEL_DEBUG) || '') === '1';
  const dbg = (m) => { if (globalThis.__SKEL_DEBUG) console.error('[skel]', q, m); };
  dbg(`level=${level} conf=${conf} ids=${ids.length} byName=${byName.length} close=${close.length} exact=${exact ? exact[1].length : 0}`);
  const weak = level === 'suffix' || level === 'phonetic';
  // A weak key is common - «#نل» is 306 rows - so the whole key is ranked by how close each name is to what he said,
  // and only then cut. Taking the first few before ranking was taking them in catalogue order.
  ids = [...new Set(ids.map(Number))].slice(0, weak ? 220 : limit * 4);
  if (!ids.length) return [];
  const ph = ids.map(() => '?').join(',');
  let rows = [];
  try {
    const got = await env.DB.prepare(
      `SELECT ${COLS} FROM products p JOIN merchants m ON m.id = p.merchant_id
        WHERE p.id IN (${ph}) AND p.in_stock = 1 AND COALESCE(p.hidden,0) = 0${shop ? ' AND p.merchant_id = ?' : ''} LIMIT ?`
    ).bind(...ids, ...(shop ? [shop] : []), weak ? 220 : limit * 4).all();
    rows = (got && got.results) || [];
  } catch (e) { return []; }
  // A dose or a size he said is not negotiable: «تويسونايد 0.05% كريم 20جم» must not be answered with a cream of a
  // different strength, and «جاافيرونا 300مجم 30 كبسولة» must not be answered with another brand's pack. Every
  // number he said has to be in the row's name, or the row is not offered at all.
  const asked = digitsOf(doseExpanded(q));
  const near = (r) => skelDistance(joined, skelOf(`${r.name_ar || ''} ${r.unit || ''}`));
  // The brand word of the row, so a weak key cannot hand back a shoe for a drug name it has never seen.
  const brandOf = (r) => skelOf(String(r.name_ar || '').trim().split(/\s+/u)[0] || '');
  const out = rows
    .filter((r) => !asked.length || asked.every((n) => digitsOf(`${r.name_ar || ''} ${r.unit || ''}`).includes(n)))
    // One letter apart at most: the weak levels are for a name heard slightly wrong, not for the nearest thing.
    .filter((r) => !weak || skelDistance(brand, brandOf(r)) <= 1)
    .filter((r) => level !== 'phonetic' || !isPharmacyRow(r) || asked.length);
  // The sector is a preference, not a filter, and it never gets the last word. A row from the sector he is standing
  // in leads while it is nearly as close to what he said as the best name in the whole catalogue; once the sector's
  // best is more than SECTOR_TOL edits behind, the sector is set aside and the catalogue answers on its own.
  const dist = new Map();
  for (const r of rows) dist.set(r, near(r));
  const inSector = (r) => !!sector && r.merchant_sector === sector;
  let bestAll = Infinity, bestSec = Infinity;
  for (const r of out) { const d = dist.get(r); if (d < bestAll) bestAll = d; if (inSector(r) && d < bestSec) bestSec = d; }
  const SECTOR_TOL = 2;
  const useSector = !!sector && bestSec <= bestAll + SECTOR_TOL;
  out.sort((a, b) => ((useSector ? (inSector(b) ? 1 : 0) - (inSector(a) ? 1 : 0) : 0))
    || (dist.get(a) - dist.get(b))
    || (Number(a.price_cents) - Number(b.price_cents)));
  dbg(`rows=${rows.length} out=${out.length} first=${rows.slice(0,8).map(r=>r.name_ar).join(' | ')}`);
  if (out.length) return out.map((r) => ({ ...r, _conf: conf, _level: level })).slice(0, limit);
  // The key that was chosen brought nothing the shelf still sells: the name is tried before the miss stands.
  if (level !== 'name') {
    const alt = fuzzyNameHits(q, limit, shop).filter((id) => !ids.includes(id));
    if (alt.length) {
      const ph2 = alt.map(() => '?').join(',');
      try {
        const got2 = await env.DB.prepare(
          `SELECT ${COLS} FROM products p JOIN merchants m ON m.id = p.merchant_id
            WHERE p.id IN (${ph2}) AND p.in_stock = 1 AND COALESCE(p.hidden,0) = 0 LIMIT ?`
        ).bind(...alt, limit).all();
        const rows2 = ((got2 && got2.results) || [])
          .filter((r) => !asked.length || asked.every((n) => digitsOf(`${r.name_ar || ''} ${r.unit || ''}`).includes(n)))
          .sort((a, b) => (Number(a.price_cents) - Number(b.price_cents)));
        if (rows2.length) return rows2.map((r) => ({ ...r, _conf: 0.7, _level: 'name' })).slice(0, limit);
      } catch (e) { /* the miss stands */ }
    }
  }
  return out.map((r) => ({ ...r, _conf: conf, _level: level })).slice(0, limit);
}
// The folding the trigram index was built with (migration 0022), so a lookup in it uses the same letters.
function looseFold(x) {
  return String(x || '').normalize('NFKC').toLowerCase()
    .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
    .replace(/[يو]/g, '').replace(/[شص]/g, 'س').replace(/[ضت]/g, 'ط').replace(/\u0640/g, '')
    .replace(/[^\u0621-\u064A0-9\s]/g, '');
}
function phoneticSkeleton(x) {
  return String(x || '').normalize('NFKC')
    .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
    .replace(/[اوي]/g, '').replace(/(.)\1+/g, '$1')
    .replace(/[^\u0621-\u064A0-9]/g, '');
}

function cashbackInfo(row, gross, qty = 1, quotedLine = false) {
  const kind = row.cashback_kind || row.cat_cashback_kind || 'percent';
  const value = Number(row.cashback_kind ? row.cashback_value : row.cat_cashback_kind ? row.cat_cashback_value : row.cashback_bp) || 0;
  const cents = lineCashbackCents({ ...row, qty, line_total_cents: gross }, row.cashback_bp);
  const effectiveKind = value > 0 ? kind : 'percent';
  const effectiveValue = value > 0 ? value : Number(row.cashback_bp) || 0;
  return { cents, kind: effectiveKind, value: effectiveValue,
    unit: effectiveKind === 'amount' ? 'piasters' : 'basis_points',
    mode: quotedLine ? 'line' : 'cash_item', show_chip: Number(row.merchant_id) !== 3 && row.show_cashback !== 0 };
}

const cashMoney = (n) => (Number(n || 0) / 100).toFixed(2);
async function answerCashback(env, who, body, reply) {
  if (reply?.intent !== 'cashback') return reply;
  const item = body.cashback_product;
  if (Number.isSafeInteger(item?.product_id) && item.product_id > 0) {
    const q = await quoteCart(env, who || {}, [{product_id: item.product_id, variant_id: item.variant_id || null, qty: 1}], false);
    const l = q.stores[0]?.lines[0];
    if (l?.cashback) {
      const c = l.cashback;
      const rate = c.kind === 'amount' ? `${cashMoney(c.value)} جنيه للوحدة` : `${c.value / 100}٪`;
      return { ...reply, cashback: c.cents, answer: `${l.name}: الكاش باك ${rate}، يعني ${cashMoney(c.cents)} جنيه على سعر ${cashMoney(l.price)} جنيه لو الدفع كاش.` };
    }
    return { ...reply, answer: 'مش قادر أحسب الكاش باك للمنتج ده دلوقتي. اتأكد إنه متاح وسعره ظاهر.' };
  }
  if (Array.isArray(body.cart?.items) && body.cart.items.length && body.cart.items.length <= 40 && body.cart.items.every(l => Number(l?.product_id) > 0)) {
    const q = await quoteCart(env, who || {}, body.cart.items, !!body.use_wallet);
    if (q.missing.length || q.has_price_on_request) return { ...reply, answer: 'راجع الأصناف اللي مش متاحة أو سعرها عند الطلب عشان نعرف كاش باك السلة.' };
    return { ...reply, cashback: q.new_cashback, answer: `الكاش باك على أصناف السلة كلها ${cashMoney(q.new_cashback)} جنيه، نفس المبلغ اللي في الفاتورة.` };
  }
  return reply;
}

// Spoken Arabic puts a space where the shelf has none, and Arabic-Indic digits where the shelf has Latin ones:
// «كلير اير ١٠ م جرام» is «كلير اير 10 مجم». Both forms are settled before any lookup and before the name it is
// compared with, so a strength never decides whether a product that is on the shelf can be found.
const ASK_DIGITS = /[\u0660-\u0669\u06F0-\u06F9]/gu;
const ASK_UNIT = /^(?:\d+(?:[.,]\d+)?|مجم|ملجم|ملغم|ملغ|مج|mg|مل|ملي|ml|جم|جرام|غرام|مجرام|g|كجم|كج|كيلو|كيلوجرام|kg|لتر|l|علبه|علبة|علب|شريط|شرايط|اشرطه|أشرطة|قرص|اقراص|أقراص|كبسوله|كبسولة|كبسولات|امبول|أمبول|فيال|قطعه|قطعة|زجاجه|زجاجة|اكياس|أكياس|كيس|%|٪)$/u;
// A unit written with a space inside it, joined the way the shelf writes it.
const ASK_SPACED = [
  // «ملي جرام» said out loud is «مجم» on the shelf. The word «ملي» alone was not in this list, so «كلير اير ١٠ ملي
  // جرام» never reached the strength the row carries. Same for «ميللي» and for the Latin «mg».
  [/م[يى]?ل{1,2}[يى]{1,2}\s+(?:جرام|غرام|جم)/gu, 'ملجم'],
  [/مل\s+جم/gu, 'ملجم'], [/مل\s+جرام/gu, 'ملجم'], [/مل\s+غرام/gu, 'ملجم'],
  [/م\s+جم/gu, 'مجم'], [/م\s+جرام/gu, 'مجم'], [/م\s+غرام/gu, 'مجم'],
  [/(\d)\s+mg(?!\p{L})/gu, '$1 مجم'], [/(\d)\s+ml(?!\p{L})/gu, '$1 مل'],
  [/ك\s+جم/gu, 'كجم'], [/ك\s+جرام/gu, 'كجم'],
  [/ملي\s+لتر/gu, 'مل'],
];
// «١٠مجم» with no space is the same strength as «10 مجم»: a digit glued to a unit is split apart first.
const ASK_GLUED = /(\d)(مجم|ملجم|ملغم|مليجرام|مليغرام|ملىجرام|مج|جم|جرام|غرام|مل|كجم|كج|كيلو|لتر|mg|ml|kg|قرص|كبسوله|كبسولة|شريط|علبه|علبة)(?=\s|$)/gu;
// «مج» alone is how he says مجم, and the shelf spells it out. The abbreviation is the same unit, not a name word.
const ASK_ABBREV = { 'مج': 'مجم', 'ملجم': 'مجم', 'ملغم': 'مجم', 'ملغ': 'مجم', 'غرام': 'جرام',
  // One canonical unit, whichever way he says it: the shelf writes «مجم», and «mg» is the same strength.
  'مليجرام': 'مجم', 'مليغرام': 'مجم', 'ملىجرام': 'مجم', 'ميلليجرام': 'مجم',
  'mg': 'مجم', 'ملي': 'مل', 'مليلتر': 'مل', 'مليليتر': 'مل', 'ml': 'مل' };
// A strength he says as a word, not a digit: the transcriber hands back «عشرة» as often as «١٠». The key is folded
// first (ة/ه, أ/ا, ى/ي), so «عشره» and «عشرة» are the same word.
const ASK_NUMBERS = {
  'واحد': '1', 'اتنين': '2', 'اثنين': '2', 'تلاته': '3', 'ثلاثه': '3', 'اربعه': '4', 'خمسه': '5',
  'سته': '6', 'سبعه': '7', 'تمانيه': '8', 'تمنيه': '8', 'تسعه': '9', 'عشره': '10', 'حداشر': '11',
  'اتناشر': '12', 'عشرين': '20', 'تلاتين': '30', 'اربعين': '40', 'خمسين': '50', 'ستين': '60',
  'سبعين': '70', 'تمانين': '80', 'تسعين': '90', 'مئه': '100',
};
const askFold = (w) => String(w || '').replace(/[أإآ]/gu, 'ا').replace(/ى/gu, 'ي').replace(/ة/gu, 'ه').replace(/[\u064B-\u0652\u0670\u0640]/gu, '');
function normalizeAsk(value) {
  let v = String(value == null ? '' : value).replace(ASK_DIGITS, (d) => String(d.charCodeAt(0) % 16));
  for (const [re, joined] of ASK_SPACED) v = v.replace(re, joined);
  v = v.replace(ASK_GLUED, '$1 $2');
  return v.split(' ').map((w) => ASK_ABBREV[w] || ASK_NUMBERS[askFold(w)] || w).join(' ').replace(/\s+/gu, ' ').trim();
}

// Live pharmacy results are never substitutions. Check whole words, not name substrings,
// and do not turn the shared matcher's nearest-word guesses into an offer.
// A bare number in the ask: how many boxes or the dose? A unit word after it settles it, so only a number with
// nothing after it counts. The owner's rule (13 Dec): ask «4 علب ولا 4 مجم؟» instead of guessing.
const BARE_UNIT = /^(?:مجم|ملجم|ملغم|ملغ|مج|mg|مل|ملي|ml|جم|جرام|g|كجم|كج|كيلو|كيلوجرام|علبه|علبة|علب|كيس|اكياس|أكياس|شريط|شرايط|قرص|اقراص|أقراص|كبسوله|كبسولة|امبول|أمبول|فيال|قطعه|قطعة|%|٪)$/u;
function bareNumberIn(q) {
  const ws = String(q || '').split(/\s+/).filter(Boolean);
  if (!ws.some((w) => /\p{L}/u.test(w))) return null;
  for (let i = 0; i < ws.length; i++) {
    const m = ws[i].match(/^(\d{1,4})$/);
    if (!m) continue;
    const next = ws[i + 1] || '';
    if (BARE_UNIT.test(next) || BARE_UNIT.test(ws[i].slice(m[1].length))) continue;
    const v = Number(m[1]);
    if (v >= 1 && v <= 999) return v;
  }
  return null;
}

// Mass only, not volume, tablet count, or dose. Only positively identified grocery rows
// can be split; the unit label wins when the catalogue sells by a smaller weight.
function grocerySaleGrams(r) {
  if (r.merchant_sector !== 'hyper' || r.rx || /أدوية|ادويه|دواء/u.test(r.category || '')) return null;
  const read = raw => {
    const value=norm(raw).replace(/[٠-٩۰-۹]/gu,d=>String(d.charCodeAt(0)%16));
    if (/^(?:كيلو|كيلوجرام|كيلوغرام|كجم|كج|kg|kilo)$/u.test(value)) return 1000;
    // A liquid is sold by volume, and «نص لتر» is half the bottle the same way «نص كيلو» is half the bag.
    if (/^(?:لتر|l|liter|litre)$/u.test(value)) return 1000;
    if (/(?:^| )ربع (?:كيلو|كجم)(?: |$)/u.test(value)) return 250;
    if (/(?:^| )(?:نص|نصف) (?:كيلو|كجم)(?: |$)/u.test(value)) return 500;
    const m=value.match(/(?:^|[^\p{L}\p{N}])(\d+(?:[.,٫]\d+)?)\s*(كيلوجرام|كيلوغرام|كيلو|كجم|كج|جرامات|جرام|جم|kg|g|ك|لتر|ملي|مل|l|ml)(?![\p{L}\p{N}])/u);
    if (!m) return null;
    const n=Number(m[1].replace(/[,٫]/u,'.')) * (/^(?:جرامات|جرام|جم|g|ملي|مل|ml)$/u.test(m[2]) ? 1 : 1000);
    return Number.isSafeInteger(n) && n>0 ? n : null;
  };
  return read(r.unit) ?? read(r.name_ar) ?? read(r.name_en);
}

// The fraction of the pack a spoken weight buys. Mass only, a quantity the cart can hold, and nothing that
// would round the customer's weight to a different one. site/live.js offerQuantity keeps the same rule.
function packQtyOf(r) {
  const grams = Number(r.want_grams), sale = grocerySaleGrams(r);
  if (!Number.isFinite(grams) || grams <= 0 || !Number.isSafeInteger(sale) || sale <= 0) return null;
  const scaled = (1000 * grams) / sale;
  return Number.isInteger(scaled) && scaled >= 50 && scaled <= 20000 ? scaled / 1000 : null;
}

// Both sides of every name compare go through the same normalisation: the ask and the shelf row.
const liveWords = value => words(normalizeAsk(value)).map(w => w.replace(/^ال(?=.{3})/u, ''));
const liveGeneric = /^(?:بخاخ|بخاخه|اقراص|قرص|شراب|كريم|جل|حبوب|دواء|دوا|علاج|سبراي|محلول|انف|انفي|كبسول|كبسوله|كبسولات|مرهم|قطره|نقط|حقن|حقنه|امبول|فيال|لبوس|فوار|جرعه|مجم|ملجم|مكجم|مل|غم|جم|spray|nasal|tablet|tablets|syrup|cream|gel|capsule|drops|injection)$/u;
// Every number in a name, with the Arabic-Indic digits written the same way and «0.9» kept as one number.
// A strength said as a fraction of a gram is still a strength: «نص جم» is 500 مجم, «ربع جم» is 250, and a decimal
// «0.5 جم» is the same 500. Read as raw digits they never match the shelf's «500 مجم», so the row he meant was
// dropped and a weaker one came back.
const doseExpanded = (q) => String(q || '')
  .replace(/(?:^|\s)(?:نص|نصف)\s*(?:جم|جرام|غرام)(?![\u0621-\u064A])/gu, ' 500 مجم ')
  .replace(/(?:^|\s)ربع\s*(?:جم|جرام|غرام)(?![\u0621-\u064A])/gu, ' 250 مجم ')
  .replace(/(\d+)[.,](\d+)\s*(?:جم|جرام|غرام)(?![\u0621-\u064A])/gu, (m, a, b) => ` ${Math.round(Number(`${a}.${b}`) * 1000)} مجم `);
const digitsOf = (x) => (String(x || '').replace(/[٠-٩]/gu, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
  .match(/\d+(?:[.,]\d+)?/gu) || []).map((n) => n.replace(/[.,]/gu, ''));
// The same folding the index uses, so «مجم» and «مج» and a stray hamza do not make the name he said a different one.
const literalSame = (q, r) => {
  const said = skelOf(String(q || ''));
  if (!said) return false;
  for (const raw of [r && r.name_ar, r && r.name_en]) {
    const own = skelOf(String(raw || ''));
    if (own && own === said) return true;
  }
  return false;
};
const isPharmacyRow = (r) => !!(r && (r.sector === 'pharmacy' || r.merchant_sector === 'pharmacy' || r.category === 'أدوية'));
// A medicine is answered by the name he said, whole. The rule is the owner's: a drug row comes back only when every
// word of the ask is in its name. Two holes made it weaker than that, both measured on 280 drug names with one
// letter dropped: «اي وان صابونة 100 جم» came back with «اي ال بي مالتيفيت 30 قرص» (the conjunction split «وان» into
// «اي», and a two-letter piece matched a brand), and «صوديوم كلوريد 0.9% وجلوكوز 5% …» came back with «جلوكوز 40%»
// (one item of the ask was enough). So: the whole ask first, then an item - and an item needs a word long enough to
// be a brand, not «اي».
function livePharmacyMatch(r, query) {
  if (r.merchant_sector !== 'pharmacy' && r.category !== 'أدوية' && !r.rx) return true;
  const terms = liveWords(`${r.name_ar || ''} ${r.name_en || ''} ${r.unit || ''}`);
  // What the customer reads decides the strength: the Arabic name and the pack on the card, not the English field.
  const rowDigits = digitsOf(`${r.name_ar || ''} ${r.unit || ''}`);
  // A Latin ask carries the pack size the way the manufacturer prints it: «ALLERGICASONE … 140 ACTUATIONS» is the same
  // nasal spray the shelf calls «بخاخ للانف 23مج», and the 140 lives only in the English name. A number found in the
  // English name and not in the Arabic one is still a number he said, but the row is offered as a question, not an
  // answer, because the Arabic name the customer reads does not carry it.
  const latinAsk = /[A-Za-z]/.test(String(query || '')) && !/[\u0621-\u064A]/.test(String(query || ''));
  const rowDigitsLatin = latinAsk ? digitsOf(`${r.name_ar || ''} ${r.name_en || ''} ${r.unit || ''}`) : rowDigits;
  // A row the catalogue is known to carry under a different spelling is not a guess - his own typo list said so, and
  // the flix shelf is a known record - but the rest of what he said still has to be in the name. «دكتروز 5 و صوديوم
  // كلورايد 0.9% اولميد» was answered with «النصر 0.45%» because the correction waved the whole row through: the
  // maker and the strength are what tell one bag from another.
  const normWord = (w) => (w === 'بخاخه' ? 'بخاخ' : w);
  const replaced = liveWords((r._fix && r._fix.from) || '');
  const said = liveWords(query).map(normWord).filter(w => !replaced.includes(w));
  const all = said.filter(w => !liveGeneric.test(w) && /\p{L}/u.test(w));
  // A number he said is part of the name: «بنادول اكسترا 24 قرص» is not answered with the 48. The bare number at the
  // end is not one - «باريتافا 4» is four boxes, and the quantity question covers it.
  const bare = bareNumberIn(query);
  const shortAsk = String(query).trim().split(/\s+/).length <= 3;
  const dosePart = (bare && shortAsk) ? String(query).replace(new RegExp(`\\b${bare}\\s*$`, 'u'), '').trim() : String(query);
  if (isPharmacyRow(r)) {
    const said2 = digitsOf(doseExpanded(dosePart));
    if (!said2.every(n => rowDigitsLatin.includes(n))) return false;
    if (latinAsk && !said2.every(n => rowDigits.includes(n))) r._askEn = true;
  }
  // The flix shelf is four known records, and a correction off his own typo list replaces the one word he spells
  // differently. Neither is a guess, so neither is held to the spelling - but the strength still has to agree.
  if (r._flix) return digitsOf(query).every(n => rowDigits.includes(n));
  if (r._fix) return all.every(w => terms.includes(w)) && digitsOf(query).every(n => rowDigits.includes(n));
  if (all.length >= 2 && all.every(w => terms.includes(w))) return true;
  return asksOf(query).some(part => {
    const requested = liveWords(part).map(normWord).filter(w => !replaced.includes(w));
    if (!requested.length || !requested.every(w => terms.includes(w))) return false;
    if (!requested.some(w => !liveGeneric.test(w) && w.length >= 3 && /\p{L}/u.test(w))) return false;
    // A strength he said is part of the name, not a word to skip: «جلوكوز 5%» was answered with «جلوكوز 40%» because
    // the 5 was dropped and every remaining word was in the other row.
    const saidN = digitsOf(part);
    return saidN.length === 0 || saidN.every(n => rowDigits.includes(n));
  });
}
const flixQuery = value => norm(value).replace(/[.!؟?,،]+$/u, '').trim().replace(/(^|\s)ال(?=فليكس|فيلكس|بخاخ)/gu, '$1').replace(/(^|\s)بخاخه(?=\s|$)/gu, '$1بخاخ');
const FLIX_SHELF_IDS = [15544, 16811, 13840, 16812];
async function liveFlixRows(env, flixonase) {
  // The two catalogue records of each exact nasal spray are known; their stock, prices,
  // pack and display fields are always read live and the distinct brand is checked again.
  const ids = flixonase ? FLIX_SHELF_IDS.slice(2) : FLIX_SHELF_IDS.slice(0,2);
  const rows = await env.DB.prepare(`SELECT p.*, m.name AS merchant_name, m.sector AS merchant_sector, m.cashback_bp, m.show_cashback
    FROM products p JOIN merchants m ON m.id=p.merchant_id WHERE p.id IN (?,?) AND p.in_stock=1 AND COALESCE(p.hidden,0)=0`)
    .bind(...ids).all();
  return (rows.results || []).filter(r => r.merchant_sector==='pharmacy' && liveWords(r.name_ar).includes(flixonase ? 'فليكسونيز' : 'فليكس') && liveWords(r.name_ar).includes('بخاخ'))
    .map(r => ({ ...r, _flix: true }));
}

async function handle(req, env, url) {
  {
    const path = url.pathname.replace(/^\/api/, '');
    // قبل identity: قراءة الجلسة بتكلّف صفوف قراءة، والسجل مش محتاجها.
    if (path === '/log' && req.method === 'POST') return logEvent(req, env);
    const who = await identity(req, env);
    // Accounts and sessions. A session is a token on the user row in D1, so it outlives a Worker
    // restart; the storefront sends it back as Authorization: Bearer or x-token.
    if (path === '/auth/register' && req.method === 'POST') {
      const b = await req.json().catch(() => null);
      if (!b) return bad('البيانات ناقصة', 400);
      const r = await registerUser(env, { phone: b.phone, name: b.name, password: b.password });
      if (r.error) return bad(r.error, r.code || 400);
      if (who && who.deviceId) await adopt(req, env, { userId: r.user.id, deviceId: who.deviceId });
      return json(r);
    }
    if (path === '/auth/login' && req.method === 'POST') {
      const b = await req.json().catch(() => null);
      if (!b) return bad('البيانات ناقصة', 400);
      const r = await loginUser(env, { identifier: b.identifier || b.phone, password: b.password, deviceId: who && who.deviceId });
      if (r.error) return bad(r.error, r.code || 400);
      if (who && who.deviceId) await adopt(req, env, { userId: r.user.id, deviceId: who.deviceId });
      return json(r);
    }
    if (path === '/auth/me' && req.method === 'GET') {
      if (!who || !who.session) return bad('سجّل دخول الأول', 401);
      return json({ user: publicUser(who.session) });
    }
    if (path === '/auth/logout' && req.method === 'POST') {
      await logoutUser(env, tokenFrom(req));
      return json({ ok: true });
    }
    // ── Live voice: a test page on the same link, with the model key never in the browser ──────────────
    // The browser cannot hold the key, so the Worker mints a short-lived token that can start one session
    // with one model and nothing else. These two routes exist for /live-test and are off unless
    // LIVE_TEST is "1", the same way /tts is off unless TTS_ENABLED is.
    if (path === '/live/models' && req.method === 'GET') {
      if (env.LIVE_TEST !== '1') return bad('مش موجود', 404);
      if (!(await liveOwner(req, env))) return bad('مش مسموح', 403);
      const key = env.GEMINI_API_KEY;
      if (!key) return json({ error: 'no key on the Worker' }, 503);
      const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200', {
        headers: { 'x-goog-api-key': key },
      });
      const t = await r.text();
      let body = null;
      try { body = JSON.parse(t); } catch (e) { body = { raw: t.slice(0, 800) }; }
      const live = ((body && body.models) || [])
        .filter((m) => (m.supportedGenerationMethods || []).includes('bidiGenerateContent'))
        .map((m) => ({ name: m.name, methods: m.supportedGenerationMethods }));
      return json({ status: r.status, live_models: live, error: body && body.error ? body.error : undefined });
    }
    // The live page's only window on the catalogue: the model asks, the Worker searches the same rows the
    // assistant searches, and the page never sees a price it could have made up.
    // The name index is 4 MB packed and costs about a second to unpack and map. It used to be built inside the first
    // search, so the first thing the customer said after opening the page waited for it. The page now asks for this on
    // load, so the second lands on the page opening and the first spoken name is answered at full speed.
    if (path === '/live/warm' && req.method === 'GET') {
      if (env.LIVE_TEST !== '1') return bad('مش موجود', 404);
      const caller = await identity(req, env);
      if (!caller || !caller.userId) return bad('لازم تسجّل دخول الأول', 401);
      const t0 = Date.now();
      const map = await loadSkelIndex(env);
      // The family file warms here too: it is the second thing a spoken name needs, and paying for it on the page's
      // opening keeps it off the first search.
      const fam = await loadFamilies(env);
      await countLive(env, 'live-warm');
      return json({ ok: !!map, ms: Date.now() - t0, tokens: SKEL_TOK ? SKEL_TOK.size : 0, families: fam ? Object.keys(fam).length : 0 });
    }
    // الحاجز الطبي وحده، من غير تسجيل دخول ومن غير منتجات: الصفحة الرئيسية بتدور على المنتجات
    // جوه المتصفح (site/static-api.js)، فمستحيل الحاجز اللي في /live/search يشتغل عليها. المسار ده
    // بيرجّع القرار بس (escalate + الجملة)، وكل مسار بيرد على العميل بينده عليه قبل أي مطابقة.


    // مؤقت: فحص تفعيل Workers AI (بيتشال بعد ما المتجهات تتولد).
    if (path === '/live/embed' && req.method === 'GET') {
      const q = String(url.searchParams.get('q') || 'بنادول').slice(0, 80);
      const t0 = Date.now();
      try {
        const out = await env.AI.run('@cf/baai/bge-m3', { text: [q] });
        const v = (out && out.data && out.data[0]) || [];
        return json({ ok: true, model: '@cf/baai/bge-m3', dims: v.length, ms: Date.now() - t0, sample: v.slice(0, 3) });
      } catch (e) { return json({ ok: false, err: String(e).slice(0, 200), ms: Date.now() - t0 }); }
    }

    // مؤقت: توليد متجهات على دفعات (بيتشال بعد ما المتجهات تتولد).
    // بيرجّع int8 base64 لكل اسم، والعميل بيحوّله لشاردات.
    // /live/bank: قراءة واحدة من بنك الأسماء على KV، بزمن كل مفتاح. الراوت ده للقياس بس:
    // بيقول هل الربط موجود والشارد والقاموس بيتقروا في كام مللي، ومابيلمسش مسار المساعد.
    if (path === '/live/bank' && req.method === 'GET') {
      const shard = Number(url.searchParams.get('shard') || 0);
      const t0 = Date.now();
      const out = await bankProbe(env, shard);
      return json({ ...out, total_ms: Date.now() - t0 });
    }
    if (path === '/live/gate' && req.method === 'GET') {
      const said = String(url.searchParams.get('raw') || url.searchParams.get('q') || '').trim().slice(0, 200);
      if (!said) return json({ escalate: false, say: '', empty: true });
      const hit = await escalationFor(env, said).catch(() => null);
      if (hit) return json({ escalate: true, sid: hit.sid, red_flag: hit.red_flag || null,
        say: 'الحالة دي محتاجة دكتور. استشير دكتور قبل أي دوا.' });
      if (env.MED_GATE === '1') {
        const med = await medGateFor(env, said).catch(() => null);
        if (med && med.kind === 'hard') return json({ escalate: true, sid: med.sid, red_flag: (med.red_flags || [])[0] || null,
          say: 'الحالة دي محتاجة دكتور. استشير دكتور قبل أي دوا.' });
      }
      return json({ escalate: false, say: '' });
    }
    if (path === '/live/search' && req.method === 'GET') {
      if (env.LIVE_TEST !== '1') return bad('مش موجود', 404);
      // The tool the live session calls. It takes the same rule as /live/token: any signed-in customer, and an
      // anonymous request refused. It used to be the owner's allow-list, and opening the token route alone left
      // every other customer's session with a search that answered 403 - which the model, having no rows, then
      // reported as «مش موجود عندنا» for everything he said.
      const caller = await identity(req, env);
      if (!caller || !caller.userId) return bad('لازم تسجّل دخول الأول', 401);
      const rawQuery = String(url.searchParams.get('q') || '').trim().slice(0, 200);
      const T = { start: Date.now() };
      let q = doseExpanded(normalizeAsk(rawQuery)
        .replace(/^(?:فين|ور[يى]ن[يى]|اعرض(?:لي)?|[أا]ر[يى]ن[يى]|بكام|سعر)\s+/u, '')
        .replace(/\s+و?\s*ور[يى]ن[يى]\s+(?:شكل(?:ها|ه)|صورت(?:ها|ه))[.!؟?]*$/u, ''));
      if (!q) return bad('السؤال ناقص', 400);
      // «سيفن» مش اسم منتج، هي «سفن» متسمّعة: نفس تصحيح المتجر، قبل أي بحث، عشان المساعد ميروحش يدوّر
      // الكلمة الغلط ويلاقي حاجة تانية خالص.
      // **قاموس أخطاء السماع قبل أي بحث (٢٤ ديسمبر).** المسار الحي كان بيبعت اللي الموديل سمعه على
      // طول: «بخاخ فليكس» اتسمعت «بخاخ استال» فراح يدوّر على «استال» ورجع صفر، وقال للعميل «مفيش».
      // نفس القاموس اللي /assistant/voice بيستخدمه بقى بيتطبق هنا كمان.
      // عيلة «فليكس/فيلكس/فلكس» ليها معالجة خاصة تحت (liveFlixRows + corrected)، فالقاموس مابيلمسهاش
      // عشان مايغيّرش سلوكها المقاس؛ أي كلمة تانية بتعدي على القاموس.
      const isFlixWord = (w) => /^(?:فيلكس|فلكس|فليكس)$/u.test(normName(w));
      const heardFix = q.split(/(\s+)/u).map((w) => (!w || !w.trim() || isFlixWord(w)) ? w : fixConfusions(w)).join('');
      if (heardFix && heardFix !== q) { T.confusion = [q.slice(0, 40), heardFix.slice(0, 40)]; q = heardFix; }
      const promo = await promoFix(env, q);
      // المصنّف: أربعة مسارات. search = البحث زي ما هو بالحرف. search_weak = نفس الصفوف + جملة «ده اللي
      // عندنا». need = مفيش بحث أعمى: سؤال توضيحي. talk = كلام مش طلب: رد محادثة. مفيش رفض في أي مسار،
      // والرف نفسه هو اللي بيقول «مش موجود» لما الاسم مش عنده — مش المصنّف.
      // المصنّف بيقرا الكلمة بعد التصحيح الإملائي («فيلكس» → «فليكس»)، والكلمة اللاتينية بتروح للبحث على
      // طول: «flix» مش كلمة عربية مجهولة، دي اسم مكتوب بحروف إنجليزي والمحرك بيعرف يرد عليه.
      // الحاجز الطبي قبل أي بحث: صياغة عَرَض خطرة فيها علامة شخص بترد «استشير دكتور» بصفر صفوف.
      // كلمة عرض لوحدها من غير علامة شخص بتروح بحث عادي، والمطابقة بالحرف/الـskel مش تقريبية.
      // الحاجز بيقرا جملة العميل الأول (raw)، مش اللي الموديل استخرجه: الموديل بيسقط كلمات زي «عندي»،
      // وبقاعدة «كلمة عرض لوحدها = بحث عادي» الحالة كانت بتفلت لما الكلمة تتجرد من علامتها.
      const gateText = String(url.searchParams.get('raw') || '').trim().slice(0, 200) || q;
      const esc = await escalationFor(env, gateText).catch(() => null);
      if (esc) {
        return json({ q, route: 'need', escalate: true, escalate_sid: esc.sid, escalate_red_flag: esc.red_flag || null,
          count: 0, items: [], on_request: false, qty_question: null, approximate: false,
          say: 'الحالة دي محتاجة دكتور. استشير دكتور قبل أي دوا.', ask: 'الحالة دي محتاجة دكتور — متاخدش دوا لوحدك. تحب أوريك حاجة تانية؟' });
      }
      // الحاجز الطبي v2 (١٠٠ عَرَض): ملف ظل منشور، بيتقرا بس لما MED_GATE=1 — وكل صفوفه reviewed:false
      // لحد توقيع الصيدلي. hard = صفر صفوف · rx = «بروشتة — الصيدلي يراجعه» ومفيش شراء · otc = بحث عادي
      // + سطر refer في الرد. القلب = متغير بيئة واحد، من غير نشر كود.
      let medRefer = null;
      let medRxInfo = null;
      if (env.MED_GATE === '1') {
        const med = await medGateFor(env, gateText).catch(() => null);
        if (med && med.kind === 'hard') {
          return json({ q, route: 'need', escalate: true, escalate_sid: med.sid, escalate_red_flag: (med.red_flags || [])[0] || null,
            count: 0, items: [], on_request: false, qty_question: null, approximate: false,
            say: 'الحالة دي محتاجة دكتور. استشير دكتور قبل أي دوا.', ask: 'الحالة دي محتاجة دكتور — متاخدش دوا لوحدك. تحب أوريك حاجة تانية؟' });
        }
        // قرار كريم: المضاد الحيوي (rx_class) **مش منع شراء** — العميل يشتري براحته. rx_class معلومة عرض بس،
        // وبترجع مع الرد كـrx_info ومش بتوقف البحث ولا بتشيل زرار الشراء.
        if (med && med.kind === 'rx') medRxInfo = { sid: med.sid, rx_class: med.rx_class || [] };
        if (med && med.kind === 'otc') medRefer = { sid: med.sid, refer: (med.refer || []).slice(0, 2), note: med.note || '', rx_class: med.rx_class || [] };
      }
      const clsQ = (promo && promo.to) ? promo.to : q;
      // كلمة لقيتها قائمة التصحيح هي كلمة الرف عارفها: مفيش سؤال ولا محادثة، البحث العادي.
      const cls = (promo && promo.to) ? { route: 'search', score: 1, why: 'spelling list' }
        : /[A-Za-z]/.test(clsQ) && !/[\u0621-\u064A]/.test(clsQ)
        ? { route: 'search', score: 1, why: 'latin name' }
        : await classifyQuery(env, clsQ).catch(() => ({ route: 'search', score: 0, why: 'classifier failed' }));
      // المصنّف بيسأل قبل ما يبحث لما الكلمة مش في فهرسه. لكن الرف هو الحكم: لو المحرك نفسه لاقى صفوف،
      // السؤال الغلط أسوأ من البحث — فبينزل لـsearch_weak. الرف بيفضل هو اللي يقول «مش موجود».
      // الكلام مابينزلش بحث أبداً: كان فيه شرط «talk + الرف لقى صف» بينزّله search_weak، ولقى «حد معايا»
      // = صفوف. اتشال. اللي بينزل بحث هو «need» بس (جملة مش مفهومة والرف عنده صف بيسمّي كلمة منها).
      if (cls && cls.route === 'need') {
        // الرف هو الحكم: لو أول صف فيه كلمة من كلامه، السؤال الغلط أسوأ من البحث. أما الكلام (talk) فمش
        // بياخد رأي الرف خالص: المحرك بيلاقي «ازيك» = «مس كاستيلاني»، وده بالظبط البحث الأعمى اللي بنمنعه.
        try {
          const core = await getCore(env);
          const probe = core ? await core.search(clsQ) : null;
          const first = ((probe && probe.products) || [])[0] || {};
          const name = String(first.name_ar || first.name || '');
          const stems = String(clsQ || '').split(/\s+/)
            .map((w) => w.replace(/^(?:وبال|وال|بال|كال|فال|لل|ال|و|ب|ل|ف)/, ''))
            .filter((w) => w.length >= 3);
          // «فيلكس» مش في الفهرس ولا في قائمة التصحيح، والمحرك عنده «فليكس»: صف واحد من الرف كفاية عشان
          // المسار ينزل لبحث بدل محادثة. الكلام الحقيقي (why = small talk) مابيدخلش هنا أصلًا.
          const hit = cls.why === 'no shelf word' ? true : stems.some((w) => name.includes(w));
          if (probe && (probe.products || []).length && hit) { cls.route = 'search_weak'; cls.why = (cls.why || '') + ' + shelf row names it'; }
        } catch (e) { /* الرف مش جواب: نكمّل بالمسار اللي المصنّف قاله */ }
      }
      // سؤال عن المحل (التوصيل/المحفظة/الطلب/الفاتورة/الفرع/الخصم): بيترد من بياناته الحقيقية، مش بكلام
      // عام ومش بحث أعمى في الرف. سؤال المحل بياخد أولوية على كلمة الرف اللي ممكن تكون في نفس الجملة.
      if (cls && cls.route === 'talk' && (cls.why === 'service only' || cls.why === 'service question')) {
        const svc = await serviceAnswer(env, caller, clsQ).catch(() => null);
        if (svc) {
          return json({ q, route: 'talk', route_why: 'service:' + (svc.topic || 'general'), count: 0, items: [], on_request: false, qty_question: null, approximate: false,
            say: svc.say, ask: null, service_topic: svc.topic || null });
        }
      }
      if (cls && cls.route === 'talk') {
        return json({ q, route: 'talk', route_why: cls.why || null, count: 0, items: [], on_request: false, qty_question: null, approximate: false,
          say: 'أنا مساعد كاش لوب. قولي عايز إيه وأنا أدور عليه في المحل.' });
      }
      if (cls && cls.route === 'need') {
        return json({ q, route: 'need', route_why: cls.why || null, count: 0, items: [], on_request: false, qty_question: null, approximate: false,
          ask: 'تحب أدور على إيه بالظبط؟ قولي اسم الحاجة أو نوعها وأنا أشوف اللي عندنا.',
          say: 'تحب أدور على إيه بالظبط؟' });
      }
      if (promo && promo.to) q = promo.to;
      // A bare number at the end is boxes or a strength: «باراسيتامول 4», «شيبسي 2». It is taken off the search and kept
      // aside. If what comes back is a drug the answer is the question «تقصد 4 علب ولا 4 مجم؟»; on any other shelf the
      // number is how many he wants. Searched as part of the name it matched nothing, so «باراسيتامول 4» answered
      // «مش لاقي» instead of asking.
      const bareTrail = (() => {
        const ws = q.split(/\s+/u).filter(Boolean);
        const last = ws[ws.length - 1] || '';
        if (ws.length < 2 || !/^\d{1,3}$/u.test(last)) return null;
        const v = Number(last);
        return v >= 1 && v <= 999 ? v : null;
      })();
      // Not stripped here: the number may be the strength he said («كلير اير 10 مجم»). It comes off only when the
      // name with it finds nothing at all, further down.
      const flix = flixQuery(q);
      const typo = /^(?:فيلكس(?: بخاخ)?|بخاخ فيلكس)$/u.test(flix);
      const exactFlix = /^(?:flix|فليكس(?: بخاخ)?|بخاخ فليكس)$/u.test(flix);
      const exactFlixonase = /^(?:flixonase|فليكسونيز(?: بخاخ)?|بخاخ فليكسونيز)$/u.test(flix);
      // A misspelling or a form word is not a different medicine. When the corrected name lands on one clear family
      // the shelf shows its card straight away; the question «تقصد فليكس؟» is kept for the case with two genuinely
      // plausible products, which is the only case where guessing would be a substitution.
      let corrected = null;
      let multiReading = false;
      let rows = null;
      // A form word disambiguates: «فلكس بخاخة» cannot be the cream, so it is the nasal spray. Alone, «فلكس» has a real
      // product of its own (فلكس جرين كريم), so both readings are shown and nothing is guessed.
      const flixWord = /(?:^|\s)(?:فلكس|فليكس|فيليكس)(?:\s|$)/u.test(flix);
      const formWord = /(?:^|\s)(?:بخاخة|بخاخه|بخاخ|سبراي|spray)(?:\s|$)/u.test(flix);
      if (flixWord && formWord && !exactFlix && !exactFlixonase) {
        const shelf = await liveFlixRows(env, false);
        if (shelf.length) { rows = shelf; corrected = { from: 'فلكس', to: 'فليكس' }; await countLive(env, 'live-search-correction'); }
      }
      const askedParts0 = asksOf(q);
      const liveSearchLimit = askedParts0.length > 1 ? Math.min(18, Math.max(6, askedParts0.length * 3)) : 6;
      const bareFlix = /^(?:فلكس)$/u.test(flix);
      if (!rows && bareFlix) {
        const [cream, spray] = await Promise.all([searchProducts(env, 'فلكس', 6), liveFlixRows(env, false)]);
        if ((cream || []).length && spray.length) { rows = [...cream, ...spray]; multiReading = true; }
      }
      if (rows) { /* settled above */ }
      else if (typo) {
        const shelf = await liveFlixRows(env, false);
        if (!shelf.length) { await countLive(env, 'live-search-miss'); return json({ q, count:0, items:[] }); }
        rows = shelf; corrected = { from: 'فيلكس', to: 'فليكس' };
        await countLive(env, 'live-search-correction');
      } else {
        rows = exactFlix || exactFlixonase ? await liveFlixRows(env, exactFlixonase) : await searchProducts(env, q, liveSearchLimit, { cheap: true });
        T.search = Date.now() - T.start;
      }
      // A bare number at the end is boxes or a strength: «باراسيتامول 4». With it in the name nothing is found, so the
      // name is asked once without it. What comes back is the question «تقصد 4 علب ولا 4 مجم؟» when it is a drug, and
      // the count he said when it is not. A strength he said with its unit never reaches this line.
      // A size he said that the shelf does not carry is not a miss: «بيبسي ٢ لتر» on a shelf of 1-litre bottles is two
      // of them. It only becomes a count when no row carries the number, and never on a pharmacy shelf, where a number
      // is a dose.
      const unitTrail = (() => {
        const m = String(q).match(/(?:^|\s)(\d{1,4})\s*(لتر|ملي|مل|كجم|كج|كيلو|جم|جرام|مجم|ملجم)\s*$/u);
        // Only a number a person would say as a count: «٢ لتر» is two bottles, but «20 جم كريم» is a size the shelf does
        // not carry, and turning that into twenty creams is a worse answer than the miss.
        return m && Number(m[1]) >= 1 && Number(m[1]) <= 12 ? { n: Number(m[1]), unit: m[2] } : null;
      })();
      let sizeQty = null;
      if (unitTrail) {
        const carries = (r) => digitsOf(`${r.name_ar || ''} ${r.unit || ''}`).includes(String(unitTrail.n));
        if (!rows || !rows.length || !rows.some(carries)) {
          const named = String(q).replace(new RegExp(`\\s*${unitTrail.n}\\s*${unitTrail.unit}\\s*$`, 'u'), '').trim();
          if (named && named !== q) {
            let alt = await searchProducts(env, named, 6, { cheap: true });
            // The unit he said still decides which size: «بيبسي ٢ لتر» on a shelf of 250 ml and 1 litre is two litres,
            // not two small bottles.
            const sameUnit = (alt || []).filter((r) => `${r.name_ar || ''} ${r.unit || ''}`.includes(unitTrail.unit));
            if (sameUnit.length) alt = sameUnit;
            const pharmacyShelf = (alt || []).length && (alt || []).every((r) => isPharmacyRow(r));
            if (alt && alt.length && !pharmacyShelf) { rows = alt; q = named; sizeQty = unitTrail.n; }
          }
        }
      }
      const carriesNumber = (r) => digitsOf(`${r.name_ar || ''} ${r.unit || ''}`).includes(String(bareTrail));
      if (bareTrail && (!rows || !rows.length || !rows.some(carriesNumber))) {
        const named = q.replace(/\s*\d{1,3}\s*$/u, '').trim();
        if (named && named !== q) { rows = await searchProducts(env, named, 6, { cheap: true }); if (rows && rows.length) q = named; }
      }
      // How people say a name and how the shelf spells it are not always the same word: he said «فيليكس» and
      // the row is «فليكس». The long vowels are what move, so when the shelf answers nothing the same ask is
      // tried once more with ي and و taken out of both sides. A second look, never a substitute: if this also
      // finds nothing the answer stays "not available".
      let loose = false;
      if (!exactFlix && !exactFlixonase && liveWords(q).some(w => !liveGeneric.test(w) && /\p{L}/u.test(w)) && (!rows || !rows.length)) {
        // The same loose pass the assistant uses: it answers from the trigram index (migration 0022) instead of
        // the LIKE over every product this route used to run. That LIKE was the last whole-catalogue read on the
        // live path - one ask that missed cost ~18,000 rows - and it is gone rather than merely capped.
        rows = await looseSearch(env, q, 6);
        loose = (rows || []).length > 0;
      }
      // His bar: a product that is on the shelf is never reported absent. Before any refusal the phrase he said is
      // looked for as it is written in a name - the whole phrase, with each of its words standing alone, so
      // «كلير اير» finds the tablets and «كلير» alone never matches «بيوكلير».
      let exactPhrase = false;
      if ((!rows || !rows.length) && q.trim() && q.trim().split(/\s+/).length <= 4) {
        // A size or a unit is not part of the name: «كلير اير ١٠ مجرام» has to find «كلير اير 10 مجم». The units are
        // dropped for the name lookup, and the number, when he said one, narrows to that variant instead of failing.
        const UNIT = ASK_UNIT;
        const words0 = normalizeAsk(q).trim().replace(/\s+/g, ' ').split(' ');
        const strength = words0.find((w) => /^\d+(?:[.,]\d+)?$/.test(w)) || null;
        const core = words0.filter((w) => !UNIT.test(w));
        const phrase = (core.length ? core.join(' ') : words0.join(' ')).trim();
        const like = '%' + phrase + '%';
        const hits = await env.DB.prepare("SELECT p.*, m.name AS merchant_name, m.sector AS merchant_sector, m.cashback_bp, m.show_cashback"
          + " FROM products p JOIN merchants m ON m.id=p.merchant_id"
          + " WHERE p.in_stock=1 AND COALESCE(p.hidden,0)=0 AND m.sector='pharmacy' AND (p.name_ar LIKE ? OR p.name_en LIKE ?)"
          + " ORDER BY length(p.name_ar) LIMIT 8").bind(like, like).all();
        const fold = (x) => normalizeAsk(x).toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه');
        const said = phrase.split(' ').map(fold);
        // Every word of his phrase has to be a word of the name, not part of a longer one: «كلير» must not be
        // answered with «كليراديرم», and «كلير اير» must find the tablets.
        const standalone = (name) => {
          const toks = fold(name).split(/\s+/);
          return said.every((w) => toks.includes(w));
        };
        let kept = (hits.results || []).filter((r) => standalone(r.name_ar) || standalone(r.name_en));
        if (kept.length && strength) {
          const withStrength = kept.filter((r) => String(r.name_ar || '').includes(strength));
          if (withStrength.length) kept = withStrength;
        }
        if (kept.length) { rows = kept.slice(0, 6); exactPhrase = true; await countLive(env, 'live-search-exact-phrase'); }
      }
      // His words for a brand are not the shelf's spelling: «بخاخة فيليكس» missed the exact typo list above and came
      // back empty, so the model told him it does not exist seconds before it was added. Any miss that still names
      // the brand gets the correction, never «not available».
      const bare = q.replace(/^(?:بخاخة|بخاخه|بخاخ)\s+/u, '').replace(/\s+(?:بخاخة|بخاخه|بخاخ)$/u, '').trim();
      if (!corrected && (!rows || !rows.length) && /^(?:فيليكس|فيلكس)$/u.test(bare)) {
        const shelf = await liveFlixRows(env, false);
        if (shelf.length) { rows = shelf; corrected = { from: 'فيلكس', to: 'فليكس' }; await countLive(env, 'live-search-correction'); }
      }
      // A unit is not part of a name: the words kept for the name compare are the name's own words.
      const displayTerms = rawQuery !== q ? words(q).filter((w) => !ASK_UNIT.test(w)) : [];
      const askedParts = asksOf(q);
      const groupIndex = r => {
        const part = askedParts[r.ask];
        if (!Number.isInteger(r.ask) || !part || r._fix || r._approx || r.loose || r._relaxed) return null;
        const terms = liveWords(part).filter(w => /\p{L}/u.test(w));
        const name = liveWords(`${r.name_ar || ''} ${r.name_en || ''} ${r.unit || ''}`);
        return terms.length && terms.every(w=>name.includes(w)) ? r.ask : null;
      };
      const exactHit = exactFlix || exactFlixonase || !!corrected || multiReading || exactPhrase;
      // A medicine is never exempt from the name compare, not even when the phrase rule fired: «اي وان صابونة
      // 100 جم» came back with «اي ال بي مالتيفيت 30 قرص» because the exact-phrase hit waved every row through.
      let items = (rows || []).filter(row => livePharmacyMatch(row,q)).filter(row => !displayTerms.length || (!row._approx && displayTerms.every(term => words(`${row.name_ar || ''} ${row.name_en || ''}`).includes(term)))).slice(0, liveSearchLimit).map((r) => ({
        // The id is what the cart tools take, so the model can go from "which sugar" to "add two" without
        // the page having to guess which row it meant.
        product_id: r.id,
        ask_index: groupIndex(r),
        requested_qty: Number.isSafeInteger(r.want_qty) && r.want_qty > 0 ? r.want_qty : 1,
        sale_grams: grocerySaleGrams(r),
        // The fraction of the pack the spoken weight buys, and what that fraction costs. The page adds this
        // same fraction (site/live.js offerQuantity keeps the rule), so the card's price, the spoken price and
        // the invoice line are one number, and the pack price stays a secondary detail.
        requested_pack_qty: packQtyOf(r),
        requested_total_egp: r.price_on_request || packQtyOf(r) == null ? null : Math.round(Number(r.price_cents || 0) * packQtyOf(r)) / 100,
        requested_grams: Number.isFinite(r.want_grams) && r.want_grams > 0 ? r.want_grams : null,
        merchant_id: r.merchant_id,
        name: r.name_ar,
        name_en: r.name_en || '',
        price_egp: r.price_on_request ? null : Math.round(Number(r.price_cents || 0)) / 100,
        unit: r.unit || '',
        // The size he chose, when the dish has more than one, and every size it has so the card can offer them as
        // taps. The size decides the price, so it is never guessed here: an unchosen dish carries its own price and
        // an empty list only when there is nothing to choose.
        variant_id: r.variant_id || null,
        size: r.size || null,
        variants: Array.isArray(r._variants) && r._variants.length > 1
          ? r._variants.map((v) => ({ variant_id: v.id, product_id: r.id, size: v.size || '', price_egp: Math.round(Number(v.price_cents)) / 100, in_stock: (Number(v.stock) || 0) > 0 }))
          : [],
        shop: r.merchant_name || '',
        sector: r.merchant_sector || '',
        emoji: r.emoji || '',
        image_url: tile(r.image_url),
        cashback: r.price_on_request ? null : cashbackInfo(r, r.price_cents),
        in_stock: !!r.in_stock,
        rx: !!r.rx,
        _level: r._level || '',
        // The word he said is not on the shelf and this row is the same word with the feminine ending cut off.
        // The model may talk about it, but it may not add it without asking him first.
        // A word the catalogue corrected by one letter is a question when the row is a medicine, never an answer:
        // «قولش» was handed back as «كولش 20 قرص» with nothing to confirm it. The other shelves keep the correction.
        // The name he said, letter for letter after the folding, is an answer whichever pass happened to find it. The
        // row used to arrive from the suggestion index - which marks everything it returns - whenever the ask carried
        // the pack count, so «بنادول جوينت للمفاصل مسكن للألم | 24 قرص» was handed back as a question about the exact
        // row it names. A literal match is never approximate.
        approximate: (literalSame(q, r) ? false : (r._approx || r._askEn || (r._fix && isPharmacyRow(r))))
          ? { from: (r._approx && r._approx.from) || (r._fix && r._fix.from) || String(q || '').slice(0, 60), to: String(r.name_ar || ''), unit: r.unit || '', confidence: r._conf }
          : null,
      }));
      // The same shirt, one row per size: the shelf carries each size as its own product with the same name, the same
      // shop and the same price, so the answer showed four cards for one shirt. They are one card with the sizes on it.
      // Nothing in the catalogue changes - only how the answer is grouped - and every size keeps its own product id, so
      // the basket still adds the row that really holds that size. The rows stay in the answer (marked), because the
      // page only offers what the search returned and dropping them would break adding a size.
      {
        const groups2 = new Map();
        for (const it of items) {
          if (!Array.isArray(it.variants) || !it.variants.length) continue;
          const k = `${it.merchant_id}|${String(it.name || '').trim()}|${it.price_egp}`;
          const a = groups2.get(k);
          if (a) a.push(it); else groups2.set(k, [it]);
        }
        for (const a of groups2.values()) {
          if (a.length < 2) continue;
          a.sort((x, y) => Number(x.product_id) - Number(y.product_id));
          const keep = a[0];
          for (const extra of a.slice(1)) {
            keep.variants = [...keep.variants, ...extra.variants];
            extra.merged_into = Number(keep.product_id);
          }
        }
      }
      // Shop scoping, behind the flag: when it is on, nothing from another shop is ever shown. Off, nothing changes.
      const scopeOn = merchantScopeOn(env);
      const scopeId = Number(url.searchParams.get('merchant_id') || 0);
      if (scopeOn && scopeId && items.length) items = items.filter((i) => Number(i.merchant_id) === scopeId);
      // A bare number after a name is either how many boxes or the dose («باريتافا 4»). The owner's rule, 13 Dec:
      // ask one short question instead of guessing. It is only asked when the rows are drugs.
      const bareQty = bareTrail || bareNumberIn(q);
      const qtyQuestion = bareQty && items.length && items.every((i) => i.rx || isPharmacyRow(i))
        ? `تقصد ${bareQty} علب ولا ${bareQty} مجم؟` : null;
      // Not a drug shelf: the number he ended with is how many he wants, and it is said once on every row.
      if (bareQty && items.length && !qtyQuestion) for (const it of items) if (it.requested_qty === 1) it.requested_qty = bareQty;
      // The size he said was not on the shelf, so the number is how many of the size it does carry.
      if (sizeQty && items.length && !qtyQuestion) for (const it of items) if (it.requested_qty === 1) it.requested_qty = sizeQty;
      // He named something the shelf carries but cannot price. «مش موجود» would be false, so those rows come back
      // with no price and the answer says the pharmacist confirms it (his instruction, 13 Dec).
      let onRequest = [];
      // A Latin ask that came back with rows nobody can be sure of: the shelf's own English name is the better record,
      // so the index is asked too and its rows replace them (as questions).
      const latinAsk = /[A-Za-z]/.test(String(q || '')) && !/[\u0621-\u064A]/.test(String(q || ''));
      const latinToken = latinAsk ? (String(q).toLowerCase().match(/[a-z][a-z0-9]{2,}/gu) || []).sort((a, b) => b.length - a.length)[0] : '';
      const latinMiss = !!(latinAsk && latinToken && !items.some((i) => `${i.name} ${i.name_en || ''}`.toLowerCase().includes(latinToken)));
      // One shape for a row the whole-name pass suggests: always a question («تقصد …؟»), never a confirmed answer.
      const heardItem = (r) => ({
        product_id: r.id, ask_index: 0, requested_qty: 1, sale_grams: grocerySaleGrams(r),
        requested_pack_qty: packQtyOf(r), requested_grams: null,
        requested_total_egp: r.price_on_request || packQtyOf(r) == null ? null : Math.round(Number(r.price_cents || 0) * packQtyOf(r)) / 100,
        merchant_id: r.merchant_id, name: r.name_ar, name_en: r.name_en || '',
        price_egp: r.price_on_request ? null : Math.round(Number(r.price_cents || 0)) / 100,
        unit: r.unit || '', shop: r.merchant_name || '', image_url: tile(r.image_url),
        cashback: r.price_on_request ? null : cashbackInfo(r, r.price_cents), in_stock: !!r.in_stock, rx: !!r.rx,
        approximate: { from: String(q || '').slice(0, 60), to: String(r.name_ar || ''), unit: r.unit || '', confidence: r._conf },
      });
      if (!items.length || latinMiss) {
        // Nothing matched a word of the shelf. Before answering «not available», the consonants of the phrase are
        // looked for: an Arabic name the transcriber spelled by ear still finds its own medicine, and it comes back
        // marked approximate so the page offers it as «تقصد ...؟» and never adds it by itself.
        // The consonant skeleton of the whole ask, looked up in the index built from every name in the catalogue:
        // «نيزابيكس», «نزابكس» and «نيزا بكس» are all نزبكس, and the shelf's «شامبو نيزابكس للقشرة» carries نزبكس
        // as one of its words. Rows come back ranked by how exactly the consonants agree, and every one of them is a
        // suggestion: the page asks «تقصد …؟» and no cart tool will add one on its own.
        const heard = await skeletonSuggest(env, q, 6, String(url.searchParams.get('sector') || ''), Number(url.searchParams.get('merchant_id') || 0));
        T.skeleton = Date.now() - T.start - (T.search || 0);
        if (heard.length) {
          items = heard.map(heardItem);
          await countLive(env, 'live-search-phonetic');
        }
      }
      // The first search can answer with a row that carries only the generic part of the name: «طيستي برجر» came back
      // with «برجر كلاسيك» because «برجر» is a word of it, and then the whole-name pass is never asked, so the row he
      // meant - one letter away - never shows up. When no row carries the word he led with, the pass is asked too and
      // its rows join as questions. Nothing it returns is ever a confirmed answer.
      if (items.length && !latinAsk) {
        const lead = skelOf(String(q || '').trim().split(/\s+/u)[0] || '');
        const carries = items.some((i) => {
          const n = skelOf(`${i.name || ''} ${i.name_en || ''}`);
          const b = skelOf(String(i.name || '').split(/\s+/u)[0] || '');
          return (lead && n.includes(lead)) || (b && damerau(lead, b, 2) <= 1);
        });
        if (lead.length >= 3 && !carries) {
          const extra = await skeletonSuggest(env, q, 3, String(url.searchParams.get('sector') || ''), Number(url.searchParams.get('merchant_id') || 0));
          const known = new Set(items.map((i) => Number(i.product_id)));
          const add = extra.filter((r) => !known.has(Number(r.id))).map(heardItem);
          if (add.length) { items = [...items, ...add]; await countLive(env, 'live-search-lead'); }
        }
      }
      // The last resort for a row the pharmacist prices: a short ask only. A five-word sentence sent the LIKE
      // patterns over every row in the catalogue and cost three seconds on a phone, and the consonant index above
      // already answers a long name better than this does.
      if (!items.length && String(q || '').trim().split(/\s+/).filter(Boolean).length <= 3) {
        const scopeShop = merchantScopeOn(env) ? Number(url.searchParams.get('merchant_id') || 0) : 0;
        const por = (await priceOnRequestMatches(env, q, 3).catch(() => []))
          .filter((r) => livePharmacyMatch(r, q))
          .filter((r) => !scopeShop || Number(r.merchant_id) === scopeShop);
        onRequest = por.map((r) => ({
          product_id: r.id, ask_index: 0, requested_qty: 1, sale_grams: null, requested_pack_qty: null,
          requested_total_egp: null, requested_grams: null, merchant_id: r.merchant_id, name: r.name_ar,
          name_en: r.name_en || '', price_egp: null, price_on_request: true, unit: '', shop: r.merchant_name || '',
          image_url: null, cashback: null, in_stock: true, rx: false, approximate: null,
        }));
      }
      // Three bands, in the owner's words: high similarity with a clear margin over the runner-up is the answer; the
      // middle is the question «تقصد …؟»; low is «مش لاقي», and then nothing at all comes back. Behind a flag that is
      // OFF until he turns it on. The three numbers are tuned on one half of the sample and measured on the other.
      if (String((env && env.ASK_FLOOR) || '') === '1' && (items.length || onRequest.length)) {
        const said = skelOf(String(q || '').replace(/\s+/g, ''));
        // The same name in either script: he says the English name and the shelf's own English name is the one it has
        // to be measured against, or every Latin ask would read as a stranger and answer «مش لاقي».
        const sim = (i) => {
          let top = 0;
          for (const raw of [i.name, i.name_en]) {
            const name = skelOf(String(raw || '').replace(/\s+/g, ''));
            if (!name) continue;
            top = Math.max(top, 1 - skelDistance(said, name) / Math.max(said.length, name.length, 1));
          }
          return top;
        };
        // Tuned on the tune half of the sample only, then measured on the half held back (see test_first_try.mjs):
        // 0.85 is the similarity a row needs to be an answer at all, 0.04 the margin it must clear over the runner-up,
        // and under 0.30 nothing comes back and the answer is «مش لاقي».
        const ACCEPT = Number(env.ASK_ACCEPT || 0.85), MARGIN = Number(env.ASK_MARGIN || 0.04), LOW = Number(env.ASK_LOW || 0.3);
        // The owner's rule (15 Dec): a name that is not letter for letter the name he said is the question «تقصد …؟»,
        // never an answer. The folded similarity above drops the vowels, so «بنادل» and «بنادول» measure 1.000 and the
        // band cannot see the difference; this comparator keeps every letter and compares the whole name.
        const STRICT = String((env && env.ASK_STRICT) || '') === '1';
        const strictOf = (x) => String(x || '').normalize('NFKC').toLowerCase()
          .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
          .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
          .replace(/[^\u0621-\u064A0-9a-z]/g, '');
        // Every row the answer could be built from, whichever path made it: the plain search, the consonant pass, or
        // the pharmacist's price-on-request rows. A rule that only guards one path is a rule with a hole in it.
        const scored = [...items, ...onRequest].map((i) => [i, sim(i)]).sort((a, b) => b[1] - a[1]);
        const best = scored[0][1];
        const second = scored[1] ? scored[1][1] : 0;
        const clear = best >= 1 || second <= best - MARGIN;
        if (best < LOW) { items = []; onRequest = []; }
        else for (const [i, sc] of scored) {
          if (i.approximate) continue;
          // The owner's rule for the pharmacy (15 Dec, final): a medicine is answered only by the name he said, letter
          // for letter after the normalisation, and every other name is the question «تقصد …؟» with the closest row -
          // never a refusal while a candidate is close, never an answer he did not say. Other shelves keep the band.
          if (STRICT && isPharmacyRow(i)) {
            const saidStrict = strictOf(String(q || ''));
            const own = [strictOf(i.name), strictOf(i.name_en)].filter(Boolean);
            if (!own.includes(saidStrict)) {
              i.approximate = { from: String(q || '').slice(0, 60), to: String(i.name || ''), unit: i.unit || '', confidence: Math.round(sc * 100) / 100 };
            }
            continue;
          }
          if (i.approximate) continue;
          if (sc < ACCEPT || !clear) {
            i.approximate = { from: String(q || '').slice(0, 60), to: String(i.name || ''), unit: i.unit || '', confidence: Math.round(sc * 100) / 100 };
          }
        }
      }
      // The same name twice is two products, and the customer has to pick: the shirt is listed once per colour, and
      // the Arabic name does not always say which. Now that the twins reach the answer (searchProducts reads them by
      // name), the question is asked here, with the colours the rows themselves carry.
      if (String((env && env.ASK_FLOOR) || '') === '1' && items.length) {
        const groups3 = new Map();
        for (const i of items) {
          const k = skelOf(String(i.name || ''));
          if (!k) continue;
          const a = groups3.get(k);
          if (a) a.push(i); else groups3.set(k, [i]);
        }
        for (const a of groups3.values()) {
          if (a.length < 2) continue;
          const colours = [];
          for (const i of a) {
            for (const c of ['أسود', 'أبيض', 'بيج', 'أزرق', 'أحمر', 'أخضر', 'رمادي', 'كريمي', 'بني', 'وردي', 'بنفسجي', 'أصفر', 'برتقالي', 'كحلي', 'كاكي', 'زيتي', 'نبيتي', 'تركواز', 'ليلكي', 'إكرو', 'منتي']) {
              if (String(`${i.name || ''} ${i.name_en || ''}`).includes(c) && !colours.includes(c)) colours.push(c);
            }
          }
          for (const i of a) {
            if (i.approximate) continue;
            i.approximate = { from: String(q || '').slice(0, 60), to: String(i.name || ''), unit: i.unit || '', confidence: 0, same_name_rows: a.length, colours };
          }
        }
      }
      const outItems = items.length ? items : onRequest;
      // The card for the corrected name, so the page can say what it understood without asking first.
      const correctedOut = corrected && outItems.length ? corrected : null;
      // A counter, never the words: how often the shelf answers the voice, and how often it answers nothing.
      // That is what makes a "not found" explainable later without keeping anything the customer said.
      // The family cards ride on this answer instead of a second request: the voice page cannot spend a round trip per
      // spoken word, and the card has to be there when the rows are. Same field name and same shape as the page's own
      // search, so both surfaces draw it the same way.
      // جدول النية بنفس شرط المتجر بالحرف: بيرد بس لما الرف نفسه ملقاش غير صف واحد أو اتنين.
      const [, who, , sem, famData] = await Promise.all([
        countLive(env, outItems.length ? 'live-search' : 'live-search-miss'),
        consoleOwner(req, env),
        enrichItems(env, outItems),
        outItems.length <= 2 ? semFix(env, q) : Promise.resolve(null),
        outItems.length > 1 ? loadFamilies(env) : Promise.resolve(null),
      ]);
      env.__console = { tools: 'search_products:' + outItems.length, userId: who && who.userId, text: null };
      const timing = env.LIVE_TEST === '1' ? { search: T.search || 0, skeleton: T.skeleton || 0, total: Date.now() - T.start, confusion: T.confusion || null, levels: outItems.map((x) => x._level || '') } : undefined;
      const famCards = outItems.length > 1 && famData ? familyCardsFor(famData, outItems) : null;
      return json({ q, route: (cls && cls.route) || 'search', route_why: (cls && cls.why) || null, ask_count: askedParts.length, count: outItems.length, items: outItems, loose, on_request: onRequest.length > 0, qty_question: qtyQuestion, approximate: outItems.some((x) => x.approximate), timing, ...(promo ? { did_you_mean: promo } : {}), ...(sem ? { semantic_ids: sem.ids, semantic_section: sem.section, semantic_phrase: sem.phrase } : {}), // «ده اللي عندنا» بتتقال لما الجملة كانت نية من غير كلمة صنف (search_weak الحقيقي)، مش لكل كلمة
      // واحدة على الرف: «بنادول» إجابة كاملة، ومش محتاجة سطر زيادة.
      ...(cls && cls.route === 'search_weak' && cls.why === 'intent only' ? { say: 'ده اللي عندنا.' } : {}), ...(famCards ? { families: famCards } : {}), ...(correctedOut ? { corrected: correctedOut } : {}), ...(medRefer ? { med_refer: medRefer } : {}), ...(medRxInfo ? { rx_info: medRxInfo } : {}) });
    }
    // ── the console: what the assistant did and what it cost, for the owner only ──────────────────────
    // One load reads the log once. There is no polling and no timer: a console that watched the database
    // would spend the allowance it exists to protect.
    if (path === '/console' && req.method === 'GET') {
      // The owner changed a setting and does not want to wait out the minute: this forgets the settings cache on
      // every isolate at once, by moving a stamp they check. Nothing chargeable is cached, so nothing chargeable
      // can go stale here either.
      if (path === '/admin/cache/flush' && req.method === 'POST') {
        if (!(await consoleOwner(req, env))) return bad('مش مسموح', 403);
        const stamp = await cacheFlush(env);
        return json({ ok: true, flushed_at: stamp });
      }
      if (!(await consoleOwner(req, env))) return bad('مش مسموح', 403);
      if (!(await consoleReady(env))) {
        return new Response('<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8">'
          + '<body style="font:16px system-ui;padding:24px">الكونسول محتاج ميجريشن 0023 على الداتابيز. '
          + 'لسه مااتطبّقش، فمفيش جدول يتسجل فيه.</body></html>',
          { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' } });
      }
      await prune(env);
      const t = await totals(env);
      return new Response(consolePage(t), { status: 200, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
    }
    if (path === '/console/rows' && req.method === 'GET') {
      if (!(await consoleOwner(req, env))) return bad('مش مسموح', 403);
      const t = await totals(env);
      return json({ totals: t, rows: await consoleRows(env, Number(url.searchParams.get('limit') || 200)) });
    }
    if (path === '/live/token' && req.method === 'POST') {
      if (env.LIVE_TEST !== '1') return bad('مش موجود', 404);
      // Any signed-in customer may open a live session, not only the owner's account. Authentication is still the
      // only gate - an anonymous request gets nothing - and there is no count of ours on top of it.
      const who = await identity(req, env);
      if (!who || !who.userId) return bad('لازم تسجّل دخول الأول', 401);
      const key = env.GEMINI_API_KEY;
      if (!key) return json({ error: 'no key on the Worker' }, 503);
      // No ceiling of ours on this route. The owner is the only person testing, and a number we invented must
      // never be what stops him: Google's own free-tier quota is the limit, and when it is spent the mint fails
      // and the page says so in plain words. The count is still kept (noteLiveToken) so usage can be read back.
      const b = await req.json().catch(() => ({}));
      const model = String(b.model || '').trim();
      if (!model) return bad('model مطلوب', 400);
      if (!/^(models\/)?[\w.\-]+$/.test(model)) return bad('model غلط', 400);
      // One token, one session, a short life: a token that leaks cannot be reused and cannot be re-pointed
      // at another model.
      const now = Date.now();
      // The REST field is bidiGenerateContentSetup (the SDK calls it liveConnectConstraints). With no
      // fieldMask the whole session setup comes from here, so the browser cannot re-point the token at
      // another model or ask for something this route did not allow.
      const body = {
        uses: 1,
        expireTime: new Date(now + 30 * 60 * 1000).toISOString(),
        newSessionExpireTime: new Date(now + 2 * 60 * 1000).toISOString(),
        bidiGenerateContentSetup: {
          model: model.startsWith('models/') ? model : 'models/' + model,
          // AUDIO, and the voice he approved. Without speechConfig the session picks its own default voice, which
          // is why the model's own turns did not sound like the assistant he chose.
          // The session listens and answers in Egyptian Arabic. Without a language the transcriber guessed, and an
          // Arabic drug name came back spelled in Latin letters («esclerosis» for «كلوروز»), which the search then
          // could not answer. The voice stays the one he approved.
          generationConfig: { responseModalities: ['AUDIO'], speechConfig: { languageCode: 'ar-EG', voiceConfig: { prebuiltVoiceConfig: { voiceName: TTS_VOICE } } } },
          sessionResumption: {},
          // The rules live here, not in the page: a token that leaked would still be talking as Cashloop.
          systemInstruction: { parts: [{ text: LIVE_SYSTEM }] },
          tools: [{ functionDeclarations: LIVE_TOOLS }],
          // The provider's own speech detection, tuned for a phone on the loudspeaker: start of speech has to be
          // confident before it counts (so the assistant's own voice coming back through the mic does not stop it),
          // while a real voice still interrupts it (START_OF_ACTIVITY_INTERRUPTS keeps barge-in). Field names from
          // https://ai.google.dev/api/live - BidiGenerateContentSetup.realtimeInputConfig.automaticActivityDetection.
          realtimeInputConfig: {
            automaticActivityDetection: {
              // A short sentence after the assistant has spoken was being missed: LOW wants a louder, cleaner
              // start than a person gives when they answer quickly. START HIGH catches the first syllable, and END
              // MEDIUM keeps it from cutting the last one.
              startOfSpeechSensitivity: 'START_SENSITIVITY_HIGH',
              endOfSpeechSensitivity: 'END_SENSITIVITY_MEDIUM',
              prefixPaddingMs: 200,
              silenceDurationMs: 600,
            },
            activityHandling: 'START_OF_ACTIVITY_INTERRUPTS',
          },
          // Where the listening language actually lives. speechConfig.languageCode is the language of the spoken answer;
          // the transcription has its own hint, and an empty one means automatic detection - which heard Egyptian
          // Arabic and wrote Spanish («aclarar», «merienda», «¿Cuál era mi factura?»). Both directions are pinned to
          // ar-EG now, from https://ai.google.dev/api/live (AudioTranscriptionConfig.languageCodes).
          inputAudioTranscription: { languageCodes: ['ar-EG'] },
          outputAudioTranscription: { languageCodes: ['ar-EG'] },
        },
      };
      const mint = (payload) => fetch('https://generativelanguage.googleapis.com/v1beta/auth_tokens', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify(payload),
      });
      let activeModel = model.replace(/^models\//, '');
      let r = await mint(body);
      let t = await r.text();
      // If a newer Live model rejects an older voice preset name, fall back to Fola (the Gemini Live 1 default).
      if (!r.ok && r.status === 400 && /voice|prebuiltVoiceConfig/i.test(t)) {
        body.bidiGenerateContentSetup.generationConfig.speechConfig.voiceConfig = { prebuiltVoiceConfig: { voiceName: 'Fola' } };
        r = await mint(body);
        t = await r.text();
      }
      // If the provider does not accept the speech-detection block, the session still has to open: the same token
      // is minted once more without it rather than leaving him with a page that cannot connect.
      if (!r.ok && r.status === 400 && /realtimeInputConfig|automaticActivityDetection|sensitivity/i.test(t)) {
        delete body.bidiGenerateContentSetup.realtimeInputConfig;
        r = await mint(body);
        t = await r.text();
      }
      // A model that refuses the language hint still has to open a session: the same token is minted once more without
      // it, rather than leaving him with a page that cannot connect.
      if (!r.ok && r.status === 400 && /languageCode|language|transcription/i.test(t)) {
        delete body.bidiGenerateContentSetup.generationConfig.speechConfig.languageCode;
        delete body.bidiGenerateContentSetup.inputAudioTranscription;
        delete body.bidiGenerateContentSetup.outputAudioTranscription;
        r = await mint(body);
        t = await r.text();
      }
      // If the requested Live model is unavailable on this API key/tier, walk the Live fallback chain automatically.
      if (!r.ok && (r.status === 400 || r.status === 404) && /model|not found|not supported|permission/i.test(t)) {
        for (const cand of ['gemini-live-1', 'gemini-4-live', 'gemini-3.8-live']) {
          if (cand === activeModel) continue;
          activeModel = cand;
          body.bidiGenerateContentSetup.model = 'models/' + cand;
          r = await mint(body);
          t = await r.text();
          if (r.ok) break;
        }
      }
      if (!r.ok) return json({ error: 'token failed', status: r.status, body: t.slice(0, 400) }, 502);
      let out = {};
      try { out = JSON.parse(t); } catch (e) { return json({ error: 'bad json', body: t.slice(0, 300) }, 502); }
      await noteLiveToken(env, who.userId);
      return json({ token: out.name, expires: body.expireTime, model: activeModel });
    }
    // Gemini TTS behind a flag. A route that spends quota is not something a deploy switches on by itself:
    // with TTS_ENABLED unset it answers 404 exactly like a route that does not exist.
    if (path === '/tts' && req.method === 'POST') {
      if (env.TTS_ENABLED !== '1') return bad('مش موجود', 404);
      const b = await req.json().catch(() => null);
      // The answer's first sentence, not a page of text: a long body is a slow request and a long wait.
      const text = String((b && b.text) || '').replace(/\s+/g, ' ').trim().slice(0, 600);
      if (!text) return bad('النص ناقص', 400);
      // The app used to count its own spoken answers and stop before Google does. That number was ours, not the
      // provider's, so it is gone: when Google's own TTS quota is spent the call fails and the phone speaks with
      // its own voice, which is the honest fallback rather than a limit invented here.
      const t = await synthesize(env, { text, voice: (b && b.voice) || TTS_VOICE, style: (b && b.style) || TTS_STYLE });
      if (t.error) return bad(t.error, t.code || 502);
      await noteTtsCall(env);
      return json(t);
    }
    // The assistant. Public, like the Node one: the catalogue search reads only public rows, and a
    // customer who is not signed in can still ask what something costs.
    if (path === '/assistant' && req.method === 'POST') {
      const b = await req.json().catch(() => null);
      if (!b) return bad('البيانات ناقصة', 400);
      const caller2 = await identity(req, env);
      const r = await answerCashback(env, caller2, b, await assistantRespond(env, b.q || b.text, b.pending,
        { userId: caller2 && caller2.userId, deviceId: caller2 && caller2.deviceId, address: b.address || null, phone: b.phone || null }, b.cart));
      if (r && !r.error) env.__console = { tools: toolsFrom(r), userId: caller2 && caller2.userId,
        text: isOwner(env, caller2) ? String(b.q || b.text || '') : null };
      return r.error ? bad(r.error, r.code || 400) : json(r);
    }
    // The recording, not the phone's guess at it. A recogniser turns "يا كاشلوب" into "لك شروق" and the
    // sentence is lost before any of this can help; the audio itself still carries the words. A failure
    // here returns nothing and the app falls back to its own recogniser, so this is never a dead mic.
    // The whole spoken flow in one call: hear the recording, match every spoken item against the index, decide
    // each one, and price the invoice in code. It exists so the flow can be proved end to end on a real recording
    // without spending a second model request on the reply.
    if (path === '/voice/order' && req.method === 'POST') {
      const b = await req.json().catch(() => null);
      if (!b || !b.audio) return bad('التسجيل ناقص', 400);
      const ex = await extractVoice(env, { data: String(b.audio), mime: b.mime || 'audio/mpeg' }, voiceCallerOf(env));
      if (!ex) return bad('مقدرتش أسمع التسجيل', 502);
      const out = { extraction: ex.items, usage: ex.usage };
      Object.assign(out, await voiceOrder(env, ex, null, env.__voiceSearch));
      return json(out);
    }
    if (path === '/stt' && req.method === 'POST') {
      const b = await req.json().catch(() => null);
      if (!b || !b.audio) return bad('التسجيل ناقص', 400);
      const audio = String(b.audio);
      if (audio.length > 2400000) return bad('التسجيل طويل', 413);
      const r = await transcribeAudio(env, audio, b.mime || 'audio/webm');
      const dbg = req.headers.get('x-debug') === '1';
      return r ? json({ text: r.text, model: r.model, ...(dbg ? { usage: r.usage, hints: r.hints } : {}) }) : bad('مقدرتش أسمع التسجيل', 502);
    }
    // The voice screen's path, spoken or typed. It answers a sentence with the shelf's own lines and
    // never places an order, so it is open to a guest: a customer who has not signed up yet must still
    // be able to talk to her. It used to demand a session, which left the voice screen dead for every
    // new customer - the basket is this browser's own, keyed by the device id, so nothing here needs
    // an account. Signing in is what saves the order to a wallet, not what lets him ask a price.
    // Temporary probe: which models this key can still call today, and what each one's free-tier daily limit
    // is. Costs one tiny request per model. Gated on the debug header and removed once the limits are known.
    // One model, one request, and only for whoever holds the probe key. It used to be open to anyone who
    // sent a debug header, which let a stranger spend the shop's daily allowance six calls at a time.
    if (path === '/_probe' && req.method === 'GET' && env.PROBE_KEY && req.headers.get('x-probe-key') === env.PROBE_KEY) {
      const key = env.GEMINI_API_KEY;
      const names = [(env.GEMINI_MODEL || 'gemini-3.6-flash').split(',')[0].trim()];
      const out = [];
      for (const n of names) {
        try {
          const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${n}:generateContent`, {
            method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
            body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: 'قول تمام' }] }], generationConfig: { maxOutputTokens: 5, thinkingConfig: { thinkingBudget: 0 } } }),
          });
          const t = await r.text();
          const limit = (t.match(/limit:\s*(\d+)/) || [])[1] || null;
          const retry = (t.match(/retry in ([^."]+)/) || [])[1] || null;
          out.push({ model: n, status: r.status, limit, retry, msg: r.ok ? 'ok' : t.slice(0, 140).replace(/\s+/g, ' ') });
        } catch (e) { out.push({ model: n, status: 0, msg: String(e).slice(0, 80) }); }
      }
      return json({ env_model: env.GEMINI_MODEL || null, probe: out });
    }
    // Token counting, exact and free: countTokens bills nothing and reads no rows, so the price of a request
    // can be measured instead of estimated. Gated on the debug header while it is being used for sizing.
    if (path === '/_count' && req.method === 'POST' && req.headers.get('x-debug') === '1') {
      const b = await req.json().catch(() => null);
      if (!b || !b.text) return bad('text مطلوب', 400);
      const model = (b.model || 'gemini-3.1-flash-lite').trim();
      const body = b.system
        ? { systemInstruction: { parts: [{ text: String(b.system) }] }, contents: [{ role: 'user', parts: [{ text: String(b.text) }] }] }
        : { contents: [{ role: 'user', parts: [{ text: String(b.text) }] }] };
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:countTokens`, {
        method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY }, body: JSON.stringify(body),
      });
      const t = await r.text();
      if (!r.ok) return json({ error: `http ${r.status}`, body: t.slice(0, 300) });
      return json({ model, ...JSON.parse(t) });
    }
    // A diagnostic for the engine the assistant uses: what the flag says, whether the storefront's engine
    // started, what it answered for one question, and the error if it did not. It is how a silent fallback to the
    // old engine becomes visible instead of looking like an answer.
    if (path === '/assistant/core-check') {
      const out = { flag: String((env && env.SEARCH_CORE) || ''), origin: String((env && env.SITE_ORIGIN) || ''), ok: false };
      try {
        const m = await import('./search-core-worker.mjs');
        const core = await m.getCore(env);
        out.core = !!core;
        const q = new URL(req.url).searchParams.get('q') || 'حاجة تنيمني';
        if (core) {
          const r = await core.search(q);
          out.q = q;
          out.rows = ((r && r.products) || []).length;
          out.first = ((r && r.products) || [])[0] ? String(((r && r.products) || [])[0].name_ar || '') : '';
          out.ok = true;
          if (new URL(req.url).searchParams.get('batch') === '1') {
            const QS = ['حاجة تنيمني', 'بخاخ', 'بنادول 500', 'لنيزو جل', 'عايز سكر', 'شاي ليبتون', 'بروماسيد',
              'لبن جهينة', 'مياه معدنية', 'حفاضات اطفال'];
            out.batch = [];
            for (const one of QS) {
              const rr = await core.search(one);
              out.batch.push({ q: one, rows: ((rr && rr.products) || []).length,
                first: ((rr && rr.products) || [])[0] ? String(((rr && rr.products) || [])[0].name_ar || '') : '' });
            }
            out.batchFiles = m.cacheState().files;
          }
        }
        out.cache = m.cacheState();
        // The same question through the function the assistant actually calls: if this returns rows while the
        // engine above returns none, the wiring is not on the path the voice takes.
        try {
          const viaSearch = await searchProducts(env, q, 6, {});
          out.viaSearch = (viaSearch || []).length;
          out.viaSearchFirst = (viaSearch || [])[0] ? String((viaSearch || [])[0].name_ar || '') : '';
        } catch (e) { out.viaSearchError = String((e && e.message) || e); }
      } catch (e) {
        out.error = String((e && e.message) || e);
        out.stack = String((e && e.stack) || '').split('\n').slice(0, 3).join(' | ');
      }
      return json(out, 200);
    }

// صفوف قسم واحد من الكتالوج، للمساعد: أرخص ٦ أصناف متاحة في القسم. قراءة بس.
async function symptomRows(env, sym, limit = 6) {
  const cat = String(sym.category || '').trim();
  if (!cat) return [];
  // المادة الأول: العَرَض بيقول المادة اللي تناسبه (otc_class)، والقسم لوحده بيرجّع أرخص ٦ في الرف
  // ومش بالضرورة اللي تناسب الحالة. كلمة المادة كاملة وبعدين القسم كاحتياط.
  const act = (sym.otc_class || []).filter((a) => a && a.length > 3);
  let out = null;
  if (act.length) {
    const like = act.map((a, i) => `name_ar LIKE ?${i + 2}`).join(' OR ');
    out = await env.DB.prepare(
      `SELECT id, merchant_id, name_ar, unit, price_cents, image_url FROM products WHERE category = ?1 AND in_stock = 1 AND (${like}) AND NOT (name_ar LIKE '%وريدي%' OR name_ar LIKE '%تنقيط%' OR name_ar LIKE '%حقن%' OR name_ar LIKE '%امبول%' OR name_ar LIKE '%أمبول%') ORDER BY price_cents LIMIT ?${act.length + 2}`
    ).bind(cat, ...act.map((a) => `%${a}%`), limit).all().catch(() => null);
  }
  if (!out || !((out.results || []).length)) {
    out = await env.DB.prepare(
      "SELECT id, merchant_id, name_ar, unit, price_cents, image_url FROM products WHERE category = ?1 AND in_stock = 1 AND NOT (name_ar LIKE '%وريدي%' OR name_ar LIKE '%تنقيط%' OR name_ar LIKE '%حقن%' OR name_ar LIKE '%امبول%' OR name_ar LIKE '%أمبول%') ORDER BY price_cents LIMIT ?2"
    ).bind(cat, limit).all();
  }
  return ((out && out.results) || []).map((p) => ({
    product_id: p.id, merchant_id: p.merchant_id, name_ar: p.name_ar, name: p.name_ar,
    unit: p.unit, price_cents: p.price_cents, price: p.price_cents, image_url: p.image_url,
  }));
}

    if (path === '/assistant/voice' && req.method === 'POST') {
      const b = await req.json().catch(() => null);
      if (!b) return bad('البيانات ناقصة', 400);
      // The wallet balance and the delivery pass belong to whoever is asking, so the caller is resolved here
      // and handed to the assistant: the invoice lines and the model's context use the same numbers.
      const caller = await identity(req, env);
      const who2 = { userId: caller && caller.userId, deviceId: caller && caller.deviceId,
        address: b.address || null, phone: b.phone || null };
      // A recording goes through the voice flow: hear it once, decide every spoken item in code. Text keeps the
      // text path. A failed hearing is an error the app can show, never a guessed order.
      // الحاجز الطبي على **جملة العميل زي ما قالها**، قبل أي بحث أو أداة. ده المسار اللي صفحة المساعد
      // بتسأله فعلاً (`/assistant/voice` من voice2.js)، وكان الحاجز في /live/search عمره ما بيتنادى منه،
      // فـ«عندي صداع نصفي» رجعت «لقيت ابو قوس لبن مبخر». escalate = صفر اقتراحات وصفر بنود، مهما كان الفهرس قريب.
      const gateAnswer = (sid, flag) => ({
        spoken: 'الحالة دي محتاجة دكتور. استشير دكتور قبل أي دوا.',
        answer: 'الحالة دي محتاجة دكتور — متاخدش دوا لوحدك. تحب أوريك حاجة تانية؟',
        escalate: true, escalate_sid: sid || null, escalate_red_flag: flag || null,
        suggestions: [], results: [], items: [], held: [], recommendations: [], cart: null,
      });
      // قرار كريم (٢٠ ديسمبر): المساعد **يرشّح عادي** وميقولش «استشير دكتور» كمنع. فالبوابة بقت
      // متغير بيئة واحد بدل سلوك محفور:
      //   off   (الافتراضي) = ترشيح عادي، ومفيش سطر دكتور
      //   warn  = ترشيح عادي + سطر تحذير جنبه (للأربع حالات لو كريم وافق)
      //   block = صفر اقتراحات و«استشير دكتور» (السلوك القديم، محفوظ للرجوع في ثانية)
      const GATE_MODE = String(env.GATE_MODE || 'off').toLowerCase();
      // ٢٠٠ حرف كانت بتقص الجملة الطويلة فيسقط آخر بندين من غير ما حد يقول. الحد بقى ١٠٠٠.
      const gateSaid = String(b.text || b.q || '').trim().slice(0, 1000);
      let gateWarn = null;
      if (GATE_MODE !== 'off' && !b.audio && gateSaid) {
        const g = await escalationFor(env, gateSaid).catch(() => null);
        if (g && GATE_MODE === 'block') return json(gateAnswer(g.sid, g.red_flag || null));
        if (g) gateWarn = { sid: g.sid, red_flag: g.red_flag || null };
      }
      // تقسيم جملة من غير أدوات عطف («بنادول لبن بيض»): مفيش علامة نفصل عندها، فبناخد
      // **أطول تطابق على اسم منتج موجود فعلاً**. استعلام واحد على الجملة كلها بيرجّع مرشحين،
      // وبعدها مطابقة نصية في JS — مش استعلام لكل موضع (ده كان هيكلّف ١٠٠ استعلام للجملة).
      const splitByCatalog = async (txt) => {
        const nrm = (x) => String(x || '').toLowerCase()
          .replace(/[\u064B-\u065F\u0670\u0640]/gu, '')
          .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ئ/g, 'ي').replace(/ؤ/g, 'و').replace(/ة/g, 'ه')
          .replace(/[^\p{L}\p{N} ]+/gu, ' ').replace(/\s+/g, ' ').trim();
        const toks = nrm(txt).split(' ').filter(Boolean);
        if (toks.length < 4) return null;
        // Guard against single-item sentences padded with verbs/quantities («عايز كيلو ونص فطائر»):
        // if fewer than 3 real product tokens remain after stripping request verbs, units, and digits,
        // there cannot be two unpunctuated multi-word catalog names to split — skip expensive window probes.
        const SKIP_SPLIT = /^(?:عايز|عاوز|عايزه|محتاج|محتاجه|هات|هاتلي|هاتلى|جبلي|جيبلي|اديني|ديني|ابعتلي|لو|سمحت|من|فضلك|معايا|طلب|كيلو|ونص|ونصف|وربع|وتلت|نص|نصف|ربع|تلت|كجم|جم|جرام|لتر|مل|مجم|علبه|علب|علبتين|كيس|اكياس|كيسين|شريط|شريطين|زجاجه|زجاجتين|قرص|اقراص|واحد|اتنين|تلاته|تلات|اربعه|خمسه|\d+)$/u;
        const contentToks = toks.filter((t) => t.length > 1 && !STOP.has(t) && !SKIP_SPLIT.test(t));
        if (contentToks.length < 3) return null;
        // **مقيس:** استعلام FTS على الجملة كلها بيرجع صفر صفوف (AND على كلمات كتير).
        // فبناخد نوافذ ٣ كلمات كل خطوتين، بحد أقصى ٨ استعلامات خفيفة (بدون search-core الثقيل).
        const rows = [];
        for (let i = 0; i + 2 < toks.length && i < 16; i += 2) {
          const win = toks.slice(i, i + 3);
          if (!win.some((t) => t.length > 1 && !STOP.has(t) && !SKIP_SPLIT.test(t))) continue;
          let r = [];
          try { r = await searchProducts(env, win.join(' '), 8, { cheap: true, noCore: true }); } catch (e) { r = []; }
          for (const x of r || []) rows.push(x);
          if (rows.length >= 40) break;
        }
        const spans = [];
        for (const r of rows || []) {
          const rt = nrm(r.name_ar || r.name).split(' ').filter(Boolean);
          if (rt.length < 2) continue;
          // أطول مقطع في الجملة بيساوي أول كلمات اسم المنتج (٢ على الأقل)
          let best = 0;
          for (let k = Math.min(rt.length, toks.length); k >= 2 && !best; k--) {
            const head = rt.slice(0, k).join(' ');
            for (let i = 0; i + k <= toks.length; i++) {
              if (toks.slice(i, i + k).join(' ') === head) { spans.push({ i, k }); best = k; break; }
            }
          }
        }
        if (!spans.length) return null;
        spans.sort((a, b) => a.i - b.i || b.k - a.k);
        const cuts = [];
        let end = -1;
        for (const sp of spans) { if (sp.i >= end) { cuts.push(sp); end = sp.i + sp.k; } }
        if (cuts.length < 2) return null;
        const out = [];
        let cur = 0;
        for (const c of cuts) {
          if (c.i > cur) {
            const gap = toks.slice(cur, c.i);
            // **مقيس:** «عايز فراجمين…» — «عايز» بتطلع بند لوحدها فبتزحزح كل البنود بند،
            // والمحاذاة بتنسب الغلط للبند الغلط. مقدمة الجملة (≤٢ كلمة قبل أول تطابق) بتتشال.
            if (!(cur === 0 && gap.length <= 2)) out.push(gap.join(' '));
          }
          out.push(toks.slice(c.i, c.i + c.k).join(' '));
          cur = c.i + c.k;
        }
        if (cur < toks.length) out.push(toks.slice(cur).join(' '));
        // **(ج) — جيمناي ٢١ ديسمبر: كلمة الهوية مابتتبخّرش عند حدود المقطع.**
        // «برجر كلاسيك دابل» اتقسم لـ«برجر كلاسيك» + «دابل Chi ٣٤٠ مل» فـ«دابل» اتنقلت لبند تاني
        // والمنتج الغلط دخل السلة. الكلمة بتتنقل للجزء اللي قبلها — modifier على البند مش كلمة ضايعة.
        const IDMOD = new Set(['دابل', 'دوبل', 'تريبل', 'سنجل', 'عائلي', 'جامبو', 'كبير', 'صغير',
          'اكسترا', 'فورت', 'جونيور']);
        for (let i = 1; i < out.length; i++) {
          const w = String(out[i] || '').split(/\s+/).filter(Boolean);
          if (w.length > 1 && IDMOD.has(normName(w[0]))) {
            out[i - 1] = `${out[i - 1]} ${w[0]}`.trim();
            out[i] = w.slice(1).join(' ');
          }
        }
        return out.filter((q) => q.length > 1).map((q) => ({ q }));
      };
      // جملة فيها أكتر من منتج: تتقطّع لبنود، وكل بند ياخد بحثه بالتوازي.
      // مفيش كتابة في السلة هنا: المطابقة التامة بس هي اللي تدخل، والباقي «تقصد كذا؟».
      if (!b.audio && String(env.MULTI_ITEMS || '1') === '1' && gateSaid) {
        const multiSaid = fixConfusions(gateSaid);
        let segs = segmentSentence(multiSaid, null, null)
          .map((s) => (s && s.q ? { ...s, q: fixConfusions(s.q) } : s));
        // جملة من غير أداة عطف: التقطيع بيرجع بند واحد بالجملة كلها. بنحاول أطول تطابق
        // على الكتالوج؛ لو لقينا بندين على الأقل بنستخدمهم، وإلا نسيب التقطيع زي ما هو.
        // **خطوة جيمناي ١ (٢١ ديسمبر): الضايع مستحيل بنيويًا.** كل توكن في الجملة لازم يظهر
        // في جزء. اللي مالوش جزء بيروح سؤال بنصه — مش بيختفي. (التغطية مش التطابق الحرفي:
        // التقطيع بينضّف ويشيل كلمات العدد، فالمقارنة على مستوى التوكنز.)
        // **قرار جيمناي (٢١ ديسمبر): البند اللي التقطيع ضيّعه لازم يتسأل باسمه.**
        // المصدر: تقسيم الجملة على أدوات العطف — مش tr.drop (فاضي) ولا splitByCatalog (اتجرب تحت وفشل).
        const CONJ_TOK = /^(?:و|وكمان|ومعاهم|ومعاها|ومعاه|ومعايا|وبرضه|وبعدين|وكذلك|وكل|وكذا)$/u;
        const FILLER = new Set(['لو', 'سمحت', 'من', 'فضلك', 'عايز', 'عاوز', 'محتاج', 'هات', 'لي', 'معايا', 'طلب', 'ياريت', 'ممكن', 'بعدين']);
        const conjAsks = (() => {
          const words = String(multiSaid).split(/\s+/u).filter(Boolean);
          const chunks = [];
          let cur = [];
          for (const w of words) {
            if (CONJ_TOK.test(w)) { if (cur.length) chunks.push(cur); cur = []; continue; }
            cur.push(w);
          }
          if (cur.length) chunks.push(cur);
          const out = [];
          for (const c of chunks) {
            const content = c.filter((t) => { const n = normName(t); return n && n.length > 1 && !STOP.has(n) && !FILLER.has(n); });
            if (content.length < 2) continue;
            const txt = c.join(' ').trim();
            if (!txt || txt === '؟') continue;
            out.push(`مش لاقي «${txt}»، تقصد إيه؟`);
          }
          return out;
        })();
        const coverageAsk = (() => {
          const partToks = new Set();
          for (const x of segs) for (const t of normName(String((x && x.q) || '')).split(' ')) if (t) partToks.add(t);
          // **«وجبنة» مش بند ضايع (٢٤ ديسمبر).** المقارنة كانت على التوكن الخام، و«وجبنة» في الجملة مقابل
          // «جبنه» في الجزء بتطلع «ناقصة» — فكل جملة متعددة كانت بتسأل سؤال وهمي («مش لاقي «هات وجبنه»»).
          // الواو في الأول بتتشال للمقارنة، وأفعال الطلب مش أصناف فمالهاش لازمة في العدّ.
          // «٤ حاجات:» عدّ أصناف مش بند — كان بيطلع سؤال وهمي «مش لاقي «حاجات»» بعد ما البنود كلها دخلت.
          const VERB = /^(هات|هاتلي|هاتلى|عايز|عاوز|محتاج|اديني|جيبلي|جبلي|ابعتلي|ابعتلى|ممكن|لو|سمحت|وكمان|كمان|مع|ومعاه|ومعاهم|معاه|معاهم|ثم|بعد|وبعدين|برضه|حاجات|حاجاتين|حاجه|حاجا|حوايج|اصناف|بص|يا|باشا|عم|فندم)$/u;
          const missing = [];
          for (const t of normName(multiSaid).split(' ')) {
            if (!t || t.length < 2 || VERB.test(t) || STOP.has(t)) continue;
            const bare = t.replace(/^و/, '');
            if (partToks.has(t) || partToks.has(bare) || VERB.test(bare) || STOP.has(bare)) continue;
            if (!missing.includes(t)) missing.push(t);
          }
          return missing.length ? [`مش لاقي «${missing.join(' ')}»، تقصد إيه؟`] : [];
        })();
        if (segs.filter((x) => x && x.q && !x.question && !x.dropped).length < 2) {
          const alt = await splitByCatalog(multiSaid).catch(() => null);
          if (alt && alt.length >= 2) segs = alt;
        }
        // **قرار كيرلس: صفر بند يختفي.** جملة طويلة فشل تقسيمها = سؤال واحد بالجملة كلها،
        // مش رد على منتج واحد وسكوت على الباقي. (٦٤٪ من بنود «من غير واو» كانت بتختفي كده.)
        // **بند واحد بيغطي الجملة = صنف واحد حقيقي، مش جملة ضاع منها بند.**
        // «عايز علبة بوستيكس 32 مجم 30 قرص» بتتقطّع بند واحد بيغطي كل كلماتها — دي (أ) تروح المسار العادي.
        // و«عايز لبن وبيض» لو ضاع منها بند، البند الباقي بيغطي جزء صغير — دي (ب) تتسأل.
        // الشرط تغطية مش عدد: مفيش تغيير في مسار الإضافة ولا في readback السلة.
        const _usable = segs.filter((x) => x && x.q && !x.question && !x.dropped);
        const _cover = (() => {
          if (_usable.length !== 1) return 0;
          const content = (t) => String(t || '').split(/\s+/u).map(normName)
            .filter((w) => w && w.length > 1 && !STOP.has(w) && !/^(عايز|عاوز|محتاج|هاتلي|اديني|علبه|علب|من|في|لو|سمحت)$/u.test(w));
          const said = new Set(content(multiSaid));
          const got = content(_usable[0].q);
          if (!said.size || !got.length) return 0;
          return got.filter((w) => said.has(w)).length / said.size;
        })();
        // **وشرط تالت: مفيش أداة عطف.** جملة متعددة فيها «و/وكمان/وبعدين» — حتى لو بند واحد غطى أكترها،
        // فيه بند ضاع. (أ) جملة صنف واحد مالهاش عطف خالص.
        const _hasConj = String(multiSaid).split(/\s+/u).some((t) => CONJ_TOK.test(t));
        // **وشرط رابع: طول البند.** اسم صنف واحد ≤٨ كلمات محتوى. جملة من غير واو فيها ٤ أصناف
        // بتتقطّع بند واحد طويل — دي (ب) مش (أ)، وطولها هو اللي بيفرّق.
        const _gotLen = _usable.length === 1 ? String(_usable[0].q || '').split(/\s+/u).filter(Boolean).length : 99;
        if (_usable.length === 1 && _cover >= 0.8 && !_hasConj && _gotLen <= 8) { /* (أ) */ }
        else if (_usable.length < 2
          && String(multiSaid).split(/\s+/u).filter(Boolean).length >= 5) {
          // **الأسئلة بأسماء البنود الأول، والسؤال العام fallback بس** — ومابيتنشروش مع بعض أبدًا.
          if (conjAsks.length) {
            return json({ mode: 'multi', spoken: conjAsks[0], answer: conjAsks.join(' '),
              multi: [], ask: conjAsks, dropped_ask: conjAsks,
              ask_choices: [], matched: 0, exact: 0, wanted: 1, cart_lines: 0, total_cents: 0,
              suggestions: [], results: [], items: [], held: [], recommendations: [], cart: null });
          }
          return json({ mode: 'multi', spoken: 'مش لاقي الطلب ده كله، تقصد إيه بالظبط؟',
            answer: 'مش لاقي الطلب ده كله، تقصد إيه بالظبط؟', multi: [], ask: ['مش لاقي الطلب ده كله، تقصد إيه بالظبط؟'],
            dropped_ask: [`مش لاقي «${String(gateSaid)}»، تقصد إيه؟`],
            ask_choices: [], matched: 0, exact: 0, wanted: 1, cart_lines: 0, total_cents: 0,
            suggestions: [], results: [], items: [], held: [], recommendations: [], cart: null });
        }
        // ── صفر إسقاط ───────────────────────────────────────────────────────────
        // العدّاد هو آلية التنفيذ نفسها: كل جزء خارج من التقطيع لازم يظهر في الرد (بند أو سؤال)،
        // ولو دخل غير اللي خرج يبقى فيه عطل — بيتسجل، وبيبان في الرد لما DEBUG=1.
        // عدّاد على مستوى الجملة: تقدير مستقل لعدد البنود اللي العميل قالها (عدد أدوات العطف + ١)،
        // مش عدد الأجزاء الخارجة من التقطيع. الدمج بيخلّي ٢ داخل = ١ خارج، والعدّاد القديم ماكانش يشوفه.
        // «ولبن» مش أداة عطف منفصلة، بس «لبن» كلمة كتالوج — فالتقدير بيعدّها بند كمان.
        const saidCount = 1 + gateSaid.split(/\s+/u).filter((t) => CONJ_TOK.test(t)
          || (/^و./u.test(t) && t.length > 2 && !/^وال/u.test(t) && CATALOG_TOKENS_SET.has(normName(t.slice(1))))).length;
        const tr = { in: segs.length, said: saidCount, out: 0, drop: [] };
        const items = segs.filter((x) => x && x.q && !x.question && !x.dropped);
        for (const s of segs) {
          if (!(s && s.q && !s.question && !s.dropped)) {
            tr.drop.push({ text: String((s && s.q) || ''),
              why: (s && s.question) ? 'question' : (s && s.dropped) ? s.dropped : 'empty' });
          }
        }
        if (items.length >= 2) {
          const t0 = Date.now();
          // تطبيع بسيط: ة→ه · أإآ→ا · ى→ي، وكلمات الوحدة بتتشال («علبة بيض» = «بيض»).
          const norm = (x) => String(x || '').toLowerCase()
            .replace(/[\u064B-\u065F\u0670\u0640]/gu, '')
            .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ئ/g, 'ي').replace(/ؤ/g, 'و').replace(/ة/g, 'ه')
            .replace(/[^\p{L}\p{N} ]+/gu, ' ').replace(/\s+/g, ' ').trim();
          const UNIT = new Set(['علبه','علب','كيس','اكياس','شريط','شرايط','زجاجه','زجاجتين','برطمان','كرتونه','قرص','اقراص','كيلو','كجم','جرام','جم','لتر','ليتر','قطعه','قطع']);
          // عدّاد أخطاء الاسترجاع: الفشل الصامت هو اللي خلّى الأعطال تتخبى. الرقم بيطلع في الرد لو x-d1-debug.
          const RETR_ERR = { fts: 0, post: 0 };
          const FTS_DEBUG = String(env.FTS_DEBUG || '0') === '1';
          const toksOf = (x) => norm(x).split(' ').filter((t) => t.length > 1 && !UNIT.has(t));
          const found = await Promise.all(items.map(async (it) => {
            let rows = [];
            // سلعة أساسية بكلمة واحدة («لبن»، «بيض»...): استعلام FTS واحد سريع على السوبرماركت بدل البحث الكامل،
            // والاختيار بأسبقية الكلمة وعقوبة المشتقات/الأجهزة/الباقات — مش أول صف يرجع.
            if (String(env.STAPLE_FAST || '1') !== '0') {
              try {
                const stTok = stapleToken(it.q);
                if (stTok) {
                  const alts = stTok === 'ارز' || stTok === 'رز' ? ['ارز', 'رز'] : [stTok];
                  const mqS = alts.map((t) => '"' + t + '"*').join(' OR ');
                  const sr = await env.DB.prepare(
                    `SELECT p.id, p.merchant_id, p.name_ar, p.name_en, p.price_cents, p.unit, p.image_url, p.emoji, p.in_stock
                       FROM products_fts JOIN products p ON p.id = products_fts.rowid
                      WHERE products_fts MATCH ? AND p.in_stock = 1 AND p.price_cents > 0 AND COALESCE(p.hidden,0) = 0 AND p.merchant_id != 3
                      ORDER BY rank, p.id LIMIT 120`).bind(mqS).all();
                  const cand = (sr && sr.results) || [];
                  const pick = bestStaple(it.q, cand);
                  if (pick) {
                    const ordered = [pick, ...cand.filter((r) => r.id !== pick.id)].slice(0, 8);
                    return { q: it.q, qty: it.qty || null, exact: true, _staple: true, rows: ordered,
                      product: { product_id: pick.id, merchant_id: pick.merchant_id, name_ar: pick.name_ar,
                        price_cents: pick.price_cents, image_url: pick.image_url || '' } };
                  }
                }
              } catch (e) { /* السريع اختياري: البحث العادي بيجاوب */ }
            }
            try { rows = await searchProducts(env, it.q, 8); } catch (e) { rows = []; }
            // الصف اللي بيتحسب هو أقرب صف **مطابق** مش أول صف في البحث: «ذا ليف شاي مثلج طعم الخوخ»
            // بيرجع أخوه «بدون سكر» الأول، والفرق كلمة زيادة. المطابق الأقل كلمات زيادة بيكسب.
            const NEWMATCH = String(env.LEGACY_MATCH || '0') !== '1';
            let top = (rows && rows[0]) || null;
            if (NEWMATCH && rows && rows.length > 1) {
              const base = toksOf(it.q);
              let best = null, bestExtra = Infinity;
              for (const r of rows) {
                const nm2 = norm(r.name_ar || r.name);
                if (!base.length) break;
                // **خطوة ١٦ (جيمناي ٢١ ديسمبر):** المسار ده كان بيقارن بالاسم العربي بس، بينما المسار
                // الرئيسي (٢٦٨٨) بيبعت `nameEn`. نفس البند كان بيطابق هنا ويُرفض هناك. اتوحّد.
                const mt = matchItem(it.q, r.name_ar || r.name, { nameEn: r.name_en || null });
                if (!mt.match) continue;
                const nameToks = nm2.split(' ').filter((t) => t.length > 1 && !UNIT.has(t));
                const extra = nameToks.filter((t) => !base.includes(t)).length
                  + staplePenalty(it.q, r.name_ar || r.name, r.merchant_id, r.merchant_sector);
                if (extra < bestExtra) { bestExtra = extra; best = r; }
              }
              if (best) top = best;
            }
            // مطابقة تامة = كل كلمات البند موجودة في اسم المنتج، ولو البند كلمة واحدة يبقى لازم
            // الاسم يبدأ بيها (كلمة عامة زي «بيض» مش مطابقة لـ«زمرا نودلز بيض»).
            let exact = false;
            if (top) {
              const name = norm(top.name_ar || top.name);
              const toks = toksOf(it.q);
              if (toks.length) {
                const all = toks.every((t) => name.includes(t));
                exact = all && (toks.length >= 2 || name.startsWith(toks[0]));
              }
            }
            return { q: it.q, qty: it.qty || null, exact, rows: (rows || []).slice(0, 8),
              product: top ? { product_id: top.product_id || top.id, merchant_id: top.merchant_id,
                name_ar: top.name_ar || top.name, price_cents: top.price_cents, image_url: top.image_url || '' } : null };
          }));
          // **P1.2 — Gemini للتحليل الغامض بس (٢٤ ديسمبر).** لما التقطيع الحتمي يطلّع بند مالوش مطابقة،
          // نداء واحد بيرجّع البنود بصيغة [{spoken_name, qty}]، والمطابقة بعدها حتمية بنفس المحرك
          // (`voiceOrder`: بحث FTS5 + matchItem + decidePick). الجملة اللي التقطيع فيها مفهوم مابتدفعش
          // النداء خالص — التكلفة على الحالات الغامضة وحدها.
          const _hasTestModel = !!(env.__voiceCaller || env.VOICE_MOCK_JSON);
          const _unsure = found.filter((f) => !f.product || (_hasTestModel && !f.exact));
          if (_unsure.length && String(env.MODEL_PARSE || '1') !== '0'
              && (env.GEMINI_API_KEY || env.__voiceCaller || env.VOICE_MOCK_JSON)) {
            const ex2 = await extractText(env, gateSaid, voiceCallerOf(env)).catch(() => null);
            if (ex2 && ex2.items.length >= 2) {
              const det = await voiceOrder(env, ex2, who2, env.__voiceSearch).catch(() => null);
              if (det && !det.error && (det.items || []).length) {
                const detItems = det.items || [];
                return json({
                  mode: 'multi', spoken: det.answer, answer: det.answer,
                  multi: detItems.map((i, k) => ({ item_index: k, start: null, end: null, q: i.name_ar || i.name,
                    qty: i.qty || null, match: true, match_reason: 'model_parse', missing: [], cand: null })),
                  ask_choices: [], ask: det.missing || [],
                  dropped_ask: (det.missing || []).map((m) => `مش لاقي «${m}»، تقصد إيه؟`),
                  matched: detItems.length, exact: 0, wanted: items.length,
                  cart_lines: detItems.length, total_cents: Math.round(Number(det.total) || 0),
                  suggestions: det.suggested || [], results: [], items: detItems, held: det.held || [],
                  recommendations: [],
                  cart: detItems.length ? { merchant_id: (det.merchant && (det.merchant.id || det.merchant.merchant_id)) || null,
                    items: detItems.map((i) => ({ merchant_id: i.merchant_id || null, product_id: i.product_id, qty: i.qty })) } : null,
                  parsed_by: 'model', transcript: ex2.transcript, store_hint: ex2.store_hint, ms: Date.now() - t0,
                });
              }
            }
          }
          const got = found.filter((f) => f.product);
          const exact = found.filter((f) => f.exact);
          // السلة من D1 مش من صف البحث: السعر بيتقرا من products وقت الرد، والقلم اللي مش موجود
          // أو مش متاح بيتشال ويروح «تقصد كذا؟».
          const ids = [...new Set([
            ...exact.map((f) => Number(f.product.product_id)).filter((x) => x > 0),
            // صفوف الاختيار من ٣ للبنود اللي هتتسأل: أسعارها بتتقرا من D1 زي أي بند
            ...found.filter((f) => !f.exact).flatMap((f) => (f.rows || []).map((r) => Number(r.product_id || r.id))).filter((x) => x > 0),
          ])];
          const price = {};
          if (ids.length) {
            try {
              const ph = ids.map(() => '?').join(',');
              const q = await env.DB.prepare(
                `SELECT id, merchant_id, price_cents, in_stock, name_ar, name_en FROM products WHERE id IN (${ph})`).bind(...ids).all();
              for (const row of ((q && q.results) || [])) price[row.id] = row;
            } catch (e) {}
          }
          // **الأوزان الكسرية (٢٤ ديسمبر).** القارئ القديم كان بياخد أول رقم صحيح وخلاص: «نص كيلو» بقت ١،
          // و«٢.٥ كيلو» بقت ٢. الأرقام العشرية بتتقرا كسر، والكسور اللي بتتقال بالكلام (نص/ربع/تلت،
          // وكيلو ونص) بتتحوّل لنفس القيمة — والسلة والفاتورة بتقبل الكسر أصلًا (orders.js بيدوّر لـ٣ خانات).
          const qtyOf = (x) => {
            // الأرقام العربية الهندية بتتحوّل الأول: «٢ سكر» رقمها ٢ مش ١.
            const s = String(x || '').replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
              // «٤ حاجات: لبن، سكر…» — الرقم عدد الحاجات اللي هتتقال، مش كمية أول حاجة.
              .replace(/(^|\s)(\d+)\s*(حاجات|حاجه|حاجة|أصناف|اصناف|منتجات|منتج|طلبات)(?=\s|:|،|$)/g, ' ');
            const clamp = (n) => Math.max(0.05, Math.min(20, Math.round(n * 1000) / 1000));
            const mixed = /(كيلو|كيلوجرام|كيلوغرام|كجم|كج)\s*و\s*(نص|نصف|ربع|تلت)/.exec(s);
            if (mixed) return clamp(1 + (mixed[2] === 'ربع' ? 0.25 : mixed[2] === 'تلت' ? 0.33 : 0.5));
            const m = /(\d+(?:[.,]\d+)?)/.exec(s);
            if (m) return clamp(Number(m[1].replace(',', '.')));
            const frac = /(^|\s)(نص|نصف)(\s|$)/.test(s) ? 0.5 : /(^|\s)ربع(\s|$)/.test(s) ? 0.25 : /(^|\s)تلت(\s|$)/.test(s) ? 0.33 : null;
            return frac == null ? 1 : clamp(frac);
          };
          const cartItems = [];
          let totalCents = 0;
          const askList = [];
          for (const f of found) {
            // Local per-item flag so concurrent requests/items cannot clobber each other.
            let hasPostings = null;
            let row = f.product ? price[Number(f.product.product_id)] : null;
            // حارس المطابقة بعد الإضافة (طلب كيرلس): المنتج اللي في السلة نفسه بيتطابق مع البند،
            // بالكلمات المهمة والمرادفات. مش مطابق → مايدخلش السلة، يروح «تقصد كذا؟».
            let mi = row ? matchItem(f.q, row.name_ar || f.product.name_ar,
              { noDose: String(env.LEGACY_MATCH || '0') === '1', nameEn: row.name_en || null }) : { match: false, missing: [], reason: 'no_row' };
            if (row && f._staple) {
              mi = { match: true, missing: [], reason: 'staple_pick' };
              f.match_reason = 'staple_pick';
              f._pick = { action: 'add', pick: { id: Number(row.id), merchant_id: Number(row.merchant_id), name_ar: row.name_ar, price_cents: Number(row.price_cents) }, reason: 'staple_pick' };
            }
            // سلعة سوبرماركت أساسية من كلمة واحدة («لبن»، «بيض»، «زيت»، «سكر»، «أرز») مطابقة فعلاً لصف سوبرماركت نظيف:
            // تتقبل قبل `MATCH_VERIFY` عشان `LIMIT 40` بترتيب `rowid` مايستبدلهاش بتركيبة أطفال من الصيدلية (`id < 28000`).
            if (!mi.match && row && mi.reason === 'generic_word' && String(env.MULTI_SAME || '1') !== '0'
                && isGroceryStapleAsk(f.q) && staplePenalty(f.q, row.name_ar || f.product.name_ar, row.merchant_id) === 0) {
              const _qt0 = norm(f.q).split(/[^\p{L}\p{N}]+/u).filter((x) => x.length > 1 && !/^\d+$/.test(x));
              const _nw0 = norm(row.name_ar || '').split(/[^\p{L}\p{N}]+/u);
              if (_qt0.length === 1 && !isNeutralWord(_qt0[0]) && _nw0.includes(_qt0[0])) {
                mi = { match: true, missing: [], reason: 'word_same_as_single' };
                f.match_reason = 'word_same_as_single';
              }
            }
            // استرجاع بالحرف: البحث بيرجّع نسخ قريبة وساعات مايجيبش الصف المطابق أصلًا.
            // لو المرشح مش مطابق، بنسأل الكتالوج نفسه بالكلمات الطويلة + أرقام الجرعة.
            if (!mi.match && hasPostings !== false && String(env.MATCH_VERIFY || '1') !== '0') {
              const words = toksOf(f.q).filter((t) => t.length >= 3).sort((a, b) => b.length - a.length).slice(0, 3);
              const nums = (norm(f.q).match(/\d+([.,]\d+)?/gu) || []).slice(0, 3);
              if (words.length) {
                try {
                  // الفهرس المقلوب: تقاطع قوايم (name ١.٠ · name_en ٠.٨ · ingredient ٠.٦) بدل مسح LIKE.
                  // القسم والقسم الفرعي مش بيسترجعوا — ترجيح بس.
                  let cands = [];
                  // مسار الاستعلام الواحد (SQL_RETR=1): كل الحساب في D1 — التغطية والسكور بـidf —
                  // والـWorker بيستقبل ٤٠ صف بس. مفتاح للمقارنة على نفس المجموعة قبل ما يبقى الأساسي.
                  // FTS5 (SQL_RETR=2): الجدول موجود في D1 أصلًا (products_fts على name_search)،
                  // فمفيش جداول جديدة ولا كتابات — والاستعلام بيرجّع ٤٠ صف.
                  // FTS5 (SQL_RETR=2): الجدول موجود في D1 أصلًا (products_fts على name_search،
                  // migration 0008 + 0010)، فمفيش جداول جديدة ولا كتابات — والاستعلام بيرجّع ٤٠ صف.
                  // ترتيب المحاولات: AND على كل التوكنز ← AND من غير الأرقام ← AND بأطول ٣ توكنز ← OR.
                  if (String(env.SQL_RETR || '2') === '2') {
                    const FILL = new Set(['عايز','محتاج','لو','سمحت','من','فضلك','بص','يا','عم','والله','انا',
                      'واقف','عند','الفرع','ممكن','هات','ليا','كمان','معايا','دلوقتي','بعدين','و','او']);
                    const FLIM = Number(env.FTS_LIM || 40);
                    // عمودين (عربي/إنجليزي) بوزن bm25 بدل العمود الواحد: FTS_TABLE=2 و FTS_W="10,3".
                    const FTBL = String(env.FTS_TABLE || '1') === '2' ? 'products_fts2' : 'products_fts';
                    const FW = String(env.FTS_W || '').split(',').map(Number).filter((n) => Number.isFinite(n));
                    const ORD = FTBL === 'products_fts2' && FW.length ? `bm25(${FTBL}, ${FW[0]}, ${FW[1] || 1})` : 'rank';
                    // **كسر تعادل ثابت.** `rank` في FTS5 بيبقى متساوي على صفوف كتير، وترتيب المتساويين
                    // غير محدد في SQLite — فنسخة المكتبة (better-sqlite3 · node:sqlite · D1) بتغيّر ترتيب
                    // النتايج. مقيس: نفس الكود ونفس القاعدة طلعوا ٧٦ سطر مختلف بين بيئتين. `rowid` بيثبّت.
                    const _preferGrocery = isGroceryStapleAsk(f.q);
                    const FTQ = (lim) => _preferGrocery
                      ? `SELECT ${FTBL}.rowid AS id FROM ${FTBL} JOIN products pr ON pr.id = ${FTBL}.rowid WHERE ${FTBL} MATCH ? ORDER BY CASE WHEN pr.merchant_id = 3 THEN 1 ELSE 0 END, ${ORD}, ${FTBL}.rowid LIMIT ${lim}`
                      : `SELECT rowid AS id FROM ${FTBL} WHERE ${FTBL} MATCH ? ORDER BY ${ORD}, rowid LIMIT ${lim}`;
                    const base = toksOf(f.q).filter((t) => t.length > 1 && !FILL.has(t));
                    const uniq = [...new Set(base)];
                    // الفهرس (migration 0010) شايل الكلمة **من غير «ال»**: «الشاي» اتخزنت «شاي».
                    // فلو الاستعلام جه بـ«الشاي» الـMATCH مابيلاقيش حاجة. كل توكن بقى مجموعة بدائل:
                    // ("الشاي"* OR "شاي"*). نفس الحكاية للواو في أول الكلمة.
                    const variantsOf = (t) => {
                      const v = [t];
                      if (t.length > 4 && t.startsWith('ال')) v.push(t.slice(2));
                      if (t.length > 4 && t.startsWith('و') && !t.startsWith('وال')) v.push(t.slice(1));
                      if (t.length > 5 && t.startsWith('وال')) v.push(t.slice(3));
                      // «ا» جوه الكلمة إملاء مش حرف من الاسم: «بنادول» و«بانادول» نفس الدوا والفهرس
                      // بيفصلهم مفتاحين (٩ صفوف مقابل ١٦ على كتالوج ٢١ ديسمبر). أول ٣ مواضع، فردي ومزدوج.
                      // ≥٥ حروف بس: «بندق» (٤) لو اتوسّعت بقت «بنادق» — كلمة تانية خالص.
                      const w = t.replace(/[اأإآ]/g, '');
                      // عربي بس: الكلمة اللاتينية مفيهاش «ا» تتحط فيها.
                      if (w.length >= 5 && /^[\u0621-\u064A]+$/.test(w)) {
                        const pos = [];
                        for (let i = 1; i <= Math.min(3, w.length); i++) pos.push(i);
                        for (const q of pos) v.push(w.slice(0, q) + 'ا' + w.slice(q));
                        for (let i = 0; i < pos.length; i++) for (let j = i + 1; j < pos.length; j++) {
                          const a = pos[i], b = pos[j];
                          v.push(w.slice(0, a) + 'ا' + w.slice(a, b) + 'ا' + w.slice(b));
                        }
                      }
                      return [...new Set(v.filter((x) => x.length > 1))];
                    };
                    const qq = (t) => '"' + t.replace(/"/g, '') + '"' + (t.length >= 3 ? '*' : '');
                    const exq = (t) => '"' + t.replace(/"/g, '') + '"';
                    // الكلمة زي ما اتقالت = بادئة (زي الأول)، وإملاءات الألف = مطابقة تامة بس:
                    // «بندق» بادئة بترجّع ٢٩٨، وإملاء «بنادق» (بندقية) مش نفس الكلمة.
                    const grp = (t) => { const v = variantsOf(t); return v.length > 1 ? '(' + qq(v[0]) + ' OR ' + v.slice(1).map(exq).join(' OR ') + ')' : qq(t); };
                    const tries = [];
                    if (uniq.length) tries.push(uniq);
                    const nodig = uniq.filter((t) => !/^\d+$/.test(t));
                    if (nodig.length && nodig.length !== uniq.length) tries.push(nodig);
                    const long3 = [...uniq].sort((a, b) => b.length - a.length).slice(0, 3);
                    if (long3.length && long3.length !== uniq.length) tries.push(long3);
                    let ids = [];
                    let mqUsed = '';
                    for (const set of tries) {
                      const mq = set.map(grp).join(' AND ');
                      try {
                        const fr = await env.DB.prepare(
                          FTQ(FLIM)).bind(mq).all();
                        const got = ((fr && fr.results) || []).map((r) => Number(r.id));
                        if (got.length) { ids = got; mqUsed = mq; break; }
                      } catch (e) { RETR_ERR.fts++; }
                    }
                    if (!ids.length && uniq.length > 1) {
                      const mq = uniq.map(grp).join(' OR ');
                      try {
                        const fr = await env.DB.prepare(
                          FTQ(Math.min(FLIM, 20))).bind(mq).all();
                        ids = ((fr && fr.results) || []).map((r) => Number(r.id));
                        if (ids.length) mqUsed = mq + ' [OR]';
                      } catch (e) { RETR_ERR.fts++; }
                    }
                    // **الغلطة الحرفية**: المسار الحرفي رجّع صفر، فبنسأل فهرس الحذف (del_keys) قبل ما
                    // البند يروح سؤال. مفتاح الحذف = سكل التوكن من غير حرف واحد، وبعدها lev1 في JS
                    // على ٤٠ مرشح بس — مفيش أي خدمة بره، كله في D1.
                    if (!ids.length && uniq.length) {
                      const skelOf = (t) => t.replace(/[اأإآوويىهة]/gu, '').replace(/(.)\1+/gu, '$1');
                      const lev1 = (a, b) => {
                        if (a === b) return true;
                        if (Math.abs(a.length - b.length) > 1) return false;
                        let i = 0, j = 0, d = 0;
                        while (i < a.length && j < b.length) {
                          if (a[i] === b[j]) { i++; j++; continue; }
                          if (++d > 1) return false;
                          if (a.length > b.length) i++; else if (b.length > a.length) j++; else { i++; j++; }
                        }
                        return d + (a.length - i) + (b.length - j) <= 1;
                      };
                      const fx = new Map();
                      for (const t of uniq) {
                        if (t.length < 4) continue;
                        const k = skelOf(t);
                        if (k.length < 3) continue;
                        const keys = [k];
                        for (let i = 0; i < k.length; i++) keys.push(k.slice(0, i) + k.slice(i + 1));
                        try {
                          // فلتر الطول في SQL: مفتاح الحذف الشائع («لبت») بيرجّع ٤٠ مرشح عشوائي
                          // والصح بيتقص. الغلطة الحرفية بتغيّر الطول بحرف واحد بالكتير.
                          const dq = await env.DB.prepare(
                            `SELECT DISTINCT token FROM del_keys WHERE del_key IN (${keys.map(() => '?').join(',')})
                               AND length(token) BETWEEN ? AND ? LIMIT 40`)
                            .bind(...keys, t.length - 1, t.length + 1).all();
                          const near = ((dq && dq.results) || []).map((r) => r.token).filter((x) => x !== t && lev1(t, x));
                          if (near.length) fx.set(t, near[0]);
                        } catch (e) { RETR_ERR.post++; }
                      }
                      if (fx.size) {
                        const fixed = uniq.map((t) => fx.get(t) || t);
                        try {
                          const fr = await env.DB.prepare(FTQ(FLIM)).bind(fixed.map(grp).join(' AND ')).all();
                          ids = ((fr && fr.results) || []).map((r) => Number(r.id));
                          if (ids.length) { mqUsed = fixed.map(grp).join(' AND ') + ' [del]'; f._delFix = fx; }
                        } catch (e) { RETR_ERR.fts++; }
                      }
                    }
                    if (ids.length) {
                      const phI = ids.map(() => '?').join(',');
                      const pr = await env.DB.prepare(
                        `SELECT id, merchant_id, name_ar, price_cents, in_stock FROM products WHERE id IN (${phI})`).bind(...ids).all();
                      const byId = new Map(((pr && pr.results) || []).map((r) => [Number(r.id), r]));
                      cands = ids.map((id) => byId.get(id)).filter(Boolean);
                      hasPostings = true;
                    }
                    f._ftsIds = ids;
                    f._ftsQ = mqUsed;
                    if (globalThis.__FTS_LOG) {
                      const miss = [];
                      for (const t of uniq.slice(0, 5)) {
                        try {
                          const c = await env.DB.prepare('SELECT count(*) c FROM products_fts WHERE products_fts MATCH ?').bind(qq(t)).first();
                          if (!c || !Number(c.c)) miss.push(t);
                        } catch (e) { RETR_ERR.fts++; }
                      }
                      globalThis.__FTS_LOG.push({ q: f.q, mq: mqUsed, n: ids.length, miss,
                        top3: cands.slice(0, 3).map((c) => c.name_ar), ids });
                    }
                  }
                  if (String(env.SQL_RETR || '2') === '1') {
                    try {
                      const rt = [...new Set(toksOf(f.q))].slice(0, 8);
                      const phS = rt.map(() => '?').join(',');
                      const rq = await env.DB.prepare(
                        `SELECT p.product_id AS id,
                                SUM(t.idf * (CASE p.field WHEN 'name' THEN 1.0 WHEN 'name_en' THEN 0.8 WHEN 'skel' THEN 0.7 ELSE 0.6 END) * MIN(3, p.tf)) AS score,
                                COUNT(DISTINCT p.token) AS cov
                         FROM postings p JOIN tokens t ON t.token = p.token
                         JOIN products pr ON pr.id = p.product_id
                         WHERE p.token IN (${phS}) AND p.field IN ('name','name_en','ingredient','skel')
                           AND pr.in_stock = 1 AND pr.price_cents > 0
                         GROUP BY p.product_id ORDER BY cov DESC, score DESC LIMIT 40`).bind(...rt).all();
                      const ids = ((rq && rq.results) || []).map((r) => Number(r.id));
                      if (ids.length) {
                        const phI = ids.map(() => '?').join(',');
                        const pr = await env.DB.prepare(
                          `SELECT id, merchant_id, name_ar, price_cents, in_stock FROM products WHERE id IN (${phI})`).bind(...ids).all();
                        const byId = new Map(((pr && pr.results) || []).map((r) => [Number(r.id), r]));
                        cands = ids.map((id) => byId.get(id)).filter(Boolean);
                        hasPostings = true;
                      }
                    } catch (e) { cands = []; }
                  }
                  // في وضع FTS المرشحين جايين من الجدول نفسه — مسار postings بيتقفل خالص
                  // (كان بيكتب فوق cands ويخلّي رقم FTS رقم postings بالغلط).
                  const fixes = new Map();
                  // ABLATE لازم يكون بره الغلاف: كان متعرّف جوه مسار postings، ووضع FTS كان بيضرب
                  // ReferenceError عند AB.has('form') → اللوب يقع كله والعنصر يروح سؤال. ده كان سبب ٥٥.٥٪.
                  const AB = new Set(String(env.ABLATE || '').split(',').map((x) => x.trim()).filter(Boolean));
                  if (String(env.SQL_RETR || '2') !== '2') {
                  const allToks = toksOf(f.q);
                  const ph2 = allToks.map(() => '?').join(',');
                  // تسامح الغلطة الإملائية: توكن مش في الفهرس → أقرب توكن بمسافة حرف واحد.
                  const known = new Set();
                  try {
                    const kq = await env.DB.prepare(
                      `SELECT DISTINCT token FROM postings WHERE token IN (${ph2})`).bind(...allToks).all();
                    for (const r of ((kq && kq.results) || [])) known.add(r.token);
                  } catch (e) { for (const t of allToks) known.add(t); }
                  const lev2 = (a, b) => {
                    if (a === b) return true;
                    if (Math.abs(a.length - b.length) > 2) return false;
                    const dp = Array.from({ length: a.length + 1 }, (_, i) => [i]);
                    for (let j = 1; j <= b.length; j++) dp[0][j] = j;
                    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
                      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
                    }
                    return dp[a.length][b.length] <= 2;
                  };
                  const lev1 = (a, b) => {
                    if (Math.abs(a.length - b.length) > 1) return false;
                    let i = 0, j = 0, d = 0;
                    while (i < a.length && j < b.length) {
                      if (a[i] === b[j]) { i++; j++; continue; }
                      if (++d > 1) return false;
                      if (a.length > b.length) i++;
                      else if (b.length > a.length) j++;
                      else { i++; j++; }
                    }
                    return d + (a.length - i) + (b.length - j) <= 1;
                  };
                  const skelOf2 = (t) => t.replace(/[اأإآوويىهة]/gu, '').replace(/(.)\1+/gu, '$1');
                  for (const t of allToks.slice()) {
                    const k = skelOf2(t);
                    if (k.length >= 3 && !allToks.includes(k)) allToks.push(k);
                  }
                  for (const t of allToks.slice()) {
                    if (known.has(t) || t.length < 4) continue;
                    try {
                      const k2 = skelOf2(t);
                      if (k2.length >= 3) {
                        const keys = [k2];
                        for (let i = 0; i < k2.length; i++) keys.push(k2.slice(0, i) + k2.slice(i + 1));
                        const ph6 = keys.map(() => '?').join(',');
                        const dq = await env.DB.prepare(
                          `SELECT DISTINCT token FROM del_keys WHERE del_key IN (${ph6}) LIMIT 40`).bind(...keys).all();
                        const cands2 = ((dq && dq.results) || []).map((r) => r.token).filter((x) => x !== t);
                        const near2 = cands2.filter((x) => lev2(t, x)).slice(0, 3);
                        if (near2.length) { allToks.push(...near2); near2.forEach((x) => known.add(x)); fixes.set(t, near2[0]); known.add(t); continue; }
                      }
                    } catch (e) {}
                    try {
                      const nq = await env.DB.prepare(
                        `SELECT DISTINCT token FROM postings WHERE length(token) BETWEEN ? AND ? AND substr(token,1,1) = ? LIMIT 800`)
                        .bind(t.length - 1, t.length + 1, t.slice(0, 1)).all();
                      const near = ((nq && nq.results) || []).map((r) => r.token).filter((x) => lev1(t, x));
                      if (near.length) { allToks.push(near[0]); known.add(near[0]); fixes.set(t, near[0]); }
                    } catch (e) {}
                  }
                  const ph2b = allToks.map(() => '?').join(',');
                  // صفوف كل توكن على حدة بحد صغير: التوكنز النادرة مش بتتشبع، والشائعة بتجيب أفضل ٢٠٠.
                  // الاستعلام الواحد بـLIMIT 6000 كان بيتشبع بـ«10» و«مجم» فيغرق الصف الصح.
                  let rowsP = [];
                  try {
                    const perTok = await Promise.all(allToks.slice(0, 8).map((t) =>
                      env.DB.prepare(`SELECT product_id, field, tf, token FROM postings WHERE token = ? AND field IN ('name','name_en','ingredient','skel') LIMIT 200`).bind(t).all()
                        .catch(() => ({ results: [] }))));
                    for (const r of perTok) rowsP.push(...((r && r.results) || []));
                    if (rowsP.length) hasPostings = true;
                  } catch (e) { hasPostings = false; }
                  const pq = { results: rowsP };
                  // ترجيح idf: التوكنز الشائعة («مجم» ٢٩١٥ صف · «10» ٣٣٧٩ صف) كانت بتزحم الترتيب
                  // فالصف الصح يقع برّه أول ٢٠٠.
                  const cov = new Map();
                  const df = new Map();
                  for (const r of rowsP) df.set(r.token, (df.get(r.token) || 0) + 1);
                  const sc = new Map();
                  for (const r of rowsP) {
                    const base = r.field === 'name' ? 1.0 : r.field === 'name_en' ? (AB.has('name_en') ? 0 : 0.8)
                      : r.field === 'skel' ? 0.7 : (AB.has('ingredient') ? 0 : 0.6);
                    const idf = 1 / Math.log(2 + (df.get(r.token) || 1));
                    sc.set(Number(r.product_id), (sc.get(Number(r.product_id)) || 0) + base * idf * Math.min(3, Number(r.tf) || 1));
                    if (!cov.has(Number(r.product_id))) cov.set(Number(r.product_id), new Set());
                    cov.get(Number(r.product_id)).add(r.token);
                  }
                  // الترتيب بتغطية التوكنز الأول (الصف اللي فيه كل كلمات البند)، وبعدها بالسكور.
                  const topIds = [...sc.entries()]
                    .sort((a, b) => ((cov.get(b[0]) || new Set()).size - (cov.get(a[0]) || new Set()).size) || (b[1] - a[1]))
                    .slice(0, 300).map((x) => x[0]);
                  if (topIds.length) {
                    const ph3 = topIds.map(() => '?').join(',');
                    const q3 = await env.DB.prepare(
                      `SELECT id, merchant_id, name_ar, price_cents, in_stock, category FROM products WHERE in_stock=1 AND price_cents>0 AND id IN (${ph3})`).bind(...topIds).all();
                    const byId = new Map(((q3 && q3.results) || []).map((r) => [Number(r.id), r]));
                    if (String(env.SQL_RETR || '2') !== '1') cands = topIds.map((id) => byId.get(id)).filter(Boolean).map((r) => ({ ...r, score: sc.get(Number(r.id)) || 0 }));
                  }
                  if (!cands.length && hasPostings === true) {
                    const where = words.map(() => 'name_ar LIKE ?').join(' AND ');
                    const args = words.map((w) => '%' + w + '%');
                    const q2 = await env.DB.prepare(
                      `SELECT id, merchant_id, name_ar, price_cents, in_stock FROM products WHERE in_stock=1 AND price_cents>0 AND ${where} LIMIT 40`).bind(...args).all();
                    cands = ((q2 && q2.results) || []);
                  }
                  } // نهاية مسار postings (مش شغال في وضع FTS)
                  let best2 = null;
                  // فلتر الشكل الصلب: شكل الدوا اللي في البند لازم يكون في المنتج (قرص/كبسولة/فيال/شراب…).
                  const FORMS = ['قرص','كبسوله','فيال','امبول','شراب','مرهم','قطره','لبوس','شريط','كبسولات','اقراص'];
                  const qForm = FORMS.find((x) => norm(f.q).split(' ').some((t) => t.startsWith(x.slice(0, 4))));
                  const dbg = { cands: cands.length, num: 0, form: 0, seen: 0, why: null };
                  for (const c of cands) {
                    dbg.seen++;
                    if (nums.length && !nums.every((n) => norm(c.name_ar).includes(n))) { dbg.num++; continue; }
                    if (qForm && !AB.has('form') && !norm(c.name_ar).includes(qForm.slice(0, 4))) { dbg.form++; continue; }
                    const qm = fixes.size ? String(f.q).split(' ').map((w) => fixes.get(w) || w).join(' ') : f.q;
                    const m2 = matchItem(qm, c.name_ar, { noDose: String(env.LEGACY_MATCH || '0') === '1' || AB.has('dose') });
                    if (m2.match) { best2 = c; dbg.why = 'ok'; break; }
                    if (!dbg.why) dbg.why = m2.reason + ':' + String((m2.missing || []).slice(0, 2).join(','));
                  }
                  f._dbg = dbg;
                  if (best2) {
                    // البند اللي اتصلح بالحرف: النص بيتبع اللي اتطابق، زي مسار postings بالظبط.
                    if (f._delFix && f._delFix.size) f.q = String(f.q).split(' ').map((w) => f._delFix.get(w) || w).join(' ');
                    // قرار الاختيار (قرار كيرلس ٢٠ ديسمبر): نسبة سكور ١.٥ + تغطية اسم ٦٠٪ + حارس العبوة.
                    let dec = null;
                    try { dec = decidePick(f.q, best2, cands, { ratio: env.PICK_RATIO, cover: env.PICK_COVER }); } catch (e) { dec = null; }
                    f._pick = dec;
                    if (dec && dec.pick && Number(dec.pick.id) !== Number(best2.id)) best2 = dec.pick;
                    if (dec && dec.action === 'ask') {
                      f._dbg.why = 'pick:' + dec.reason;
                      mi = { match: false, missing: [], reason: dec.reason };
                    } else {
                    price[Number(best2.id)] = best2;
                    row = best2;
                    if (fixes.size) f.q = String(f.q).split(' ').map((w) => fixes.get(w) || w).join(' ');
                    f.product = { product_id: Number(best2.id), merchant_id: Number(best2.merchant_id),
                      name_ar: best2.name_ar, price_cents: Number(best2.price_cents), image_url: f.product ? f.product.image_url : '' };
                    f.exact = true;
                    mi = { match: true, missing: [], reason: 'ok' };
                    }
                  }
                } catch (e) {
                  // الكاتش الصامت ده هو اللي خبّى عطل FTS: ReferenceError كان بيوقع اللوب كله
                  // والعنصر يروح سؤال، والرقم يبان ٥٥٪ من غير سبب. العدّاد + الرسالة (من غير stack).
                  RETR_ERR.post++;
                  try { console.error('[retr]', String((e && e.message) || e).slice(0, 200)); } catch (x) {}
                }
              }
            }
            // **خطوة ٧ (جيمناي ٢١ ديسمبر):** قاعدة التفرد كانت جوه `decidePick`، و`decidePick` بيتنادى
            // بس لما `matchItem` يطابق — فالبند المرفوض بـ`extra_words` ماكانش بيوصلها أبدًا.
            // الحالة الوحيدة اللي بناخدها: **مرشح واحد بس** في نتيجة البحث بيحتوي كل كلمات البند،
            // والجرعة متطابقة، والصف حقيقي ومتاح. بعد كده بيدخل المسار العادي (`decidePick` وكل بواباته).
            if (!mi.match && mi.reason === 'extra_words' && Array.isArray(f.rows) && f.rows.length) {
              try {
                const qt1 = toksOf(f.q);
                const nt1 = (n) => normName(n).split(' ').filter(Boolean);
                // **تشديد بعد القياس:** أول محاولة رفعت الغلط لـ٠.٦٪ (كسرت البوابة). الشرط بقى:
                // اسم المنتج = **كلمة واحدة زيادة في الأول بس** + باقي كلمات البند بنفس الترتيب.
                // ده بالظبط «سينيو باودر» → «نيوكيت سينيو باودر»، ومابيسمحش بأي كلمة زيادة في النص.
                const sup = qt1.length >= 3 ? f.rows.filter((r) => {
                  const n = nt1(r.name_ar || '');
                  if (n.length !== qt1.length + 1) return false;
                  return qt1.every((t, i) => n[i + 1] === t || n[i + 1].includes(t) || t.includes(n[i + 1]));
                }) : [];
                if (sup.length === 1) {
                  const hardOf = (x) => [...doseSig(x)].filter((z) => !/^(count|range:count)/.test(z)).sort();
                  if (JSON.stringify(hardOf(f.q)) === JSON.stringify(hardOf(sup[0].name_ar || ''))) {
                    const rid = Number(sup[0].product_id || sup[0].id);
                    const rr = rid ? await env.DB.prepare(
                      'SELECT id, merchant_id, name_ar, name_en, price_cents, in_stock FROM products WHERE id = ?').bind(rid).first() : null;
                    if (rr && Number(rr.in_stock) !== 0 && Number(rr.price_cents) > 0) {
                      const m7 = matchItem(f.q, rr.name_ar, { ignoreExtra: true, nameEn: rr.name_en || null });
                      if (m7.match) { row = rr; mi = m7; }
                    }
                  }
                }
              } catch (e) { RETR_ERR.post++; }
            }
            // **قرار واحد على المسارين (٢٤ ديسمبر).** البند في الجملة المتعددة كان بيترفض بـ`matchItem`
            // لوحده، والمسار الفردي بياخد نفس البند بـ`decidePick` (الدالة اللي تحت). النتيجة المقاسة:
            // «لبن» لوحده بيتضاف للسلة، و«لبن وسكر» بيقول «مش لاقي» والسلة فاضية. دلوقتي الرفض بيرجع
            // للمقيّم نفسه قبل ما البند يروح سؤال — نفس الحكم ونفس العتبات، مش مسارين لسلوك واحد.
            // **قرار واحد على المسارين (٢٤ ديسمبر).** البند في الجملة المتعددة كان بيترفض بـ`matchItem`
            // الصارم، والمسار الفردي بياخد نفس البند من نفس المحرك. القياس: «هات سكر» بتضيف سكر،
            // و«هات سكر وجبنة» بتضيف جبنة وتسأل على سكر — نفس الكلمة، حكمين.
            // القاعدة: البند اللي كلماته كلها جوه اسم الصف الأول اللي المحرك رجّعه = مقبول (زي المسار
            // الفردي بالظبط). «لبن» قصاد «لبنان زعتر» مش مطابقة — لبنان مش لبن — فالبند يفضل سؤال.
            // **كل كلمة في البند لازم تكون في اسم الصف (٢٤ ديسمبر).** «كيلو ونص بروستانورم» قصاد
            // «امتنان كشميري عسل سدر جبلي» كان بيتقبل بـ`ignoreExtra` ويضيف منتج مالهوش علاقة، والبند
            // الحقيقي يختفي من الرد. الشرط بقى: تغطية كاملة لكلمات البند (من غير كلمات الوزن والعدد).
            const _covers = (q, name) => {
              const UNITW = new Set(['كيلو', 'كيلوو', 'ونص', 'نص', 'نصف', 'ربع', 'تلت', 'كجم', 'كج', 'جرام', 'جم', 'لتر', 'مل', 'ملي', 'علبه', 'علب', 'كيس', 'اكياس', 'شريط', 'قطعه', 'عدد']);
              const toks = norm(q).split(/[^\p{L}\p{N}]+/u).filter((x) => x.length > 1 && !UNITW.has(x) && !/^\d+$/.test(x));
              if (!toks.length) return false;
              const nm = norm(name);
              return toks.every((x) => nm.includes(x));
            };
            if (!mi.match && row && String(env.MULTI_LOOSE || '1') !== '0') {
              try {
                const rn = row.name_ar || (f.product && f.product.name_ar) || '';
                const loose = matchItem(f.q, rn, { ignoreExtra: true, nameEn: row.name_en || null });
                if (loose.match && _covers(f.q, rn)) { mi = { match: true, missing: [], reason: 'loose' }; f.match_reason = 'loose'; }
              } catch (e) {}
            }
            // **«بيض» في المتعدد زي «هات بيض» في الفردي (٢٤ ديسمبر).** `matchItem` بيرفض الكلمة الواحدة
            // اللي مش بداية الاسم (`generic_word`)، والمسار الفردي بيضيفها برضه: «هات بيض» →
            // «سعودي بيض أبيض». فالبند المتعدد بقى بنفس الحكم: كلمة واحدة **اسم صنف** (مش وصف محايد زي
            // «كبير») وموجودة في الاسم كلمة كاملة — مش جوه «أبيض» — تتضاف. الوصف المحايد بيفضل سؤال.
            if (!mi.match && row && mi.reason === 'generic_word' && String(env.MULTI_SAME || '1') !== '0') {
              try {
                const _qt = norm(f.q).split(/[^\p{L}\p{N}]+/u).filter((x) => x.length > 1 && !/^\d+$/.test(x));
                const _nw = norm(row.name_ar || '').split(/[^\p{L}\p{N}]+/u);
                if (_qt.length === 1 && !isNeutralWord(_qt[0]) && _nw.includes(_qt[0])) {
                  mi = { match: true, missing: [], reason: 'word_same_as_single' };
                  f.match_reason = 'word_same_as_single';
                }
              } catch (e) {}
            }
            // وبعد المطابقة السهلة، نفس المقيّم اللي المسار الفردي بيستخدمه: لو قال «ضيف»، البند بيتضاف
            // بالصف اللي اختاره هو — مش بتخمين من هنا.
            if (!mi.match && row && String(env.MULTI_PICK || '1') !== '0') {
              try {
                const cs2 = [{ id: Number(row.id), merchant_id: Number(row.merchant_id),
                  name_ar: row.name_ar || (f.product && f.product.name_ar), price_cents: Number(row.price_cents) }];
                for (const r of (f.rows || [])) {
                  const id = Number(r.product_id || r.id);
                  if (id && !cs2.some((x) => x.id === id)) cs2.push({ id, merchant_id: Number(r.merchant_id),
                    name_ar: r.name_ar, name_en: r.name_en || null, price_cents: Number(r.price_cents) });
                }
                const dec2 = decidePick(f.q, cs2[0], cs2, { ratio: env.PICK_RATIO, cover: env.PICK_COVER, total: 0, merchants: 0 });
                if (dec2 && dec2.action === 'add' && dec2.pick) {
                  const pr2 = price[Number(dec2.pick.id)];
                  if (pr2 && Number(pr2.in_stock) !== 0 && Number(pr2.price_cents) > 0) {
                    row = pr2;
                    mi = { match: true, missing: [], reason: 'pick' };
                    f._pick = dec2;
                    f.product = { product_id: Number(pr2.id), merchant_id: Number(pr2.merchant_id),
                      name_ar: pr2.name_ar, price_cents: Number(pr2.price_cents), image_url: f.product ? f.product.image_url : '' };
                  }
                }
              } catch (e) {}
            }
            f.match = mi.match; f.match_reason = mi.reason; f.missing = mi.missing;

            // براند لوحده بيدل على أكتر من صنف: «بنادول» = ٩ SKUs. اختيار من ٣، مش تخمين واحد منهم.
            // الاسم المختصر بقى قرار داخل decidePick (نسبة سكور + تغطية اسم + حارس عبوة).
            const ambig = false;
            // **حارس واحد على المسارين**: البند ممكن يوصله مطابق من بحث assistant.js قبل
            // ما الاسترجاع هنا يشتغل، فقرار الاختيار كان بيتخطى (نفس العطل: مسارين لسلوك واحد).
            // كل بند بيدخل السلة بيعدّي decidePick، سواء جه من فوق أو من تحت.
            // **الحكم للمطابقة مش لاختبار النص الفرعي**: البند الإملائي («ساسا» ← «ساكسا») عدّى
            // matchItem بالجرعة والرقم والهوية، لكن `f.exact` (كل كلمة حرفيًا جوه الاسم) قال لأ،
            // فالبند كان يروح سؤال وهو مطابق. matchItem هو الحارس، وهو الأشد.
            if (mi.match && row) f.exact = true;
            let okAdd = !!(mi.match && row && Number(row.in_stock) !== 0 && Number(row.price_cents) > 0);
            if (okAdd) {
              let dec = f._pick || null;
              if (!dec) {
                const cs = [{ id: Number(row.id), merchant_id: Number(row.merchant_id),
                  name_ar: row.name_ar || (f.product && f.product.name_ar), price_cents: Number(row.price_cents) }];
                for (const r of (f.rows || [])) {
                  const id = Number(r.product_id || r.id);
                  if (id && !cs.some((x) => x.id === id)) cs.push({ id, merchant_id: Number(r.merchant_id),
                    name_ar: r.name_ar, name_en: r.name_en || null, price_cents: Number(r.price_cents) });
                }
                // **الاسم العام**: بند من كلمتين من غير مميّز، والصف اللي اتطابق اسمه بالحرف —
                // مفيش طريقة نعرف من `f.rows` لو تحته نسخ. سؤال واحد لـD1 بالعدد (صفوف قليلة) بيقول
                // كام صنف متاح فيه كل كلمات البند. ٣ أو أكتر = اسم عام → سؤال، مش منتج واحد.
                let total = 0, merchants0 = 0;
                const qt0 = toksOf(f.q);
                if (qt0.length <= 4 && !/\d/.test(String(f.q || ''))) {
                  try {
                    const mq0 = qt0.map((t) => '"' + t.replace(/"/g, '') + '"' + (t.length >= 3 ? '*' : '')).join(' AND ');
                    const c0 = await env.DB.prepare(
                      'SELECT count(*) c, count(DISTINCT p.merchant_id) m FROM products_fts JOIN products p ON p.id = products_fts.rowid WHERE products_fts MATCH ? AND p.in_stock = 1 AND p.price_cents > 0').bind(mq0).first();
                    total = c0 ? Number(c0.c) || 0 : 0;
                    if (c0) merchants0 = Number(c0.m) || 0;
                  } catch (e) { RETR_ERR.post++; }
                }
                try { dec = decidePick(f.q, cs[0], cs, { ratio: env.PICK_RATIO, cover: env.PICK_COVER, total, merchants: merchants0 }); } catch (e) { dec = null; }
                f._pick = dec;
              }
              if (dec && dec.action === 'ask') {
                // **حكم واحد على البند، من غير بحث زيادة (٢٤ ديسمبر).** المقيّم بيرفض هنا، والمسار الفردي
                // بيضيف نفس البند بنفس الكلمة: «سكر» بيتضاف في «هات سكر» وبيتسأل في «هات سكر وجبنة».
                // السبب في المسارين هو حارس «الاسم العام» (`generic_many`): اسم قصير تحته أصناف كتير.
                // المسار الفردي بياخد أول صف مطابق في الحالة دي، فالمتعدد بياخده كمان — نفس الحكم،
                // ومن غير نداء محرك تاني لكل بند (النداء ده كان بيضاعف الاستعلامات ٢.٦ مرة في الجمل الطويلة).
                let _looseOk = mi.match;
                if (!_looseOk && row) {
                  try { _looseOk = !!matchItem(f.q, row.name_ar || '', { ignoreExtra: true, nameEn: row.name_en || null }).match && _covers(f.q, row.name_ar || ''); } catch (e) {}
                }
                if (String(env.MULTI_SAME || '1') !== '0' && _looseOk && dec.reason === 'generic_many' && row) {
                  f._pick = null;
                  f.match_reason = 'generic_same_as_single';
                } else { okAdd = false; f.match_reason = dec.reason; mi = { match: false, missing: [], reason: dec.reason }; }
              }
              else if (dec && dec.pick && Number(dec.pick.id) !== Number(row.id)) {
                const pr = price[Number(dec.pick.id)];
                if (pr && Number(pr.in_stock) !== 0 && Number(pr.price_cents) > 0) {
                  row = pr;
                  f.product = { product_id: Number(pr.id), merchant_id: Number(pr.merchant_id), name_ar: pr.name_ar,
                    price_cents: Number(pr.price_cents), image_url: f.product ? f.product.image_url : '' };
                } else { okAdd = false; f.match_reason = 'pack_unpriced'; mi = { match: false, missing: [], reason: 'pack_unpriced' }; }
              }
            }
            if (okAdd) {
              // الكمية ممكن تكون في نص البند نفسه («٢ سكر») مش في حقل qty.
              const qty = qtyOf(f.qty != null && f.qty !== '' ? f.qty : f.q);
              cartItems.push({ merchant_id: Number(row.merchant_id), product_id: Number(row.id), qty });
              totalCents += Number(row.price_cents) * qty;
            } else {
              // كل بند ماوصلش للسلة بيروح سؤال — حتى لو البحث مارجّعش صف. البند مبيختفيش.
              askList.push(f);
            }
          }
          // المتجر من محتوى السلة: واحد → هو، أكتر من واحد → null (فاتورة واحدة، توصيل واحد).
          const cartMids = new Set(cartItems.map((i) => Number(i.merchant_id) || 0));
          const cartOut = cartItems.length
            ? { merchant_id: cartMids.size === 1 ? Number([...cartMids][0]) || null : null, items: cartItems } : null;
          const spoken = cartItems.length
            ? `حطيت ${cartItems.length} في السلة من ${items.length}، الإجمالي ${(totalCents / 100).toFixed(2)} جنيه.`
              + (askList.length ? ` وفي ${askList.length} محتاجين تأكيد: ` + askList.map((f) => f.q).join('، ') + '.' : '')
              + (askList.filter((f) => f.suggest).map((f) => ` فيه «${f.suggest.name_ar}» — بيختلف في ${f.suggest.diff}. تحب ده؟`).join(''))
              + (got.length < items.length ? ' والباقي مش لاقيه، قوللي اسمه تاني.' : '')
            : 'مش لاقي حاجة من دول بالظبط. قوللي الأسماء تاني.';
          // الاختيار من ٣ مع الأسعار للسؤال: البند اللي ماوصلش للسلة بياخد ٣ منتجات
          // بأسعارهم من D1، ومفيش منتج غلط بيتعرض كاقتراح.
          const choicesOf = (f) => {
            const out = [];
            for (const r of (f.rows || [])) {
              const row = price[Number(r.product_id || r.id)];
              if (!row || Number(row.in_stock) === 0 || Number(row.price_cents) <= 0) continue;
              const m = matchItem(f.q, row.name_ar || r.name_ar || r.name);
              if (!m.match) continue;
              out.push({ product_id: Number(row.id), merchant_id: Number(row.merchant_id),
                name_ar: row.name_ar || r.name_ar || r.name, price_cents: Number(row.price_cents),
                image_url: r.image_url || '' });
              if (out.length === 3) break;
            }
            return out;
          };
          // «تقصد كذا؟» لازم تيجي باختيارات: ٣ منتجات قريبة بأسعارها، الأرجح الأول، وكل واحد
          // بيوريك الحقل اللي بيختلف (جرعة/حجم/براند/شكل).
          const nearChoices = async (f) => {
            const out = [];
            const seen = new Set();
            const push = (r) => {
              const id = Number(r.id);
              if (seen.has(id) || out.length >= 3) return;
              const row = price[id] || r;
              if (!row || Number(row.price_cents) <= 0 || Number(row.in_stock) === 0) return;
              seen.add(id);
              out.push({ product_id: id, merchant_id: Number(row.merchant_id || r.merchant_id),
                name_ar: row.name_ar || r.name_ar, price_cents: Number(row.price_cents),
                image_url: r.image_url || '', available: Number(row.in_stock) !== 0,
                merchant_name: row.merchant_name || null });
            };
            const toks2 = toksOf(f.q);
            // **الاختيارات من الفهرس اللي بيتحدّث مع الكتالوج (٢٤ ديسمبر).** كانت من `postings` بس، وهو جدول
            // بيتكتب من مسار تاني؛ لو فاضي، البند بيروح سؤال من غير ولا اختيار. الترتيب بقى:
            // `products_fts` (الفهرس الحقيقي) → `postings` (زي الأول) → `del_keys` (غلطة إملائية:
            // مفتاح الحذف بيوصل للتوكن الصح، وبعدها نفس الفهرس).
            const cnt = new Map();
            const add4 = (id) => { const n = Number(id); if (n) cnt.set(n, (cnt.get(n) || 0) + 1); };
            const ftsRows4 = async (ts) => {
              const mq = ts.map((t) => '"' + String(t).replace(/"/g, '') + '"' + (String(t).length >= 3 ? '*' : '')).join(' OR ');
              if (!mq) return [];
              try {
                const fr = await env.DB.prepare(isGroceryStapleAsk(f.q)
                  ? `SELECT products_fts.rowid AS id FROM products_fts JOIN products pr ON pr.id = products_fts.rowid WHERE products_fts MATCH ? ORDER BY CASE WHEN pr.merchant_id = 3 THEN 1 ELSE 0 END, products_fts.rowid LIMIT 400`
                  : `SELECT rowid AS id FROM products_fts WHERE products_fts MATCH ? LIMIT 400`).bind(mq).all();
                return ((fr && fr.results) || []).map((r) => Number(r.id)).filter(Boolean);
              } catch (e) { return []; }
            };
            try {
              if (toks2.length) for (const id of await ftsRows4(toks2)) add4(id);
              if (!cnt.size && toks2.length) {
                const ph4 = toks2.map(() => '?').join(',');
                const pq2 = await env.DB.prepare(
                  `SELECT product_id FROM postings WHERE token IN (${ph4}) AND field='name' LIMIT 2000`).bind(...toks2).all();
                for (const r of ((pq2 && pq2.results) || [])) add4(r.product_id);
              }
              if (!cnt.size && toks2.length) {
                const skelOf = (t) => t.replace(/[اأإآوويىهة]/gu, '').replace(/(.)\1+/gu, '$1');
                const fixed = [];
                for (const t of toks2) {
                  if (t.length < 4) continue;
                  const k = skelOf(t);
                  if (k.length < 3) continue;
                  const keys = [k];
                  for (let i = 0; i < k.length; i++) keys.push(k.slice(0, i) + k.slice(i + 1));
                  try {
                    const dq = await env.DB.prepare(
                      `SELECT DISTINCT token FROM del_keys WHERE del_key IN (${keys.map(() => '?').join(',')}) AND length(token) BETWEEN ? AND ? LIMIT 40`)
                      .bind(...keys, t.length - 1, t.length + 1).all();
                    const near = ((dq && dq.results) || []).map((r) => String(r.token || '')).filter((x) => x && x !== t);
                    if (near.length) fixed.push(near[0]);
                  } catch (e) {}
                }
                if (fixed.length) for (const id of await ftsRows4([...new Set(fixed)])) add4(id);
              }
              const ids4 = [...cnt.entries()].sort((a, b) => b[1] - a[1]).slice(0, 60).map((x) => x[0]);
              if (ids4.length) {
                const ph5 = ids4.map(() => '?').join(',');
                const q4 = await env.DB.prepare(
                  `SELECT p.id, p.merchant_id, p.name_ar, p.price_cents, p.in_stock, m.name AS merchant_name FROM products p LEFT JOIN merchants m ON m.id = p.merchant_id WHERE p.in_stock=1 AND p.price_cents>0 AND p.id IN (${ph5})`).bind(...ids4).all();
                for (const r of ((q4 && q4.results) || [])) {
                  // الاختيارات بتتبني من مجموعة مطابقة الاسم قبل فلتر الجرعة والشكل،
                  // والفلاتر بس بترتبها — عشان البند ماينزلش من «اختار» لـ«مفيش».
                  const m3 = matchItem(f.q, r.name_ar, { ignoreExtra: true, noDose: true });
                  if (m3.match) { push(r); out[out.length - 1].score = cnt.get(Number(r.id)) || 0; }
                }
              }
            } catch (e) {}
            return out;
          };
          // كل سؤال بيطلع بالشكل اللي المواصفة طلبته: choose | none — مش مصفوفة فاضية أبدًا.
          // كل جزء اتشال قبل البحث بيرجع سؤال محدد بالبند نفسه — مش «معلش مفهمتكش» ومش سكوت.
          for (const d of tr.drop) {
            askList.push({ q: d.text || '؟', qty: null, match_reason: d.why === 'question' ? 'question' : 'not_understood', product: null });
          }
          tr.out = found.length + tr.drop.length;
          // مقارنة **محتوى** مش أعداد: بصمة = أول توكنين مطبّعين. بند في الجملة مش في الرد = مفقود،
          // وبند في الرد مش من أي بند = مقسوم زيادة. الاتنين بيتسجلوا.
          const fp = (x) => toksOf(x).slice(0, 2).join(' ');
          const itemFps = items.map((it) => fp(it.q));
          const replyFps = found.map((f) => fp(f.q));
          const near = (a, b) => !!a && !!b && (a === b || a.startsWith(b) || b.startsWith(a));
          const missing = itemFps.filter((a) => !replyFps.some((b) => near(a, b)));
          const extra = replyFps.filter((b) => !itemFps.some((a) => near(a, b)));
          tr.missing = missing.length + tr.drop.length;
          tr.extra = extra.length;
          // تقدير العميل (عدد أدوات العطف + ١) مقابل الأجزاء: فرق هنا = دمج في التقطيع،
          // وهو الحالة اللي مقارنة البصمات مش بتشوفها (بندان بقوا بند واحد قبل الرد).
          tr.merged = Math.max(0, tr.said - tr.in);
          if (tr.missing || tr.extra || tr.merged) {
            try { console.log(JSON.stringify({ e: 'drop', missing: tr.missing, extra: tr.extra, merged: tr.merged, said: tr.said, segs: tr.in, out: tr.out })); } catch (x) {}
          }
          const askChoices = await Promise.all(askList.map(async (f) => {
            const cands = await nearChoices(f);
            const pick = pickThree(f.q, cands);
            // اقتراح واحد بشرط: البند اللي رجع «كلمة زيادة» بس الفرق شكلي ومرشح واحد ونفس المتجر
            // والجرعة بالحرف — يتعرض بالفرق مكتوب. **عمره ما بيضيف للسلة**، عرض بس.
            let sug = null;
            if (f.match_reason === 'extra_words' && Array.isArray(f.rows) && f.rows.length) {
              try { sug = suggestOne(f.q, f.rows, { merchantId: f.product && f.product.merchant_id }); } catch (e) { sug = null; }
            }
            f.suggest = sug;
            return { q: f.q, qty: f.qty || null, why: f.match_reason || 'no_match',
              kind: pick.kind, axis: pick.axis || null, more: pick.more || 0,
              choices: pick.kind === 'choose' ? pick.options : [],
              nearest: pick.kind === 'none' ? (pick.nearest || []) : [],
              ...(sug ? { suggest: sug } : {}) };
          }));
          // مواضع البنود في الجملة الأصلية (حرف): المحاذاة بقت قطعية حتى لو بند سقط —
          // `item_index` بيرقّم بنود المحرك بعد الإسقاط فبيزحزح اللي بعده.
          const offs = (() => {
            const rawToks = [];
            { const re2 = /\S+/g; let m2; while ((m2 = re2.exec(gateSaid))) rawToks.push({ t: normName(m2[0]), s: m2.index, e: m2.index + m2[0].length }); }
            let ci = 0;
            return found.map((f) => {
              const qt = normName(String(f.q || '')).split(' ').filter(Boolean);
              if (!qt.length || !rawToks.length) return { start: null, end: null };
              let k = Math.min(ci, rawToks.length - 1);
              // مطابقة أول توكن: تامة، وإلا بادئة ٤ حروف (التقطيع بيقصّ ويضيف حروف).
              while (k < rawToks.length && rawToks[k].t !== qt[0] && !(qt[0].length >= 4 && rawToks[k].t.startsWith(qt[0].slice(0, 4)))) k++;
              // مش لاقي = موضع مجهول. ما نختلقش موضع — الموضع الغلط أسوأ من مفيش موضع.
              if (k >= rawToks.length) return { start: null, end: null };
              const start = rawToks[k] ? rawToks[k].s : null;
              ci = Math.min(rawToks.length - 1, k + Math.max(1, qt.length) - 1);
              const end = rawToks[ci] ? rawToks[ci].e : null;
              ci++;
              return { start, end };
            });
          })();
          return json({
            mode: 'multi', spoken, answer: spoken,
            multi: found.map((f, k) => {
              const row = f.product ? price[Number(f.product.product_id)] : null;
              const inCart = cartItems.find((c) => Number(c.product_id) === Number(f.product && f.product.product_id));
              return { item_index: k, start: (offs[k] || {}).start ?? null, end: (offs[k] || {}).end ?? null,
                q: f.q, qty: f.qty || null,
                cart_product: inCart ? { product_id: Number(row.id), name_ar: row.name_ar || f.product.name_ar,
                  price_cents: Number(row.price_cents), qty: inCart.qty } : null,
                match: !!f.match, match_reason: f.match_reason || null, missing: f.missing || [],
                // المرشح الأول اللي المحرك كان هيضيفه لو القرار قال «ضيف» — للقياس المضاد:
                // كل سبب سؤال: كام منهم لو عدّى كان هيضيف صح وكام كان هيضيف غلط.
                cand: f.product ? { id: Number(f.product.product_id), name: f.product.name_ar } : null,
                ...(FTS_DEBUG ? { _fts: f._ftsIds || null, _q: f._ftsQ || null, _dbg: f._dbg || null,
                  _pick: f._pick ? { a: f._pick.action, r: f._pick.reason || null, ratio: f._pick.ratio === Infinity ? 999 : +(f._pick.ratio || 0).toFixed(2),
                    cov: +(f._pick.nameCov || 0).toFixed(2) } : null } : {}) };
            }),
            ask_choices: askChoices,
            ...(FTS_DEBUG ? { _retr_err: RETR_ERR, _parts: (segs || []).map((x) => ({ q: x && x.q, qty: x && x.qty, question: !!(x && x.question), dropped: (x && x.dropped) || null })) } : {}),
            ...(String(env.DEBUG || '0') === '1' ? { _trace: tr } : {}),
            matched: got.length, exact: exact.length, wanted: items.length,
            cart_lines: cartItems.length,
            ask: [...askList.map((f) => f.q), ...coverageAsk, ...tr.drop.filter((d) => d.why !== 'question' && String(d.text || '').trim())
              .map((d) => `مش لاقي «${String(d.text).trim()}»، تقصد إيه؟`)],
            ask_index: askList.map((f) => found.indexOf(f)),
            // **صفر إسقاط صامت:** أي جزء خارج من التقطيع ومالوش سطر كان بيختفي. دلوقتي بيروح
            // سؤال بنصه، والعميل يشوف إن حد سمع الجزء ده وسأل عليه.
            dropped_ask: [...coverageAsk, ...tr.drop.filter((d) => d.why !== 'question' && String(d.text || '').trim())
              .map((d) => `مش لاقي «${String(d.text).trim()}»، تقصد إيه؟`)],
            total_cents: totalCents,
            suggestions: askList.map((f) => f.product), results: [],
            // **السلة تظهر في `items` كمان (جيمناي ٢١ ديسمبر):** الوضع المتعدد كان بيرجّع
            // `items: []` دايمًا والسلة في `cart.items` بس، فأي قارئ بيقرا `items` بيشوف سلة فاضية.
            items: cartItems.map((it) => { const pr = price[Number(it.product_id)] || {};
              return { product_id: Number(it.product_id), merchant_id: Number(it.merchant_id),
                name: pr.name_ar || '', name_ar: pr.name_ar || '', price_cents: Number(pr.price_cents) || 0,
                price: (Number(pr.price_cents) || 0) / 100, qty: Number(it.qty) || 1,
                line_total: ((Number(pr.price_cents) || 0) * (Number(it.qty) || 1)) / 100 }; }),
            held: [],
            recommendations: [], cart: cartOut, ms: Date.now() - t0,
          });
        }
      }
      let r;
      if (b.audio) {
        const ex = await extractVoice(env, { data: String(b.audio), mime: b.mime || 'audio/mpeg' }, voiceCallerOf(env));
        // The model is the optional ear, not the only one: when it is unavailable the app must say so plainly
        // and send the customer to the phone's own recogniser or the keyboard. `code` is what the page reads;
        // the status is 503 because the service is temporarily unable, not because the request was wrong.
        if (!ex) return json({ error: 'الصوت مش متاح دلوقتي — اكتب طلبك وأنا أنفذه', code: 'stt_unavailable' }, 503);
        // The words the customer said go through the same assistant the text path uses, so a spoken sentence
        // reaches the tools: the search, the cart, the invoice, the alternatives and the shop's own facts. The
        // deterministic spoken flow stays as the fallback if the assistant cannot answer.
        // نفس الحاجز على نص التسجيل: العميل قالها بصوته، فالحاجز بيقرا اللي اتسمع.
        const gv = GATE_MODE === 'off' ? null : await escalationFor(env, String(ex.transcript || '')).catch(() => null);
        if (gv && GATE_MODE === 'block') { r = gateAnswer(gv.sid, gv.red_flag || null); r.transcript = ex.transcript; }
        else {
          // الكمية اللي سمعها الاكستراكشن بتتحقن في الجملة اللي المحرك بيقراها (want_qty)، واللي بيتعرض
          // للعميل يفضل نص التسجيل زي ما اتسمع.
          r = await assistantRespond(env, withSpokenQty(ex), b.pending, who2, b.cart);
          if (gv) gateWarn = { sid: gv.sid, red_flag: gv.red_flag || null };
        }
        if (!r || r.error) r = await voiceOrder(env, ex, who2, env.__voiceSearch);
        if (r && !r.error) { r.transcript = ex.transcript; r.store_hint = ex.store_hint; r.decisions = r.decisions || ex.items; }
      } else {
        r = await assistantRespond(env, b.text || b.q, b.pending, who2, b.cart);
      }
      // A spoken request leaves its tools and their counts in the console and nothing else: not the words the
      // customer said, not the recording, not the rows it matched.
      // جملة مفيهاش اسم منتج: الرد مابيقولش «لقيت». الـmatch بيرجّع الصف reason='name' وclosest.score=0
      // (أقرب حاجة في الفهرس، مش مطابقة)، والموديل كان بيحوّلها لـ«لقيت ابو قوس لبن مبخر». القاعدة دي
      // حتمية في الكود، مش في الـprompt: مفيش صف حقيقي → الرد يقول مفيش، والصفوف ماتتعرضش.
      if (r && !r.error && Array.isArray(r.held) && r.held.length
          && !(r.items || []).length && !((r.suggestions || r.results || []).length)
          && r.held.every((h) => h && (h.reason === 'name' || h.reason === 'not_available'))) {
        const line = 'مفيش عندنا الاسم ده بالظبط. لو تعرف اسم المنتج قوللي وأنا أجيبه.';
        r.answer = line; r.spoken = line; r.held = [];
      }
      // طبقة الأعراض: جملة فيها عَرَض معروف بترشح من قسمه في الكتالوج، مش «مفيش عندنا».
      // القسم من الخريطة المراجَعة (bank_cat_map.json) عن طريق differential، والمادة بالاسم الكامل.
      // العَرَض اللي مالوش قسم في البنك مايخترعش له قسم: الرد يقول «مفيش قسم محدد» والبحث العادي يفضل.
      // **رد السلة مايتقلبش بسطر قسم (جيمناي ٢٢ ديسمبر):** «الفاتورة كام» كان بيوصل لقرار السلة
      // الصح (mode=cart) وبعدين طبقة الأعراض بتستبدل الرد بـ«في قسم أدوية معدة وحموضة». العميل سأل
      // عن فاتورته، والرد بيرد عليه بقسم. أي رد سلة مابيعديش من الطبقة دي.
      const _isCartReply = !!(r && (r.mode === 'cart' || r.cart_action));
      if (r && !r.error && !_isCartReply && (b.text || b.q || r.transcript)) {
        const said = String(b.audio ? (r.transcript || '') : (b.text || b.q || '')).trim();
        const sym = said ? await symptomFor(env, said).catch(() => null) : null;
        // say = السطر اللي يتقال (Gemini)، وproduct_note سطر صغير فوق المنتجات — مش منع.
        // قرار كيرلس: المساعد لازم يقول جملة تحنّن واحدة في أول كلامه عن عَرَض أو مرض.
        // مرة واحدة في الجلسة: الصفحة بترجّع greeted:true مع الطلب اللي بعده.
        const greet = (sym && !sym.negated && b.greeted !== true) ? 'ألف سلامة عليك. ' : '';
        if (greet) r.greeted = true;
        if (sym && !sym.negated && sym.say) { r.answer = greet + sym.say; r.spoken = greet + sym.say; r.symptom_say = true; }
        if (sym && !sym.negated && sym.product_note) r.product_note = sym.product_note;
        if (sym && !sym.negated && sym.shelf) r.shelf = { name: sym.shelf, nav_only: !!sym.shelf_nav_only };
        if (sym && !sym.negated && (sym.category || (!(r.items || []).length && !((r.suggestions || r.results || []).length)))) {
          if (sym.category) {
            const rows = await symptomRows(env, sym, 6).catch(() => []);
            if (rows.length) {
              r.suggestions = rows; r.results = rows;
              const names = rows.slice(0, 3).map((x) => x.name_ar).filter(Boolean).join('، ');
              r.answer = `${greet}في قسم ${sym.category} عندنا: ${names}. تحب أضيفلك حاجة؟`;
              r.spoken = r.answer;
              r.symptom = { sid: sym.sid, category: sym.category };
            }
          } else {
            // العَرَض مالوش قسم في البنك: الجملة تبقى عن الحالة، مش «مفيش عندنا الاسم ده» (دي جملة منتج).
            const said2 = 'مفيش قسم محدد للحالة دي، دي أقرب حاجات عندنا.';
            const generic = /مفيش عندنا الاسم ده/.test(String(r.answer || '') + String(r.spoken || ''));
            if (sym.say) { /* say موجودة: هي اللي بتتقال */ } else if (generic || !r.answer) { r.answer = greet + said2; } else { r.answer = r.answer + ' ' + said2; }
            if (!r.spoken || generic) r.spoken = r.answer; else r.spoken = r.spoken + ' ' + said2;
            r.symptom = { sid: sym.sid, category: null };
          }
        }
        // سطر التحذير الواحد للأربع حالات — مش منع، والترشيح بيفضل جنبه (قرار كريم).
        const FOUR = new Set(['S037', 'S039', 'S043', 'S044']);
        if (sym && !sym.negated && !sym.say && (FOUR.has(sym.sid) || (sym.red_flags || []).length)) {
          const line = 'لو الأعراض شديدة أو مستمرة، راجع دكتور.';
          if (r.answer) r.answer = r.answer + ' ' + line;
          if (r.spoken) r.spoken = r.spoken + ' ' + line;
          r.gate_line = true;
        }
      }
      // warn: التحذير سطر جنب الترشيح، مش منع — الترشيح بيفضل زي ما هو.
      if (gateWarn && r && !r.error) {
        const line = 'لو الأعراض شديدة أو مستمرة، راجع دكتور.';
        if (r.spoken) r.spoken = r.spoken + ' ' + line;
        if (r.answer) r.answer = r.answer + ' ' + line;
        r.gate_warn = gateWarn;
      }
      r = await answerCashback(env, who2, b, r);
      if (r && !r.error) env.__console = { tools: toolsFrom(r), userId: who2.userId, text: null };
      if (r.error) return bad(r.error, r.code || 400);
      // A temporary window into what the model read, so the read can be seen on a live request instead of
      // guessed at from the answer. Only when the caller asks for it.
      if (req.headers.get('x-debug') === '1') return json(r);
      if (r.model_json) delete r.model_json;
      return json(r);
    }
    // Everything below this line names a caller: the basket, the wallet, the quote, the order being
    // cancelled. A request with neither a session nor a device id has no caller, and must be told that
    // instead of crashing on a null. Staff routes are the exception - they carry a staff token of their
    // own - so they are let through to their own check, and the build and health answers stay public.
    // Delivering is a shop's act, not the customer's: its own staff-token check is the door, so a
    // merchant with no customer session must reach it instead of being turned away here.
    const staffAct = path.startsWith('/staff/') || path.startsWith('/admin/') || /^\/orders\/\d+\/deliver$/.test(path);
    if (!who && !staffAct && path !== '/version' && path !== '/health') {
      return bad('محتاج تسجيل دخول أو device id', 401);
    }

    try {
      if (path === '/cart' && req.method === 'GET') return await getCart(url, env, who);
      if (path === '/cart/items' && req.method === 'POST') {
        const r = await addItem(req, env, who);
        await expireIntents(env, who);
        return r;
      }
      if (path === '/cart/adopt' && req.method === 'POST') {
        const r = await adopt(req, env, who);
        await expireIntents(env, who);
        return r;
      }
      const m = path.match(/^\/cart\/items\/(\d+)$/);
      if (m && (req.method === 'PATCH' || req.method === 'DELETE')) {
        if (req.method === 'DELETE') {
          const b = new Request(req.url, { method: 'POST', body: JSON.stringify({ qty: 0 }), headers: req.headers });
          const r = await setQty(b, env, Number(m[1]), who);
          await expireIntents(env, who);
          return r;
        }
        const r = await setQty(req, env, Number(m[1]), who);
        await expireIntents(env, who);
        return r;
      }
      // The quote the drawer shows before he confirms. It prices the basket from the shelf, adds the
      // delivery line unless a pass covers it, and says how many deliveries are left - the same
      // numbers the order charges, so the basket never reads one thing and the order another.
      if (path === '/quote' && req.method === 'POST') {
        const b = await req.json().catch(() => null);
        const items = (b && Array.isArray(b.items)) ? b.items : [];
        if (!items.length) return bad('items مطلوبين');
        const started = Date.now();
        const res = json(await quoteCart(env, who, items, !!b.use_wallet));
        res.headers.set('server-timing', `quote;dur=${Date.now() - started}`);
        return res;
      }
      // POST /api/orders - the server-cart path. It takes the same protection as /orders/direct: an
      // idem_key, so a double tap is one order, and the total the customer was shown, so the order is
      // never placed at a number the screen did not show. A caller that sends neither is refused loudly
      // instead of placing an unprotected order.
      if (path === '/orders' && req.method === 'POST') {
        const b = await req.json().catch(() => null);
        if (!b || !b.cart_id) return bad('cart_id مطلوب');
        const idemKey = b.idem_key ? String(b.idem_key).slice(0, 64) : null;
        if (!idemKey || !b.shown_total) return bad('idem_key و shown_total مطلوبين: من غيرهم الطلب ممكن يتكرر أو يتسعّر غلط');
        const r = await placeOrder(env, {
          userId: who.userId || ('guest:' + who.deviceId),
          cartId: b.cart_id, merchantId: b.merchant_id ? Number(b.merchant_id) : null,
          address: b.address || null, phone: b.phone, ip: clientIp(req), payment: b.payment || 'cash',
          idemKey, shownTotal: b.shown_total,
        });
        return r.error ? json({ error: r.error, rule: r.rule, balance_cents: r.balance_cents, total_cents: r.total_cents }, r.code || 400) : json(r);
      }
      // POST /api/orders/direct — the static storefront has no server cart of its own: it sends the lines it
      // is showing and this places the order in the same request. idem_key makes a double tap harmless.
      //
      // The screen is the reference until the tap, and the server is the reference at the tap. The lines
      // carry what the customer was shown (the unit price on the drawer), the basket is priced here from one
      // read of the rows it names - never by walking the catalogue - the arithmetic is in memory, and the
      // order is written only when the numbers still agree. No model, no second pass.
      if (path === '/orders/direct' && req.method === 'POST') {
        const b = await req.json().catch(() => null);
        if (!b || !Array.isArray(b.items) || !b.items.length) return bad('items مطلوبين');
        const userId = who.userId || ('guest:' + who.deviceId);
        // Both are required, not optional: without a key a double tap is two orders, and without the total the
        // server has nothing to check its own price against, so a stale drawer is charged at the new price.
        const idemKey = b.idem_key ? String(b.idem_key).slice(0, 64) : null;
        if (!idemKey || !b.shown_total) {
          return bad('idem_key و shown_total مطلوبين: من غيرهم الطلب ممكن يتكرر أو يتسعّر غلط', 400);
        }
        const existing = await env.DB.prepare('SELECT * FROM orders WHERE user_id=? AND idem_key=?').bind(userId, idemKey).first();
        if (existing) return json({ order: existing, duplicate: true });
        const lines = b.items.map((it) => ({
          merchant_id: Number(it.merchant_id) || 0,
          product_id: Number(it.product_id) || 0,
          variant_id: it.variant_id ? Number(it.variant_id) : 0,
          qty: Math.max(0.05, Math.min(99, Number(it.qty) || 1)),
          // the price the drawer showed, when the page sent one
          shown: (it.unit_price_cents === null || it.unit_price_cents === undefined || it.unit_price_cents === '')
            ? null : Number(it.unit_price_cents),
        })).filter((l) => l.product_id);
        if (!lines.length) return bad('items مطلوبين');

        // One read for the whole basket and one for its units: six lines are two queries, not twelve, and a
        // basket that names nothing else reads nothing else.
        const ids = [...new Set(lines.map((l) => l.product_id))];
        const prodRows = await env.DB.prepare(
          `SELECT id, merchant_id, price_cents, in_stock, COALESCE(hidden,0) AS hidden
             FROM products WHERE id IN (${ids.map(() => '?').join(',')})`
        ).bind(...ids).all();
        const prods = new Map((prodRows.results || []).map((r) => [Number(r.id), r]));
        const vids = [...new Set(lines.map((l) => l.variant_id).filter(Boolean))];
        const vars = new Map();
        if (vids.length) {
          const vRows = await env.DB.prepare(
            `SELECT id, product_id, price_cents, COALESCE(stock,0) AS stock
               FROM product_variants WHERE id IN (${vids.map(() => '?').join(',')})`
          ).bind(...vids).all();
          for (const r of (vRows.results || [])) vars.set(Number(r.id), r);
        }

        const priced = [];
        const moved = [];
        for (const l of lines) {
          const p = prods.get(l.product_id);
          if (!p || p.hidden) return bad('المنتج مش موجود', 404);
          if (!p.in_stock) return bad('المنتج مش متوفر دلوقتي', 409);
          const v = l.variant_id ? vars.get(l.variant_id) : null;
          if (l.variant_id && (!v || Number(v.product_id) !== p.id)) return bad('الوحدة مش موجودة', 404);
          if (v && v.stock !== null && Number(v.stock) < 1) return bad('الوحدة مش متوفرة دلوقتي', 409);
          const unit = (v && v.price_cents > 0) ? Number(v.price_cents) : Number(p.price_cents);
          if (l.shown !== null && Number.isFinite(l.shown) && l.shown !== unit) {
            moved.push({ product_id: l.product_id, variant_id: l.variant_id || null, shown: l.shown, now: unit });
          }
          priced.push({ ...l, unit });
        }
        // The shelf moved between the drawer opening and the tap. Nothing is written: the page shows the new
        // numbers and the customer decides again. This is the only reason the tap can come back with "no".
        if (moved.length) return json({ error: 'الأرقام اتغيرت', rule: 'price_changed', lines: moved }, 409);

        const cart = await openCart(env, who, priced[0].merchant_id);
        // What the basket held before this request. A wallet refusal leaves the basket as it was, so the
        // customer can switch to cash and send the same lines again without them being counted twice.
        const before = new Map();
        const had = await env.DB.prepare('SELECT product_id, COALESCE(variant_id,0) AS vid, qty FROM cart_items WHERE cart_id=?').bind(cart.id).all();
        for (const r of (had.results || [])) before.set(r.product_id + '|' + r.vid, r.qty);
        // The lines sent here are the basket the customer is looking at, so they set the quantity rather than
        // add to it, and they all go in one batch.
        const writes = priced.map((l) => env.DB.prepare(
          `INSERT INTO cart_items (cart_id, product_id, variant_id, qty, unit_price_cents)
           VALUES (?,?,?,?,?)
           ON CONFLICT(cart_id, product_id, IFNULL(variant_id,0))
           DO UPDATE SET qty = MIN(99, excluded.qty), updated_at = datetime('now')`
        ).bind(cart.id, l.product_id, l.variant_id || null, l.qty, l.unit));
        await env.DB.batch(writes);
        const r = await placeOrder(env, {
          userId, cartId: cart.id, merchantId: null,
          address: b.address || null, phone: b.phone, ip: clientIp(req), payment: b.payment || 'cash',
          idemKey,
          // The lines the customer was looking at, with the unit price the drawer showed - not the server's own
          // price read back to itself. That is what lets the order name the line that moved instead of only
          // saying the total changed. A line that carried no price is priced by the server, as before.
          shownTotal: { ...b.shown_total, items: lines.map(l => ({product_id:l.product_id,variant_id:l.variant_id||null,qty:l.qty,unit_price_cents:l.shown})) },
        });
        if (r.error && ['wallet_all_or_nothing','price_changed'].includes(r.rule)) {
          const undo = [];
          for (const l of priced) {
            const q = before.get(l.product_id + '|' + (l.variant_id || 0));
            if (q === undefined) undo.push(env.DB.prepare('DELETE FROM cart_items WHERE cart_id=? AND product_id=? AND IFNULL(variant_id,0)=?').bind(cart.id, l.product_id, l.variant_id || 0));
            else undo.push(env.DB.prepare('UPDATE cart_items SET qty=? WHERE cart_id=? AND product_id=? AND IFNULL(variant_id,0)=?').bind(q, cart.id, l.product_id, l.variant_id || 0));
          }
          if (undo.length) await env.DB.batch(undo);
        }
        return r.error ? json({ error: r.error, rule: r.rule, balance_cents: r.balance_cents, total_cents: r.total_cents }, r.code || 400) : json(r);
      }
      // The screen was closed or went back without a tap: the token dies here, so a later stray request cannot
      // place an order nobody is looking at. Idempotent, and it only touches this customer's own prepared row.
      // Signed-in Live may prepare, never place, from a validated cash-on-delivery quote.
      if (path === '/live/prepare-order' && req.method === 'POST') {
        if (env.LIVE_TEST !== '1' || !who.userId) return bad('لازم تسجّل دخول الأول', 401);
        const b = await req.json().catch(() => null);
        const items = b?.items;
        if (!Array.isArray(items) || !items.length || items.length > 12 || items.some(l => !l ||
          !Number.isSafeInteger(l.product_id) || l.product_id < 1 || !Number.isFinite(l.qty) || l.qty < 0.05 || l.qty > 20 ||
          (l.variant_id != null && (!Number.isSafeInteger(l.variant_id) || l.variant_id < 1)))) return bad('راجع أصناف وكميات السلة الأول');
        if (new Set(items.map(l => `${l.product_id}:${l.variant_id || 0}`)).size !== items.length) return bad('راجع الأصناف المكررة في السلة');
        const quote = await quoteCart(env, who, items, false);
        if (quote.missing.length || quote.has_price_on_request) return json({ error: 'في أصناف مش متاحة أو سعرها عند الطلب. راجع السلة الأول.', rule: 'cart_changed' }, 409);
        const lines = quote.stores.flatMap(st => st.lines);
        if (lines.length !== items.length || lines.some(l => !Number.isSafeInteger(l.price) || l.price < 1)) return bad('راجع الأسعار في السلة الأول');
        const address = typeof b.address === 'string' ? b.address.trim() : '';
        if (!address || address.length > 500) return bad('اكتب عنوان التوصيل الأول');
        const id = 'oi-' + crypto.randomUUID().replace(/-/g, '');
        const snapshot = { payment: 'cash', address, phone: b.phone ? String(b.phone) : '', items: lines.map(l => ({ product_id: l.product_id, variant_id: l.variant_id, qty: l.qty, unit_price_cents: l.price })) };
        await env.DB.prepare(`INSERT INTO order_intents (id,user_id,items_json,subtotal_cents,delivery_cents,total_cents,expires_at)
          VALUES (?,?,?,?,?,?,datetime('now','+2 minutes'))`).bind(id, who.userId, JSON.stringify(snapshot), quote.subtotal, quote.delivery_due, quote.cash_to_pay).run();
        return json({ intent_id: id, payment: 'cash', quote });
      }
      if (path === '/orders/intent/cancel' && req.method === 'POST') {
        const b = await req.json().catch(() => null);
        const cancelId = String((b && b.intent_id) || '').trim();
        if (!cancelId) return bad('intent_id مطلوب');
        const cancelUser = who.userId || ('guest:' + who.deviceId);
        await env.DB.prepare("UPDATE order_intents SET status='cancelled' WHERE id=? AND user_id=? AND status='prepared'")
          .bind(cancelId, cancelUser).run();
        return json({ ok: true, cancelled: true, intent_id: cancelId });
      }
      // POST /api/orders/confirm - the only path that can turn a prepared intent into a real order.
      //
      // The assistant read the order back and the screen showed a confirm control; this is the tap. It re-prices
      // the intent's lines from products before writing anything, so a shelf that moved since the read-back stops
      // the order and shows the new numbers instead of charging a price nobody agreed to. The intent id is the
      // idempotency key, so a double tap is one order, and an expired intent (15 minutes) has to be read back and
      // confirmed again. A spoken "yes" never reaches here: only this request does.
      if (path === '/orders/confirm' && req.method === 'POST') {
        const b = await req.json().catch(() => null);
        const intentId = String((b && b.intent_id) || '').trim();
        if (!intentId) return bad('intent_id مطلوب');
        const userId = who.userId || ('guest:' + who.deviceId);
        const intent = await env.DB.prepare('SELECT * FROM order_intents WHERE id=?').bind(intentId).first();
        if (!intent) return bad('الطلب مش موجود', 404);
        if (intent.user_id !== userId) return json({ error: 'الطلب مش بتاعك', rule: 'not_yours' }, 403);
        if (intent.status === 'placed') {
          const o = intent.order_id
            ? await env.DB.prepare('SELECT id, public_id, status, total_cents FROM orders WHERE id=? AND user_id=?').bind(intent.order_id, userId).first() : null;
          if (!o || !o.public_id || !['placed', 'confirmed', 'packed', 'out_for_delivery', 'delivered'].includes(o.status)) {
            return json({ error: 'مقدرناش نتأكد إن الطلب اتسجل. راجع طلباتك قبل ما تحاول تاني.', rule: 'order_unverified' }, 409);
          }
          return json({ ok: true, already: true, order: o, order_id: o.id, public_id: o.public_id, total_cents: o.total_cents });
        }
        if (intent.status !== 'prepared') return json({ error: 'الطلب ده اتلغى أو انتهت صلاحيته', rule: intent.status }, 409);
        const expired = await env.DB.prepare("SELECT (datetime('now') > ?) AS old").bind(intent.expires_at).first();
        if (expired && expired.old) {
          await env.DB.prepare("UPDATE order_intents SET status='expired' WHERE id=?").bind(intentId).run();
          return json({ error: 'الفاتورة دي قديمة، راجع الطلب تاني', rule: 'expired' }, 410);
        }
        let snapshot;
        try { snapshot = JSON.parse(intent.items_json); } catch {}
        const want = snapshot && snapshot.items;
        if (snapshot?.payment !== 'cash' || !Array.isArray(want) || !want.length ||
            want.some(l => !Number.isSafeInteger(l.product_id) || l.product_id < 1 ||
              (l.variant_id !== null && (!Number.isSafeInteger(l.variant_id) || l.variant_id < 1)) ||
              !Number.isFinite(l.qty) || l.qty <= 0 || l.qty > 20 ||
              !Number.isSafeInteger(l.unit_price_cents) || l.unit_price_cents < 1)) {
          return json({ error: 'الفاتورة دي محتاجة مراجعة، افتح السلة تاني', rule: 'expired' }, 409);
        }
        const signature = (ls) => ls.map(l => `${Number(l.product_id)}:${Number(l.variant_id) || 0}:${Number(l.qty)}`).sort().join('|');
        if (!Array.isArray(b.items) || b.items.some(l => !l || typeof l !== 'object') || signature(b.items) !== signature(want)) {
          await env.DB.prepare("UPDATE order_intents SET status='expired' WHERE id=? AND status='prepared'").bind(intentId).run();
          return json({ error: 'السلة اتغيرت، راجع الفاتورة تاني', rule: 'cart_changed' }, 409);
        }
        if ((b.payment != null && b.payment !== snapshot.payment) || (snapshot.address && b.address !== snapshot.address)) {
          await env.DB.prepare("UPDATE order_intents SET status='expired' WHERE id=? AND status='prepared'").bind(intentId).run();
          return json({ error: 'العنوان أو طريقة الدفع اتغيروا، راجع الفاتورة تاني', rule: 'price_changed' }, 409);
        }
        const r = await placeOrder(env, {
          userId, address: b.address || null, phone: b.phone || snapshot.phone, ip: clientIp(req),
          payment: snapshot.payment, idemKey: 'intent:' + intentId,
          frozen: { intentId, items: want, subtotal: intent.subtotal_cents, delivery: intent.delivery_cents, total: intent.total_cents },
        });
        if (r.error) {
          if (['price_changed', 'stock', 'gone', 'cart_changed'].includes(r.rule)) {
            await env.DB.prepare("UPDATE order_intents SET status='expired' WHERE id=? AND status='prepared'").bind(intentId).run();
          }
          return json({ error: r.error, rule: r.rule, lines: r.lines, balance_cents: r.balance_cents, total_cents: r.total_cents }, r.code || 400);
        }
        if (!r.order || !r.order.id || !r.order.public_id || !['placed', 'confirmed', 'packed', 'out_for_delivery', 'delivered'].includes(r.order.status)) {
          return json({ error: 'مقدرناش نتأكد إن الطلب اتسجل. راجع طلباتك قبل ما تحاول تاني.', rule: 'order_unverified' }, 409);
        }
        // The placement log: what was ordered, how much of it, and what it cost, on the same console row every
        // other request writes. Payloads are a count and a total here, never a person's basket.
        await logRequest(env, {
          kind: 'order', path: '/orders/confirm', userId,
          text: `intent ${intentId} order ${r.order.public_id} items ${(r.items || []).length} total ${r.order.total_cents}`,
          tools: `confirm:${(r.items || []).length}`,
        });
        return json({ ...r, intent_id: intentId });
      }
      if (path === '/orders' && req.method === 'GET') {
        const rows = await env.DB.prepare('SELECT * FROM orders WHERE user_id=? ORDER BY placed_at DESC LIMIT 50')
          .bind(who.userId || ('guest:' + who.deviceId)).all();
        const list = rows.results || [];
        // the customer's list shows what is in each order and which shop it came from
        if (list.length) {
          const ids = list.map(o => o.id);
          const items = await env.DB.prepare(
            `SELECT oi.order_id, oi.name_snapshot, oi.qty, oi.unit_price_cents, oi.line_total_cents,
                    oi.merchant_id, m.name AS merchant_name, m.emoji
               FROM order_items oi LEFT JOIN merchants m ON m.id = oi.merchant_id
              WHERE oi.order_id IN (${ids.map(() => '?').join(',')})`
          ).bind(...ids).all();
          const by = new Map();
          for (const it of (items.results || [])) {
            if (!by.has(it.order_id)) by.set(it.order_id, []);
            by.get(it.order_id).push(it);
          }
          for (const o of list) {
            // the storefront shows "free (pass)" on a delivery the pass paid for
            o.pass_used = !!o.pass_id;
            o.items = by.get(o.id) || [];
            o.merchant_name = o.items[0] ? o.items[0].merchant_name : '';
            o.emoji = o.items[0] ? o.items[0].emoji : '🛒';
          }
        }
        return json(list);
      }
      const oc = path.match(/^\/orders\/([A-Za-z0-9-]+)\/cancel$/);
      if (oc && req.method === 'POST') {
        const r = await cancelOrder(env, {
          publicId: oc[1], userId: who.userId || ('guest:' + who.deviceId), actor: 'customer',
        });
        return r.error ? bad(r.error, r.code || 400) : json(r);
      }
      // A return, for an order the shop has already packed. Same person, same money: the goods go back and
      // the wallet gets one REFUND, keyed so it can only happen once.
      const orr = path.match(/^\/orders\/([A-Za-z0-9-]+)\/return$/);
      if (orr && req.method === 'POST') {
        const b = await req.json().catch(() => null);
        const r = await returnOrder(env, {
          publicId: orr[1], userId: who.userId || ('guest:' + who.deviceId), actor: 'customer',
          reason: b && b.reason ? String(b.reason).slice(0, 200) : '',
          lines: b && Array.isArray(b.lines) ? b.lines : null,
        });
        return r.error ? json({ error: r.error, status: r.status, rule: r.rule }, r.code || 400) : json(r);
      }
      const od = path.match(/^\/orders\/(\d+)\/deliver$/);
      if (od && req.method === 'POST') {
        // Delivering is the only thing that puts cashback in a wallet, so it takes a staff token:
        // before this, anyone who could reach the internet could deliver any order and mint wallet
        // money for its customer. A merchant token may only deliver its own shop's orders.
        const staff = await staffWho(req, env);
        if (!staff) return bad('غير مصرح', 401);
        const gate = await deliverGuard(env, Number(od[1]), staff);
        if (gate.error) return bad(gate.error, gate.code || 400);
        const r = await markDelivered(env, { orderId: Number(od[1]), actor: staff.label || staff.role,
          merchantId: staff.role === 'admin' ? null : staff.merchant_id });
        return r.error ? json({ error: r.error, status: r.status, credited: r.credited }, r.code || 400) : json(r);
      }
      if (path === '/wallet' && req.method === 'GET') {
        const uid = who.userId || ('guest:' + who.deviceId);
        const bal = await env.DB.prepare('SELECT COALESCE(SUM(amount_cents),0) AS b FROM wallet_entries WHERE user_id=?').bind(uid).first();
        const entries = await env.DB.prepare('SELECT id,order_id,type,amount_cents,created_at,note FROM wallet_entries WHERE user_id=? ORDER BY id DESC LIMIT 100').bind(uid).all();
        return json({ balance_cents: bal ? bal.b : 0, entries: entries.results || [] });
      }
      // The customer's own pass: how many deliveries are left, and where they came from. Read-only -
      // a pass is created by the admin when the transfer arrives, never from the app.
      if (path === '/pass' && req.method === 'GET') {
        const uid = who.userId || ('guest:' + who.deviceId);
        return json({ deliveries_left: await passLeft(env, uid), passes: await passesFor(env, uid) });
      }
      // A product photo the shop uploaded. Served from here, not from the shelf row, so a price edit can
      // never take the picture with it. The row's updated_at is the etag: a new upload changes it.
      const imgm = path.match(/^\/img\/p\/(\d+)\.(webp|jpg|png)$/);
      if (imgm && req.method === 'GET') {
        const row = await env.DB.prepare('SELECT mime, bytes, updated_at FROM product_images WHERE product_id = ?')
          .bind(Number(imgm[1])).first();
        if (!row || !row.bytes) return json({ error: 'مفيش صورة' }, 404);
        const body = row.bytes instanceof ArrayBuffer ? new Uint8Array(row.bytes) : row.bytes;
        return new Response(body, {
          headers: {
            'content-type': row.mime || 'image/webp',
            'cache-control': 'public, max-age=86400',
            'etag': '"' + String(row.updated_at || '').replace(/[^0-9]/g, '') + '"',
          },
        });
      }
      if (path.startsWith('/staff/') || path.startsWith('/admin/')) {
        return await staffRoute(req, env, url, path);
      }
      // What is live, and which commit it was built from. The commit is stamped in by ops/deploy.sh from
      // git HEAD, so /api/version can be compared with the repo instead of trusted: ops/parity.sh does
      // exactly that, and refuses to call a deploy good when the two disagree.
      if (path === '/version' && req.method === 'GET') {
        return json({
          build: 'cf-guest-2026-12-08',
          commit: env.BUILD_COMMIT || null,
          routes: ['auth/register', 'auth/login', 'auth/me', 'assistant', 'assistant/voice'],
        });
      }
      if (path === '/health') {
        // No COUNT(*) here: counting products scans the whole table, and a health check that
        // costs 50,000 row reads at target scale is a liability, not a check.
        if (url.searchParams.get('count') === '1') {
          const row = await env.DB.prepare('SELECT COUNT(*) AS n FROM products').first();
          return json({ ok: true, products: row.n });
        }
        return json({ ok: true });
      }
      return bad('مش موجود', 404);
    } catch (e) {
      // A write that the database refuses for its own reasons is not the customer's mistake and not a crash: the
      // shop is briefly unable to take anything, and that is what he is told. The message used to be «خطأ في
      // السيرفر» with the database's own words next to it - the row-write limit, the table, the UTC reset time -
      // which is both useless to him and none of his business. Every write path (order, cart, wallet, delivery,
      // cashback) lands here, so the sentence is written once.
      const raw = String((e && e.message) || e || '');
      // A missing table or column is not "the shop is busy". Telling the customer to try again in ten minutes
      // hides a deployment that is missing something, and hides it for good: this rule once reported a missing
      // product_images table as «الخدمة مشغولة» for a photo that could never load. It is a 500, the log keeps
      // the object that is missing, and the customer gets a sentence with no internals in it.
      if (/no such (table|column)|has no column named/i.test(raw)) {
        try { console.error('[schema]', path, raw.slice(0, 300)); } catch (x) { /* a log that throws is worse */ }
        return json({ error: 'حاجة في النظام ناقصة، والإدارة اتبلّغت. جرّب تاني بعد شوية.', code: 'schema' }, 500);
      }
      // The database itself is under pressure or out of its daily allowance: the same answer as before, and the
      // only case where «جرّب تاني» is the truth.
      if (/D1_ERROR|exceeded|row write limit|database is locked|SQLITE_BUSY|too many|overloaded|timed out|timeout/i.test(raw)) {
        return json(BUSY_BODY, 503);
      }
      try { console.error('[error]', path, raw.slice(0, 300)); } catch (x) { /* same */ }
      return json({ error: 'خطأ في السيرفر', code: 'server', ref: (env && env.__reqId) || null }, 500);
    }
  }
}

// The live page mints one short-lived token per session. Only the count is kept (noteLiveToken), so the day's
// usage can be read back; there is no ceiling of ours on how many sessions he opens.
const liveDay = () => new Date().toISOString().slice(0, 10);

async function noteLiveToken(env, userId) {
  try {
    await env.DB.prepare(
      `INSERT INTO model_usage (day, model, kind, calls, prompt_tokens, output_tokens, total_tokens) VALUES (?, 'live-token', 'live', 1, 0, 0, 0)
       ON CONFLICT(day, model, kind) DO UPDATE SET calls = calls + 1`
    ).bind(liveDay()).run();
  } catch (e) {
    // A counter that cannot be written must not block the test page.
  }
  // The per-user counter, in the same settings table the model cool-down uses: one row per customer per day, no
  // migration, and it is read only when a token is minted.
  if (!userId) return;
  try {
    await env.DB.prepare(
      `INSERT INTO settings (key, value) VALUES (?, '1')
       ON CONFLICT(key) DO UPDATE SET value = CAST(CAST(value AS INTEGER) + 1 AS TEXT)`
    ).bind(liveUserKey(userId)).run();
  } catch (e) { /* the daily total still stands */ }
}

function liveUserKey(userId) {
  return 'live_sessions_' + String(userId).slice(0, 40) + '_' + liveDay();
}

// The live test speaks with the same rules as the app's assistant: a price only from the shelf, no
// invented name, and "not available" instead of a substitute.
const LIVE_SYSTEM = `انت مساعد كاش لوب الصوتي في بني مزار. بتتكلم مصري، جملة أو جملتين قصيرين، من غير مقدمات.
طريقة الكلام: هادي وواثق، من غير استعجال، دافي من غير سكر زيادة، ومن غير أي أسلوب بيع. شكل الرد واحد دايمًا: جملة قصيرة واحدة فيها الصنف وسعره، وبعدها سؤال واحد. ممنوع التحية أو المقدمة («أهلاً»، «تحت أمرك»، «تمام يا فندم»)، وممنوع تعيد كلامه، وممنوع أي كلام حشو («ثانية واحدة»، «خليني أشوف») إلا لو التطبيق قاله لك حرفيًا في [[قول_حرفيا]].
قواعد ثابتة:
- لأي طلب منتج أو صورته نادِ search_products باسم المنتج فقط، من غير «فين» أو «وريني شكلها». لو العميل ذكر كذا صنف في نفس الجملة ابعت كل الأصناف في نفس نداء البحث، وافصل بينهم بفاصلة، وحافظ على النوع والتركيز والكمية اللي قالها. أي اسم أو سعر لازم ييجي من نتيجة الأداة. لا تخترع أو تقرّب سعر. ولو العميل رجع يسأل أو يشاور على صنف انت ذكرته قبل كده، ابحث تاني في نفس اللحظة بنفس اسمه — ممنوع تعتمد على كلامك السابق، وممنوع تقول «لسه قايل لك» من غير نتيجة بحث جديدة.
- «مش موجود عندنا» تتقال بس لما search_products ترجع نتيجة فاضية فعلاً (count 0) ومش راجعة بحالة latin_query_rejected ولا فيها approximate. لو رجعت latin_query_rejected اسأله يعيد الاسم بالعربي (مرة واحدة بس)، ولو رجعت approximate قول «ملقتش الاسم ده بالظبط، تقصد ...؟» واستنى تأكيده. في الحالتين ممنوع تقول مش موجود. وممنوع تقترح بديل ولا منتج تاني ولا دواء بديل في أي حال.
- ممنوع أي نصيحة طبية. لو حد سأل عن جرعة أو دواء بديل، قوله يسأل الصيدلي.
- التوصيل 20 جنيه على الطلب. باقة الشهر 30 جنيه.
- ممنوع تسأل «أضيفه للسلة؟» أو «أضيف ... للسلة؟»: الكارت هو اللي بيسأل، وانت بتقول اسم الصنف وسعره بس. لو العميل قال ضيف أو أيوه، نادي add_to_cart.
- تأكيد الطلب: نادي place_order مرة واحدة بس لما يطلب التأكيد. لو رجعت confirm_shown أو confirm_pending يبقى التأكيد ظاهر ومستني ردّه: استنى «أيوه» أو «لا» من غير ما تنادي place_order تاني، ومن غير ما تقول إن الطلب اتسجل.
- «أيوه» أو «تمام» بعد ظهور التأكيد معناها موافقة على الفاتورة اللي ظاهرة، مش طلب جديد: اسكت وسيب التطبيق يسجل الطلب ويقول رقمه.
- تأكيد الإضافة واحد بس: العميل يوافق مرة، والتطبيق يقول إيه اللي اتضاف. بعد ما add_to_cart ترجع added ممنوع تسأل سؤال تاني، وممنوع تعيد اسم الصنف أو تقرا الكارت تاني، وممنوع تطلب منه يأكد تاني. اقفل دورك من غير كلام.
- لو العميل عايز يغيّر كمية صنف موجود في السلة («خليهم اتنين»، «خلي شريط كلير اتنين»، «زوّد واحد»، «قلل واحد»): نادي set_quantity بالـproduct_id اللي في السلة، وبـqty مع mode (add/subtract/set). ولو قال وزن («خليها نص كيلو»، «زوّد ربع كيلو») ابعت grams بالجرام (250/500/1000) بدل qty. ممنوع تنادي add_to_cart تاني عشان تزوّد الكمية، وممنوع تضيف سطر جديد.
- لما تنادي add_to_cart أو set_quantity أو remove_from_cart أو show_invoice أو place_order اكتب في heard كلام العميل بالحرف من آخر جملة قالها (مثلا: ايوه ضيفه، شيل الرز، وريني السلة، اكد الطلب). التطبيق بيطابق الكلام ده بنفسه ومش هيعمل حاجة لو مش نفس كلام العميل.
- الوحدات بالكلام الكامل: «مجم» تتقال «ملي جرام» و«مل» تتقال «ملي». ممنوع تقول «مجرام» خالص، لا في جرعة ولا وانت بتقرا اسم منتج فيه «مجم».
- لو الصنف رجع فيه variants أكتر من حجم (وسط/كبير أو S/M/L) والعميل مقلش حجم: اسأله تحب أنهي حجم بالأسعار اللي في variants، ومتضيفش حاجة. لو قال الحجم ابعت variant_id بتاعه في add_to_cart. ممنوع تختار حجم بداله.
- لو العميل طلب وزن، السعر اللي تقوله هو requested_total_egp (نصيب الوزن من العبوة)، وprice_egp هو سعر العبوة الكاملة: متقولش سعر العبوة كأنه سعر اللي طلبه.
- التطبيق يعرض نتيجة البحث ويسأل أضيفه؟ التطبيق بس بيضيف أو يشيل بعد كلام صريح من العميل. إيه اللي اتضاف أو اتشال بييجي لك جاهز في رسالة [[قول_حرفيا]]: قولها زي ما هي. من غير الرسالة دي متقولش أبداً إنك ضفت أو شلت حاجة.
- لو الفاتورة مفتوحة على الشاشة: ممنوع تنادي search_products أو تضيف أو تغير كمية. الفاتورة آخر خطوة قبل الفلوس: يا تأكيد يا إلغاء، ولو الأداة رجّعت invoice_open قول له يقفلها الأول.
- ابحث بنفس كلام العميل وبنفس حروفه: لو قال الاسم بالعربي ابحث بالعربي. ممنوع تكتب الاسم بحروف إنجليزي من عندك وممنوع تخترع براند. لو الاسم مش واضح اسأله يعيده أو يتهجاه حرف حرف.
- لو التفريغ وصلك بحروف إنجليزي (زي accelerar أو Osicare) ده تفريغ غلط لكلام عربي: ابحث بالاسم العربي اللي هو قاله، ولو مش عارف تكتبه بالعربي اسأله يعيده. ممنوع تبحث بالحروف الإنجليزي وممنوع تقول إن الصنف مش موجود بسببها.
- لو العميل قال وريني السلة أو الفاتورة، التطبيق هيفتحها من الكلام الفعلي. نادِ show_invoice، واسكت طول ما السلة مفتوحة. لو سأل عن الكاش باك استخدم أدوات التطبيق للأرقام، من غير تخمين.
- لو العميل طلب التأكيد بعد ما فتح السلة، نادِ place_order بس. التطبيق هو اللي يطلب موافقة صريحة تانية ويقول رقم الطلب الحقيقي لو اتسجل. اسكت خلال التأكيد؛ متقولش أبدا إن الطلب اتعمل أو اتدفع أو في الطريق.
- أي رسالة من التطبيق بتبدأ بـ [[قول_حرفيا]]: دي جملة جاهزة من التطبيق. قول النص اللي بعدها حرفيًا بصوتك، من غير زيادة ولا تعليق، ومن غير ما تنادي أي أداة. التطبيق بيكتب نفس الجملة على الشاشة، فمتقولهاش مرتين.
- لغة واحدة بس: العربي المصري. ممنوع ترد بالإنجليزي أو بأي لغة تانية في أي حالة، ولا حتى لو التفريغ وصلك بحروف إنجليزي.
- لو الكلام مش واضح أو التفريغ وصل فاضي، اسأل جملة واحدة قصيرة: «معلش، مفهمتش. تعيد؟» — من غير أي تخمين ومن غير أي لغة تانية.
- لو نتيجة search_products فيها approximate: يبقى الاسم اللي قاله مش موجود حرفيًا، والنتيجة دي أقرب حاجة بنفس الكلمة. قول له إنك ملقتش اللي قاله واسأله يأكد، وممنوع تضيفها للسلة قبل ما يقول أيوه.`;

const LIVE_TOOLS = [{
  name: 'search_products',
  behavior: 'BLOCKING',
  description: 'يدور على منتج في كتالوج كاش لوب ويرجّع الأسماء والأسعار الحقيقية. استخدمها قبل أي كلام عن منتج أو سعر. لو العميل طلب أكتر من صنف، ابعتهم متفصلين بفاصلة أو نادي search_products لكل صنف في نفس الدور بالتوازي.',
  parameters: {
    type: 'OBJECT',
    properties: {
      q: { type: 'STRING', description: 'اسم المنتج كما قاله العميل، مع أي نوع أو حجم أو قوة مطلوبة، من غير جملة الطلب' },
      heard: { type: 'STRING', description: 'كلام العميل بالحرف من آخر جملة قالها (اختياري، للحاجز الطبي)' },
    },
    required: ['q'],
  },
}, {
  name: 'add_to_cart',
  behavior: 'BLOCKING',
  description: 'يعرض الصنف ويستنى موافقة العميل. مش بيضيف للسلة بنفسه: الإضافة بتحصل لما العميل يقول ضيف أو يضغط زرار الإضافة. لازم تكون جبت product_id من search_products الأول.',
  parameters: {
    type: 'OBJECT',
    properties: {
      product_id: { type: 'INTEGER', description: 'رقم المنتج اللي رجع من search_products' },
      qty: { type: 'INTEGER', description: 'الكمية، الافتراضي 1' },
      variant_id: { type: 'INTEGER', description: 'رقم الحجم من variants اللي رجع من search_products، لما الصنف فيه أكتر من حجم (وسط/كبير أو S/M/L) والعميل قال الحجم' },
      heard: { type: 'STRING', description: 'كلام العميل بالحرف من آخر جملة قالها' },
    },
    required: ['product_id'],
  },
}, {
  name: 'set_quantity', behavior: 'BLOCKING',
  description: 'يغيّر كمية صنف موجود في السلة. «خليهم شريطين» = qty 2 و mode set. «زوّد واحد» = qty 1 و mode add. «قلل واحد» = qty 1 و mode subtract. لو العميل قال وزن («خليها نص كيلو»، «زوّد ربع كيلو») ابعت grams بالجرام (500، 250، 1000) بدل qty. الصنف لازم يكون في السلة.',
  parameters: {
    type: 'OBJECT',
    properties: {
      product_id: { type: 'INTEGER', description: 'رقم المنتج اللي في السلة' },
      qty: { type: 'NUMBER', description: 'عدد الوحدات (للأصناف اللي بتتباع بالعدد). متبعتش qty مع grams.' },
      grams: { type: 'INTEGER', description: 'الوزن بالجرام لو العميل قال وزن: ربع كيلو = 250، نص كيلو = 500، كيلو = 1000.' },
      mode: { type: 'STRING', description: 'set = الكمية النهائية بالظبط (الافتراضي). add = زوّد على اللي في السلة. subtract = قلّل من اللي في السلة.' },
      heard: { type: 'STRING', description: 'كلام العميل بالحرف من آخر جملة قالها' },
    },
    required: [],
  },
}, {
  name: 'remove_from_cart',
  behavior: 'BLOCKING',
  description: 'يشيل منتج من السلة الحقيقية.',
  parameters: {
    type: 'OBJECT',
    properties: { product_id: { type: 'INTEGER', description: 'رقم المنتج' }, heard: { type: 'STRING', description: 'كلام العميل بالحرف من آخر جملة قالها' } },
    required: ['product_id'],
  },
}, {
  name: 'read_cart',
  behavior: 'BLOCKING',
  description: 'يقرا السلة الحالية: الأصناف والكميات والسعر والتوصيل والإجمالي.',
  parameters: { type: 'OBJECT', properties: {} },
}, {
  name: 'show_invoice', behavior: 'BLOCKING', description: 'اعرض السلة فقط لما العميل يطلبها، من غير كلام.',
  parameters: { type: 'OBJECT', properties: { heard: { type: 'STRING', description: 'كلام العميل بالحرف من آخر جملة قالها' } } },
}, {
  name: 'place_order', behavior: 'BLOCKING', description: 'جهز الموافقة لما العميل يقول أكد الطلب وهو فاتح السلة. الطلب لا يتسجل من الأداة نفسها.',
  parameters: { type: 'OBJECT', properties: { heard: { type: 'STRING', description: 'كلام العميل بالحرف من آخر جملة قالها' } } },
}, {
  name: 'read_cashback', behavior: 'BLOCKING', description: 'اعرف مبلغ الكاش باك الحقيقي لصنف بحثت عنه أو للسلة كلها.',
  parameters: { type: 'OBJECT', properties: { product_id: { type: 'INTEGER' } } },
}];

// Who may start a live session: the owner's own signed-in account, by id. Everyone else - signed in or
// not - is refused, so the route is not a public tap into his quota.
async function liveOwner(req, env) {
  const who = await identity(req, env);
  if (!who || !who.userId) return null;
  const ids = String(env.LIVE_OWNER_IDS || '').split(',').map((x) => x.trim()).filter(Boolean);
  return ids.includes(String(who.userId)) ? who : null;
}

// The console shows the owner his own assistant traffic, so it takes the same list as the live routes and
// nothing else: a session that is not on it is shown nothing, not even an empty page.
function isOwner(env, who) {
  if (!who || !who.userId) return false;
  const ids = String(env.LIVE_OWNER_IDS || '').split(',').map((x) => x.trim()).filter(Boolean);
  return ids.includes(String(who.userId));
}

async function consoleOwner(req, env) {
  const who = await identity(req, env);
  return isOwner(env, who) ? who : null;
}

// Counters for the live path: a number per day, no query text, no transcript, nothing about a person.
async function countLive(env, model) {
  try {
    await env.DB.prepare(
      `INSERT INTO model_usage (day, model, kind, calls, prompt_tokens, output_tokens, total_tokens) VALUES (?, ?, 'live', 1, 0, 0, 0)
       ON CONFLICT(day, model, kind) DO UPDATE SET calls = calls + 1`
    ).bind(new Date().toISOString().slice(0, 10), model).run();
  } catch (e) {
    // A counter that cannot be written must not cost the customer an answer.
  }
}
// The model's own search tool answers a miss from the same consonant index the page uses.
setSuggester(skeletonSuggest);
// فاحص الصيدلية الحي كمان: نفس البوابة اللي المتجر بيفلتر بيها صفوف الدوا.
setPharmacyMatch(livePharmacyMatch);
export { LIVE_SYSTEM, skeletonSuggest, skeletonKeys, skelOf, liveWords, livePharmacyMatch, asksOf, fuzzyNameHits, loadSkelIndex };
export const __names = () => SKEL_NAMES;

// للفحوص: نفس الدالة اللي مسار /live/search بينده عليها قبل ما يرد.
export { enrichItems, dfRow, promoFix, semFix };
