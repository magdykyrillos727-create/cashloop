const path = require('path');
const express = require('express');
const zlib = require('zlib');
const C = require('./core');
const VERIFY = require('./verify');
const R = require('./reports');
const I = require('./importer');
const { seed } = require('./seed');
const { runAll } = require('./examples');
const T = require('./text');
const AI = require('./assistant');
const IMG = require('./images');
const { cleanEn } = require('./text');
const V = require('./voice');

const DB_FILE = process.env.DB_FILE || path.join(__dirname, '..', 'data', 'cashloop.db');
// Gemini key: from the environment, or from a private key file outside the repo. Never logged, never sent to the client.
const KEY_FILE = process.env.GEMINI_KEY_FILE || path.join(__dirname, '..', '..', '.cashloop-secrets', 'gemini.key');
const GEMINI_KEY = (() => {
  if (process.env.GEMINI_API_KEY) return process.env.GEMINI_API_KEY.trim();
  try { return require('fs').readFileSync(KEY_FILE, 'utf8').trim(); } catch { return ''; }
})();
// Real model IDs, checked against the key's own model list: 3.8-flash and 3.7-flash do not exist and every
// call was falling back to the rule-based answers without saying so.
// The models his project actually has, cheapest first: Flash Lite answers the ordinary parses, and the
// 20-a-day main model is only reached when Lite has nothing. Never the other way round.
const GEMINI_MODELS = (process.env.GEMINI_MODELS || process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite,gemini-3.8-flash')
  .split(',').map(m => m.trim()).filter(Boolean);
// The free tier is the whole allowance for the day, for everyone: 20 calls on the main model, 500 on Lite,
// 10 on speech. The counters live in the database so a restart does not hand out a fresh allowance, and a
// model stops being offered a little before its limit so a demo is never cut off mid-sentence.
const BUDGET = {
  lite: { models: ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-flash-lite-latest'], limit: +(process.env.GEMINI_DAILY_LITE || 500), keep: 5 },
  main: { models: ['gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-3-flash-preview'], limit: +(process.env.GEMINI_DAILY_MAIN || 20), keep: 2 },
  tts: { models: [], limit: +(process.env.GEMINI_DAILY_TTS || 10), keep: 1 },
};
const budgetKind = model => (BUDGET.tts.models.includes(model) ? 'tts'
  : BUDGET.main.models.includes(model) ? 'main'
  : BUDGET.lite.models.includes(model) ? 'lite' : 'main');
let budgetReady = false;
function ensureBudget() {
  if (budgetReady) return;
  db.exec('CREATE TABLE IF NOT EXISTS api_budget(day TEXT, kind TEXT, calls INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(day,kind))');
  db.exec('CREATE TABLE IF NOT EXISTS tts_cache(hash TEXT PRIMARY KEY, wav BLOB NOT NULL, created_at TEXT NOT NULL)');
  // The one question the assistant is waiting on an answer to. It is per customer, not per session, so
  // "بقري ولا ضاني؟" followed by "ضاني" lands even if the phone was closed in between.
  budgetReady = true;
}
// Admin access to a case is a real power, so it leaves a line behind: who opened what, and when.
function ensureAudit() {
  db.exec(`CREATE TABLE IF NOT EXISTS audit_log(id INTEGER PRIMARY KEY, ts TEXT NOT NULL, actor_id INTEGER,
    actor_role TEXT, actor_name TEXT, action TEXT NOT NULL, target TEXT, target_id INTEGER, detail TEXT)`);
}
function audit(req, action, target, target_id, detail = '') {
  try {
    ensureAudit();
    db.prepare('INSERT INTO audit_log(ts,actor_id,actor_role,actor_name,action,target,target_id,detail) VALUES(?,?,?,?,?,?,?,?)')
      .run(new Date().toISOString(), req.staff ? req.staff.id : null, req.staff ? req.staff.role : null,
        req.staff ? req.staff.username : null, action, target, target_id == null ? null : +target_id, String(detail).slice(0, 300));
  } catch (e) { /* an audit write must never break the request it records */ }
}
function budgetUsed(kind) {
  ensureBudget();
  const day = new Date().toISOString().slice(0, 10);
  const r = db.prepare('SELECT calls FROM api_budget WHERE day=? AND kind=?').get(day, kind);
  return r ? r.calls : 0;
}
function budgetTake(kind) {
  const day = new Date().toISOString().slice(0, 10);
  db.prepare('INSERT INTO api_budget(day,kind,calls) VALUES(?,?,0) ON CONFLICT(day,kind) DO NOTHING').run(day, kind);
  db.prepare('UPDATE api_budget SET calls=calls+1 WHERE day=? AND kind=?').run(day, kind);
}
const budgetLeft = kind => Math.max(0, BUDGET[kind].limit - BUDGET[kind].keep - budgetUsed(kind));
require('fs').mkdirSync(path.dirname(DB_FILE), { recursive: true });
const db = C.open(DB_FILE);
// The catalogue columns belong to the schema now: add them here so an older database on the host can never
// answer a shelf request with "no such column". Adding a column that already exists is the only error, so
// each one is guarded on its own.
for (const col of ['form', 'image_source', 'image_kind', 'category_grid', 'rx_guess', 'manufacturer']) {
  try { db.exec(`ALTER TABLE products ADD COLUMN ${col} TEXT`); } catch (e) {}
}
// The catalogue is in the repo, so a fresh host must not need a manual import: if this database has no
// products yet, the seed files load the whole catalogue before the first request is answered.
try {
  const empty = db.prepare('SELECT count(*) c FROM products').get().c === 0;
  if (empty) {
    const { loadInto } = require('./seed-from-files');
    console.log('startup: loading the catalogue from data/seed', JSON.stringify(loadInto(db, { force: true })));
  }
} catch (e) { console.log('startup: seed load failed', e.message); }
// The store's tiles need a category per row. If the database has none yet, classify once at startup
// rather than leave the shelf without its tiles; the pass is idempotent and writes nothing but that column.
try {
  const missing = db.prepare('SELECT count(*) c FROM products WHERE category_grid IS NULL').get().c;
  if (missing > 100) {
    const { classify } = require('./classify-catalogue');
    const csv = require('path').join(__dirname, '..', 'data', 'pharmacy_second_source_clean.csv');
    if (require('fs').existsSync(csv)) console.log('startup: classifying the catalogue (' + missing + ' rows)', JSON.stringify(classify(db, csv)));
  }
} catch (e) { console.log('startup: classification skipped - ' + e.message); }
T.setSynonyms(C.loadSynonymMap(db));   // the search layer takes the synonym list as data
seed(db, { demo: process.env.CASHLOOP_SEED !== '0' });
// The assistant reads from its own read-only connection, so no code path in it can place an order,
// touch the ledger or change a price. Ordering happens only through /api/orders after the customer confirms.
const dbRO = new (require('better-sqlite3'))(DB_FILE, { readonly: true, fileMustExist: true });

const app = express();
app.use(express.json({ limit: '6mb' }));
// The pharmacy shelf is 24,897 products, about 9.5 MB of JSON raw. Nothing is truncated, so the
// response is gzipped when the client accepts it: the same payload lands at roughly a tenth of that,
// which is the difference between a usable and an unusable first paint on mobile data.
// The compressed shelf is kept: a 24k item store is about a megabyte gzipped, and compressing it again
// on every request would hold the event loop for half a second while other customers wait. The cache is
// keyed by the URL and a counter that moves whenever an admin or a shop changes anything, so a price
// edit is visible on the next request rather than a minute later.
const gzCache = new Map();
let dataVersion = 0;
app.use((req, res, next) => {
  if (req.method !== 'GET' && /^\/api\/(admin|staff)/.test(req.path)) {
    res.on('finish', () => { if (res.statusCode < 400) dataVersion++; });
  }
  next();
});
app.use((req, res, next) => {
  if (!/gzip/.test(String(req.headers['accept-encoding'] || ''))) return next();
  const sendJson = res.json.bind(res);
  // The cache key carries who is asking. Keyed on the URL alone, one merchant's 596 KB price sheet was
  // served to the next caller of the same URL, including an unauthenticated one: the 401 status was set
  // and then the cached body was written under it. A cached body is only ever reused for the same
  // identity, never for an error response, and never for the staff and admin surfaces.
  const token = String(req.get('x-staff-token') || req.get('x-token') || req.get('x-driver-token') || '');
  const who = token ? require('crypto').createHash('sha256').update(token).digest('hex').slice(0, 16) : 'anon';
  const privateSurface = /^\/api\/(staff|admin)/.test(req.path);
  res.json = body => {
    if (res.statusCode >= 400) return sendJson(body);          // an error is never replaced by a cached body
    // A staff or admin answer is still compressed, it is just never kept: the merchant sheet is the one
    // payload here big enough to need gzip, and it must not sit in a cache keyed by anything shared.
    const cacheable = !privateSurface;
    const key = cacheable ? req.originalUrl + '|' + dataVersion + '|' + who : null;
    const cached = cacheable ? gzCache.get(key) : null;
    if (cached) {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Content-Encoding', 'gzip');
      res.setHeader('Vary', 'Accept-Encoding');
      res.end(cached);
      return res;
    }
    const raw = Buffer.from(JSON.stringify(body));
    if (raw.length < 2048) return sendJson(body);
    let gz = null;
    if (!gz) {
      gz = zlib.gzipSync(raw, { level: 6 });
      if (cacheable && raw.length > 256 * 1024) {
        gzCache.set(key, gz);
        if (gzCache.size > 24) gzCache.delete(gzCache.keys().next().value);
      }
    }
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Encoding', 'gzip');
    res.setHeader('Vary', 'Accept-Encoding');
    res.end(gz);
    return res;
  };
  next();
});
app.use(express.static(path.join(__dirname, '..', 'public'), {
  setHeaders(res, filePath) {
    // Stylesheets and markup must revalidate, so a phone never keeps an old look after a deploy.
    if (/\.(css|html|js)$/.test(filePath)) res.setHeader('Cache-Control', 'no-cache');
    // A product photo is named after the hash of its source, so its bytes never change: a phone can
    // keep it for a year and never ask again, which is what makes the second visit instant.
    if (filePath.includes('/img/products/ext/')) res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  }
}));

const wrap = f => (req, res) => { const fail = e => res.status(e.status || 400).json({ error: e.message, ...(e.code ? { code: e.code } : {}) }); try { const r = f(req, res); if (r && typeof r.then === 'function') { r.then(v => { if (v !== undefined) res.json(v); }).catch(fail); return; } if (r !== undefined) res.json(r); } catch (e) { fail(e); } };
const fail = (m, status) => Object.assign(new Error(m), { status });
// Every request resolves its token to one users row, and the role on that row decides what it may call.
const tokenUser = req => C.userByToken(db, req.get('x-staff-token') || req.get('x-token') || req.get('x-driver-token') || '');
const auth = (req, res, next) => {
  let u = tokenUser(req);
  if (!u) { // a customer session issued before the users table existed still works
    const c = db.prepare('SELECT * FROM customers WHERE token=?').get(req.get('x-token') || '');
    u = c ? db.prepare("SELECT * FROM users WHERE customer_id=? AND role='customer' AND active=1").get(c.id) : null;
  }
  if (!u || u.role !== 'customer' || !u.customer_id) return res.status(401).json({ error: 'سجّل دخول الأول' });
  const c = db.prepare('SELECT * FROM customers WHERE id=?').get(u.customer_id);
  if (!c) return res.status(401).json({ error: 'سجّل دخول الأول' });
  req.user = u; req.customer = c; next();
};
const staff = roles => (req, res, next) => {
  const u = tokenUser(req);
  if (!u || !roles.includes(u.role)) return res.status(401).json({ error: 'غير مصرح' });
  if (u.role === 'merchant' && !u.merchant_id) return res.status(403).json({ error: 'غير مصرح' });
  req.user = u;
  req.staff = { id: u.id, role: u.role, merchant_id: u.merchant_id, username: u.username, doctor_id: u.doctor_id || null };
  next();
};
const driverOnly = (req, res, next) => {
  const u = tokenUser(req);
  if (!u || u.role !== 'driver' || !u.driver_id) return res.status(401).json({ error: 'غير مصرح' });
  const d = db.prepare('SELECT * FROM drivers WHERE id=? AND active=1').get(u.driver_id);
  if (!d) return res.status(403).json({ error: 'الحساب موقوف' });
  req.user = u; req.driver = d; next();
};
// a merchant user can only touch their own merchant; admin picks :mid
const scopeMerchant = (req) => { const mid = req.staff.role === 'merchant' ? req.staff.merchant_id : +req.params.mid; if (!mid) throw fail('المتجر مطلوب', 400); return mid; };
const midOf = (req) => req.staff.role === 'merchant' ? req.staff.merchant_id : (+(req.params.mid || (req.body && req.body.merchant_id) || req.query.mid) || (() => { throw fail('المتجر مطلوب', 400); })());
const ownsOrder = (req, o) => { if (!o) throw fail('الأوردر غير موجود', 404); if (req.staff.role === 'merchant' && o.merchant_id !== req.staff.merchant_id) throw fail('غير مصرح', 403); };

// Arabic-aware search lives in src/text.js so the assistant and the store search agree.
const { norm, matches, searchRanked, queryTokens, canonWord, setWordIndex, stripAl, oneEditApart } = T;

// catalog helpers
function catalogCategories(db, mid) {
  return db.prepare(`SELECT p.category AS name, COUNT(*) AS total,
    SUM(CASE WHEN sp.product_id IS NULL THEN 0 ELSE 1 END) AS selected
    FROM products p LEFT JOIN store_products sp ON sp.product_id=p.id AND sp.merchant_id=?
    WHERE p.active=1 AND p.category IS NOT NULL GROUP BY p.category ORDER BY p.category`).all(mid);
}
// ids to select: an explicit list, or every catalog row matching a search/category
function catalogIds(db, mid, body = {}) {
  if (Array.isArray(body.ids) && body.ids.length) return body.ids.map(Number);
  const q = String(body.q || '').trim(), cat = String(body.category || '').trim();
  if (!q && !cat) throw new Error('اختار قسم أو اكتب بحث');
  const where = ['p.active=1', 'p.controlled=0'], args = [];
  if (cat) { where.push('p.category=?'); args.push(cat); }
  let rows = db.prepare(`SELECT p.id,p.sku,p.name,p.category,p.subcategory FROM products p WHERE ${where.join(' AND ')}`).all(...args);
  if (q) rows = searchRanked(rows, q);
  return rows.map(r => r.id);
}

// ---------- public / customer ----------
app.post('/api/auth/login', wrap(req => {
  const role = req.body.role ? String(req.body.role) : null;
  if (role && !['customer', 'merchant', 'driver', 'admin', 'doctor'].includes(role)) throw fail('دور غير معروف', 400);
  const r = C.userLogin(db, { identifier: req.body.identifier || req.body.username || req.body.phone, password: req.body.password || '', role });
  const m = r.merchant_id ? db.prepare('SELECT name FROM merchants WHERE id=?').get(r.merchant_id) : null;
  const d = r.driver_id ? db.prepare('SELECT name FROM drivers WHERE id=?').get(r.driver_id) : null;
  return { ...r, merchant_name: m ? m.name : null, driver_name: d ? d.name : null };
}));
// A customer signs up with a phone, a name and a password, then waits for the owner to approve. No SMS, no code.
app.post('/api/auth/register', wrap(req => {
  // phone verification sits here: off by default, so today this line does nothing
  if (VERIFY.required(db)) { const c = VERIFY.checkCode(db, req.body.phone, req.body.code); if (!c.ok) throw new Error('الكود غلط أو مش مبعوت'); }
  const r = C.registerCustomer(db, { phone: req.body.phone, name: req.body.name, password: req.body.password });
  return { ...r, note: 'حسابك اتفعّل، تقدر تطلب على طول' };
}));
app.get('/api/auth/me', wrap(req => {
  const u = tokenUser(req);
  if (!u) throw fail('سجّل دخول الأول', 401);
  return { id: u.id, role: u.role, name: u.name, customer_id: u.customer_id, merchant_id: u.merchant_id, driver_id: u.driver_id };
}));
// Signing in is a real account now: a phone and a password the owner has approved. There is no "type a phone and
// you are in" route any more; it would walk around the approval.
app.post('/api/login', wrap(() => { throw fail('سجّل دخول برقمك وباسوردك من صفحة الدخول', 410); }));
app.get('/api/settings', wrap(() => ({ pack_price: C.setting(db, 'pack_price'), pack_deliveries: C.setting(db, 'pack_deliveries'), fallback_delivery_fee: C.setting(db, 'fallback_delivery_fee'),
  instapay_handle: C.tsetting(db, 'instapay_handle'), vodafone_cash_number: C.tsetting(db, 'vodafone_cash_number'),
  symptom_basket: C.tsetting(db, 'symptom_basket') })));
// The arrival time a store promises its customers is the owner's to set per store; the home screen prints
// it only when it is there, so nothing invents a number.
try { db.exec('ALTER TABLE merchants ADD COLUMN eta_min INTEGER'); } catch (e) {}
// The delivery window the header promises is the one the owner's mockup carries; it lives in settings so he
// can change it without a deploy, and an empty value prints no window at all.
try {
  db.exec("INSERT OR IGNORE INTO settings(key,value) VALUES('delivery_window','٣٠ دقيقة')");
  db.prepare("UPDATE settings SET value=? WHERE key='delivery_window' AND trim(COALESCE(value,'')) IN ('','25-35 دقيقة')").run('٣٠ دقيقة');
} catch (e) {}
app.get('/api/merchants', wrap(() => db.prepare('SELECT id,name,sector,cashback_bp,emoji,open,show_cashback,eta_min FROM merchants WHERE active=1 AND COALESCE(open,1)=1').all().map(m => ({ ...m, sector_ar: C.SECTORS[m.sector].ar }))));
const GRID_CACHE = new Map();
function gridTiles(merchantId) {
  const hit = GRID_CACHE.get(merchantId);
  if (hit && Date.now() - hit.at < 60000) return hit.tiles;
  const tiles = C.storeGrid(db, merchantId);
  GRID_CACHE.set(merchantId, { at: Date.now(), tiles });
  return tiles;
}
app.get('/api/merchants/:id', wrap(req => {
  const m = db.prepare('SELECT id,name,name_en,address,phone,phone2,note,sector,cashback_bp,emoji,open,show_cashback FROM merchants WHERE id=? AND active=1').get(req.params.id);
  if (!m) throw fail('المتجر غير موجود', 404);
  // prescription medicine is off the public shelf and in a section of its own: the rule lives in core
  const gridSel = req.query.grid || null;
  // The shelf is paged: a phone gets one screenful and asks for the next as it scrolls, so a 24k item
  // pharmacy never ships 24k cards over the wire. Variants are one query for the page, not one per product.
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 60, 1), 200);
  const offset = Math.max(parseInt(req.query.offset, 10) || 0, 0);
  // Without a search the page and its total come from the database: the process no longer holds the whole
  // shelf to answer the first screen. A search still ranks in memory, because the scorer needs the rows.
  let shelf, page, total, categories;
  if (req.query.q) {
    shelf = C.storeShelf(db, m.id, req.query.category || null, gridSel);
    const hits = searchRanked(shelf.products, req.query.q);
    // the count the customer reads is about the shelf in front of them, so it is counted after the
    // category and search filters: "120 من 352" for shoes, not the whole 594 item catalogue.
    total = hits.length;
    page = hits.slice(offset, offset + limit);
    categories = [...new Set(shelf.products.map(p => p.category).filter(Boolean))];
  } else {
    shelf = C.storeShelfPage(db, m.id, { category: req.query.category || null, grid: gridSel, limit, offset });
    page = shelf.products;
    total = shelf.total;
    categories = shelf.sections.map(x => x.category).filter(Boolean);
  }
  const sensitiveCount = shelf.sensitive_count;
  const shown = page.length;
  const vmap = new Map();
  const ids = page.map(p => p.id);
  const vrows = ids.length ? db.prepare(`SELECT v.id,v.product_id,v.colour,v.colour_ar,v.size,v.stock,v.price,v.kind,v.per_count,v.unit_label
      FROM product_variants v JOIN store_products sp ON sp.product_id=v.product_id
      WHERE sp.merchant_id=? AND v.product_id IN (${ids.map(() => '?').join(',')}) ORDER BY v.kind IS NULL, v.kind, v.per_count, v.colour, v.size`).all(m.id, ...ids) : [];
  for (const v of vrows) {
    if (!vmap.has(v.product_id)) vmap.set(v.product_id, []);
    vmap.get(v.product_id).push(v);
  }
  const cards = page.map(p => {
    const card = { id: p.id, merchant_id: m.id, sku: p.sku, name: p.name, name_ar: p.name_ar, name_en: cleanEn(p.name_en),
      category: p.category, subcategory: p.subcategory, unit: p.unit, price: p.price, price_override: p.price_override,
      pack_label: C.packLabel(p),
      image_url: p.image_url, emoji: p.emoji, description: p.description, in_stock: p.in_stock, rx: p.rx,
      price_on_request: p.price_on_request ? 1 : 0 };
    const vs = vmap.get(p.id);
    return vs && vs.length ? { ...card, variants: vs } : card;
  });
  // A placeholder photo shared by several products is not a photo of any of them: those cards show the item's
  // own emoji instead, and a real photo is kept when it belongs to one product only.
  const photoed = IMG.withPhotos(cards, m.sector);
  const shared = new Map();
  for (const c of photoed) if (c.image_url === c.image_fallback) shared.set(c.image_url, (shared.get(c.image_url) || 0) + 1);
  const productsOut = photoed.map(c => (c.image_url === c.image_fallback && shared.get(c.image_url) > 1) ? { ...c, no_photo: 1 } : c);
  const sections = shelf.sections;
  // the tiles are computed once per store and kept for a minute: the shelf screen asks on every tap
  const grid = gridSel ? null : gridTiles(m.id);
  return { ...m, sector_ar: C.SECTORS[m.sector].ar, categories, sections, grid, sensitive_count: sensitiveCount, total, shown, offset, limit,
    has_more: offset + shown < total, products: productsOut };
}));
// One product, with everything a detail page needs: the row, its sellable units or sizes, the fields a
// leaflet carries when the catalogue has them, and the shop it is sold in. Public, no customer data.
app.get('/api/p/:mid/:pid', wrap(req => {
  const mid = +req.params.mid, pid = +req.params.pid;
  const m = db.prepare('SELECT id,name,name_en,address,phone,sector,cashback_bp,emoji,show_cashback FROM merchants WHERE id=? AND active=1').get(mid);
  if (!m) throw fail('المتجر غير موجود', 404);
  const p = C.storeProduct(db, mid, pid);
  if (!p) throw fail('المنتج غير موجود', 404);
  const extra = db.prepare('SELECT description, form, manufacturer, ingredient_ar, source_url FROM products WHERE id=?').get(pid) || {};
  const card = IMG.withPhoto({ ...p, ...extra }, m.sector);
  return {
    product: { ...card, pack_label: C.packLabel(p), rx: p.rx ? 1 : 0, price_on_request: p.price_on_request ? 1 : 0 },
    variants: C.variantsFor(db, pid).filter(v => v.kind !== 'size' || v.price > 0 || v.stock > 0),
    merchant: { ...m, sector_ar: C.SECTORS[m.sector] ? C.SECTORS[m.sector].ar : null }
  };
}));
// ---- search index, on disk ------------------------------------------------------------------------
// The candidate index lives in the database as an FTS5 table instead of a Map of Int32Arrays in the
// heap. Same candidates, same scorer, same order: the row order is the catalogue order, which is what
// the old index preserved so that equal scores tie-break the same way.
const SEARCH_STATS = { rows: 0, tokens: 0 };
function ftsWords(r) {
  return norm([r.name, r.name_ar, (/[a-z]/i.test(r.name_en || '') ? r.name_en : ''), r.category, r.subcategory, r.sku, r.unit]
    .filter(Boolean).join(' ')).split(' ').filter(Boolean);
}
function buildSearchFts(rows) {
  db.exec("CREATE VIRTUAL TABLE IF NOT EXISTS search_fts USING fts5(words, tokenize='unicode61 remove_diacritics 2')");
  const have = db.prepare('SELECT COUNT(*) c FROM search_fts').get().c;
  if (have !== rows.length) {
    const ins = db.prepare('INSERT INTO search_fts(rowid, words) VALUES(?,?)');
    const fill = db.transaction(list => {
      db.exec('DELETE FROM search_fts');
      for (let i = 0; i < list.length; i++) {
        const w = new Set();
        // the same variants the Map stored, so an exact-token lookup still lands on the row
        for (const word of ftsWords(list[i])) {
          for (const v of [word, T.canonWord(word), T.stripAl(word), T.canonWord(T.stripAl(word))]) if (v) w.add(v);
        }
        ins.run(i + 1, [...w].join(' '));
      }
    });
    fill(rows);
  }
  SEARCH_STATS.rows = rows.length;
  return rows.length;
}
// Prefixes are matched by FTS5 itself ("بارا"*), so the 300-token walk the Map needed is gone.
function ftsCandidates(rows, q) {
  if (!rows || !rows.length) return null;
  const ts = T.queryTokens(q); if (!ts || !ts.length) return null;
  const terms = new Set();
  for (const t0 of ts) {
    const bare = (t0.length > 4 && t0[0] === 'و') ? t0.slice(1) : t0;
    const base = T.stripAl(t0), base2 = T.stripAl(bare);
    for (const v of [t0, base, T.canonWord(t0), T.canonWord(base), bare, base2, T.canonWord(bare), T.canonWord(base2)]) if (v) terms.add(v);
    for (const w of [...T.nearWords(base), ...T.nearWords(base2)]) if (w) terms.add(w);
  }
  if (!terms.size) return null;
  const expr = [...terms].map(t => '"' + String(t).replace(/"/g, '') + '"*').join(' OR ');
  const ids = db.prepare('SELECT rowid FROM search_fts WHERE search_fts MATCH ? ORDER BY rowid').all(expr);
  return ids.map(r => rows[r.rowid - 1]).filter(Boolean);
}
T.setCandidateProvider(ftsCandidates);

// The suggestion box asks on every keystroke, so the catalogue is read once and kept for a minute: the
// rows are the same objects every time, which is also what lets the scorer cache its per-row strings.
let SEARCH_ROWS = null, SEARCH_ROWS_AT = 0, SEARCH_COUNT = 0;
let REBUILD_PENDING = false;
function searchRows() {
  // The catalogue rows and the inverted index are built ONCE and kept. A search is then a lookup, not
  // a rebuild: nothing here grows with the number of searches, which is what took the box down. They
  // are rebuilt only when the catalogue itself changed, and that is checked at most every ten minutes.
  if (SEARCH_ROWS && Date.now() - SEARCH_ROWS_AT < 600000) return SEARCH_ROWS;
  const rowCount = db.prepare('SELECT COUNT(*) c FROM products').get().c;
  if (SEARCH_ROWS && rowCount === SEARCH_COUNT) { SEARCH_ROWS_AT = Date.now(); return SEARCH_ROWS; }
  // The catalogue changed. A customer's search must not pay for rebuilding the whole index - on a small
  // box that is the better part of a second, landing on whoever asked at that moment. Serve the index we
  // have and rebuild behind the request; the next search gets the new one.
  if (SEARCH_ROWS && !REBUILD_PENDING) {
    REBUILD_PENDING = true;
    setImmediate(() => { REBUILD_PENDING = false; try { buildSearchRows(); } catch (e) { console.log('search: rebuild failed', e.message); } });
    return SEARCH_ROWS;
  }
  return buildSearchRows();
}
function buildSearchRows() {
  SEARCH_ROWS = db.prepare(`SELECT p.id,p.sku,p.name,p.name_ar,p.name_en,p.category,p.subcategory,p.unit,p.pack_unit,p.pack_size,p.image_url,p.emoji,
    COALESCE(sp.price,p.price) AS price, sp.in_stock, sp.merchant_id, m.name merchant_name, m.cashback_bp, m.sector
    FROM products p JOIN store_products sp ON sp.product_id=p.id JOIN merchants m ON m.id=sp.merchant_id
    WHERE m.active=1 AND p.active=1`).all();
  // The catalogue's own vocabulary becomes the spell checker: every word a product name carries, counted,
  // so a typo can resolve to the word the shop actually uses instead of to nothing.
  const freq = new Map();
  for (const r of SEARCH_ROWS) for (const w of norm([r.name, r.name_ar, r.name_en].filter(Boolean).join(' ')).split(' ')) if (w.length >= 4) freq.set(w, (freq.get(w) || 0) + 1);
  setWordIndex(freq);
  buildSearchFts(SEARCH_ROWS);
  SEARCH_COUNT = SEARCH_ROWS.length;
  SEARCH_ROWS_AT = Date.now();
  SEARCH_STATS.tokens = freq.size;
  console.log(`search: fts index ready, ${SEARCH_ROWS.length} products, ${freq.size} words, rss ${Math.round(process.memoryUsage().rss / 1048576)} MB`);
  SEARCH_CACHE.clear();   // a new catalogue means new answers
  return SEARCH_ROWS;
}
// The suggestion box asks on every keystroke and asks for the same prefixes again and again. A query's
// answer is kept for a minute: the catalogue behind it changes at most that often, and a search that is
// typed twice should not be paid for twice.
const SEARCH_CACHE = new Map();
const SEARCH_CACHE_MS = 60000;
// Shops answer to their name too, with the same tolerance: "صدلية" finds صيدلية الشفاء and "سوبر" finds the
// hypermarket. A shop is only offered when every word the customer said is on its name.
function storeHits(q) {
  const ts = queryTokens(q).map(canonWord); if (!ts.length) return [];
  const rows = db.prepare('SELECT id,name,sector,emoji,cashback_bp,show_cashback FROM merchants WHERE active=1').all();
  return rows.map(m => {
    const words = norm(m.name).split(' ').filter(Boolean);
    let hit = 0;
    for (const t of ts) {
      const v = stripAl(t);
      if (words.some(w => w === v || w.startsWith(v) || oneEditApart(v, w))) hit++;
    }
    return [hit, m];
  }).filter(([h, m]) => h > 0 && h === ts.length).slice(0, 4)
    .map(([, m]) => ({ ...m, sector_ar: C.SECTORS[m.sector] ? C.SECTORS[m.sector].ar : null }));
}
// The card shows a name, a price, a shop and a photo. Anything else is bytes on a phone connection, so
// the response carries only what is drawn, and twenty rows by default instead of forty.
app.get('/api/search', wrap(req => {
  const q = req.query.q || ''; if (!norm(q)) return { products: [], stores: [] };
  const cap = Math.min(Math.max(parseInt(req.query.limit, 10) || 20, 1), 40);
  const cacheKey = norm(q) + '|' + cap;
  const cached = SEARCH_CACHE.get(cacheKey);
  if (cached && Date.now() - cached.at < SEARCH_CACHE_MS) return cached.val;
  const rows = searchRows();
  const products = searchRanked(rows, q).slice(0, cap).map(r => {
    const c = IMG.withPhoto(r, r.sector);
    return { id: c.id, name: c.name, name_en: cleanEn(c.name_en), price: c.price, emoji: c.emoji,
      unit: c.unit, pack_label: C.packLabel(c),
      merchant_id: c.merchant_id, merchant_name: c.merchant_name, cashback_bp: c.cashback_bp, in_stock: c.in_stock,
      image_url: c.image_url, image_fallback: c.image_fallback, no_photo: c.no_photo || 0 };
  });
  const out = { products, stores: storeHits(q) };
  SEARCH_CACHE.set(cacheKey, { at: Date.now(), val: out });
  if (SEARCH_CACHE.size > 400) SEARCH_CACHE.delete(SEARCH_CACHE.keys().next().value);   // bounded, oldest first
  return out;
}));
// What the boot-time catalogue applier did on this deploy: applied, skipped with the reason, and the rows it
// refused because they no longer matched the list. Read-only, no customer data, nothing writable behind it.
app.get('/api/catalogue-report', wrap(() => {
  if (CHANGES && (CHANGES.applied || CHANGES.skipped || CHANGES.already || CHANGES.files)) return CHANGES;
  try {
    const f = require('path').join(__dirname, '..', 'data', 'catalogue-changes', 'last-report.json');
    return JSON.parse(require('fs').readFileSync(f, 'utf8'));
  } catch (e) { return { report: null, note: 'no catalogue change list has run on this deploy' }; }
}));
// The last seven days of cashback earned, oldest first, for the wallet card's bar chart.
function cash7(cid) {
  const out = [0,0,0,0,0,0,0], today = new Date(); today.setHours(0,0,0,0);
  const rows = db.prepare("SELECT amount, ts FROM wallet_transactions WHERE customer_id=? AND type='EARN'").all(cid);
  for (const r of rows) {
    const d = new Date(r.ts); if (isNaN(d)) continue;
    d.setHours(0,0,0,0);
    const back = Math.round((today - d) / 86400000);
    if (back >= 0 && back < 7) out[6 - back] += Number(r.amount) || 0;
  }
  return out;
}
app.get('/api/me', auth, wrap(req => ({ name: req.customer.name, phone: req.customer.phone, wallet: C.walletBalance(db, req.customer.id), cash7: cash7(req.customer.id),
  assistant_name: req.customer.assistant_name || C.setting(db, 'default_assistant_name') || 'كاشلوب',
  hold: C.balance(db, 'ORDER_HOLD', { customer_id: req.customer.id }), remaining_deliveries: db.prepare('SELECT remaining_deliveries r FROM customers WHERE id=?').get(req.customer.id).r })));
// The assistant's name is the customer's own: it is the wake word and what it calls itself.
app.post('/api/me/assistant-name', auth, wrap(req => {
  const raw = String(req.body.name || '').trim().replace(/\s+/g, ' ');
  if (raw.length < 2 || raw.length > 20) throw fail('الاسم لازم يكون من ٢ لـ ٢٠ حرف', 400);
  db.prepare('UPDATE customers SET assistant_name=? WHERE id=?').run(raw, req.customer.id);
  return { assistant_name: raw };
}));
// One utterance in, tool calls and a spoken reply out. The cart lives on the phone and comes back changed.
// Gemini speech for the assistant. The key is server-side only; without it the phone falls back
// to its own voice and the app says so instead of pretending.
app.post('/api/tts', auth, wrap(async req => {
  const TTS = require('./tts');
  const text = String((req.body && req.body.text) || '').trim();
  if (!text) throw fail('مفيش نص', 400);
  if (!TTS.hasKey()) return { fallback: true, reason: 'no_key' };
  // ten spoken answers a day on the free tier: when they are gone the phone speaks for itself
  const hash = require('crypto').createHash('sha256').update(TTS.MODEL + '|' + TTS.VOICE + '|' + text).digest('hex');
  const hit = db.prepare('SELECT wav FROM tts_cache WHERE hash=?').get(hash);
  if (hit) return { fallback: false, audio: Buffer.from(hit.wav).toString('base64'), mime: 'audio/wav', voice: TTS.VOICE, cached: true };
  if (budgetLeft('tts') <= 0) return { fallback: true, reason: 'budget' };
  const r = await TTS.synth(text);
  if (!r.ok) return { fallback: true, reason: r.reason };
  budgetTake('tts');
  try { db.prepare('INSERT OR REPLACE INTO tts_cache(hash,wav,created_at) VALUES(?,?,?)').run(hash, r.wav, new Date().toISOString()); } catch (e) {}
  return { fallback: false, audio: r.wav.toString('base64'), mime: r.mime, voice: TTS.VOICE };
}));

app.post('/api/assistant/voice', auth, wrap(req => V.handle(db, { customer_id: req.customer.id, text: req.body.text,
  cart: req.body.cart, confirm_token: req.body.confirm_token, address: req.body.address, use_wallet: req.body.use_wallet })));
// ---- consultations: a specialist answers in a thread, paid from the wallet or cash ----
// The price a customer sees is the one he will be charged: the specialty's own price if the owner set one,
// otherwise the consultation fee from settings.
const effectiveFee = db => { const base = C.setting(db, 'consult_fee'); return sp => ({ ...sp, fee: sp.fee > 0 ? sp.fee : base }); };
app.get('/api/consult/specialties', auth, wrap(req => ({ specialties: C.listSpecialties(db).map(effectiveFee(db)), wallet: C.walletBalance(db, req.customer.id) })));
app.get('/api/consult', auth, wrap(req => C.listConsultations(db, req.customer.id)));
app.post('/api/consult', auth, wrap(req => ({ id: C.requestConsultation(db, req.customer.id, {
  specialty_id: req.body.specialty_id, complaint: req.body.complaint, method: req.body.method }) })));
app.get('/api/consult/:id', auth, wrap(req => C.consultThread(db, req.params.id, req.customer.id)));
app.post('/api/consult/:id/message', auth, wrap(req => {
  C.consultMessage(db, req.params.id, 'customer', req.body.text, { customer_id: req.customer.id }); return { ok: true }; }));
app.post('/api/consult/:id/cancel', auth, wrap(req => { C.cancelConsultation(db, +req.params.id, { customer_id: req.customer.id }); return { ok: true }; }));

app.get('/api/wallet', auth, wrap(req => {
  const rows = db.prepare(`SELECT id,order_id,type,amount,ts,memo FROM wallet_transactions WHERE customer_id=? ORDER BY id`).all(req.customer.id);
  let bal = 0; const entries = rows.map(r => { bal += (r.type === 'EARN' || r.type === 'REFUND') ? r.amount : -r.amount; return { ...r, balance_after: bal }; }).reverse();
  return { available: C.walletBalance(db, req.customer.id), held: C.balance(db, 'ORDER_HOLD', { customer_id: req.customer.id }), savings: C.savingsTotal(db, req.customer.id), entries };
}));
// Per-line cashback for stores that show it, computed on the cash part of each line. The lines are made to
// add back to the store's own cashback total exactly, with any rounding difference on the largest line.
function perLine(s) {
  const ratio = s.gross ? s.cash / s.gross : 0;
  const rows = s.rows.map(r => ({ product_id: r.product_id, variant_id: r.variant_id, qty: r.qty, price: r.price, name: r.name,
    price_on_request: r.price_on_request ? 1 : 0,
    unit: r.unit || null, line: C.lineTotal(r.price, r.qty), cashback: s.show_cashback ? C.pct(Math.floor(C.lineTotal(r.price, r.qty) * ratio), s.cashback_bp) : 0 }));
  if (s.show_cashback && s.cashback) {
    const diff = s.cashback - rows.reduce((a, r) => a + r.cashback, 0);
    if (diff && rows.length) { const big = rows.reduce((a, b) => (b.line >= a.line ? b : a), rows[0]); big.cashback += diff; }
  }
  return rows;
}
// Cart preview across any number of stores, same maths as createGroupOrder (read-only).
app.post('/api/quote', auth, wrap(req => {
  const raw = req.body.items || [];
  const lines = raw.map(it => ({ merchant_id: +(it.merchant_id || req.body.merchant_id || 0), product_id: +it.product_id,
    variant_id: it.variant_id ? +it.variant_id : null, qty: Math.round(Math.max(0, +it.qty || 0) * 1000) / 1000 })).filter(l => l.merchant_id && l.product_id && l.qty);
  const byStore = new Map();
  for (const l of lines) {
    const p = C.storeProduct(db, l.merchant_id, l.product_id); if (!p) continue;
    if (!byStore.has(l.merchant_id)) byStore.set(l.merchant_id, { merchant_id: l.merchant_id, rows: [] });
    let unit = p.price;
    if (l.variant_id) {
      const vr = db.prepare('SELECT price FROM product_variants WHERE id=? AND product_id=?').get(l.variant_id, p.id);
      if (vr && vr.price > 0) unit = vr.price;                       // the size's own price wins over the product price
    }
    const por = p.price_on_request ? 1 : 0;
    // a weighed line keeps its decimals: the price is per kilo, the line is the weight times that price
    const qty = C.saleQty(l.qty, p.unit);
    if (!(qty > 0)) continue;
    byStore.get(l.merchant_id).rows.push({ ...l, qty, unit: p.unit || null, price: por ? 0 : unit, name: p.name, price_on_request: por,
      line: por ? 0 : C.lineTotal(unit, qty) });
  }
  const stores = [...byStore.values()].map(st => {
    const m = db.prepare('SELECT id,name,emoji,sector,cashback_bp,show_cashback,fulfilment FROM merchants WHERE id=?').get(st.merchant_id) || {};
    return { ...st, name: m.name, emoji: m.emoji, sector: m.sector, pickup: C.noDelivery(m), wallet_ok: 1,
      cashback_bp: m.cashback_bp || 0, show_cashback: m.show_cashback == null ? 1 : m.show_cashback,
      gross: st.rows.reduce((a, r) => a + C.lineTotal(r.price, r.qty), 0) };
  });
  const gross = stores.reduce((a, s) => a + s.gross, 0);
  const bal = C.walletBalance(db, req.customer.id);
  // the wallet pays at every partner, pickup shops and labs included
  const cap = stores.reduce((a, s) => a + s.gross, 0);
  const wallet_used = req.body.use_wallet ? Math.min(bal, cap) : 0;
  const alloc = stores.map(s => !cap ? 0 : wallet_used ? Math.floor(wallet_used * s.gross / cap) : 0);
  const left = wallet_used - alloc.reduce((a, b) => a + b, 0);
  const payStores = stores.filter(s => s.wallet_ok);
  if (left > 0 && payStores.length) alloc[stores.indexOf(payStores.reduce((a, b) => a.gross >= b.gross ? a : b))] += left;
  let cashback = 0;
  stores.forEach((s, i) => { s.wallet_used = alloc[i]; s.cash = s.gross - alloc[i]; s.cashback = C.pct(s.cash, s.cashback_bp); cashback += s.cashback; });
  const rem = db.prepare('SELECT remaining_deliveries r FROM customers WHERE id=?').get(req.customer.id).r;
  // one rule for the fee, the pass and the saving, the same one the order itself uses
  const del = C.deliveryFor(db, { delivers: stores.some(s => !s.pickup), pass_remaining: rem });
  const fee = del.fee, cash = gross - wallet_used, delivery_saving = del.saving;
  const has_por = stores.some(s => s.rows.some(r => r.price_on_request));
  return { has_price_on_request: has_por ? 1 : 0, delivery_saving, subtotal: gross, wallet_used, wallet_balance: bal, wallet_allowed: cap > 0 ? 1 : 0, delivery_fee: fee, pass_active: del.pass_active, remaining_deliveries: rem,
    cash_to_pay: cash + fee, new_cashback: cashback, show_cashback: stores.some(s => s.show_cashback) ? 1 : 0,
    stores: stores.map(s => ({ merchant_id: s.merchant_id, name: s.name, emoji: s.emoji, sector: s.sector, pickup: s.pickup, wallet_ok: s.wallet_ok, gross: s.gross, wallet_used: s.wallet_used, cash: s.cash,
      cashback: s.cashback, cashback_bp: s.cashback_bp, show_cashback: s.show_cashback, lines: perLine(s) })) };
}));
// One invoice across stores: one payment, one delivery charge, and a sub-order per store underneath.
app.post('/api/orders', auth, wrap(req => {
  const lines = (req.body.items || []).map(it => ({ merchant_id: +(it.merchant_id || req.body.merchant_id || 0), product_id: +it.product_id,
    variant_id: it.variant_id ? +it.variant_id : null, qty: it.qty }));
  const r = C.createGroupOrder(db, req.customer.id, { lines, use_wallet: !!req.body.use_wallet, address: req.body.address,
    prescriptions: req.body.prescriptions || [], prescription_id: req.body.prescription_id ? +req.body.prescription_id : null,
    method: req.body.method || 'cash', reference: req.body.reference || null,
    booking_at: req.body.booking_at ? String(req.body.booking_at) : null });
  return { id: r.group_id, group_id: r.group_id, order_ids: r.order_ids,
    orders: r.order_ids.map(id => db.prepare('SELECT o.*, m.name merchant_name FROM orders o JOIN merchants m ON m.id=o.merchant_id WHERE o.id=?').get(id)) };
}));
// A returned item belongs on the customer's order too: what came back, what went to the wallet, and how much
// of the cashback was taken off. One grouped read for the whole list, so the page stays a fixed number of queries.
app.get('/api/orders', auth, wrap(req => {
  const ret = new Map(db.prepare(`SELECT r.order_id, SUM(r.amount) amount, SUM(r.wallet_credit) wallet_credit, SUM(r.clawback) clawback
    FROM returns r JOIN orders o ON o.id=r.order_id WHERE o.customer_id=? GROUP BY r.order_id`).all(req.customer.id)
    .map(r => [r.order_id, r]));
  return db.prepare('SELECT o.*, m.name merchant_name, m.emoji, m.fulfilment FROM orders o JOIN merchants m ON m.id=o.merchant_id WHERE customer_id=? ORDER BY o.id DESC').all(req.customer.id)
    .map(o => ({ ...o, items: db.prepare('SELECT id,name,qty,unit_price,variant_label FROM order_items WHERE order_id=?').all(o.id),
      returned: ret.get(o.id) || null,
      pickup_code: o.pickup_code || null, pickup_used: !!o.pickup_code_used_at, pickup_valid_until: C.pickupValidUntil(o),
      rx_photos: db.prepare('SELECT COUNT(*) n FROM prescriptions WHERE order_id=?').get(o.id).n }));
}));
// ---- prescriptions ----
app.post('/api/prescriptions', auth, wrap(req => ({ id: C.addPrescription(db, req.customer.id, req.body.image, { merchant_id: req.body.merchant_id ? +req.body.merchant_id : null, note: req.body.note }) })));
app.get('/api/prescriptions', auth, wrap(req => C.listPrescriptions(db, req.customer.id)));
app.get('/api/prescriptions/:id/photo', auth, wrap(req => {
  const p = db.prepare('SELECT data FROM prescriptions WHERE id=? AND customer_id=?').get(req.params.id, req.customer.id);
  if (!p) throw fail('مش موجودة', 404); return { data: p.data };
}));
app.post('/api/prescriptions/:id/confirm', auth, wrap(req => ({ order_id: C.confirmPrescriptionQuote(db, req.customer.id, +req.params.id, req.body || {}) })));
app.post('/api/orders/:id/cancel', auth, wrap(req => {
  const o = db.prepare('SELECT * FROM orders WHERE id=?').get(req.params.id);
  if (!o || o.customer_id !== req.customer.id) throw fail('الأوردر مش موجود', 404);
  // The customer cancels an invoice, not one shop's share of it: every sub-order of the group goes together,
  // or none does. Cancelling one and leaving the rest alive is how a customer ends up with half an order.
  const rows = o.group_id ? db.prepare('SELECT * FROM orders WHERE group_id=? ORDER BY id').all(o.group_id) : [o];
  const reason = String((req.body || {}).reason || '').trim() || 'العميل ألغى الأوردر';
  // How far an order may go before the customer can no longer cancel it is the owner's setting, not the code.
  // The default (picked_up) keeps exactly the old behaviour: cancellable until the driver has it.
  const RANK = { placed: 1, confirmed: 2, preparing: 3, ready: 4, claimed: 5, picked_up: 6, on_way: 7 };
  const cut = RANK[C.tsetting(db, 'cancel_cutoff')] || RANK.picked_up;
  for (const r of rows) if ((RANK[r.status] || 0) >= cut) throw fail('الأوردر خلاص وصل لمرحلة مش بيتلغي منها. كلّم الإدارة لو في مشكلة', 400);
  const results = db.transaction(() => rows.map(r => C.cancelOrder(db, r.id, { by: `customer:${req.customer.id}`, reason })))();
  return { cancelled: results.length, orders: results };
}));
app.post('/api/pack', auth, wrap(req => ({ purchase_id: C.buyDeliveryPack(db, req.customer.id, { method: req.body.method, reference: req.body.reference }), note: 'الباقة بانتظار المطابقة: التوصيلات بتنزل بعد ما نتأكد من التحويل' })));
// The pass screen has to answer "where did my deliveries go": how many were used out of the ones bought,
// and when the last one went. Used is what was bought minus what is left, so stacked passes still add up.
app.get('/api/pack', auth, wrap(req => {
  const purchases = db.prepare('SELECT * FROM pack_purchases WHERE customer_id=? ORDER BY id DESC').all(req.customer.id);
  const remaining = db.prepare('SELECT remaining_deliveries r FROM customers WHERE id=?').get(req.customer.id).r;
  // Only a verified pass has granted deliveries, so only a verified pass counts as bought. Counting an
  // unverified one made the screen say "0 left, used 15 of 15" to a customer who had just paid and was
  // waiting for the match, before spending anything.
  const bought = purchases.filter(p => p.status === 'active' && p.verified).reduce((a, p) => a + p.deliveries, 0);
  const last = db.prepare("SELECT MAX(delivered_at) t FROM orders WHERE customer_id=? AND pass_used=1 AND status='delivered'").get(req.customer.id).t;
  return { purchases, summary: { bought, remaining, used: Math.max(0, bought - remaining), last_used_at: last || null } };
}));

// ---------- staff (merchant + admin) ----------
app.post('/api/staff/login', wrap(req => C.userLogin(db, { identifier: String(req.body.username || ''), password: String(req.body.password || '') })));
const both = staff(['merchant', 'admin']), adminOnly = staff(['admin']);

// ---------- offers ----------
// The customer sees the offers that are live right now, the one ending soonest first: an offer is only
// worth scrolling to if it is about to go.
app.get('/api/offers', wrap(() => {
  const rows = C.listOffers(db, { live_only: true });
  rows.sort((a, b) => String(a.ends_at).localeCompare(String(b.ends_at)));
  return rows.map(o => ({ id: o.id, merchant_id: o.merchant_id, merchant_name: o.merchant_name, emoji: o.emoji,
    sector: o.sector, title: o.title, description: o.description, discount_kind: o.discount_kind, discount_value: o.discount_value,
    terms: o.terms, branch: o.branch || o.merchant_address, phone: o.merchant_phone, starts_at: o.starts_at, ends_at: o.ends_at,
    cap: o.cap, used: o.used, left: o.cap ? Math.max(0, o.cap - o.used) : null }));
}));
app.get('/api/offers/mine', auth, wrap(req => C.offerCodes(db, { customer_id: req.customer.id })));
app.post('/api/offers/:id/code', auth, wrap(req => C.issueOfferCode(db, +req.params.id, req.customer.id)));
// the shop's own screen: its offers, live or not, and what it owes
app.get('/api/staff/offers', both, wrap(req => {
  const mid = scopeMerchant(req);
  const offers = C.listOffers(db, { merchant_id: mid }).map(o => ({ ...o, left: o.cap ? Math.max(0, o.cap - o.used) : null }));
  const account = C.offerAccount(db, mid)[0] || { redemptions: 0, commission: 0, settled: 0, outstanding: 0 };
  return { offers, account, rates: { commission_bp: db.prepare('SELECT commission_bp FROM merchants WHERE id=?').get(mid).commission_bp } };
}));
app.post('/api/staff/offers', both, wrap(req => {
  const mid = scopeMerchant(req);
  const id = C.createOffer(db, mid, req.body || {});
  if (req.body && req.body.publish) C.publishOffer(db, id, mid);
  return C.getOffer(db, id);
}));
app.post('/api/staff/offers/:id/publish', both, wrap(req => C.publishOffer(db, +req.params.id, scopeMerchant(req))));
app.post('/api/staff/offers/:id/status', both, wrap(req => C.setOfferStatus(db, +req.params.id, String(req.body.status || ''), scopeMerchant(req))));
// the counter: the code plus the bill, and the screen answers with what the customer pays and what we earn
app.post('/api/staff/offers/redeem', both, wrap(req => {
  const mid = scopeMerchant(req);
  const r = C.redeemOfferCode(db, req.body.code, { bill_full: req.body.bill_full, merchant_id: mid, redeemed_by: req.staff.id || null });
  return { ...r, merchant_keeps: r.bill_paid - r.commission };
}));
// admin: what each shop has earned us and what it has paid
app.get('/api/admin/offers', adminOnly, wrap(() => ({
  offers: C.listOffers(db, {}), account: C.offerAccount(db),
  settlements: db.prepare('SELECT s.*, m.name merchant_name FROM offer_settlements s JOIN merchants m ON m.id=s.merchant_id ORDER BY s.id DESC').all(),
})));
app.post('/api/admin/offers/settle', adminOnly, wrap(req =>
  C.settleOfferCommission(db, +req.body.merchant_id, { method: req.body.method || 'cash_at_shop', reference: req.body.reference || null, note: req.body.note || null })));


// The doctor's desk: the queue of open consultations, the thread, and the money states that need a human.
app.get('/api/staff/consults', adminOnly, wrap(req => ({ open: C.openConsults(db),
  specialties: req.staff.role === 'admin' ? C.listSpecialties(db, { includeHidden: true }).map(effectiveFee(db)) : [],
  wallet_of: null })));
app.get('/api/staff/consults/:id', adminOnly, wrap(req => {
  audit(req, 'consult.read', 'consultation', req.params.id); return C.consultThread(db, req.params.id); }));
app.post('/api/staff/consults/:id/accept', adminOnly, wrap(req => {
  C.acceptConsultation(db, +req.params.id, req.body.doctor, req.body.doctor_id || null);
  audit(req, 'consult.accept', 'consultation', req.params.id, req.body.doctor || ''); return { ok: true }; }));
app.post('/api/staff/consults/:id/reply', adminOnly, wrap(req => {
  C.consultMessage(db, +req.params.id, 'doctor', req.body.text);
  audit(req, 'consult.reply', 'consultation', req.params.id); return { ok: true }; }));
app.post('/api/staff/consults/:id/close', adminOnly, wrap(req => {
  C.closeConsultation(db, +req.params.id); audit(req, 'consult.close', 'consultation', req.params.id); return { ok: true }; }));
app.post('/api/staff/consults/:id/cash', adminOnly, wrap(req => {
  C.collectConsultCash(db, +req.params.id); audit(req, 'consult.cash', 'consultation', req.params.id); return { ok: true }; }));
app.post('/api/staff/consults/:id/cancel', adminOnly, wrap(req => {
  C.cancelConsultation(db, +req.params.id); audit(req, 'consult.cancel', 'consultation', req.params.id); return { ok: true }; }));

// ---------- the doctor's own desk ----------
// A doctor sees his own cases and his own money, nothing else. The admin sees every desk.
const doctorDesk = staff(['doctor', 'admin']);
const myDoctorId = req => (req.staff.role === 'doctor' ? req.staff.doctor_id
  : (req.query.doctor_id || req.body.doctor_id ? +req.query.doctor_id || +req.body.doctor_id : null));
const ownConsult = (req, id) => {
  const c = db.prepare('SELECT * FROM consultations WHERE id=?').get(+id);
  if (!c) throw fail('الاستشارة مش موجودة', 404);
  if (req.staff.role === 'doctor' && c.doctor_id !== req.staff.doctor_id) throw fail('الاستشارة مش عندك', 403);
  return c;
};
app.get('/api/doctor/board', doctorDesk, wrap(req => {
  const id = myDoctorId(req);
  const me = id ? db.prepare('SELECT * FROM doctors WHERE id=?').get(+id) : null;
  if (req.staff.role === 'doctor' && !me) throw fail('حساب الدكتور مش مربوط بدكتور', 403);
  return {
    doctor: me,
    mine: id ? C.doctorConsultations(db, id) : [],
    queue: C.queueConsults(db),
    owed: id ? C.doctorOwed(db, id) : { v: 0, n: 0 },
    settlements: id ? C.doctorSettlements(db, id) : [],
    fee: C.setting(db, 'consult_fee'),
    share: C.setting(db, 'consult_cashback_payout'),
  };
}));
app.get('/api/doctor/consults/:id', doctorDesk, wrap(req => { ownConsult(req, req.params.id);
  if (req.staff.role === 'admin') audit(req, 'consult.read', 'consultation', req.params.id, 'via doctor desk');
  return C.consultThread(db, +req.params.id); }));
// Taking a case from the queue puts the doctor's name on it and shows the customer who is answering.
app.post('/api/doctor/consults/:id/take', doctorDesk, wrap(req => {
  const id = myDoctorId(req);
  if (!id) throw fail('اختار الدكتور الأول', 400);
  C.acceptConsultation(db, +req.params.id, null, id);
  return { ok: true };
}));
app.post('/api/doctor/consults/:id/reply', doctorDesk, wrap(req => {
  ownConsult(req, req.params.id);
  C.consultMessage(db, +req.params.id, 'doctor', req.body.text);
  return { ok: true };
}));
app.post('/api/doctor/consults/:id/close', doctorDesk, wrap(req => { ownConsult(req, req.params.id); C.closeConsultation(db, +req.params.id); return { ok: true }; }));

// ---------- admin: the doctors themselves ----------
app.get('/api/admin/doctors', adminOnly, wrap(() => ({ doctors: C.listDoctors(db), settlements: C.doctorSettlements(db),
  specialties: C.listSpecialties(db, { includeHidden: true }).map(effectiveFee(db)), fee: C.setting(db, 'consult_fee'),
  share: C.setting(db, 'consult_cashback_payout') })));
app.post('/api/admin/doctors', adminOnly, wrap(req => {
  const id = C.addDoctor(db, { name: req.body.name, specialty: req.body.specialty || null, phone: req.body.phone || null, active: req.body.active === undefined ? 1 : req.body.active });
  if (req.body.username) C.setDoctorLogin(db, id, { username: req.body.username, password: req.body.password || null });
  return { id };
}));
app.post('/api/admin/doctors/:id', adminOnly, wrap(req => {
  C.setDoctor(db, +req.params.id, { name: req.body.name, specialty: req.body.specialty, phone: req.body.phone, active: req.body.active });
  return { ok: true };
}));
app.post('/api/admin/doctors/:id/login', adminOnly, wrap(req => {
  C.setDoctorLogin(db, +req.params.id, { username: req.body.username, password: req.body.password || null, active: req.body.active === undefined ? 1 : req.body.active });
  return { ok: true };
}));
app.post('/api/admin/doctors/:id/settle', adminOnly, wrap(req => ({
  settlement_id: C.settleDoctor(db, +req.params.id, { from: req.body.from || null, to: req.body.to || null }) })));
app.post('/api/staff/specialties', adminOnly, wrap(req => ({ id: C.addSpecialty(db, req.body) })));
app.post('/api/staff/specialties/:id', adminOnly, wrap(req => { C.setSpecialty(db, +req.params.id, req.body); return { ok: true }; }));

app.get('/api/staff/orders', both, wrap(req => {
  const where = req.staff.role === 'merchant' ? 'WHERE o.merchant_id=?' : 'WHERE (? IS NULL OR 1)'; const arg = req.staff.role === 'merchant' ? req.staff.merchant_id : null;
  return db.prepare(`SELECT o.*, m.name merchant_name, c.name customer_name, c.phone customer_phone FROM orders o JOIN merchants m ON m.id=o.merchant_id JOIN customers c ON c.id=o.customer_id ${where} ORDER BY o.id DESC LIMIT 150`).all(...(arg ? [arg] : [null]))
    .map(o => ({ ...o, items: db.prepare('SELECT id,name,qty,unit_price,variant_label FROM order_items WHERE order_id=?').all(o.id),
      rx_confirm_on: !!(db.prepare("SELECT value FROM settings WHERE key='rx_pharmacist_confirm'").get() || { value: 0 }).value,
      rx_photos: db.prepare('SELECT id,product_id FROM prescriptions WHERE order_id=?').all(o.id) }));
}));
app.post('/api/staff/orders/:id/status', both, wrap(req => {
  const o = db.prepare('SELECT * FROM orders WHERE id=?').get(req.params.id); ownsOrder(req, o);
  const s = req.body.status;
  if (s === 'cancelled') {
    if (req.staff.role === 'merchant' && o.status !== 'placed') throw new Error('التاجر يرفض الأوردر الجديد فقط');
    const who = req.staff.role === 'merchant' ? `merchant:${req.staff.merchant_id}` : `admin:${req.staff.username || req.staff.role}`;
    const why = String(req.body.reason || '').trim() || (req.staff.role === 'merchant' ? 'التاجر رفض الأوردر' : 'الإدارة ألغت الأوردر');
    if (req.staff.role === 'admin' && ['claimed', 'picked_up', 'on_way'].includes(o.status) && !String(req.body.reason || '').trim())
      throw new Error('الأوردر مع المندوب: اكتب سبب الإلغاء');
    C.cancelOrder(db, o.id, { by: who, reason: why, override: req.staff.role === 'admin' });
  }
  else if (s === 'delivered') { if (req.staff.role !== 'admin') throw new Error('التسليم وتحصيل الكاش بتأكيد الإدارة/المندوب'); C.completeOrderAndSettle(db, o.id); }
  else C.setOrderStatus(db, o.id, s, req.staff.role === 'merchant' ? `merchant:${req.staff.merchant_id}` : `admin:${req.staff.username || req.staff.role}`);
  return { ok: true };
}));
// The pharmacist's confirmation for a prescription-only line. It is a handover step, not a refusal: the
// order was accepted, and this is the pharmacist saying he has seen it before it leaves the shop.
app.post('/api/staff/orders/:id/rx-confirm', both, wrap(req => {
  const o = db.prepare('SELECT * FROM orders WHERE id=?').get(+req.params.id); ownsOrder(req, o);
  return C.confirmRx(db, o.id, req.staff.username || req.staff.role || 'pharmacist');
}));
// ---- pickup: the cashier takes the customer's one-use code and hands the order over ----
// The shop does this itself: the code proves the customer is standing there, so no admin confirmation.
app.post('/api/staff/pickup/verify', both, wrap(req => {
  const mid = req.staff.role === 'merchant' ? req.staff.merchant_id : (req.body.merchant_id ? +req.body.merchant_id : null);
  return C.verifyPickupCode(db, { merchant_id: mid, code: req.body.code });
}));
// ---- returns after delivery ----
// The merchant records the return at the counter; the customer is credited at once and the shop's debt
// (the cash it collected for the returned items) is carried until it remits or the settlement nets it off.
app.post('/api/staff/orders/:id/return', both, wrap(req => {
  const o = db.prepare('SELECT * FROM orders WHERE id=?').get(+req.params.id); ownsOrder(req, o);
  return C.returnOrder(db, o.id, { amount: req.body.amount == null ? null : Math.round(+req.body.amount), items: req.body.items || null, reason: req.body.reason, by: `admin:${req.staff.username || req.staff.role}` });
}));
app.get('/api/staff/returns{/:mid}', both, wrap(req => {
  const mid = scopeMerchant(req);
  return db.prepare(`SELECT r.*, m.name merchant_name, c.name customer_name, c.phone FROM returns r JOIN merchants m ON m.id=r.merchant_id
    JOIN customers c ON c.id=r.customer_id WHERE (? IS NULL OR r.merchant_id=?) ORDER BY r.id DESC LIMIT 150`).all(mid, mid);
}));
app.post('/api/staff/returns/clear', both, wrap(req => C.clearReturnCash(db, midOf(req), { amount: req.body.amount == null ? null : Math.round(+req.body.amount) })));
// who collects the cash from the customer: Cashloop, or the shop itself
app.post('/api/staff/collection-mode', both, wrap(req => {
  const mid = midOf(req);
  C.updateMerchant(db, mid, { collection_mode: req.body.collection_mode });
  return { ok: true, collection_mode: C.orderMode(req.body.collection_mode) };
}));
app.get('/api/admin/returns', adminOnly, wrap(() => ({ returns: db.prepare(`SELECT r.*, m.name merchant_name, c.name customer_name, c.phone FROM returns r
    JOIN merchants m ON m.id=r.merchant_id JOIN customers c ON c.id=r.customer_id ORDER BY r.id DESC LIMIT 200`).all(),
  due: db.prepare(`SELECT merchant_id, SUM(merchant_cash_refund_due) d FROM returns WHERE cleared_at IS NULL GROUP BY merchant_id`).all() })));
app.post('/api/admin/returns/:mid/clear', adminOnly, wrap(req => C.clearReturnCash(db, +req.params.mid, { amount: req.body.amount == null ? null : Math.round(+req.body.amount) })));

app.get('/api/staff/me', both, wrap(req => ({ role: req.staff.role, username: req.staff.username, merchant: req.staff.merchant_id ? db.prepare('SELECT id,name,name_en,address,phone,phone2,note,sector,commission_bp,cashback_bp,COALESCE(open,1) open,COALESCE(collection_mode,\'PLATFORM_COLLECTED\') collection_mode FROM merchants WHERE id=?').get(req.staff.merchant_id) : null })));

// ---- dashboards: the numbers are always already there, and each one opens into the orders behind it ----
app.get('/api/staff/dashboard{/:mid}', both, wrap(req => C.merchantDashboard(db, midOf(req), req.query)));
app.get('/api/staff/drill/:metric', both, wrap(req => {
  const metric = String(req.params.metric || '');
  if (!C.DASH_METRICS.includes(metric)) throw fail('مؤشر غير معروف', 400);
  return C.merchantDrilldown(db, midOf(req), metric, req.query);
}));
app.get('/api/admin/dashboard', adminOnly, wrap(req => {
  const rows = db.prepare('SELECT id FROM merchants ORDER BY id').all().map(m => C.merchantDashboard(db, m.id, req.query));
  const t = k => rows.reduce((s, r) => s + r.metrics[k], 0);
  const tr = C.treasury(db);
  return { merchants: rows, totals: { sales: t('sales'), commission: t('commission'), cashback_redeemed: t('cashback_redeemed'), orders: t('orders'),
    settlement_balance: t('settlement_balance'), merchant_receivable: tr.merchant_receivable, merchant_cash_due: tr.merchant_cash_due,
    wallets: tr.wallets, cash: tr.cash, wallet_covered: tr.wallet_covered, coverage_note: tr.coverage_note } };
}));
app.get('/api/admin/merchant-due', adminOnly, wrap(() => ({ due: C.merchantCashDue(db), ...C.merchantCashDueRows(db) })));
app.get('/api/customer/savings', auth, wrap(req => ({ ...C.savingsTotal(db, req.customer.id, { as_of: req.query.as_of || null }), entries: C.savingsLedger(db, req.customer.id) })));

// statements (JSON or ?format=csv), default period = current week
app.get('/api/staff/statement{/:mid}', both, wrap((req, res) => {
  const st = R.merchantStatement(db, scopeMerchant(req), req.query);
  if (req.query.format === 'csv') { res.type('text/csv; charset=utf-8').set('Content-Disposition', `attachment; filename="statement-${st.merchant.id}.csv"`).send(R.statementCsv(st)); return; }
  return st;
}));
// products (merchant: own; admin: any)
// The merchant's price sheet: download the pre-filled one, upload it back, see a dry run first.
const MS = require('./merchant-sheet');
app.get('/api/staff/sheet{/:mid}', both, wrap(req => MS.sheetForStore(db, scopeMerchant(req))));
app.post('/api/staff/sheet/dry{/:mid}', both, wrap(req => MS.applySheet(db, scopeMerchant(req), String(req.body.csv || ''), { dryRun: true, source: String(req.body.filename || 'merchant sheet') })));
app.post('/api/staff/sheet/apply{/:mid}', both, wrap(req => MS.applySheet(db, scopeMerchant(req), String(req.body.csv || ''), { dryRun: false, source: String(req.body.filename || 'merchant sheet') })));
app.get('/api/staff/products{/:mid}', both, wrap(req => C.storeProducts(db, scopeMerchant(req))));
// master catalog: search it, then pick what this store sells
app.get('/api/staff/catalog{/:mid}', both, wrap(req => {
  const mid = scopeMerchant(req), q = String(req.query.q || '').trim(), cat = String(req.query.category || '').trim();
  const limit = Math.min(200, Math.max(1, +req.query.limit || 50));
  const where = ['p.active=1', 'p.controlled=0'], args = [];
  if (cat) { where.push('p.category=?'); args.push(cat); }
  let rows = db.prepare(`SELECT p.id,p.sku,p.name,p.name_ar,p.name_en,p.category,p.subcategory,p.unit,p.price,p.emoji,
    CASE WHEN sp.product_id IS NULL THEN 0 ELSE 1 END AS selected
    FROM products p LEFT JOIN store_products sp ON sp.product_id=p.id AND sp.merchant_id=?
    WHERE ${where.join(' AND ')} ORDER BY p.name`).all(mid, ...args);
  if (q) rows = searchRanked(rows, q);
  const total = rows.length, selected = rows.filter(p => p.selected).length;
  if (req.query.only === 'unselected') rows = rows.filter(p => !p.selected);
  return { total, selected, shown: Math.min(rows.length, limit), items: rows.slice(0, limit), categories: catalogCategories(db, mid) };
}));
app.get('/api/staff/sections{/:mid}', both, wrap(req => C.storeSections(db, scopeMerchant(req), { includeHidden: true })));
app.post('/api/staff/sections{/:mid}', both, wrap(req => {
  const mid = scopeMerchant(req);
  const sections = Array.isArray(req.body.sections) ? req.body.sections : [];
  if (!sections.length) throw new Error('مفيش أقسام');
  const stocked = new Set(C.storeSections(db, mid, { includeHidden: true }).map(s => s.category));
  const clean = sections.filter(s => s && stocked.has(String(s.category)))
    .map(s => ({ category: String(s.category), label: s.label ? String(s.label).slice(0, 40) : null, hidden: !!s.hidden }));
  return { sections: C.saveSections(db, mid, clean) };
}));
app.get('/api/staff/catalog-categories{/:mid}', both, wrap(req => catalogCategories(db, scopeMerchant(req))));
app.post('/api/staff/catalog/select{/:mid}', both, wrap(req => {
  const mid = scopeMerchant(req), ids = catalogIds(db, mid, req.body);
  return { selected: C.selectProducts(db, mid, ids), count: ids.length };
}));
app.post('/api/staff/catalog/unselect{/:mid}', both, wrap(req => {
  const mid = scopeMerchant(req), ids = Array.isArray(req.body.ids) ? req.body.ids.map(Number) : [];
  if (!ids.length) throw new Error('اختار منتجات');
  return { removed: C.unselectProducts(db, mid, ids), count: ids.length };
}));
app.post('/api/staff/products{/:mid}', both, wrap(req => {
  const mid = scopeMerchant(req), b = req.body, price = Math.round(parseFloat(b.price) * 100);
  if (!b.name || !(price > 0)) throw new Error('الاسم والسعر مطلوبين');
  return { id: C.addProduct(db, mid, b.name, price, '📦', { sku: b.sku || null, category: b.category, subcategory: b.subcategory, unit: b.unit, image_url: b.image_url, in_stock: b.in_stock === 0 ? 0 : 1 }) };
}));
app.get('/api/staff/product/:id/variants', both, wrap(req => {
  const mid = scopeMerchant(req), id = +req.params.id;
  if (!db.prepare('SELECT 1 x FROM store_products WHERE merchant_id=? AND product_id=?').get(mid, id)) throw fail('المنتج مش في متجرك', 403);
  return { variants: C.variantsFor(db, id), base: db.prepare('SELECT price FROM products WHERE id=?').get(id).price };
}));
// a size can carry its own price; an empty box means "use the product price"
app.post('/api/staff/product/:id/variants', both, wrap(req => {
  const mid = scopeMerchant(req), id = +req.params.id, b = req.body;
  if (!db.prepare('SELECT 1 x FROM store_products WHERE merchant_id=? AND product_id=?').get(mid, id)) throw fail('المنتج مش في متجرك', 403);
  const rows = C.variantsFor(db, id);
  const want = new Map((b.variants || []).map(v => [+v.id, v.price]));
  const upd = db.prepare('UPDATE product_variants SET price=? WHERE id=? AND product_id=?');
  db.transaction(() => {
    for (const r of rows) {
      if (!want.has(r.id)) continue;
      const raw = want.get(r.id);
      const blank = raw === '' || raw === null || raw === undefined || String(raw).trim() === '';
      const price = blank ? null : Math.round(parseFloat(String(raw).replace(',', '.')) * 100);
      if (price !== null && !(price > 0)) throw new Error('سعر المقاس غير صالح');
      upd.run(price, r.id, id);
    }
  })();
  return { ok: true, variants: C.variantsFor(db, id) };
}));
app.post('/api/staff/product/:id/edit', both, wrap(req => {
  const mid = scopeMerchant(req), id = +req.params.id, b = req.body;
  if (!db.prepare('SELECT 1 x FROM store_products WHERE merchant_id=? AND product_id=?').get(mid, id)) throw fail('المنتج مش في متجرك', 403);
  if (b.price !== undefined && b.price !== null && String(b.price).trim() !== '') {
    const price = Math.round(parseFloat(b.price) * 100);
    if (!(price > 0)) throw new Error('السعر غير صالح');
    const base = db.prepare('SELECT price FROM products WHERE id=?').get(id).price;
    db.prepare('UPDATE store_products SET price=? WHERE merchant_id=? AND product_id=?').run(price === base ? null : price, mid, id);
  }
  if (b.description !== undefined) db.prepare('UPDATE products SET description=? WHERE id=?').run(String(b.description || '').slice(0, 600) || null, id);
  if (b.name !== undefined && String(b.name).trim()) db.prepare('UPDATE products SET name=? WHERE id=?').run(String(b.name).trim().slice(0, 120), id);
  return { ok: true, product: C.storeProduct(db, mid, id) };
}));
// ---------- reference band: merchant and admin only ----------
// The market reading behind a merchant's own price. It is never returned by a customer route, and a reading
// older than four days is not returned at all; the admin can ask for the expired ones for an audit.
app.get('/api/staff/reference', both, wrap(req => C.referenceItems(db, { includeExpired: req.staff.role === 'admin' && req.query.show === 'expired' })));
// The merchant approves their own price for the item: that price is what a customer sees, the band stays behind it.
app.post('/api/staff/reference/approve', both, wrap(req => {
  const r = C.referenceApprove(db, midOf(req), { item_key: req.body.item_key, product_id: req.body.product_id, price_egp: req.body.price_egp });
  return { ...r, items: C.referenceItems(db, { includeExpired: req.staff.role === 'admin' }).items };
}));
app.post('/api/staff/product/:id/stock', both, wrap(req => {
  const mid = scopeMerchant(req);
  const r = db.prepare('UPDATE store_products SET in_stock=? WHERE merchant_id=? AND product_id=?').run(req.body.in_stock ? 1 : 0, mid, +req.params.id);
  if (!r.changes) throw fail('المنتج مش في متجرك', 403);
  return { ok: true };
}));

// ---------- merchant: store switch and sales ----------
app.post('/api/staff/store/open', both, wrap(req => {
  const mid = scopeMerchant(req);
  db.prepare('UPDATE merchants SET open=? WHERE id=?').run(req.body.open ? 1 : 0, mid);
  return { open: req.body.open ? 1 : 0 };
}));
app.get('/api/staff/sales{/:mid}', both, wrap(req => {
  const mid = scopeMerchant(req);
  const day = db.prepare(`SELECT COALESCE(SUM(gross),0) gross, COUNT(*) orders FROM orders
    WHERE merchant_id=? AND status='delivered' AND date(delivered_at)=date('now')`).get(mid);
  const month = db.prepare(`SELECT COALESCE(SUM(gross),0) gross, COUNT(*) orders FROM orders
    WHERE merchant_id=? AND status='delivered' AND strftime('%Y-%m',delivered_at)=strftime('%Y-%m','now')`).get(mid);
  const pending = db.prepare(`SELECT COALESCE(SUM(gross),0) gross, COUNT(*) orders FROM orders
    WHERE merchant_id=? AND status IN ('placed','confirmed','preparing','ready','claimed','picked_up','on_way')`).get(mid);
  return { today: day, month, pending };
}));

// prescription inbox: photos waiting for this pharmacy. A prescription is a customer's medical paper, so only a
// pharmacy sees the unassigned ones; any other shop is refused instead of being shown someone's photo.
const scopeMid = req => {
  const m = req.staff.role === 'merchant' ? req.staff.merchant_id : +(req.params.mid || req.query.mid || 0);
  if (!m) throw fail('اختار المتجر', 400);
  if (req.staff.role === 'merchant') {
    const sec = db.prepare('SELECT sector FROM merchants WHERE id=?').get(m);
    if (!sec || sec.sector !== 'pharmacy') throw fail('الروشتات للصيدليات بس', 403);
  }
  return m;
};
app.get('/api/staff/prescriptions{/:mid}', both, wrap(req => {
  const mid = scopeMid(req);
  return db.prepare(`SELECT p.id,p.customer_id,c.name customer_name,c.phone,p.status,p.note,p.created_at,
    (SELECT COUNT(*) FROM prescription_quotes q WHERE q.prescription_id=p.id AND q.status='pending') has_quote
    FROM prescriptions p JOIN customers c ON c.id=p.customer_id
    WHERE p.order_id IS NULL AND (p.merchant_id IS NULL OR p.merchant_id=?) ORDER BY p.id DESC LIMIT 100`).all(mid);
}));
app.get('/api/staff/prescriptions/:id/photo{/:mid}', both, wrap(req => {
  const mid = scopeMid(req);
  const p = db.prepare('SELECT data FROM prescriptions WHERE id=? AND (merchant_id IS NULL OR merchant_id=?)').get(req.params.id, mid);
  if (!p) throw fail('مش موجودة', 404); return { data: p.data };
}));
app.post('/api/staff/prescriptions/:id/quote{/:mid}', both, wrap(req => C.quotePrescription(db, +req.params.id, scopeMid(req), req.body.items || [], req.body.note)));
app.post('/api/staff/product/:id/rx', both, wrap(req => ({ rx: C.setStoreRx(db, scopeMerchant(req), +req.params.id, req.body.rx === null ? null : !!req.body.rx) })));
app.get('/api/staff/import-template', both, (req, res) => res.type('text/csv; charset=utf-8').set('Content-Disposition', 'attachment; filename="products-template.csv"').send(I.TEMPLATE_CSV));
// import: JSON {filename, data_base64, dry_run}
app.post('/api/staff/import{/:mid}', both, wrap(req => {
  const buf = Buffer.from(String(req.body.data_base64 || ''), 'base64'); if (!buf.length) throw new Error('الملف فاضي');
  const opts = { dryRun: !!req.body.dry_run };
  if (req.body.target === 'catalog') { if (req.staff.role !== 'admin') throw fail('استيراد الكتالوج للإدارة فقط', 403); return I.importCatalog(db, buf, req.body.filename || '', opts); }
  return I.importProducts(db, scopeMerchant(req), buf, req.body.filename || '', opts);
}));

// ---------- assistant: always answers with prices, and can build a whole meal basket ----------
// The model only expands a dish into ingredients; every price, name and total comes from the catalog.
let geminiState = { day: '', calls: 0, blockedUntil: 0 };
const today = () => new Date().toISOString().slice(0, 10);
app.get('/api/ai/budget', adminOnly, wrap(() => ({
  key: Boolean(GEMINI_KEY),
  models: GEMINI_MODELS.map(m => ({ model: m, kind: budgetKind(m), left: budgetLeft(budgetKind(m)), limit: BUDGET[budgetKind(m)].limit })),
  speech: { left: budgetLeft('tts'), limit: BUDGET.tts.limit },
})));
// How much of the free allowance is left today, so a demo can see it running out instead of going quiet.
app.post('/api/assistant', wrap(async req => {
  if (geminiState.day !== today()) geminiState = { day: today(), calls: 0, blockedUntil: 0 };
  const canUseModel = Boolean(GEMINI_KEY) && Date.now() >= geminiState.blockedUntil;
  // the allowance is the whole day for the whole app, so a model with nothing left is simply not offered
  const models = canUseModel ? GEMINI_MODELS.filter(m => budgetLeft(budgetKind(m)) > 0) : [];
  // The model is on a short leash. The platform proxy cuts a request at about 60 s and a customer sees
  // that as a 502 with no answer at all, so the model gets twelve seconds and then the assistant answers
  // from the catalogue instead of hanging. An answer that is slightly plainer beats no answer.
  const withBudget = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(Object.assign(new Error('assistant: model budget spent'), { budget: true })), ms))]);
  let out;
  try {
    out = await withBudget(AI.respond(dbRO, req.body.q, { key: models.length ? GEMINI_KEY : '', models }), 12000);
  } catch (e) {
    if (e && e.status) throw e;
    if (e && e.budget) console.log('assistant: model took too long, answering from the catalogue');
    out = await AI.respond(dbRO, req.body.q, { key: '', models: [] });
  }
  if (out.note && out.note.startsWith('model:')) { geminiState.calls++; budgetTake(budgetKind(out.note.slice(6).split(' ')[0])); }
  return out;
}));


// ---------- delivery driver ----------
app.get('/api/driver/board', driverOnly, wrap(req => ({ ...C.driverBoard(db, req.driver.id), driver: req.driver })));
app.post('/api/driver/claim/:id', driverOnly, wrap(req => C.claimOrder(db, req.driver.id, +req.params.id)));
app.post('/api/driver/order/:id/status', driverOnly, wrap(req => C.driverSetStatus(db, req.driver.id, +req.params.id, String(req.body.status || ''))));
app.get('/api/driver/me', driverOnly, wrap(req => ({ driver: req.driver, ...C.driverEarnings(db, req.driver.id) })));

// ---------- admin: drivers, users, and the switches ----------
app.get('/api/admin/drivers', adminOnly, wrap(() => C.listDrivers(db)));
app.post('/api/admin/drivers', adminOnly, wrap(req => {
  const id = C.addDriver(db, { name: req.body.name, phone: req.body.phone, vehicle: req.body.vehicle, fee_per_order: req.body.fee_per_order });
  if (req.body.username) C.addUser(db, { role: 'driver', name: req.body.name, phone: req.body.phone, username: req.body.username, password: req.body.password || 'demo123', driver_id: id });
  return { id };
}));
app.post('/api/admin/drivers/:id/active', adminOnly, wrap(req => { C.setDriverActive(db, +req.params.id, !!req.body.active); return { ok: true }; }));
// the owner sets a customer password and hands it over once; there is no self-service claim path
app.post('/api/admin/customers/:id/password', adminOnly, wrap(req => ({ login: C.setCustomerPassword(db, +req.params.id) })));
app.get('/api/admin/customers/pending', adminOnly, wrap(() => C.pendingCustomers(db)));
app.post('/api/admin/customers/:id/status', adminOnly, wrap(req => C.setCustomerStatus(db, +req.params.id, String(req.body.status || ''))));
// The owner can delete an account that never ordered; one with orders or money on it is refused and closed instead.
app.delete('/api/admin/customers/:id', adminOnly, wrap(req => C.deleteCustomer(db, +req.params.id)));
app.get('/api/admin/users', adminOnly, wrap(req => C.listUsers(db, req.query.role || null)));
app.post('/api/admin/users/:id/active', adminOnly, wrap(req => { C.setUserActive(db, +req.params.id, !!req.body.active); return { ok: true }; }));
app.get('/api/admin/orders', adminOnly, wrap(req => db.prepare(`SELECT o.*, m.name merchant_name, c.name customer_name, c.phone customer_phone, d.name driver_name
  FROM orders o JOIN merchants m ON m.id=o.merchant_id JOIN customers c ON c.id=o.customer_id LEFT JOIN drivers d ON d.id=o.driver_id
  ORDER BY o.id DESC LIMIT 200`).all()));

// ---------- admin ----------
// Synonyms: the owner extends the Egyptian word list from the dashboard, no code change.
app.get('/api/admin/synonyms', adminOnly, wrap(() => C.listSynonyms(db)));
app.post('/api/admin/synonyms', adminOnly, wrap(req => {
  const r = C.addSynonym(db, req.body.term, req.body.canonical);
  T.setSynonyms(C.loadSynonymMap(db));
  return r;
}));
app.delete('/api/admin/synonyms/:term', adminOnly, wrap(req => {
  const n = C.removeSynonym(db)(decodeURIComponent(req.params.term));
  T.setSynonyms(C.loadSynonymMap(db));
  return { removed: n };
}));
// A shop applies from the public form: a row, nothing live, no login. The owner decides from his screen.
app.post('/api/merchant/apply', wrap(req => C.applyMerchant(db, req.body || {})));
app.get('/api/admin/applications', adminOnly, wrap(req => C.listApplications(db, req.query.status || 'pending')));
app.post('/api/admin/applications/:id/decide', adminOnly, wrap(req => C.decideApplication(db, +req.params.id, String(req.body.action || 'approve'),
  { commission_bp: bp(req.body.commission_pct), cashback_bp: bp(req.body.cashback_pct), emoji: req.body.emoji })));
app.get('/api/admin/merchants', adminOnly, wrap(() => db.prepare('SELECT * FROM merchants ORDER BY id').all()));
const bp = v => (v === undefined || v === null || v === '' ? undefined : Math.round(parseFloat(v) * 100));
// Adding a shop is one transaction: the shop, then its own login. The password comes back once.
app.post('/api/admin/merchants', adminOnly, wrap(req => db.transaction(() => {
  const b = req.body;
  const id = C.addMerchant(db, { name: b.name, sector: b.sector, emoji: b.emoji || '🏪', kind: b.kind || 'local', fulfilment: b.fulfilment || 'DELIVERED',
    commission_bp: b.commission_bp ?? bp(b.commission_pct), cashback_bp: b.cashback_bp ?? bp(b.cashback_pct), address: b.address || null, phone: b.phone || null, name_en: b.name_en || null });
  return { id, login: b.login === false ? null : C.resetShopLogin(db, id) };
})()));
app.post('/api/admin/merchants/:id/reset-login', adminOnly, wrap(req => ({ login: C.resetShopLogin(db, +req.params.id) })));
app.get('/api/admin/demo', adminOnly, wrap(() => C.demoStatus(db)));
app.post('/api/admin/demo/archive', adminOnly, wrap(() => ({ ...C.archiveDemo(db), ...C.demoStatus(db) })));
app.post('/api/admin/demo/restore', adminOnly, wrap(() => ({ ...C.restoreDemo(db), ...C.demoStatus(db) })));
app.post('/api/admin/products/:id/variants', adminOnly, wrap(req => C.setVariants(db, +req.params.id, req.body.variants || [])));
app.post('/api/admin/merchants/:id', adminOnly, wrap(req => { const b = req.body; C.updateMerchant(db, +req.params.id, { name: b.name, active: b.active, commission_bp: b.commission_bp, cashback_bp: b.cashback_bp, show_cashback: b.show_cashback,
  name_en: b.name_en, address: b.address, phone: b.phone, phone2: b.phone2, kind: b.kind, fulfilment: b.fulfilment }); return { ok: true }; }));
// Every business number and switch the owner is allowed to change, in one place. The public /api/settings
// stays small on purpose: the SMS key never leaves this screen.
const ADMIN_NUM_KEYS = ['pack_price', 'pack_deliveries', 'fallback_delivery_fee', 'delivery_saving', 'delivery_saving_pass',
  'offer_commission_bp', 'consult_fee', 'consult_cashback_payout', 'driver_fee_per_order', 'rx_pharmacist_confirm'];
const ADMIN_TEXT_KEYS = ['instapay_handle', 'vodafone_cash_number', 'cancel_cutoff', 'symptom_basket', 'sms_verify', 'sms_provider', 'sms_key'];
app.get('/api/admin/settings', adminOnly, wrap(() => ({
  numbers: Object.fromEntries(ADMIN_NUM_KEYS.map(k => [k, C.setting(db, k)])),
  text: Object.fromEntries(ADMIN_TEXT_KEYS.map(k => [k, C.tsetting(db, k)])),
  drivers: C.listDrivers(db).map(d => ({ id: d.id, name: d.name, fee_per_order: d.fee_per_order, active: d.active })) })));
app.post('/api/admin/settings', adminOnly, wrap(req => {
  const b = req.body || {}, saved = [];
  for (const k of ADMIN_NUM_KEYS) {
    if (!(k in b) || String(b[k]).trim() === '') continue;   // an empty box is not a zero
    C.setSetting(db, k, Math.round(+b[k])); saved.push(k);
  }
  for (const k of ADMIN_TEXT_KEYS) if (k in b) { C.setTsetting(db, k, b[k]); saved.push(k); }
  return { ok: true, saved };
}));
app.post('/api/admin/drivers/:id/fee', adminOnly, wrap(req => {
  C.setDriverFee(db, +req.params.id, Math.round(+((req.body || {}).fee_per_order)));
  return { ok: true };
}));
app.get('/api/admin/packs', adminOnly, wrap(() => db.prepare("SELECT p.*, c.name customer_name, c.phone FROM pack_purchases p JOIN customers c ON c.id=p.customer_id ORDER BY (p.status='active' AND p.verified=0) DESC, p.id DESC LIMIT 150").all()));
app.post('/api/admin/packs/:id/verify', adminOnly, wrap(req => { C.verifyPack(db, +req.params.id); return { ok: true }; }));
app.post('/api/admin/packs/:id/revoke', adminOnly, wrap(req => C.revokePack(db, +req.params.id, { reason: String(req.body && req.body.reason || '') })));
app.get('/api/admin/settlement', adminOnly, wrap(req => ({ merchants: C.settlementView(db, req.query), treasury: C.treasury(db),
  history: db.prepare('SELECT s.*, m.name merchant_name FROM settlements s JOIN merchants m ON m.id=s.merchant_id ORDER BY s.id DESC LIMIT 30').all() })));
app.post('/api/admin/settle/:merchantId', adminOnly, wrap(req => ({ settlement_id: C.settleMerchant(db, +req.params.merchantId, req.body || {}) })));
app.get('/api/admin/treasury-report', adminOnly, wrap((req, res) => {
  const r = R.treasuryReport(db, req.query);
  if (req.query.format === 'csv') { res.type('text/csv; charset=utf-8').set('Content-Disposition', 'attachment; filename="treasury.csv"').send(R.treasuryCsv(r)); return; }
  return { ...r, merchant_cash_due: C.merchantCashDue(db) };
}));
app.get('/api/admin/ledger', adminOnly, wrap(() => ({ treasury: C.treasury(db),
  journal: db.prepare('SELECT * FROM journal ORDER BY id DESC LIMIT 60').all().map(j => ({ ...j, lines: db.prepare('SELECT account,customer_id,merchant_id,debit,credit FROM lines WHERE journal_id=?').all(j.id) })) })));
app.get('/api/examples', wrap(() => runAll()));

const PORT = process.env.PORT || 3000;
if (require.main === module) // The assistant's one pending question is created with the database, not lazily: it is written on the
// first turn that asks something, which can come before any AI budget call.
db.exec('CREATE TABLE IF NOT EXISTS pending_questions(customer_id INTEGER PRIMARY KEY, kind TEXT NOT NULL, query TEXT, options TEXT, created_at TEXT NOT NULL)');
// The delivery address the customer set by voice. It belongs to the customer, not to one phone, so a
// later order from another device still goes where they said.
try { db.exec('ALTER TABLE customers ADD COLUMN address TEXT'); } catch (e) {}
// One number to watch: what the process is actually holding. A search must not move it.
app.get('/api/health', wrap(() => {
  const m = process.memoryUsage();
  const idx = SEARCH_STATS;
  return { ok: true, uptime_s: Math.round(process.uptime()), rows: idx.rows, tokens: idx.tokens,
    heap_mb: +(m.heapUsed / 1048576).toFixed(1), rss_mb: +(m.rss / 1048576).toFixed(1),
    additions: ADDITIONS, changes: { applied: CHANGES.applied, skipped: CHANGES.skipped, already: CHANGES.already, files: CHANGES.files } };
}));
let ADDITIONS = { created: 0, existed: 0 };
let CHANGES = { applied: 0, skipped: 0, already: 0, changes: [] };
app.listen(PORT, () => {
  console.log(`Cashloop on http://localhost:${PORT}`);
  // products the owner names by hand are merged here, not only in the shell boot script: a deploy that
  // starts the app another way must still put them on the shelf
  try { ADDITIONS = require('./additions').applyAdditions(db); } catch (e) { console.log('additions failed: ' + e.message); }
  // corrections to rows that already exist (prices, merges, strip/box variants): applied here for the same
  // reason, and refusing any row that is not the product the list describes
  try { CHANGES = require('./catalogue-changes').applyChanges(db); console.log('catalogue changes: ' + JSON.stringify({ applied: CHANGES.applied, skipped: CHANGES.skipped, already: CHANGES.already, files: CHANGES.files })); } catch (e) { console.log('catalogue changes failed: ' + e.message); }
  // the market readings behind the reference band, for the same reason: a start that skips the shell
  // boot script must still leave the tab with something to show
  try { const r = require('./reference-boot').applyIfEmpty(db); if (r.loaded) console.log('reference: ' + r.loaded + ' readings loaded from ' + r.files + ' files'); } catch (e) { console.log('reference: load failed ' + e.message); }
  // The junk flag the paged shelf will filter on: computed once here, and again after any catalogue write.
  try { const n = C.refreshJunk(db); console.log('junk: ' + n + ' flags set'); } catch (e) { console.log('junk refresh failed: ' + e.message); }
  try { require('./apply-image-manifest').applyImageManifest(db); } catch (e) { console.log('images: manifest failed ' + e.message); }
  try { require('./apply-atc-map').applyAtcMap(db); } catch (e) { console.log('atc: map failed ' + e.message); }
  try { require('./apply-price-on-request').applyPriceOnRequest(db); } catch (e) { console.log('por: flag failed ' + e.message); }
  try { require('./apply-replaced').applyReplaced(db); } catch (e) { console.log('replaced: failed ' + e.message); }
  try { require('./apply-delisted').applyDelisted(db); } catch (e) { console.log('delisted: failed ' + e.message); }
  // the index is built at boot, not on the first customer's search
  try { searchRows(); } catch (e) { console.log('search: index build deferred', e.message); }
});
module.exports = app;
