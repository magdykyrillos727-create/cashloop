// Cashloop core: money in integer piasters (1 EGP = 100). All financial rules live here, inside DB transactions.
// Server-side transaction functions: createOrder, completeOrderAndSettle (deliver), cancelOrder, buyDeliveryPack (+confirmPackPayment), settleMerchant.
const Database = require('better-sqlite3');
const crypto = require('crypto');

const SECTORS = {
  hyper:      { ar: 'هايبر',        commission_bp: 500,  cashback_bp: 300 },
  pharmacy:   { ar: 'صيدلية',       commission_bp: 1200, cashback_bp: 800 },
  clothes:    { ar: 'ملابس وأحذية', commission_bp: 1500, cashback_bp: 1000 },
  restaurant: { ar: 'مطاعم',        commission_bp: 1000, cashback_bp: 600 },
  // A lab sells a test, not a product: the customer books a visit, there is no cart quantity, no weight and
  // no delivery slot. The rate below is the default for a new lab and the owner edits it per lab.
  lab:        { ar: 'معمل تحاليل',  commission_bp: 2500, cashback_bp: 1500 },
};
const DEFAULT_SETTINGS = { pack_price: 3000, pack_deliveries: 15, fallback_delivery_fee: 2000, default_assistant_name: 'كاشلوب',
  consult_fee: 5000, consult_cashback_payout: 2000,
  driver_fee_per_order: 100, delivery_saving: 2000, delivery_saving_pass: 2500,   // owner sets driver pay and the shown delivery saving
  offer_commission_bp: 500,
  // A prescription-only medicine is orderable, but a pharmacist confirms it before the order is handed over.
  // 1 = confirmation required (the default), 0 = straight handover. The owner switches it; the rules the
  // assistant follows do not change either way: every named medicine can be ordered, the scheduled list is
  // refused, and the confirmation is a step at handover, not a refusal at order time.
  rx_pharmacist_confirm: 0 };   // 5% on an offer bill: one rate for every offer, changed from the admin panel, not in the code
// Where the customer sends the 30 EGP for a delivery pack. Empty until the owner adds his numbers in the admin panel.
// symptom_basket decides whether a symptom request may become a pharmacy basket at all.
// 'off'      = never: the assistant answers with guidance and names no medicine (the safe default)
// 'children' = a child request gets children's forms only, plus a line telling the parent to ask the
//              pharmacist about the dose; an adult request keeps the normal basket.
// Named-product lookup is unaffected by this setting.
// sms_verify is the phone-verification switch: 'off' today, so nothing is sent and sign-in is exactly as it is.
// At launch the owner sets sms_provider and sms_key and switches it on - configuration, not a code change.
const DEFAULT_TEXT_SETTINGS = { instapay_handle: '01272788080', vodafone_cash_number: '01272788080', cancel_cutoff: 'picked_up', symptom_basket: 'children',
  sms_verify: 'off', sms_provider: '', sms_key: '' };   // customer may cancel until the driver picks up

// Schedule / controlled drugs (ادوية الجدول) are never sellable in the app.
const CONTROLLED_CAT = /جدول|مخدر|منوم|مهدئ/;
const CONTROLLED_NAME = /\b(TRAMADOL|PREGABALIN|ALPRAZOLAM|CLONAZEPAM|DIAZEPAM|PHENOBARBITAL|MORPHINE|FENTANYL|KETAMINE|CODEINE|TILETAMINE)\b|ترامادول|بريجابالين|البرازولام|كلونازيبام|ديازيبام|مورفين|فنتانيل|كيتامين|كودايين/i;
const isControlled = p => CONTROLLED_CAT.test(String(p.category || '')) || CONTROLLED_NAME.test(String(p.name || ''));

const pct = (amount, bp) => Math.floor((amount * bp + 5000) / 10000); // round half up, in piasters

const SCHEMA = `
CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY, value INTEGER NOT NULL CHECK(value>=0));
CREATE TABLE IF NOT EXISTS text_settings(key TEXT PRIMARY KEY, value TEXT NOT NULL DEFAULT '');
CREATE TABLE IF NOT EXISTS customers(id INTEGER PRIMARY KEY, phone TEXT UNIQUE NOT NULL, name TEXT NOT NULL, token TEXT UNIQUE,
  remaining_deliveries INTEGER NOT NULL DEFAULT 0 CHECK(remaining_deliveries>=0), created_at TEXT);
CREATE TABLE IF NOT EXISTS merchants(id INTEGER PRIMARY KEY, name TEXT NOT NULL, name_en TEXT, address TEXT, phone TEXT, phone2 TEXT, note TEXT, sector TEXT NOT NULL CHECK(sector IN ('hyper','pharmacy','clothes','restaurant','lab')),
  commission_bp INTEGER NOT NULL CHECK(commission_bp BETWEEN 0 AND 10000), cashback_bp INTEGER NOT NULL CHECK(cashback_bp>=0), emoji TEXT, active INTEGER NOT NULL DEFAULT 1,
  show_cashback INTEGER NOT NULL DEFAULT 1,
  collection_mode TEXT NOT NULL DEFAULT 'PLATFORM_COLLECTED' CHECK(collection_mode IN ('PLATFORM_COLLECTED','MERCHANT_COLLECTED')),
  CHECK(cashback_bp<=commission_bp));
CREATE TABLE IF NOT EXISTS staff(id INTEGER PRIMARY KEY, role TEXT NOT NULL CHECK(role IN ('admin','merchant')), username TEXT UNIQUE NOT NULL, pass_hash TEXT NOT NULL,
  token TEXT UNIQUE, merchant_id INTEGER REFERENCES merchants(id), CHECK((role='merchant' AND merchant_id IS NOT NULL) OR (role='admin' AND merchant_id IS NULL)));
CREATE TABLE IF NOT EXISTS products(id INTEGER PRIMARY KEY, sku TEXT UNIQUE, name TEXT NOT NULL, name_ar TEXT, name_en TEXT, description TEXT, category TEXT, subcategory TEXT,
  unit TEXT, price INTEGER NOT NULL CHECK(price>0), image_url TEXT, emoji TEXT, active INTEGER NOT NULL DEFAULT 1, rx INTEGER NOT NULL DEFAULT 0, controlled INTEGER NOT NULL DEFAULT 0,
  category_grid TEXT);
CREATE TABLE IF NOT EXISTS store_sections(merchant_id INTEGER NOT NULL REFERENCES merchants(id), category TEXT NOT NULL,
  label TEXT, position INTEGER NOT NULL DEFAULT 0, hidden INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(merchant_id, category));
CREATE TABLE IF NOT EXISTS categories(key TEXT PRIMARY KEY, label_ar TEXT NOT NULL, emoji TEXT,
  sector TEXT NOT NULL DEFAULT 'retail', sort INTEGER NOT NULL DEFAULT 100, source TEXT);
CREATE TABLE IF NOT EXISTS reference_prices(id INTEGER PRIMARY KEY, item_key TEXT UNIQUE NOT NULL, name_ar TEXT NOT NULL,
  category TEXT NOT NULL, unit TEXT NOT NULL, price INTEGER NOT NULL CHECK(price>0), price_low INTEGER, price_high INTEGER, basis TEXT,
  source_name TEXT NOT NULL, source_url TEXT NOT NULL, read_date TEXT NOT NULL, confidence TEXT, geography TEXT,
  max_age_days INTEGER, kind_ar TEXT, product_id INTEGER, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS store_products(merchant_id INTEGER NOT NULL REFERENCES merchants(id), product_id INTEGER NOT NULL REFERENCES products(id),
  price INTEGER CHECK(price IS NULL OR price>0), in_stock INTEGER NOT NULL DEFAULT 1, rx INTEGER CHECK(rx IS NULL OR rx IN (0,1)), PRIMARY KEY(merchant_id, product_id));
CREATE TABLE IF NOT EXISTS prescriptions(id INTEGER PRIMARY KEY, customer_id INTEGER NOT NULL REFERENCES customers(id), order_id INTEGER, merchant_id INTEGER,
  product_id INTEGER, data TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','quoted','confirmed','rejected')),
  note TEXT, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS prescription_quotes(id INTEGER PRIMARY KEY, prescription_id INTEGER NOT NULL REFERENCES prescriptions(id),
  merchant_id INTEGER NOT NULL REFERENCES merchants(id), items_json TEXT NOT NULL, total INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','confirmed','rejected')), order_id INTEGER, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS drivers(id INTEGER PRIMARY KEY, name TEXT NOT NULL, phone TEXT, vehicle TEXT,
  fee_per_order INTEGER NOT NULL DEFAULT 1000 CHECK(fee_per_order>=0), active INTEGER NOT NULL DEFAULT 1, created_at TEXT);
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, role TEXT NOT NULL CHECK(role IN ('customer','merchant','driver','admin')),
  name TEXT, phone TEXT, username TEXT, pass_hash TEXT, token TEXT UNIQUE,
  customer_id INTEGER REFERENCES customers(id), merchant_id INTEGER REFERENCES merchants(id), driver_id INTEGER REFERENCES drivers(id),
  active INTEGER NOT NULL DEFAULT 1, created_at TEXT);
CREATE TABLE IF NOT EXISTS orders(id INTEGER PRIMARY KEY, customer_id INTEGER NOT NULL REFERENCES customers(id), merchant_id INTEGER NOT NULL REFERENCES merchants(id),
  status TEXT NOT NULL CHECK(status IN ('placed','confirmed','preparing','ready','claimed','picked_up','on_way','delivered','cancelled','returned')),
  collection_mode TEXT NOT NULL DEFAULT 'PLATFORM_COLLECTED' CHECK(collection_mode IN ('PLATFORM_COLLECTED','MERCHANT_COLLECTED')),
  returned_amount INTEGER NOT NULL DEFAULT 0, cashback_offset INTEGER NOT NULL DEFAULT 0,
  gross INTEGER NOT NULL CHECK(gross>0), wallet_used INTEGER NOT NULL CHECK(wallet_used>=0 AND wallet_used<=gross), cash_due INTEGER NOT NULL CHECK(cash_due>=0),
  commission INTEGER NOT NULL, cashback INTEGER NOT NULL CHECK(cashback>=0), merchant_due INTEGER NOT NULL, commission_bp INTEGER NOT NULL, cashback_bp INTEGER NOT NULL,
  delivery_fee INTEGER NOT NULL DEFAULT 0 CHECK(delivery_fee>=0), pass_used INTEGER NOT NULL DEFAULT 0,
  address TEXT, settlement_id INTEGER, created_at TEXT NOT NULL, delivered_at TEXT,
  cancelled_by TEXT, cancel_reason TEXT, cancelled_at TEXT, CHECK(cash_due=gross-wallet_used));
CREATE TABLE IF NOT EXISTS order_items(id INTEGER PRIMARY KEY, order_id INTEGER NOT NULL REFERENCES orders(id), product_id INTEGER, name TEXT, qty INTEGER NOT NULL CHECK(qty>0), unit_price INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS product_variants(id INTEGER PRIMARY KEY, product_id INTEGER NOT NULL REFERENCES products(id), colour TEXT, colour_ar TEXT, size TEXT,
  stock INTEGER NOT NULL DEFAULT 0 CHECK(stock>=0), UNIQUE(product_id,colour,size));
CREATE TABLE IF NOT EXISTS wallet_transactions(id INTEGER PRIMARY KEY, customer_id INTEGER NOT NULL REFERENCES customers(id), order_id INTEGER REFERENCES orders(id),
  type TEXT NOT NULL CHECK(type IN ('EARN','REDEEM','REFUND','CLAWBACK')), amount INTEGER NOT NULL CHECK(amount>0), ts TEXT NOT NULL, memo TEXT);
CREATE TABLE IF NOT EXISTS pack_purchases(id INTEGER PRIMARY KEY, customer_id INTEGER NOT NULL REFERENCES customers(id), price INTEGER NOT NULL, deliveries INTEGER NOT NULL,
  method TEXT NOT NULL CHECK(method IN ('instapay','vodafone_cash')), reference TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL CHECK(status IN ('active','revoked')), verified INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, verified_at TEXT, revoked_at TEXT);
CREATE TABLE IF NOT EXISTS settlements(id INTEGER PRIMARY KEY, merchant_id INTEGER NOT NULL REFERENCES merchants(id), period_from TEXT, period_to TEXT, orders_count INTEGER,
  gross INTEGER, commission INTEGER, cashback_issued INTEGER, cashback_redeemed INTEGER, payout INTEGER, created_at TEXT);
CREATE TABLE IF NOT EXISTS journal(id INTEGER PRIMARY KEY, ts TEXT NOT NULL, kind TEXT NOT NULL, order_id INTEGER, memo TEXT);
CREATE TABLE IF NOT EXISTS lines(id INTEGER PRIMARY KEY, journal_id INTEGER NOT NULL REFERENCES journal(id), account TEXT NOT NULL, customer_id INTEGER, merchant_id INTEGER,
  debit INTEGER NOT NULL DEFAULT 0, credit INTEGER NOT NULL DEFAULT 0, CHECK(debit>=0 AND credit>=0));
CREATE INDEX IF NOT EXISTS ix_orders_m ON orders(merchant_id,status,delivered_at);
CREATE INDEX IF NOT EXISTS ix_lines_acc ON lines(account,customer_id,merchant_id);
CREATE INDEX IF NOT EXISTS ix_sp_m ON store_products(merchant_id);
CREATE INDEX IF NOT EXISTS ix_prod_cat ON products(category);
`;
// Accounts: CASH(asset) WALLET_LIAB(liab, per customer) ORDER_HOLD(liab) MERCHANT_PAYABLE(liab, per merchant) COMMISSION_REVENUE(income)
//           CASHBACK_EXPENSE(expense) SUBSCRIPTION_REVENUE(income) DELIVERY_FEE_REVENUE(income)
const DEBIT_NORMAL = new Set(['CASH', 'CASHBACK_EXPENSE', 'DRIVER_FEE_EXPENSE', 'CONSULT_DOCTOR_EXPENSE', 'OFFER_RECEIVABLE', 'MERCHANT_RECEIVABLE']);

// Old shape: products carried merchant_id (one row per store). New shape: one master catalog + store_products selection.
function migrateCatalog(db) {
  const cols = db.prepare('PRAGMA table_info(products)').all().map(c => c.name);
  if (!cols.includes('merchant_id')) return false;
  db.exec(`CREATE TABLE IF NOT EXISTS products_new(id INTEGER PRIMARY KEY, sku TEXT UNIQUE, name TEXT NOT NULL, category TEXT, subcategory TEXT,
    unit TEXT, price INTEGER NOT NULL CHECK(price>0), image_url TEXT, emoji TEXT, active INTEGER NOT NULL DEFAULT 1);`);
  const rows = db.prepare('SELECT * FROM products ORDER BY id').all();
  const ins = db.prepare('INSERT OR IGNORE INTO products_new(id,sku,name,category,subcategory,unit,price,image_url,emoji,active) VALUES(?,?,?,?,?,?,?,?,?,1)');
  const link = db.prepare('INSERT OR IGNORE INTO store_products(merchant_id,product_id,in_stock) VALUES(?,?,?)');
  const used = new Set();
  db.pragma('foreign_keys = OFF');
  db.transaction(() => {
    for (const r of rows) {
      let sku = r.sku || null; if (sku && used.has(sku)) sku = null; if (sku) used.add(sku);
      ins.run(r.id, sku, r.name, r.category, r.subcategory, r.unit, r.price, r.image_url, r.emoji);
      if (r.merchant_id) link.run(r.merchant_id, r.id, r.in_stock === 0 ? 0 : 1);
    }
    db.exec('DROP TABLE products'); db.exec('ALTER TABLE products_new RENAME TO products');
  })();
  db.pragma('foreign_keys = ON');
  return true;
}

// Arabic name first, Latin name and strength second. Kept in sync with the client helper.
const ARABIC = /[\u0600-\u06FF]/;
function splitName(n) {
  const s = String(n || '').trim();
  if (s.includes('|')) { const [a, ...b] = s.split('|'); return { ar: a.trim(), en: b.join('|').trim() }; }
  const m = s.match(/[A-Za-z]/);
  if (ARABIC.test(s) && m) { const i = s.indexOf(m[0]); return { ar: s.slice(0, i).trim().replace(/[\-–—,|]+$/, '').trim(), en: s.slice(i).trim() }; }
  return ARABIC.test(s) ? { ar: s, en: '' } : { ar: '', en: s };
}
// Fills name_ar / name_en for rows that only have the combined name.
function backfillNames(db) {
  const rows = db.prepare('SELECT id,name,name_ar,name_en FROM products WHERE name_ar IS NULL OR name_en IS NULL').all();
  if (!rows.length) return 0;
  const upd = db.prepare('UPDATE products SET name_ar=?, name_en=? WHERE id=?');
  db.transaction(() => { for (const r of rows) { const { ar, en } = splitName(r.name); upd.run(r.name_ar ?? (ar || null), r.name_en ?? (en || null), r.id); } })();
  return rows.length;
}

// Flags any controlled item already in the catalog and removes it from every storefront.
function markControlled(db) {
  const rows = db.prepare('SELECT id,name,category,controlled FROM products WHERE controlled=0').all().filter(isControlled);
  if (!rows.length) return 0;
  db.transaction(() => { for (const r of rows) { db.prepare('UPDATE products SET controlled=1, active=0 WHERE id=?').run(r.id); db.prepare('DELETE FROM store_products WHERE product_id=?').run(r.id); } })();
  return rows.length;
}

function open(file = ':memory:') {
  const db = new Database(file);
  db.pragma('journal_mode = WAL'); db.pragma('foreign_keys = ON');
  // 128 MB container: SQLite's default page cache and memory map are sized for a server, not for this
  // box, and they were the difference between staying under the limit and being killed. 4 MB of cache
  // and no mmap keeps the database's footprint small; the queries here are indexed and stay fast.
  db.pragma('cache_size = -4000'); db.pragma('mmap_size = 0'); db.pragma('temp_store = MEMORY');
  db.exec(SCHEMA);
  migrateCatalog(db);
  seedCategories(db);
  // columns added after the first release
  const has = (t, c) => db.prepare(`PRAGMA table_info(${t})`).all().some(x => x.name === c);
  if (!has('product_variants', 'price')) db.exec('ALTER TABLE product_variants ADD COLUMN price INTEGER');
  if (!has('products', 'ingredient_ar')) db.exec('ALTER TABLE products ADD COLUMN ingredient_ar TEXT');
  // The shelf's tiles read this column. It used to be added only by the importer and the classifier, so a
  // fresh database - a new host, a restore, a test - opened without it and the first shelf request failed.
  if (!has('products', 'category_grid')) db.exec('ALTER TABLE products ADD COLUMN category_grid TEXT');
  // What a price is for: the pack word (علبة / شريط / كيس / عبوة) and how much it holds. A strip price must
  // never be readable as a box price, so the label travels with the price. A medicine with two sellable units
  // carries them as variants instead (kind strip/box); these two columns are the single-pack fallback.
  if (!has('products', 'pack_unit')) db.exec('ALTER TABLE products ADD COLUMN pack_unit TEXT');
  if (!has('products', 'pack_size')) db.exec('ALTER TABLE products ADD COLUMN pack_size TEXT');
  // sellable units of a medicine (strip / box): a unit is a variant with a kind, a count per pack and its own price
  if (!has('product_variants', 'kind')) db.exec('ALTER TABLE product_variants ADD COLUMN kind TEXT');
  if (!has('product_variants', 'per_count')) db.exec('ALTER TABLE product_variants ADD COLUMN per_count INTEGER');
  if (!has('product_variants', 'unit_label')) db.exec('ALTER TABLE product_variants ADD COLUMN unit_label TEXT');
  if (!has('products', 'rx')) db.exec('ALTER TABLE products ADD COLUMN rx INTEGER NOT NULL DEFAULT 0');
  if (!has('store_products', 'rx')) db.exec('ALTER TABLE store_products ADD COLUMN rx INTEGER');
  if (!has('orders', 'rx_required')) db.exec('ALTER TABLE orders ADD COLUMN rx_required INTEGER NOT NULL DEFAULT 0');
  if (!has('orders', 'rx_confirmed_at')) db.exec('ALTER TABLE orders ADD COLUMN rx_confirmed_at TEXT');
  if (!has('orders', 'rx_confirmed_by')) db.exec('ALTER TABLE orders ADD COLUMN rx_confirmed_by TEXT');
  if (!has('products', 'controlled')) db.exec('ALTER TABLE products ADD COLUMN controlled INTEGER NOT NULL DEFAULT 0');
  if (!has('products', 'name_ar')) db.exec('ALTER TABLE products ADD COLUMN name_ar TEXT');
  if (!has('products', 'name_en')) db.exec('ALTER TABLE products ADD COLUMN name_en TEXT');
  if (!has('products', 'description')) db.exec('ALTER TABLE products ADD COLUMN description TEXT');
  if (!has('products', 'source_url')) db.exec('ALTER TABLE products ADD COLUMN source_url TEXT');
  if (!has('merchants', 'name_en')) db.exec('ALTER TABLE merchants ADD COLUMN name_en TEXT');
  if (!has('merchants', 'address')) db.exec('ALTER TABLE merchants ADD COLUMN address TEXT');
  if (!has('merchants', 'phone')) db.exec('ALTER TABLE merchants ADD COLUMN phone TEXT');
  if (!has('merchants', 'phone2')) db.exec('ALTER TABLE merchants ADD COLUMN phone2 TEXT');
  if (!has('merchants', 'note')) db.exec('ALTER TABLE merchants ADD COLUMN note TEXT');
  if (!has('merchants', 'open')) db.exec('ALTER TABLE merchants ADD COLUMN open INTEGER NOT NULL DEFAULT 1');
  if (db.prepare('PRAGMA table_info(returns)').all().length && !db.prepare('PRAGMA table_info(returns)').all().some(c => c.name === 'cleared_at')) db.exec('ALTER TABLE returns ADD COLUMN cleared_at TEXT');
  {
    const wt = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='wallet_transactions'").get();
    if (wt && !/REFUND/.test(wt.sql)) {
      db.pragma('foreign_keys = OFF');
      db.exec(`CREATE TABLE wallet_transactions_new(id INTEGER PRIMARY KEY, customer_id INTEGER NOT NULL REFERENCES customers(id), order_id INTEGER REFERENCES orders(id),
        type TEXT NOT NULL CHECK(type IN ('EARN','REDEEM','REFUND','CLAWBACK')), amount INTEGER NOT NULL CHECK(amount>0), ts TEXT NOT NULL, memo TEXT)`);
      db.exec('INSERT INTO wallet_transactions_new SELECT id,customer_id,order_id,type,amount,ts,memo FROM wallet_transactions');
      db.exec('DROP TABLE wallet_transactions'); db.exec('ALTER TABLE wallet_transactions_new RENAME TO wallet_transactions');
      db.pragma('foreign_keys = ON');
    }
  }
  if (!has('merchants', 'collection_mode')) db.exec("ALTER TABLE merchants ADD COLUMN collection_mode TEXT NOT NULL DEFAULT 'PLATFORM_COLLECTED'");
  // Shop kind and fulfilment live on the merchant row, so a shop is configured, never hardcoded.
  // kind: local (a physical shop) or online (products listed in the app, delivered by us).
  // fulfilment: DELIVERED, or COLLECTION_ONLY (the customer collects; no delivery line at all).
  if (!has('merchants', 'kind')) db.exec("ALTER TABLE merchants ADD COLUMN kind TEXT NOT NULL DEFAULT 'local'");
  if (!has('merchants', 'fulfilment')) db.exec("ALTER TABLE merchants ADD COLUMN fulfilment TEXT NOT NULL DEFAULT 'DELIVERED'");
  if (!has('merchants', 'archived_at')) db.exec('ALTER TABLE merchants ADD COLUMN archived_at TEXT');
  // is_demo marks the seed shops so they can be archived as a group. Every shop that exists when the column
  // is first created is a seed shop; a shop added afterwards is real (default 0).
  if (!has('merchants', 'is_demo')) { db.exec('ALTER TABLE merchants ADD COLUMN is_demo INTEGER NOT NULL DEFAULT 0'); db.exec('UPDATE merchants SET is_demo=1'); }
  if (!has('customers', 'assistant_name')) db.exec('ALTER TABLE customers ADD COLUMN assistant_name TEXT');
  if (!has('order_items', 'variant_id')) db.exec('ALTER TABLE order_items ADD COLUMN variant_id INTEGER');
  if (!has('order_items', 'variant_label')) db.exec('ALTER TABLE order_items ADD COLUMN variant_label TEXT');
  // Delivery is 20 EGP without a pass (it was 15). Move an existing database to the new figure once,
  // and keep it a setting the owner can tune from the dashboard.
  db.prepare("UPDATE settings SET value=2000 WHERE key='fallback_delivery_fee' AND value=1500").run();
  db.prepare("UPDATE settings SET value=2000 WHERE key='delivery_saving' AND value=1500").run();
  // Egyptian synonyms live in the database, seeded from data/synonyms.json, so a word we missed can be
  // added from the admin dashboard without a code change.
  db.exec(`CREATE TABLE IF NOT EXISTS synonyms(term TEXT PRIMARY KEY, canonical TEXT NOT NULL, created_at TEXT)`);
  try {
    const groups = require('../data/synonyms.json');
    const insSyn = db.prepare('INSERT OR IGNORE INTO synonyms(term,canonical,created_at) VALUES(?,?,?)');
    for (const g of groups) { if (!Array.isArray(g) || !g.length) continue; for (const t of g) insSyn.run(String(t).trim(), String(g[0]).trim(), now()); }
  } catch (e) { /* the seed file is optional */ }
  // One invoice across stores: the customer sees one order and one payment; each store gets its own
  // sub-order so commission, cashback and settlement stay per store.
  db.exec(`CREATE TABLE IF NOT EXISTS order_groups(id INTEGER PRIMARY KEY, customer_id INTEGER NOT NULL REFERENCES customers(id),
    gross INTEGER NOT NULL, wallet_used INTEGER NOT NULL DEFAULT 0, cash_due INTEGER NOT NULL, delivery_fee INTEGER NOT NULL DEFAULT 0,
    pass_used INTEGER NOT NULL DEFAULT 0, address TEXT, status TEXT NOT NULL DEFAULT 'placed', driver_id INTEGER, created_at TEXT NOT NULL)`);
  if (!has('orders', 'group_id')) db.exec('ALTER TABLE orders ADD COLUMN group_id INTEGER REFERENCES order_groups(id)');
  if (!has('orders', 'delivery_status')) db.exec('ALTER TABLE orders ADD COLUMN delivery_status TEXT');
  if (!has('orders', 'driver_id')) db.exec('ALTER TABLE orders ADD COLUMN driver_id INTEGER REFERENCES drivers(id)');
  if (!has('orders', 'driver_fee')) db.exec('ALTER TABLE orders ADD COLUMN driver_fee INTEGER NOT NULL DEFAULT 0');
  if (!has('merchants', 'show_cashback')) {
    db.exec('ALTER TABLE merchants ADD COLUMN show_cashback INTEGER NOT NULL DEFAULT 1');
    // Regulated stores: the customer still earns cashback, but it is never advertised on the
    // storefront, the cards or the cart - only as an invoice line after the order is confirmed.
    db.prepare("UPDATE merchants SET show_cashback=0 WHERE sector='pharmacy'").run();
  }
  // Paying from the app: InstaPay or Vodafone Cash. The transfer carries a reference, and until a human
  // confirms that the money arrived the order is not settled and no cashback is credited. Cash needs none
  // of this: it is counted at the counter.
  if (!has('orders', 'payment_method')) db.exec("ALTER TABLE orders ADD COLUMN payment_method TEXT NOT NULL DEFAULT 'cash'");
  if (!has('orders', 'payment_ref')) db.exec('ALTER TABLE orders ADD COLUMN payment_ref TEXT');
  // A cancellation names who did it and why, the same way a return records its reason: afterwards the first
  // question is always "who cancelled this, and on what grounds".
  for (const c of ['cancelled_by', 'cancel_reason', 'cancelled_at', 'confirmed_at', 'confirmed_by'])
    if (!has('orders', c)) db.exec(`ALTER TABLE orders ADD COLUMN ${c} TEXT`);
  // The reference band carries readings from several sources now, and each source moves at its own pace:
  // poultry and eggs twice a week, meat and fish weekly. The life belongs to the reading, not to the app.
  if (!has('reference_prices', 'max_age_days')) db.exec('ALTER TABLE reference_prices ADD COLUMN max_age_days INTEGER');
  if (!has('reference_prices', 'kind_ar')) db.exec('ALTER TABLE reference_prices ADD COLUMN kind_ar TEXT');
  if (!has('orders', 'payment_verified')) db.exec('ALTER TABLE orders ADD COLUMN payment_verified INTEGER NOT NULL DEFAULT 1');
  // A lab sells a visit, not a delivery: the day and window the customer is coming in.
  if (!has('orders', 'booking_at')) db.exec('ALTER TABLE orders ADD COLUMN booking_at TEXT');
  // A pickup order is handed over against a one-use code the cashier types in, like an offer code.
  if (!has('orders', 'pickup_code')) db.exec('ALTER TABLE orders ADD COLUMN pickup_code TEXT');
  if (!has('orders', 'pickup_code_used_at')) db.exec('ALTER TABLE orders ADD COLUMN pickup_code_used_at TEXT');
  // Labs arrived after the first stores, and the sector list lives in a CHECK, so the table is rebuilt once.
  const mSql = (db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='merchants'").get() || {}).sql || '';
  if (mSql && !mSql.includes("'lab'")) {
    const keepFK = db.pragma('foreign_keys', { simple: true });
    db.pragma('foreign_keys = OFF');
    db.transaction(() => {
      db.exec(`CREATE TABLE merchants_new(id INTEGER PRIMARY KEY, name TEXT NOT NULL, name_en TEXT, address TEXT, phone TEXT, phone2 TEXT, note TEXT,
        sector TEXT NOT NULL CHECK(sector IN ('hyper','pharmacy','clothes','restaurant','lab')),
        commission_bp INTEGER NOT NULL CHECK(commission_bp BETWEEN 0 AND 10000), cashback_bp INTEGER NOT NULL CHECK(cashback_bp>=0), emoji TEXT,
        active INTEGER NOT NULL DEFAULT 1, show_cashback INTEGER NOT NULL DEFAULT 1, CHECK(cashback_bp<=commission_bp))`);
      db.exec(`INSERT INTO merchants_new(id,name,name_en,address,phone,phone2,note,sector,commission_bp,cashback_bp,emoji,active,show_cashback)
        SELECT id,name,name_en,address,phone,phone2,note,sector,commission_bp,cashback_bp,emoji,active,show_cashback FROM merchants`);
      db.exec('DROP TABLE merchants');
      db.exec('ALTER TABLE merchants_new RENAME TO merchants');
    })();
    db.pragma(`foreign_keys = ${keepFK ? 'ON' : 'OFF'}`);
  }
  if (!has('orders', 'driver_id')) db.exec('ALTER TABLE orders ADD COLUMN driver_id INTEGER REFERENCES drivers(id)');
  if (!has('orders', 'driver_fee')) db.exec('ALTER TABLE orders ADD COLUMN driver_fee INTEGER NOT NULL DEFAULT 0');
  if (!has('orders', 'delivery_status')) db.exec('ALTER TABLE orders ADD COLUMN delivery_status TEXT');
  db.exec('CREATE INDEX IF NOT EXISTS orders_driver ON orders(driver_id)');
  // A pack that is bought is not a pack that is granted. granted_at marks the moment the deliveries landed;
  // used counts what was spent; both are what a cancellation reports and returns.
  if (!has('pack_purchases', 'granted_at')) {
    db.exec('ALTER TABLE pack_purchases ADD COLUMN granted_at TEXT');
    // packs bought before the matching rule were granted on the reference alone - they stay granted
    db.prepare("UPDATE pack_purchases SET granted_at=created_at WHERE status='active' AND verified=0").run();
  }
  if (!has('pack_purchases', 'used')) db.exec('ALTER TABLE pack_purchases ADD COLUMN used INTEGER NOT NULL DEFAULT 0');
  if (!has('pack_purchases', 'revoked_note')) db.exec('ALTER TABLE pack_purchases ADD COLUMN revoked_note TEXT');
  // A shop applies from a public form; nothing is live and no login exists until the owner approves it.
  db.exec(`CREATE TABLE IF NOT EXISTS merchant_applications(id INTEGER PRIMARY KEY, name TEXT NOT NULL, sector TEXT NOT NULL,
    kind TEXT NOT NULL DEFAULT 'local', fulfilment TEXT NOT NULL DEFAULT 'DELIVERED', collection_mode TEXT NOT NULL DEFAULT 'PLATFORM_COLLECTED',
    phone TEXT NOT NULL, address TEXT, note TEXT, status TEXT NOT NULL DEFAULT 'pending', created_at TEXT NOT NULL, decided_at TEXT, merchant_id INTEGER)`);
  db.exec('CREATE INDEX IF NOT EXISTS applications_status ON merchant_applications(status, created_at)');
  // A product whose price the shop cannot state: the pharmacy's stale-price items. Visible, sellable
  // only after the pharmacist confirms the price, never counted as zero.
  if (!db.prepare('PRAGMA table_info(products)').all().some(c => c.name === 'price_on_request'))
    db.exec('ALTER TABLE products ADD COLUMN price_on_request INTEGER NOT NULL DEFAULT 0');
  // Whether a product's name is junk is a JavaScript rule (letter counts, a character repeated five times,
  // a barcode used as a name). The shelf has to page in SQL, so the answer is computed once and stored:
  // a predicate that lives only in JS cannot be part of a LIMIT/OFFSET, and filtering after the page is
  // how a shelf shows rows the customer never sees while the count says otherwise.
  if (!db.prepare('PRAGMA table_info(products)').all().some(c => c.name === 'junk'))
    db.exec('ALTER TABLE products ADD COLUMN junk INTEGER NOT NULL DEFAULT 0');
  // Specialist consultations: a customer sends his case, pays from the wallet or cash, a doctor answers in
  // a thread and closes it. Money never passes through a store: it is consultation revenue, its own account.
  db.exec(`CREATE TABLE IF NOT EXISTS consult_specialties(id INTEGER PRIMARY KEY, name_ar TEXT NOT NULL, name_en TEXT,
    fee INTEGER NOT NULL DEFAULT 0, active INTEGER NOT NULL DEFAULT 1, sort INTEGER NOT NULL DEFAULT 0)`);
  db.exec(`CREATE TABLE IF NOT EXISTS consultations(id INTEGER PRIMARY KEY, customer_id INTEGER NOT NULL REFERENCES customers(id),
    specialty_id INTEGER REFERENCES consult_specialties(id), specialty TEXT NOT NULL, complaint TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'requested', fee INTEGER NOT NULL, method TEXT NOT NULL, wallet_used INTEGER NOT NULL DEFAULT 0,
    cash_due INTEGER NOT NULL DEFAULT 0, cash_collected INTEGER NOT NULL DEFAULT 0, doctor TEXT,
    doctor_due INTEGER NOT NULL DEFAULT 0, doctor_paid INTEGER NOT NULL DEFAULT 0, doctor_id INTEGER,
    created_at TEXT NOT NULL, accepted_at TEXT, closed_at TEXT)`);
  db.exec(`CREATE TABLE IF NOT EXISTS consult_messages(id INTEGER PRIMARY KEY, consultation_id INTEGER NOT NULL REFERENCES consultations(id),
    role TEXT NOT NULL, text TEXT NOT NULL, ts TEXT NOT NULL)`);
  // A voice confirmation spends money, so the words that triggered it are kept: a wrong order can be traced
  // back to the transcript instead of being an unexplained row.
  db.exec(`CREATE TABLE IF NOT EXISTS voice_confirmations(id INTEGER PRIMARY KEY, customer_id INTEGER NOT NULL REFERENCES customers(id),
    order_id INTEGER, transcript TEXT NOT NULL, phrase TEXT NOT NULL, total INTEGER, created_at TEXT NOT NULL)`);
  // Doctors: their own table, their own login, and a settlement of their own. The consultation points at one.
  db.exec(`CREATE TABLE IF NOT EXISTS doctors(id INTEGER PRIMARY KEY, name TEXT NOT NULL, specialty TEXT, phone TEXT,
    fee_bp INTEGER NOT NULL DEFAULT 0, active INTEGER NOT NULL DEFAULT 1, created_at TEXT)`);
  db.exec(`CREATE TABLE IF NOT EXISTS doctor_settlements(id INTEGER PRIMARY KEY, doctor_id INTEGER NOT NULL REFERENCES doctors(id),
    amount INTEGER NOT NULL, consultations INTEGER NOT NULL, created_at TEXT, note TEXT)`);
  // How the money reached the shop, and what came back afterwards.
  // PLATFORM_COLLECTED: we take the cash and we owe the shop its net.
  // MERCHANT_COLLECTED: the customer pays the shop at the counter, so the shop already holds the cash and
  // the weekly settlement is the difference between their net and what they took (wallet_used - commission).
  // A return credits the cashback wallet only, never cash out, and the cashback already earned on the
  // returned part is clawed back first.
  {
    const cols = db.prepare('PRAGMA table_info(orders)').all().map(c => c.name);
    const def = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='orders'").get();
    if (!cols.includes('collection_mode') || !/returned/.test((def && def.sql) || '')) {
      db.exec('DROP TABLE IF EXISTS orders_new');
      db.pragma('foreign_keys = OFF');
      db.exec(`CREATE TABLE orders_new(id INTEGER PRIMARY KEY, customer_id INTEGER NOT NULL REFERENCES customers(id), merchant_id INTEGER NOT NULL REFERENCES merchants(id),
        status TEXT NOT NULL CHECK(status IN ('placed','confirmed','preparing','ready','claimed','picked_up','on_way','delivered','cancelled','returned')),
        gross INTEGER NOT NULL CHECK(gross>0), wallet_used INTEGER NOT NULL CHECK(wallet_used>=0 AND wallet_used<=gross), cash_due INTEGER NOT NULL CHECK(cash_due>=0),
        commission INTEGER NOT NULL, cashback INTEGER NOT NULL CHECK(cashback>=0), merchant_due INTEGER NOT NULL, commission_bp INTEGER NOT NULL, cashback_bp INTEGER NOT NULL,
        delivery_fee INTEGER NOT NULL DEFAULT 0 CHECK(delivery_fee>=0), pass_used INTEGER NOT NULL DEFAULT 0,
        address TEXT, settlement_id INTEGER, created_at TEXT NOT NULL, delivered_at TEXT, rx_required INTEGER NOT NULL DEFAULT 0, rx_confirmed_at TEXT, rx_confirmed_by TEXT, driver_id INTEGER REFERENCES drivers(id), driver_fee INTEGER NOT NULL DEFAULT 0, delivery_status TEXT, group_id INTEGER REFERENCES order_groups(id), payment_method TEXT NOT NULL DEFAULT 'cash', payment_ref TEXT, payment_verified INTEGER NOT NULL DEFAULT 1, booking_at TEXT, pickup_code TEXT, pickup_code_used_at TEXT, cancelled_by TEXT, cancel_reason TEXT, cancelled_at TEXT, confirmed_at TEXT, confirmed_by TEXT, cashback_offset INTEGER NOT NULL DEFAULT 0,
        collection_mode TEXT NOT NULL DEFAULT 'PLATFORM_COLLECTED' CHECK(collection_mode IN ('PLATFORM_COLLECTED','MERCHANT_COLLECTED')),
        returned_amount INTEGER NOT NULL DEFAULT 0, CHECK(cash_due=gross-wallet_used))`);
      const keep = ['id','customer_id','merchant_id','status','gross','wallet_used','cash_due','commission','cashback','merchant_due','commission_bp','cashback_bp','delivery_fee','pass_used','address','settlement_id','created_at','delivered_at','rx_required','rx_confirmed_at','rx_confirmed_by','driver_id','driver_fee','delivery_status','group_id','payment_method','payment_ref','payment_verified','booking_at','pickup_code','pickup_code_used_at','cancelled_by','cancel_reason','cancelled_at','confirmed_at','confirmed_by','cashback_offset','collection_mode','returned_amount'];
      const have = keep.filter(k => cols.includes(k));
      db.exec(`INSERT INTO orders_new(${have.join(',')}) SELECT ${have.join(',')} FROM orders`);
      db.exec('DROP TABLE orders'); db.exec('ALTER TABLE orders_new RENAME TO orders');
      db.exec('CREATE INDEX IF NOT EXISTS ix_orders_m ON orders(merchant_id,status,delivered_at)');
      db.exec('CREATE INDEX IF NOT EXISTS orders_driver ON orders(driver_id)');
      db.pragma('foreign_keys = ON');
    }
  }
  // The driver's stages are steps on the order's own ladder now, not a second column, so the status CHECK has to
  // admit them. SQLite cannot alter a CHECK, so the table is rebuilt from its own definition - every column, index
  // and constraint comes along, instead of a hand-kept list that silently drops the ones added since.
  {
    const def = (db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='orders'").get() || {}).sql || '';
    const want = "CHECK(status IN ('placed','confirmed','preparing','ready','claimed','picked_up','on_way','delivered','cancelled','returned'))";
    // The word "confirmed" also lives in the confirmed_at and confirmed_by columns, so testing the whole
    // definition skipped the rebuild on every database that already had those columns, and the ladder then
    // wrote statuses the old CHECK refused. Only the status list itself decides.
    const statusList = (def.match(/CHECK\(status IN \(([^)]*)\)\)/) || [])[1] || '';
    if (def && statusList && !/'confirmed'/.test(statusList)) {
      const next = def.replace(/CHECK\(status IN \([^)]*\)\)/, want);
      if (next !== def) {
        const fk = db.pragma('foreign_keys', { simple: true });
        db.pragma('foreign_keys = OFF');
        db.exec('DROP TABLE IF EXISTS orders_new');
        db.transaction(() => {
          db.exec(next.replace(/^CREATE TABLE\s+(IF NOT EXISTS\s+)?["'`]?orders["'`]?/i, 'CREATE TABLE orders_new'));
          db.exec('INSERT INTO orders_new SELECT * FROM orders');
          db.exec('DROP TABLE orders');
          db.exec('ALTER TABLE orders_new RENAME TO orders');
          db.exec('CREATE INDEX IF NOT EXISTS ix_orders_m ON orders(merchant_id,status,delivered_at)');
          db.exec('CREATE INDEX IF NOT EXISTS orders_driver ON orders(driver_id)');
        })();
        db.pragma(`foreign_keys = ${fk ? 'ON' : 'OFF'}`);
      }
    }
  }
  for (const [col, ddl] of [['cashback_offset', 'INTEGER NOT NULL DEFAULT 0'], ['returned_amount', 'INTEGER NOT NULL DEFAULT 0'],
    ['collection_mode', "TEXT NOT NULL DEFAULT 'PLATFORM_COLLECTED'"]]) {
    if (!db.prepare('PRAGMA table_info(orders)').all().some(c => c.name === col)) db.exec(`ALTER TABLE orders ADD COLUMN ${col} ${ddl}`);
  }
  {
    const cols = db.prepare('PRAGMA table_info(customers)').all().map(c => c.name);
    if (!cols.includes('pending_clawback_due')) db.exec('ALTER TABLE customers ADD COLUMN pending_clawback_due INTEGER NOT NULL DEFAULT 0');
  }
  const rcols = db.prepare('PRAGMA table_info(returns)').all().map(c => c.name);
  if (rcols.length && !rcols.includes('merchant_cash_refund_due')) db.exec('DROP TABLE returns');   // created empty by an earlier build
  // What the customer has saved, ever. Written once when an order is delivered and never reversed:
  // a return claws the wallet back, but the record of what was saved stays, so the counter only goes up.
  db.exec(`CREATE TABLE IF NOT EXISTS savings_ledger(id INTEGER PRIMARY KEY, customer_id INTEGER NOT NULL REFERENCES customers(id),
    order_id INTEGER, kind TEXT NOT NULL CHECK(kind IN ('CASHBACK','DELIVERY')), amount INTEGER NOT NULL CHECK(amount>0), ts TEXT NOT NULL)`);
  db.exec('CREATE INDEX IF NOT EXISTS ix_savings_c ON savings_ledger(customer_id, ts)');
  if (!db.prepare('SELECT 1 FROM savings_ledger LIMIT 1').get() && db.prepare("SELECT 1 FROM orders WHERE status IN ('delivered','returned') LIMIT 1").get()) {
    // customers who ordered before the counter existed start from what they already saved
    const fee = (db.prepare("SELECT value FROM settings WHERE key='fallback_delivery_fee'").get() || { value: 0 }).value;
    db.exec(`INSERT INTO savings_ledger(customer_id,order_id,kind,amount,ts) SELECT customer_id,id,'CASHBACK',cashback-cashback_offset,delivered_at FROM orders WHERE status IN ('delivered','returned') AND cashback-cashback_offset>0`);
    if (fee) db.prepare(`INSERT INTO savings_ledger(customer_id,order_id,kind,amount,ts) SELECT customer_id,id,'DELIVERY',?,delivered_at FROM orders WHERE status IN ('delivered','returned') AND pass_used=1`).run(fee);
  }
  db.exec(`CREATE TABLE IF NOT EXISTS returns(id INTEGER PRIMARY KEY, order_id INTEGER NOT NULL REFERENCES orders(id),
    customer_id INTEGER NOT NULL, merchant_id INTEGER NOT NULL, amount INTEGER NOT NULL, commission INTEGER NOT NULL,
    merchant_share INTEGER NOT NULL, wallet_share INTEGER NOT NULL, merchant_cash_refund_due INTEGER NOT NULL,
    clawback INTEGER NOT NULL, wallet_credit INTEGER NOT NULL, clawback_taken INTEGER NOT NULL DEFAULT 0, clawback_pending INTEGER NOT NULL DEFAULT 0,
    collection_mode TEXT NOT NULL, items TEXT, reason TEXT, returned_by TEXT, status TEXT NOT NULL DEFAULT 'returned', cleared_at TEXT, created_at TEXT NOT NULL)`);
  // Who took the return back, the way a cancel names who cancelled. Added here, after the table exists.
  if (!db.prepare('PRAGMA table_info(returns)').all().some(c => c.name === 'returned_by'))
    db.exec('ALTER TABLE returns ADD COLUMN returned_by TEXT');
  // Offers: a shop publishes its own discount, the customer gets a single-use code and pays at the counter.
  // No money passes through Cashloop, so the only thing we are owed is the commission on the full price
  // before the discount: it is recorded as a receivable the moment the code is redeemed, and cleared when
  // the shop settles, in the app or in cash at the shop recorded by an admin.
  db.exec(`CREATE TABLE IF NOT EXISTS offers(id INTEGER PRIMARY KEY, merchant_id INTEGER NOT NULL REFERENCES merchants(id),
    title TEXT NOT NULL, description TEXT, discount_kind TEXT NOT NULL CHECK(discount_kind IN ('percent','fixed')),
    discount_value INTEGER NOT NULL CHECK(discount_value>0), terms TEXT, branch TEXT, category TEXT,
    starts_at TEXT NOT NULL, ends_at TEXT NOT NULL, cap INTEGER NOT NULL DEFAULT 0, used INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','live','paused','ended')),
    commission_bp INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, published_at TEXT)`);
  db.exec(`CREATE TABLE IF NOT EXISTS offer_codes(id INTEGER PRIMARY KEY, offer_id INTEGER NOT NULL REFERENCES offers(id),
    customer_id INTEGER NOT NULL REFERENCES customers(id), code TEXT NOT NULL UNIQUE,
    status TEXT NOT NULL DEFAULT 'issued' CHECK(status IN ('issued','redeemed','expired','cancelled')),
    issued_at TEXT NOT NULL, redeemed_at TEXT, bill_full INTEGER, discount INTEGER, bill_paid INTEGER, commission INTEGER,
    redeemed_by INTEGER, settled INTEGER NOT NULL DEFAULT 0, settlement_id INTEGER)`);
  db.exec(`CREATE TABLE IF NOT EXISTS offer_settlements(id INTEGER PRIMARY KEY, merchant_id INTEGER NOT NULL REFERENCES merchants(id),
    amount INTEGER NOT NULL, redemptions INTEGER NOT NULL, method TEXT NOT NULL, reference TEXT, created_at TEXT NOT NULL, note TEXT)`);
  // users only allowed customer/merchant/driver/admin. A doctor needs a login, so the table is rebuilt once
  // with the wider list and a doctor_id beside merchant_id and driver_id. Nothing else about it changes.
  {
    const def = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='users'").get();
    const needsRole = def && !/doctor/.test(def.sql);
    const cols = db.prepare('PRAGMA table_info(users)').all().map(c => c.name);
    if (needsRole || !cols.includes('doctor_id')) {
      const keepFK = db.pragma('foreign_keys', { simple: true });
      db.pragma('foreign_keys = OFF');
      db.transaction(() => {
        db.exec(`CREATE TABLE users_new(id INTEGER PRIMARY KEY, role TEXT NOT NULL CHECK(role IN ('customer','merchant','driver','doctor','admin')),
          name TEXT, phone TEXT, username TEXT, pass_hash TEXT, token TEXT UNIQUE,
          customer_id INTEGER REFERENCES customers(id), merchant_id INTEGER REFERENCES merchants(id), driver_id INTEGER REFERENCES drivers(id),
          doctor_id INTEGER REFERENCES doctors(id), active INTEGER NOT NULL DEFAULT 1, created_at TEXT)`);
        db.exec(`INSERT INTO users_new(id,role,name,phone,username,pass_hash,token,customer_id,merchant_id,driver_id,doctor_id,active,created_at)
          SELECT id,role,name,phone,username,pass_hash,token,customer_id,merchant_id,driver_id,
            ${cols.includes('doctor_id') ? 'doctor_id' : 'NULL'},active,created_at FROM users`);
        db.exec('DROP TABLE users');
        db.exec('ALTER TABLE users_new RENAME TO users');
      })();
      db.pragma(`foreign_keys = ${keepFK ? 'ON' : 'OFF'}`);
    }
  }
  // the doctor's share arrived after the first consultations existed: add it to an older database
  const ccols = db.prepare('PRAGMA table_info(consultations)').all().map(c => c.name);
  if (!ccols.includes('doctor_due')) db.exec('ALTER TABLE consultations ADD COLUMN doctor_due INTEGER NOT NULL DEFAULT 0');
  if (!ccols.includes('doctor_paid')) db.exec('ALTER TABLE consultations ADD COLUMN doctor_paid INTEGER NOT NULL DEFAULT 0');
  if (!ccols.includes('doctor_id')) db.exec('ALTER TABLE consultations ADD COLUMN doctor_id INTEGER');
  // A customer is greeted by name once, on the very first thing they say, and never again after that -
  // not on a new device, not on a new session. The flag lives on the customer record for that reason.
  if (!db.prepare('PRAGMA table_info(customers)').all().some(c => c.name === 'intro_done'))
    db.exec('ALTER TABLE customers ADD COLUMN intro_done INTEGER NOT NULL DEFAULT 0');
  // A customer account is approved by the owner before it can order. Existing customers are already approved,
  // so the migration cannot lock anybody out.
  if (!db.prepare('PRAGMA table_info(customers)').all().some(c => c.name === 'status'))
    db.exec("ALTER TABLE customers ADD COLUMN status TEXT NOT NULL DEFAULT 'approved' CHECK(status IN ('pending','approved','refused'))");
  const insSpec = db.prepare('INSERT OR IGNORE INTO consult_specialties(id,name_ar,name_en,fee,sort) VALUES(?,?,?,?,?)');
  [['أطفال','Pediatrics'],['باطنة','Internal medicine'],['جلدية','Dermatology'],
   ['تغذية','Nutrition'],['نساء وتوليد','Obstetrics']].forEach(([ar,en],i) => insSpec.run(i+1, ar, en, 0, i));
  db.prepare('UPDATE consult_specialties SET fee=0 WHERE fee IN (10000,7500,12000)').run();
  // One pending question per customer: the answer to "عايز كام كيلو؟" has to survive until the next message, and
  // has to be per customer, never shared between sessions or conversations.
  db.exec('CREATE TABLE IF NOT EXISTS pending_questions(customer_id INTEGER PRIMARY KEY, kind TEXT NOT NULL, query TEXT, options TEXT, created_at TEXT NOT NULL)');
  // the address a customer gave by voice, kept on the account so it survives the phone
  if (!db.prepare('PRAGMA table_info(customers)').all().some(c => c.name === 'address'))
    db.exec('ALTER TABLE customers ADD COLUMN address TEXT');
  migrateUsers(db);
  backfillNames(db);
  markControlled(db);
  const ins = db.prepare('INSERT OR IGNORE INTO settings(key,value) VALUES(?,?)');
  for (const [k, v] of Object.entries(DEFAULT_SETTINGS)) ins.run(k, v);
  const insT = db.prepare('INSERT OR IGNORE INTO text_settings(key,value) VALUES(?,?)');
  // The owner's transfer destination: one number for both InstaPay and Vodafone Cash. Filled once, and only
  // where it is still empty, so a database that already carries it - or a number he changes later - is left
  // alone. A marker row keeps a deliberate clear from being re-filled on the next boot.
  if (!db.prepare("SELECT 1 FROM text_settings WHERE key='transfer_dest_seeded'").get()) {
    for (const k of ['instapay_handle', 'vodafone_cash_number'])
      db.prepare("UPDATE text_settings SET value=? WHERE key=? AND (value IS NULL OR value='')").run('01272788080', k);
    db.prepare("INSERT OR REPLACE INTO text_settings(key,value) VALUES('transfer_dest_seeded','1')").run();
  }
  for (const [k, v] of Object.entries(DEFAULT_TEXT_SETTINGS)) insT.run(k, v);
  // The constraints the database itself enforces: unique codes, one cashback per order, whole piastres,
  // a wallet that cannot be written negative. Idempotent, so every open applies them and changes nothing twice.
  require('./schema-audit').enforce(db);
  return db;
}
const setting = (db, k) => db.prepare('SELECT value FROM settings WHERE key=?').get(k).value;
const setSetting = (db, k, v) => { if (!(k in DEFAULT_SETTINGS) || !Number.isInteger(v) || v < 0) throw new Error('إعداد غير صالح'); db.prepare('UPDATE settings SET value=? WHERE key=?').run(v, k); };
const tsetting = (db, k) => { const r = db.prepare('SELECT value FROM text_settings WHERE key=?').get(k); return r ? r.value : ''; };
const setTsetting = (db, k, v) => { if (!(k in DEFAULT_TEXT_SETTINGS)) throw new Error('إعداد غير صالح');
  const val = String(v ?? '').trim(); if (val.length > 60) throw new Error('القيمة طويلة أوي');
  db.prepare('INSERT INTO text_settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(k, val); };
const now = () => new Date().toISOString();

function post(db, kind, orderId, memo, entries) {
  const d = entries.reduce((s, e) => s + (e.debit || 0), 0), c = entries.reduce((s, e) => s + (e.credit || 0), 0);
  if (d !== c) throw new Error(`unbalanced journal ${kind}: ${d} != ${c}`);
  const j = db.prepare('INSERT INTO journal(ts,kind,order_id,memo) VALUES(?,?,?,?)').run(now(), kind, orderId, memo).lastInsertRowid;
  const ins = db.prepare('INSERT INTO lines(journal_id,account,customer_id,merchant_id,debit,credit) VALUES(?,?,?,?,?,?)');
  for (const e of entries) if (e.debit || e.credit) ins.run(j, e.account, e.customer_id || null, e.merchant_id || null, e.debit || 0, e.credit || 0);
  return j;
}
function balance(db, account, { customer_id, merchant_id } = {}) {
  let q = 'SELECT COALESCE(SUM(debit),0) d, COALESCE(SUM(credit),0) c FROM lines WHERE account=?'; const a = [account];
  if (customer_id) { q += ' AND customer_id=?'; a.push(customer_id); }
  if (merchant_id) { q += ' AND merchant_id=?'; a.push(merchant_id); }
  const r = db.prepare(q).get(...a);
  return DEBIT_NORMAL.has(account) ? r.d - r.c : r.c - r.d;
}
const walletBalance = (db, customer_id) => balance(db, 'WALLET_LIAB', { customer_id });

// Synonyms: read them all, add one, remove one. The search layer takes the list as data.
const listSynonyms = db => db.prepare('SELECT term,canonical FROM synonyms ORDER BY canonical,term').all();
const loadSynonymMap = db => listSynonyms(db).map(r => [r.term, r.canonical]);
function addSynonym(db, term, canonical) {
  const t = String(term || '').trim(), c = String(canonical || '').trim();
  if (!t || !c) throw new Error('اكتب الكلمة والمرادف');
  db.prepare('INSERT INTO synonyms(term,canonical,created_at) VALUES(?,?,?) ON CONFLICT(term) DO UPDATE SET canonical=excluded.canonical').run(t, c, now());
  return { term: t, canonical: c };
}
const removeSynonym = db => term => db.prepare('DELETE FROM synonyms WHERE term=?').run(String(term || '').trim()).changes;

function addCustomer(db, phone, name) {
  const ex = db.prepare('SELECT * FROM customers WHERE phone=?').get(phone);
  if (ex) return ex;
  const id = db.prepare('INSERT INTO customers(phone,name,token,created_at) VALUES(?,?,?,?)').run(phone, name, crypto.randomBytes(16).toString('hex'), now()).lastInsertRowid;
  return db.prepare('SELECT * FROM customers WHERE id=?').get(id);
}
// A real customer account: a phone, a name and a password, waiting for the owner to approve it. No SMS and no
// code - the owner looks at the phone and the name and approves. A code comes at launch.
const PHONE_RE = /^01\d{9}$/;
function registerCustomer(db, { phone, name, password }) {
  const ph = String(phone || '').replace(/\D/g, ''), nm = String(name || '').trim(), pw = String(password || '');
  if (!PHONE_RE.test(ph)) throw new Error('رقم الموبايل لازم يكون ١١ رقم ويبدأ بـ 01');
  if (nm.length < 2) throw new Error('اكتب اسمك');
  if (pw.length < 6) throw new Error('الباسورد ٦ حروف أو أرقام على الأقل');
  return db.transaction(() => {
    // He decided a customer signs up and orders straight away: no owner approval on the customer path.
    // The status column stays so the owner can still see and stop an account, but nothing waits on it.
    const ex = db.prepare('SELECT * FROM customers WHERE phone=?').get(ph);
    if (ex && ex.status === 'approved') throw new Error('الرقم ده متسجل بالفعل، سجّل دخول');
    const cid = ex ? ex.id : db.prepare('INSERT INTO customers(phone,name,status,created_at) VALUES(?,?,?,?)').run(ph, nm, 'approved', now()).lastInsertRowid;
    if (ex) db.prepare("UPDATE customers SET name=?, status='approved' WHERE id=?").run(nm, cid);
    const u = db.prepare("SELECT * FROM users WHERE role='customer' AND customer_id=?").get(cid);
    if (u) db.prepare('UPDATE users SET name=?, phone=?, pass_hash=?, active=1, token=NULL WHERE id=?').run(nm, ph, hashPw(pw), u.id);
    else addUser(db, { role: 'customer', name: nm, phone: ph, password: pw, customer_id: cid });
    return { customer_id: cid, status: 'approved' };
  })();
}
// The owner approves or refuses. Approval is what makes the login work.
// Deleting a customer is the owner's last resort for an account that never ordered: the money trail stays,
// so an account with orders, wallet movements or prescriptions is refused and told to be closed instead.
function deleteCustomer(db, customer_id) {
  return db.transaction(() => {
    const c = db.prepare('SELECT * FROM customers WHERE id=?').get(customer_id);
    if (!c) throw new Error('العميل مش موجود');
    const held = t => { try { return db.prepare(`SELECT count(*) n FROM ${t} WHERE customer_id=?`).get(customer_id).n; } catch (e) { return 0; } };
    if (held('orders') + held('wallet_transactions') + held('prescriptions')) {
      throw new Error('العميل ده عليه طلبات أو فلوس، مش ينفع يتمسح. اقفله بدل ما تمسحه.');
    }
    for (const t of ['pack_purchases', 'savings_ledger', 'voice_confirmations', 'consultations', 'order_groups', 'addresses', 'lines']) {
      try { db.prepare(`DELETE FROM ${t} WHERE customer_id=?`).run(customer_id); } catch (e) {}
    }
    db.prepare("DELETE FROM users WHERE role='customer' AND customer_id=?").run(customer_id);
    db.prepare('DELETE FROM customers WHERE id=?').run(customer_id);
    return { deleted: customer_id, phone: c.phone, name: c.name };
  })();
}
function setCustomerStatus(db, customer_id, status) {
  if (!['approved', 'refused', 'pending'].includes(status)) throw new Error('حالة غير معروفة');
  return db.transaction(() => {
    const c = db.prepare('SELECT * FROM customers WHERE id=?').get(customer_id);
    if (!c) throw new Error('العميل مش موجود');
    db.prepare('UPDATE customers SET status=? WHERE id=?').run(status, customer_id);
    db.prepare("UPDATE users SET active=?, token=CASE WHEN ? THEN token ELSE NULL END WHERE role='customer' AND customer_id=?")
      .run(status === 'approved' ? 1 : 0, status === 'approved' ? 1 : 0, customer_id);
    return { id: customer_id, status };
  })();
}
// The owner sets a customer's password and hands it over once, exactly like a shop login. No password, no entry.
function setCustomerPassword(db, customer_id, password = null) {
  const pw = password ? String(password) : genPassword(12);
  if (pw.length < 6) throw new Error('الباسورد ٦ حروف أو أرقام على الأقل');
  const u = db.prepare("SELECT id FROM users WHERE role='customer' AND customer_id=?").get(customer_id);
  if (!u) throw new Error('مفيش حساب للعميل ده');
  db.prepare('UPDATE users SET pass_hash=?, token=NULL, active=1 WHERE id=?').run(hashPw(pw), u.id);
  const c = db.prepare('SELECT phone, name FROM customers WHERE id=?').get(customer_id);
  return { customer_id, phone: c && c.phone, name: c && c.name, password: pw };
}
const pendingCustomers = db => db.prepare("SELECT c.id, c.phone, c.name, c.status, c.created_at, (SELECT COUNT(*) FROM orders o WHERE o.customer_id=c.id) orders FROM customers c WHERE c.status='pending' ORDER BY c.id").all();
const hashPw = (pw, salt = crypto.randomBytes(8).toString('hex')) => salt + ':' + crypto.scryptSync(pw, salt, 32).toString('hex');
const checkPw = (pw, h) => { const [salt] = h.split(':'); return crypto.timingSafeEqual(Buffer.from(hashPw(pw, salt)), Buffer.from(h)); };
function addStaff(db, { role, username, password, merchant_id = null }) {
  return db.prepare('INSERT INTO staff(role,username,pass_hash,merchant_id) VALUES(?,?,?,?)').run(role, username, hashPw(password), merchant_id).lastInsertRowid;
}
function staffLogin(db, username, password) {
  const s = db.prepare('SELECT * FROM staff WHERE username=?').get(username);
  if (!s || !checkPw(password, s.pass_hash)) throw new Error('بيانات الدخول غير صحيحة');
  const token = crypto.randomBytes(16).toString('hex');
  db.prepare('UPDATE staff SET token=? WHERE id=?').run(token, s.id);
  return { token, role: s.role, merchant_id: s.merchant_id, username: s.username };
}
const KINDS = ['local', 'online'], FULFILMENTS = ['DELIVERED', 'COLLECTION_ONLY'];
// One rule for "this shop's customers are not delivered to": a lab visit, or a shop set to collection-only.
const noDelivery = m => !!m && (m.sector === 'lab' || m.fulfilment === 'COLLECTION_ONLY');

// Delivery and the wallet, decided once. A basket is delivered when at least one shop in it delivers: then the
// pass pays for it while it lasts, otherwise the fallback fee does. A basket that is not delivered (a lab visit,
// or a shop that collects the cash itself) has no fee, never spends the pass, and takes no wallet money: the
// customer pays that shop in cash, so we must not hold their balance against goods the shop collected for itself.
function deliveryFor(db, { delivers, pass_remaining }) {
  if (!delivers) return { fee: 0, pass_used: 0, pass_active: false, saving: 0 };
  // He set the shown saving to 20: it is the fee the pass actually saves, not a marketing figure.
  if (pass_remaining > 0) return { fee: 0, pass_used: 1, pass_active: true, saving: setting(db, 'fallback_delivery_fee') };
  // No pass left: the customer pays the fee, so nothing was saved on this order and the cart must not claim
  // otherwise. The saving line only exists when the pass actually covered the delivery.
  return { fee: setting(db, 'fallback_delivery_fee'), pass_used: 0, pass_active: false, saving: 0 };
}
// He decided the wallet pays at every partner: a shop that collects the cash itself, a lab, anyone. What the
// customer pays from the balance is our money, so it comes out in the settlement like any other order.
const shopCollects = m => !!m && m.fulfilment === 'COLLECTION_ONLY';
const walletCap = stores => stores.reduce((a, st) => a + (st.gross || 0), 0);
function checkShopRules({ kind, fulfilment, commission_bp, cashback_bp }) {
  if (!KINDS.includes(kind)) throw new Error('نوع المتجر لازم يكون محلي أو أونلاين');
  if (!FULFILMENTS.includes(fulfilment)) throw new Error('طريقة الاستلام غير معروفة');
  if (kind === 'online' && fulfilment === 'COLLECTION_ONLY') throw new Error('المتجر الأونلاين بنوصله إحنا، مفيش استلام من محل');
  for (const [k, v] of [['العمولة', commission_bp], ['الكاش باك', cashback_bp]])
    if (!Number.isInteger(v) || v < 0 || v > 10000) throw new Error(k + ' لازم تبقى بين 0 و100%');
  if (cashback_bp > commission_bp) throw new Error('الكاش باك لا يزيد عن العمولة');
}
function addMerchant(db, { show_cashback, name, sector, emoji = '🏪', commission_bp, cashback_bp, name_en = null, address = null, phone = null, phone2 = null, note = null, collection_mode = null, kind = 'local', fulfilment = 'DELIVERED', is_demo = 0 }) {
  const s = SECTORS[sector]; if (!s) throw new Error('قطاع غير معروف');
  if (!String(name || '').trim()) throw new Error('اسم المتجر مطلوب');
  commission_bp = commission_bp ?? s.commission_bp; cashback_bp = cashback_bp ?? s.cashback_bp;
  checkShopRules({ kind, fulfilment, commission_bp, cashback_bp });
  // Regulated sectors start with cashback unadvertised; an admin can turn it on per store.
  const show = show_cashback ?? (sector === 'pharmacy' ? 0 : 1);
  return db.prepare('INSERT INTO merchants(name,name_en,address,phone,phone2,note,sector,commission_bp,cashback_bp,emoji,show_cashback,collection_mode,kind,fulfilment,is_demo) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
    .run(String(name).trim(), name_en, address, phone, phone2, note, sector, commission_bp, cashback_bp, emoji, show,
      collection_mode ? orderMode(collection_mode) : 'PLATFORM_COLLECTED', kind, fulfilment, is_demo ? 1 : 0).lastInsertRowid;
}
function updateMerchant(db, id, { commission_bp, cashback_bp, show_cashback, active, name, name_en, address, phone, phone2, note, collection_mode, kind, fulfilment }) {
  const m = db.prepare('SELECT * FROM merchants WHERE id=?').get(id); if (!m) throw new Error('المتجر غير موجود');
  // a rate or kind change applies to orders from now on: every order keeps the rates it was placed with
  checkShopRules({ kind: kind ?? m.kind, fulfilment: fulfilment ?? m.fulfilment, commission_bp: commission_bp ?? m.commission_bp, cashback_bp: cashback_bp ?? m.cashback_bp });
  const cmode = collection_mode ? orderMode(collection_mode) : (m.collection_mode || 'PLATFORM_COLLECTED');
  db.prepare('UPDATE merchants SET commission_bp=?, cashback_bp=?, show_cashback=?, active=?, name=?, name_en=?, address=?, phone=?, phone2=?, note=?, collection_mode=?, kind=?, fulfilment=? WHERE id=?')
    .run(commission_bp ?? m.commission_bp, cashback_bp ?? m.cashback_bp, show_cashback ?? m.show_cashback, active ?? m.active, name ?? m.name,
      name_en ?? m.name_en, address ?? m.address, phone ?? m.phone, phone2 ?? m.phone2, note ?? m.note, cmode, kind ?? m.kind, fulfilment ?? m.fulfilment, id);
}
// Adds to the master catalog (by SKU) and, when merchant_id is given, selects it for that store.
// A different price for an existing catalog SKU is kept as a per-store price override.
function addProduct(db, merchant_id, name, price, emoji = '📦', extra = {}) {
  return db.transaction(() => {
    const sku = extra.sku ?? null;
    const ex = sku ? db.prepare('SELECT * FROM products WHERE sku=?').get(sku) : null;
    let id, override = null;
    if (ex) {
      id = ex.id;
      db.prepare('UPDATE products SET name=?,name_ar=COALESCE(?,name_ar),name_en=COALESCE(?,name_en),description=COALESCE(?,description),category=?,subcategory=?,unit=?,image_url=?,emoji=COALESCE(?,emoji) WHERE id=?')
        .run(name, extra.name_ar ?? null, extra.name_en ?? null, extra.description ?? null, extra.category ?? ex.category, extra.subcategory ?? ex.subcategory, extra.unit ?? ex.unit, extra.image_url ?? ex.image_url, emoji || null, id);
      if (ex.price !== price) override = price;
    } else {
      const sp = splitName(name);
      id = db.prepare('INSERT INTO products(sku,name,name_ar,name_en,description,category,subcategory,unit,price,image_url,emoji) VALUES(?,?,?,?,?,?,?,?,?,?,?)')
        .run(sku, name, extra.name_ar ?? (sp.ar || null), extra.name_en ?? (sp.en || null), extra.description ?? null, extra.category ?? null, extra.subcategory ?? null, extra.unit ?? null, price, extra.image_url ?? null, emoji).lastInsertRowid;
    }
    if (isControlled({ name, category: extra.category })) { db.prepare('UPDATE products SET controlled=1, active=0 WHERE id=?').run(id); return id; }
    if (merchant_id) db.prepare('INSERT INTO store_products(merchant_id,product_id,price,in_stock) VALUES(?,?,?,?) ON CONFLICT(merchant_id,product_id) DO UPDATE SET in_stock=excluded.in_stock, price=COALESCE(excluded.price, store_products.price)')
      .run(merchant_id, id, override, extra.in_stock === 0 ? 0 : 1);
    return id;
  })();
}
// What a store actually sells: the catalog rows it selected, with its own price override when set.
const STORE_SELECT = `SELECT p.id,p.sku,p.name,p.name_ar,p.name_en,p.description,p.category,p.subcategory,p.unit,p.pack_unit,p.pack_size,p.image_url,p.emoji,
  COALESCE(sp.price,p.price) AS price, sp.in_stock, CASE WHEN sp.price IS NOT NULL THEN 1 ELSE 0 END AS price_override,
  COALESCE(p.price_on_request,0) AS price_on_request,
  COALESCE(sp.rx,p.rx) AS rx, p.rx AS rx_catalog, sp.rx AS rx_override, p.category_grid AS grid
  FROM products p JOIN store_products sp ON sp.product_id=p.id
  LEFT JOIN store_sections ss ON ss.merchant_id=sp.merchant_id AND ss.category=p.category`;
// The store's sections: exactly the categories this store stocks, in the merchant's own order.
// A section row (label / position / hidden) is optional; without one the category name is the label.
function storeSections(db, merchant_id, { includeHidden = false } = {}) {
  return db.prepare(`SELECT p.category AS category, COALESCE(ss.label,p.category) AS label, COALESCE(ss.position, 1000) AS position,
      COALESCE(ss.hidden,0) AS hidden, COUNT(*) AS count
    FROM products p JOIN store_products sp ON sp.product_id=p.id
    LEFT JOIN store_sections ss ON ss.merchant_id=sp.merchant_id AND ss.category=p.category
    WHERE sp.merchant_id=? AND p.active=1 AND p.controlled=0 AND p.category IS NOT NULL AND p.category<>''
    GROUP BY p.category ORDER BY position, p.category`).all(merchant_id).filter(r => includeHidden || !r.hidden);
}
function saveSections(db, merchant_id, sections) {
  const up = db.prepare(`INSERT INTO store_sections(merchant_id,category,label,position,hidden) VALUES(?,?,?,?,?)
    ON CONFLICT(merchant_id,category) DO UPDATE SET label=excluded.label, position=excluded.position, hidden=excluded.hidden`);
  db.transaction(() => { sections.forEach((s, i) => up.run(merchant_id, String(s.category), (s.label && String(s.label).trim()) || null, i, s.hidden ? 1 : 0)); })();
  return storeSections(db, merchant_id, { includeHidden: true });
}
// Colour/size variants for clothing and shoes: stock lives per variant, price stays on the product.
function variantsFor(db, product_id) {
  return db.prepare('SELECT id,product_id,colour,colour_ar,size,stock,price,kind,per_count,unit_label FROM product_variants WHERE product_id=? ORDER BY kind, per_count, colour, size').all(product_id);
}
function withVariants(db, rows) {
  const one = db.prepare('SELECT id,colour,colour_ar,size,stock,price FROM product_variants WHERE product_id=? ORDER BY colour,size');
  return rows.map(r => { const v = one.all(r.id); return v.length ? { ...r, variants: v } : r; });
}
function setVariants(db, product_id, list) {
  db.transaction(() => {
    db.prepare('DELETE FROM product_variants WHERE product_id=?').run(product_id);
    const ins = db.prepare('INSERT INTO product_variants(product_id,colour,colour_ar,size,stock,price) VALUES(?,?,?,?,?,?)');
    for (const v of list || []) ins.run(product_id, v.colour || null, v.colour_ar || null, v.size || null, Math.max(0, Math.floor(+v.stock || 0)),
      (+v.price > 0 ? Math.round(+v.price) : null));
  })();
  return variantsFor(db, product_id);
}
function variantLabel(v) { if (v.unit_label) return v.unit_label; return [v.colour_ar || v.colour, v.size].filter(Boolean).join(' · '); }
// What a line actually costs: the size's own price when it has one, otherwise the product price.
// Sellable units for a pharmacy product. units: [{kind:'strip'|'box', per_count, price}]. Each unit has its OWN price in
// piastres: nothing is ever derived from another unit. The label says the unit and how many it holds.
const UNIT_WORD = { strip: 'شريط', box: 'علبة' };
// A count noun, not a weight: "14 أقراص" reads right, "14 جم" or "14 عادي" does not.
const COUNT_NOUN = /^(أقراص|اقراص|قرص|كبسولات|كبسولة|أكياس|اكياس|كيس|قطعة|قطع|وحدات|وحدة)$/;
// The label a price carries: "علبة 14 أقراص", "شريط 7 أقراص". Empty when the row does not say what the price is
// for - the card then shows the price alone rather than a label nothing supports.
function packLabel(p) {
  const u = String((p && p.pack_unit) || '').trim();
  const raw = p && p.pack_size != null ? String(p.pack_size).trim() : '';
  if (!u && !raw) return '';
  if (!raw) return u;
  // a size that already carries its own word ("14 قرص") is used as written
  if (/[\p{L}]/u.test(raw)) return u ? `${u} ${raw}` : raw;
  const noun = String((p && p.unit) || '').trim();
  const sized = COUNT_NOUN.test(noun) ? `${raw} ${noun}` : raw;
  return u ? `${u} ${sized}` : sized;
}
const countNoun = form => { const f = String(form || ''); return /كبسول/.test(f) ? 'كبسولات' : /قرص|اقراص|أقراص/.test(f) ? 'أقراص' : 'وحدات'; };
function setUnits(db, product_id, units) {
  const p = db.prepare('SELECT unit FROM products WHERE id=?').get(product_id) || {};
  db.transaction(() => {
    db.prepare('DELETE FROM product_variants WHERE product_id=?').run(product_id);
    const ins = db.prepare('INSERT INTO product_variants(product_id,colour,colour_ar,size,stock,price,kind,per_count,unit_label) VALUES(?,?,?,?,?,?,?,?,?)');
    for (const u of units || []) {
      if (!UNIT_WORD[u.kind]) throw new Error('نوع الوحدة غير معروف: ' + u.kind);
      if (!(+u.price > 0)) throw new Error('كل وحدة لازم يكون ليها سعر خاص بيها');
      const n = Math.floor(+u.per_count || 0) || null;
      const label = UNIT_WORD[u.kind] + (n ? ` ${n} ${countNoun(p.unit)}` : '');
      ins.run(product_id, u.kind, UNIT_WORD[u.kind], String(n || ''), 1000000, Math.round(+u.price), u.kind, n, label);
    }
  })();
  return variantsFor(db, product_id);
}
const isUnitVariant = v => !!(v && v.kind);
function unitPrice(p, v) { return (v && v.price > 0) ? v.price : p.price; }
// A scraped name that is only digits, punctuation, or the same letter over and over is not a product: it is
// noise from a second-hand feed, and it makes his shop window look broken. The rule lives here so the shelf,
// the search and the assistant all drop the same rows.
// Recompute the stored junk flag. Runs at boot and after a catalogue write; 16k rows take a few ms.
function refreshJunk(db) {
  const rows = db.prepare('SELECT id,name,name_ar,junk FROM products').all();
  const set = db.prepare('UPDATE products SET junk=? WHERE id=?');
  let changed = 0;
  db.transaction(() => {
    for (const r of rows) {
      const j = junkName(r.name_ar || r.name) ? 1 : 0;
      if (j !== (r.junk || 0)) { set.run(j, r.id); changed++; }
    }
  })();
  return changed;
}
function junkName(name) {
  const s = String(name || '').trim();
  if (!s) return true;
  const letters = (s.match(/[\p{L}]/gu) || []).length;
  const digits = (s.match(/\d/g) || []).length;
  if (letters < 2) return true;
  if (digits >= 6 && letters <= 2) return true;
  // Only repeated LETTERS are junk. The old rule counted digits too, so a real product with a round
  // number in its name ("1200000 وحدة") was hidden from the shelf as if it were noise.
  if (/([\p{L}])\1{4,}/u.test(s)) return true;
  return false;
}
function storeProducts(db, merchant_id) {
  // products follow the merchant's own section order, then the category, then the name
  // What the shelf opens on is the shop window: the store's own seeded rows first (they carry the strip/box
  // demo), then real rows that have both a price and a photo, and only then the rest. "Price on request" never
  // sits at the top, and inside each group the order is the Arabic name.
  const seeded = 'M' + merchant_id + '-*';   // GLOB wildcard is *, not %
  return db.prepare(`${STORE_SELECT} WHERE sp.merchant_id=? AND p.active=1 AND p.controlled=0
    ORDER BY COALESCE(ss.position,1000),
      CASE WHEN p.sku GLOB ? THEN 0
           WHEN sp.price IS NOT NULL AND sp.price>0 AND p.image_url IS NOT NULL AND p.image_url<>'' THEN 1
           ELSE 2 END,
      CASE WHEN p.name GLOB '[0-9]*' THEN 1 ELSE 0 END,
      CASE WHEN p.name_ar GLOB '*[ء-ي]*' THEN 0 ELSE 1 END,
      p.name`).all(merchant_id, seeded)
    .filter(p => !junkName(p.name_ar || p.name));
}
// The public shelf. His rule: a medicine that needs a prescription is never on it next to the groceries;
// it sits in a section of its own, which the customer opens on purpose.
const SENSITIVE = p => !!p.rx;
// His tiles, in his order. The keys are what the classifier writes to products.category_grid.
// His order, and the whole twelve every time: a tile with nothing behind it still shows, at zero,
// because the grid is his catalogue map and an empty shelf is information, not a reason to hide it.
const GRID_TILES = [
  ['vitamins', 'فيتامينات وتغذية', '💊'], ['analgesic', 'مسكنات وخوافض حرارة', '🌡️'], ['antibiotic', 'مضادات حيوية', '🧫'],
  ['other_med', 'أدوية أخرى', '💉'], ['supplies', 'مستلزمات طبية', '🩹'], ['hair', 'عناية بالشعر', '🧴'],
  ['face_body', 'عناية بالوجه والجسم', '🧼'], ['mother_baby', 'عناية بالأم والطفل', '🍼'], ['women', 'عناية بالمرأة', '🌸'],
  ['men', 'عناية بالرجل', '🪒'], ['elderly', 'كبار السن', '🦯'], ['antiinfective', 'مكافحة العدوى', '🧽'],
  ['latin_only', 'أسماء لاتينية فقط (سجل الدواء)', '🔤'],
];
// The tiles this store actually stocks, in his order, each with a count and one photo to show on it.
// A pharmacy's tiles are its drug shelf groups, not the twelve retail categories: the ATC map names one
// group per drug SKU (data/atc-map.json, built from the registry file), and the tiles are those groups.
// The retail tiles it already had stay for the things that are not drugs (hair, supplies, mother and baby).
const ATC_PATH = require('path').join(__dirname, '..', 'data', 'atc-map.json');
let ATC_TILES = null;
function atcTiles() {
  if (ATC_TILES !== null) return ATC_TILES;
  try { ATC_TILES = JSON.parse(require('fs').readFileSync(ATC_PATH, 'utf8')).tiles || []; } catch (e) { ATC_TILES = []; }
  return ATC_TILES;
}
// The catalogue's tiles, seeded into one table from the two places that used to hold them: the twelve
// retail tiles that were hardcoded here, and the pharmacy groups built from data/atc-map.json. The app
// reads the table, so a tile can be renamed, reordered or retired without touching code, and a shop's
// grid has a single source. INSERT OR IGNORE: an owner's edit is never overwritten by a later boot.
function seedCategories(db) {
  const ins = db.prepare('INSERT OR IGNORE INTO categories(key,label_ar,emoji,sector,sort,source) VALUES(?,?,?,?,?,?)');
  GRID_TILES.forEach(([key, label, emoji], i) => ins.run(key, label, emoji, 'retail', i + 1, 'grid'));
  atcTiles().forEach((t, i) => ins.run(t.key, t.label, null, 'pharmacy', i + 1, 'atc-map'));
}
function storeGrid(db, merchant_id) {
  const mrow = db.prepare('SELECT sector FROM merchants WHERE id=?').get(merchant_id);
  const atc = mrow && mrow.sector === 'pharmacy' ? atcTiles() : [];
  // The tiles are counted by the database, not by loading the whole shelf into the process: one GROUP BY
  // for the counts and one row per tile for the photo. The shelf the customer opens is the same shelf,
  // because both queries carry the same filters (junk names out, prescription rows out).
  const counts = new Map(db.prepare(`SELECT p.category_grid g, COUNT(*) c
      FROM products p JOIN store_products sp ON sp.product_id=p.id
      WHERE sp.merchant_id=? AND p.active=1 AND p.controlled=0 AND COALESCE(p.junk,0)=0
        AND COALESCE(sp.rx,p.rx)=0 AND p.category_grid IS NOT NULL
      GROUP BY p.category_grid`).all(merchant_id).map(r => [r.g, r.c]));
  const samples = new Map(db.prepare(`SELECT g, image_url, emoji FROM (
        SELECT p.category_grid g, p.image_url, p.emoji,
          ROW_NUMBER() OVER (PARTITION BY p.category_grid
            ORDER BY CASE WHEN p.image_url LIKE 'http%' OR p.image_url LIKE '/img/%' THEN 0 ELSE 1 END, p.id) rn
        FROM products p JOIN store_products sp ON sp.product_id=p.id
        WHERE sp.merchant_id=? AND p.active=1 AND p.controlled=0 AND COALESCE(p.junk,0)=0
          AND COALESCE(sp.rx,p.rx)=0 AND p.category_grid IS NOT NULL) WHERE rn=1`).all(merchant_id).map(r => [r.g, r]));
  // One source of truth: the categories table. GRID_TILES and the ATC file only seed it, once, at open.
  const catRows = db.prepare('SELECT key,label_ar,emoji,sector FROM categories ORDER BY sort,key').all();
  const atcRows = catRows.filter(r => r.sector === 'pharmacy');
  const retailRows = catRows.filter(r => r.sector !== 'pharmacy');
  let defs = retailRows.map(r => [r.key, r.label_ar, r.emoji]);
  if (atc.length) {
    const atcKeys = new Set(atcRows.map(r => r.key));
    const retail = retailRows.filter(r => !atcKeys.has(r.key) && (counts.get(r.key) || 0) > 0).map(r => [r.key, r.label_ar, r.emoji]);
    defs = atcRows.map(r => [r.key, r.label_ar, null]).concat(retail);
  }
  const byTile = defs.map(([key, label, emoji]) => {
    const n = counts.get(key) || 0;
    const sample = samples.get(key);
    return { key, label, count: n, image: sample && sample.image_url ? sample.image_url : null, emoji: (sample && sample.emoji) || emoji || null };
  });
  if (!byTile.some(t => t.count > 0)) return [];
  return atc.length ? byTile.filter(t => t.count > 0) : byTile;
}

function storeShelf(db, merchant_id, category = null, grid = null) {
  const all = storeProducts(db, merchant_id);
  const sensitive_count = all.filter(SENSITIVE).length;
  let products;
  if (grid) products = all.filter(p => p.grid === grid && !SENSITIVE(p));
  else if (category === '__rx') products = all.filter(SENSITIVE);
  else if (category) products = all.filter(p => p.category === category && !SENSITIVE(p));
  else products = all.filter(p => !SENSITIVE(p));
  const sections = storeSections(db, merchant_id);
  if (sensitive_count) sections.push({ category: '__rx', label: 'أدوية بروشتة', count: sensitive_count, sensitive: 1 });
  return { products, sections, sensitive_count };
}
// The same shelf, paged by the database. The order is the one storeProducts uses, so page 1 is the same
// sixty rows it always was; the difference is that the process no longer holds the whole shelf to answer it.
const SHELF_ORDER = `ORDER BY COALESCE(ss.position,1000),
      CASE WHEN p.sku GLOB ? THEN 0
           WHEN sp.price IS NOT NULL AND sp.price>0 AND p.image_url IS NOT NULL AND p.image_url<>'' THEN 1
           ELSE 2 END,
      CASE WHEN p.name GLOB '[0-9]*' THEN 1 ELSE 0 END,
      CASE WHEN p.name_ar GLOB '*[ء-ي]*' THEN 0 ELSE 1 END,
      p.name`;
function storeShelfPage(db, merchant_id, { category = null, grid = null, limit = 60, offset = 0 } = {}) {
  const rx = 'COALESCE(sp.rx,p.rx)';
  const where = ['sp.merchant_id=?', 'p.active=1', 'p.controlled=0', 'COALESCE(p.junk,0)=0'];
  const args = [merchant_id];
  if (grid) { where.push('p.category_grid=?'); args.push(grid); where.push(rx + '=0'); }
  else if (category === '__rx') where.push(rx + '=1');
  else if (category) { where.push('p.category=?'); args.push(category); where.push(rx + '=0'); }
  else where.push(rx + '=0');
  const w = where.join(' AND ');
  const seeded = 'M' + merchant_id + '-*';
  const total = db.prepare(`SELECT COUNT(*) c FROM products p JOIN store_products sp ON sp.product_id=p.id
      LEFT JOIN store_sections ss ON ss.merchant_id=sp.merchant_id AND ss.category=p.category WHERE ${w}`).get(...args).c;
  const products = db.prepare(`${STORE_SELECT} WHERE ${w} ${SHELF_ORDER} LIMIT ? OFFSET ?`).all(...args, seeded, limit, offset);
  const sections = storeSections(db, merchant_id);
  const sensitive_count = db.prepare(`SELECT COUNT(*) c FROM products p JOIN store_products sp ON sp.product_id=p.id
      WHERE sp.merchant_id=? AND p.active=1 AND p.controlled=0 AND COALESCE(p.junk,0)=0 AND ${rx}=1`).get(merchant_id).c;
  if (sensitive_count) sections.push({ category: '__rx', label: 'أدوية بروشتة', count: sensitive_count, sensitive: 1 });
  return { products, sections, sensitive_count, total };
}
function storeProduct(db, merchant_id, product_id) {
  return db.prepare(`${STORE_SELECT} WHERE sp.merchant_id=? AND p.id=? AND p.active=1 AND p.controlled=0`).get(merchant_id, product_id);
}
function selectProducts(db, merchant_id, ids) {
  const ok = db.prepare('SELECT id FROM products WHERE id=? AND active=1 AND controlled=0 AND price>0');
  const ins = db.prepare('INSERT OR IGNORE INTO store_products(merchant_id,product_id,in_stock) VALUES(?,?,1)');
  let n = 0; db.transaction(() => { for (const id of ids) { if (!ok.get(id)) continue; n += ins.run(merchant_id, id).changes; } })(); return n;
}
function unselectProducts(db, merchant_id, ids) {
  const del = db.prepare('DELETE FROM store_products WHERE merchant_id=? AND product_id=?');
  let n = 0; db.transaction(() => { for (const id of ids) n += del.run(merchant_id, id).changes; })(); return n;
}
// ---------- quantities ----------
// A kilo product is sold by weight: the customer can ask for نص كيلو or 350 grams, kept to three decimals
// (a gram). Everything else is counted in whole pieces. Money stays in piasters, so the line total is the
// kilo price times the weight, rounded once to the nearest piaster.
const WEIGHED = new Set(['كجم', 'كيلو', 'كج']);
const isWeighed = unit => WEIGHED.has(String(unit || '').trim());
function saleQty(qty, unit) {
  const n = Number(qty);
  if (!Number.isFinite(n) || n <= 0) return 0;
  if (isWeighed(unit)) return Math.round(n * 1000) / 1000;
  return Math.floor(n);
}
const lineTotal = (unit_price, qty) => Math.round(unit_price * qty);
const qtyLabel = (qty, unit) => {
  if (!isWeighed(unit)) return String(qty);
  const n = Math.round(qty * 1000) / 1000;
  return `${n} كجم`;
};
// What the basket holds, one entry per product, counted in the unit the shelf uses: two kilos of rice and a
// kilo of sugar are two different things, so they never add up into one "3 كجم". The docked invoice reads this.
function basketCounts(lines = []) {
  const out = [];
  for (const l of lines) {
    const u = String(l.unit || '').trim();
    const unit = isWeighed(u) ? 'كجم' : (u && !/\d/.test(u) ? u : 'قطعة');
    const qty = Math.round((Number(l.qty) || 0) * 1000) / 1000;
    const name = String(l.name || '').trim();
    const prev = out.find(x => x.name === name && x.unit === unit);
    if (prev) prev.qty = Math.round((prev.qty + qty) * 1000) / 1000;
    else out.push({ name, unit, qty });
  }
  return out;
}

// Opening wallet balance: cash already held in trust (examples/seed only). Logged as an EARN with no order.
function openingWallet(db, customer_id, amount, memo = 'opening wallet balance') {
  db.prepare("INSERT INTO wallet_transactions(customer_id,order_id,type,amount,ts,memo) VALUES(?,?,?,?,?,?)").run(customer_id, null, 'EARN', amount, now(), memo);
  return post(db, 'opening', null, memo, [{ account: 'CASH', debit: amount }, { account: 'WALLET_LIAB', customer_id, credit: amount }]);
}

// ---- prescriptions: per-order photos, and standalone uploads the pharmacy quotes ----
const IMG_RE = /^data:image\/(png|jpe?g|webp);base64,/;
function addPrescription(db, customer_id, data, { merchant_id = null, note = '' } = {}) {
  const img = String(data || '');
  if (!IMG_RE.test(img)) throw new Error('ارفع صورة الروشتة (JPG أو PNG)');
  if (img.length > 2800000) throw new Error('الصورة كبيرة، صورها بجودة أقل');
  return db.prepare("INSERT INTO prescriptions(customer_id,merchant_id,data,note,status,created_at) VALUES(?,?,?,?,'pending',?)")
    .run(customer_id, merchant_id, img, String(note || '').slice(0, 200), now()).lastInsertRowid;
}
function listPrescriptions(db, customer_id) {
  const rows = db.prepare('SELECT id,merchant_id,order_id,status,note,created_at FROM prescriptions WHERE customer_id=? ORDER BY id DESC').all(customer_id);
  const q = db.prepare(`SELECT q.*, m.name merchant_name, m.emoji FROM prescription_quotes q JOIN merchants m ON m.id=q.merchant_id
    WHERE q.prescription_id=? AND q.status='pending' ORDER BY q.id DESC LIMIT 1`);
  return rows.map(r => ({ ...r, quote: (() => { const x = q.get(r.id); return x ? { ...x, items: JSON.parse(x.items_json) } : null; })() }));
}
// The pharmacy turns a prescription into a priced draft order; the customer confirms it.
function quotePrescription(db, prescription_id, merchant_id, items = [], note = '') {
  return db.transaction(() => {
    const pr = db.prepare("SELECT * FROM prescriptions WHERE id=? AND order_id IS NULL AND status IN ('pending','quoted')").get(prescription_id);
    if (!pr) throw new Error('الروشتة غير موجودة أو اتقفلت');
    if (!items.length) throw new Error('ضيف منتجات للروشتة');
    let total = 0; const clean = [];
    for (const it of items) {
      const p = storeProduct(db, merchant_id, it.product_id);
      if (!p) throw new Error('منتج مش في متجرك: ' + it.product_id);
      const qty = saleQty(it.qty || 1, p.unit) || 1;
      if (p.price_on_request) throw new Error(`سعر ${p.name} عند الطلب: الصيدلي يأكده قبل الطلب. كلّم الصيدلية أو شيله من السلة.`);
      if (!(p.price > 0)) throw new Error('سعر المنتج غير صالح: ' + p.name);
      total += lineTotal(p.price, qty); clean.push({ product_id: p.id, qty, name: p.name, price: p.price, rx: p.rx });
    }
    db.prepare("UPDATE prescription_quotes SET status='rejected' WHERE prescription_id=? AND status='pending'").run(prescription_id);
    const qid = db.prepare("INSERT INTO prescription_quotes(prescription_id,merchant_id,items_json,total,status,created_at) VALUES(?,?,?,?,'pending',?)")
      .run(prescription_id, merchant_id, JSON.stringify(clean), total, now()).lastInsertRowid;
    db.prepare("UPDATE prescriptions SET status='quoted', merchant_id=?, note=COALESCE(NULLIF(?,''),note) WHERE id=?").run(merchant_id, String(note || ''), prescription_id);
    return { quote_id: qid, total, items: clean.length };
  })();
}
function confirmPrescriptionQuote(db, customer_id, prescription_id, { address = '', use_wallet = false } = {}) {
  const pr = db.prepare("SELECT * FROM prescriptions WHERE id=? AND customer_id=? AND order_id IS NULL").get(prescription_id, customer_id);
  if (!pr) throw new Error('الروشتة غير موجودة');
  const q = db.prepare("SELECT * FROM prescription_quotes WHERE prescription_id=? AND status='pending' ORDER BY id DESC LIMIT 1").get(prescription_id);
  if (!q) throw new Error('مفيش عرض سعر على الروشتة دي');
  const items = JSON.parse(q.items_json).map(x => ({ product_id: x.product_id, qty: x.qty }));
  const order_id = createOrder(db, customer_id, { merchant_id: q.merchant_id, items, use_wallet, address, prescription_id });
  db.prepare("UPDATE prescription_quotes SET status='confirmed', order_id=? WHERE id=?").run(order_id, q.id);
  return order_id;
}
// Per-item Rx override by the merchant (null = back to the catalog flag).
function setStoreRx(db, merchant_id, product_id, rx) {
  const r = db.prepare('UPDATE store_products SET rx=? WHERE merchant_id=? AND product_id=?').run(rx === null ? null : (rx ? 1 : 0), merchant_id, product_id);
  if (!r.changes) throw new Error('المنتج مش في متجرك');
  return storeProduct(db, merchant_id, product_id).rx;
}

const PAY_METHODS = ['cash', 'instapay', 'vodafone_cash'];
function payMethod({ method = 'cash', reference = null } = {}) {
  if (!PAY_METHODS.includes(method)) throw new Error('طريقة الدفع غير معروفة');
  if (method === 'cash') return { method, ref: null, verified: 1 };
  const ref = String(reference || '').trim();
  if (ref.length < 4) throw new Error('اكتب رقم عملية التحويل عشان نتأكد منه');
  return { method, ref, verified: 0 };      // money claimed, not yet seen
}
// Who holds the cash while the order is open. PLATFORM_COLLECTED: we take the customer's cash and we owe the
// shop its net. MERCHANT_COLLECTED: the customer pays the shop, so the shop already holds the money and the
// settlement is the difference between what we owe them and what they took.
const ORDER_MODES = ['PLATFORM_COLLECTED', 'MERCHANT_COLLECTED'];
function orderMode(v) {
  const m = String(v || '').toUpperCase();
  if (!ORDER_MODES.includes(m)) throw new Error('طريقة التحصيل غير معروفة');
  return m;
}
// merchant_net - cash_the_shop_collected. Positive: we pay the shop from the wallet escrow we hold.
// Negative: the shop owes us and the weekly settlement takes it off.
const settlementDelta = o => o.merchant_due - (o.collection_mode === 'MERCHANT_COLLECTED' ? o.cash_due + o.delivery_fee : 0);

function createOrder(db, customer_id, { merchant_id, items, use_wallet = false, address = '', prescriptions = [], prescription_id = null, method = 'cash', reference = null, booking_at = null, collection_mode = null }) {
  const pay = payMethod({ method, reference });
  return db.transaction(() => {
    const m = db.prepare('SELECT * FROM merchants WHERE id=?').get(merchant_id);
    if (!m || !m.active) throw new Error('المتجر غير متاح');
    if (!items || !items.length) throw new Error('السلة فاضية');
    const cmode = collection_mode ? orderMode(collection_mode) : (m.collection_mode || 'PLATFORM_COLLECTED');
    let gross = 0; const rows = []; const rxRows = [];
    for (const it of items) {
      const p = storeProduct(db, merchant_id, it.product_id);
      if (!p) throw new Error('منتج غير صالح');
      const qty = saleQty(it.qty, p.unit);
      if (!(qty > 0)) throw new Error('منتج غير صالح');
      if (p.price_on_request) throw new Error(`سعر ${p.name} عند الطلب: الصيدلي يأكده قبل الطلب. كلّم الصيدلية أو شيله من السلة.`);
      if (!(p.price > 0)) throw new Error('سعر المنتج غير صالح: ' + p.name);   // never sellable at 0 EGP
      if (!p.in_stock) throw new Error('المنتج غير متوفر: ' + p.name);
      // Clothing and shoes: the customer must pick a colour/size, and stock is per variant.
      const vs = variantsFor(db, p.id);
      let v = null;
      if (vs.length) {
        v = it.variant_id ? vs.find(x => x.id === +it.variant_id) : null;
        if (!v) throw new Error('اختار المقاس واللون: ' + p.name);
        if (v.stock < qty) throw new Error('الكمية المطلوبة غير متاحة: ' + p.name + ' ' + variantLabel(v));
      }
      const unit = unitPrice(p, v); gross += lineTotal(unit, qty); rows.push({ p, qty, v, unit }); if (p.rx) rxRows.push({ p, qty });
    }
    // Rx flag is recorded on the order, but it does not block anything: a photo is optional.
    let rx_required = rxRows.length ? 1 : 0, rxData = [];
    if (rx_required) {
      const attached = prescription_id ? db.prepare('SELECT * FROM prescriptions WHERE id=? AND customer_id=? AND order_id IS NULL').get(prescription_id, customer_id) : null;
      if (prescription_id && !attached) throw new Error('الروشتة غير موجودة');
      if (!attached) {
        for (const pr of prescriptions || []) {
          const img = String(pr.image || pr.data || '');
          if (!/^data:image\/(png|jpe?g|webp);base64,/.test(img)) continue;
          if (img.length > 2800000) throw new Error('صورة الروشتة كبيرة، صورها بجودة أقل');
          rxData.push({ product_id: +pr.product_id, data: img });
        }
      }
    }
    const delivers = !noDelivery(m);
    // the wallet pays at any shop, including one that collects its own cash; never below zero
    const wallet_used = use_wallet ? Math.min(walletBalance(db, customer_id), gross) : 0;
    const cash_due = gross - wallet_used;
    const commission = pct(gross, m.commission_bp);                                           // on the gross invoice
    const cashback = pct(cash_due, m.cashback_bp);                                            // only on cash actually paid
    const cust = db.prepare('SELECT remaining_deliveries r FROM customers WHERE id=?').get(customer_id);
    const del = deliveryFor(db, { delivers, pass_remaining: cust.r });
    const delivery_fee = del.fee, pass_used = del.pass_used;
    if (pass_used) useDeliveryPass(db, customer_id);
    const id = db.prepare(`INSERT INTO orders(customer_id,merchant_id,status,gross,wallet_used,cash_due,commission,cashback,merchant_due,commission_bp,cashback_bp,delivery_fee,pass_used,address,created_at,rx_required,payment_method,payment_ref,payment_verified,booking_at,collection_mode)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(customer_id, merchant_id, 'placed', gross, wallet_used, cash_due, commission, cashback, gross - commission, m.commission_bp, m.cashback_bp, delivery_fee, pass_used, address, now(), rx_required, pay.method, pay.ref, pay.verified, booking_at, cmode).lastInsertRowid;
    const insPr = db.prepare("INSERT INTO prescriptions(customer_id,order_id,merchant_id,product_id,data,status,created_at) VALUES(?,?,?,?,?,'confirmed',?)");
    for (const r of rxData) insPr.run(customer_id, id, merchant_id, r.product_id, r.data, now());
    if (prescription_id && rx_required) db.prepare("UPDATE prescriptions SET order_id=?, merchant_id=?, status='confirmed' WHERE id=?").run(id, merchant_id, prescription_id);
    const dec = db.prepare('UPDATE product_variants SET stock=stock-? WHERE id=? AND stock>=?');
    for (const { p, qty, v, unit } of rows) {
      db.prepare('INSERT INTO order_items(order_id,product_id,name,qty,unit_price,variant_id,variant_label) VALUES(?,?,?,?,?,?,?)')
        .run(id, p.id, p.name, qty, unit == null ? p.price : unit, v ? v.id : null, v ? variantLabel(v) : null);
      if (v) dec.run(qty, v.id, qty);
    }
    // the customer collects this one himself, so it leaves the shop against a one-use code
    if (!delivers) attachPickupCode(db, id);
    if (wallet_used) post(db, 'wallet_hold', id, `order #${id}: wallet reserved`, [
      { account: 'WALLET_LIAB', customer_id, debit: wallet_used }, { account: 'ORDER_HOLD', customer_id, credit: wallet_used }]);
    return id;
  })();
}

// One ladder for an order, and this is the only place it moves. The driver's stages are steps on the same
// ladder - claimed, picked_up, on_way - so "where is this order" has one answer instead of a status column
// and a delivery_status column that can disagree. delivery_status is written from the status here, because the
// driver board still reads a stage per store.
const ORDER_FLOW = {
  placed: ['confirmed', 'preparing', 'ready', 'claimed', 'delivered', 'cancelled'],
  confirmed: ['preparing', 'ready', 'cancelled'],
  preparing: ['ready', 'claimed', 'delivered', 'cancelled'],
  ready: ['claimed', 'delivered', 'cancelled'],
  claimed: ['picked_up', 'on_way', 'delivered'],
  picked_up: ['on_way', 'delivered'],
  on_way: ['delivered'],
  delivered: ['returned'],
  cancelled: [],
  returned: []
};
const DELIVERY_STAGE = { claimed: 'claimed', picked_up: 'picked_up', on_way: 'on_way', delivered: 'delivered', returned: 'delivered' };
const deliveryStage = status => DELIVERY_STAGE[status] || null;
// The one write. `at` lets a caller stamp the moment it already decided on (a delivery's timestamp is the same
// one its wallet rows carry), so the state and the money never disagree about when it happened.
function advanceOrder(db, orderId, to, { at = null, by = null, override = false } = {}) {
  const o = db.prepare('SELECT status, confirmed_at FROM orders WHERE id=?').get(+orderId);
  if (!o) throw new Error('الأوردر مش موجود');
  if (o.status === to) return to;
  // `override` is the owner's one exception - cancelling an order a driver already holds - and cancelOrder is
  // the only caller that may pass it, after checking the name and the reason.
  if (!(ORDER_FLOW[o.status] || []).includes(to) && !(override && to === 'cancelled')) throw new Error('تغيير الحالة غير مسموح');
  const ts = at || now();
  db.prepare(`UPDATE orders SET status=?, delivery_status=?,
      delivered_at=CASE WHEN ?=1 THEN COALESCE(delivered_at,?) ELSE delivered_at END WHERE id=?`)
    .run(to, deliveryStage(to), to === 'delivered' ? 1 : 0, ts, +orderId);
  // The shop accepting an order is a step with a person behind it, so it carries a name and a moment. A shop
  // that goes straight to preparing still gets the stamp: preparation is the acceptance.
  if ((to === 'confirmed' || to === 'preparing') && !o.confirmed_at)
    db.prepare('UPDATE orders SET confirmed_at=COALESCE(confirmed_at,?), confirmed_by=COALESCE(confirmed_by,?) WHERE id=?')
      .run(ts, String(by || 'system').slice(0, 60), +orderId);
  return to;
}
// The shop accepts the order. Nothing expires it: an unconfirmed order waits, it is never cancelled on a timer.
const acceptOrder = (db, orderId, by) => advanceOrder(db, orderId, 'confirmed', { by });
const setOrderStatus = (db, orderId, status, by) => advanceOrder(db, orderId, status, { by });

// A prescription-only line waits for a pharmacist before it is handed over. This is the one place the rule
// lives, so delivery, pickup and any future handover all obey it, and the setting (off by default, his decision:
// pharmacies dispense normally) decides whether the step exists at all. It refuses the handover, never the order: the customer can always order what he asked for.
function rxGate(db, o) {
  if (!o || !o.rx_required) return;
  if (!(db.prepare("SELECT value FROM settings WHERE key='rx_pharmacist_confirm'").get() || { value: 0 }).value) return;
  if (o.rx_confirmed_at) return;
  throw new Error('الأوردر فيه دواء بروشتة: لازم الصيدلي يأكد الصرف قبل التسليم');
}
// The pharmacist's confirmation. Recorded with who did it, so the handover has a name against it.
function confirmRx(db, orderId, by) {
  const o = db.prepare('SELECT * FROM orders WHERE id=?').get(+orderId);
  if (!o) throw new Error('الأوردر مش موجود');
  if (!o.rx_required) throw new Error('الأوردر ده مفيش فيه دواء بروشتة');
  if (o.rx_confirmed_at) return { ok: true, already: true, rx_confirmed_at: o.rx_confirmed_at };
  const at = new Date().toISOString();
  db.prepare('UPDATE orders SET rx_confirmed_at=?, rx_confirmed_by=? WHERE id=?').run(at, String(by || 'pharmacist'), o.id);
  return { ok: true, already: false, rx_confirmed_at: at };
}

function completeOrderAndSettle(db, orderId) {
  return db.transaction(() => {
    const o = db.prepare('SELECT * FROM orders WHERE id=?').get(orderId);
    if (!o || !(ORDER_FLOW[o.status] || []).includes('delivered')) throw new Error('الأوردر لا يمكن تسليمه');
    rxGate(db, o);
    // A transfer that no one has confirmed yet is not money: no cashback on it, no payout to the store.
    if (o.payment_method !== 'cash' && !o.payment_verified) throw new Error('التحويل لسه مش متأكد: أكّد رقم العملية الأول');
    const delta = settlementDelta(o);
    if (o.collection_mode === 'MERCHANT_COLLECTED') {
      // The shop took the cash, so nothing arrives in our vault. We only release the wallet escrow we held:
      // the shop's commission and our delivery fee come out of it, and the rest is what we still owe them.
      post(db, 'order_delivered', o.id, `order #${o.id}: delivered, cash collected by the shop`, [
        { account: 'ORDER_HOLD', customer_id: o.customer_id, debit: o.wallet_used },
        { account: 'COMMISSION_REVENUE', merchant_id: o.merchant_id, credit: o.commission },
        { account: 'DELIVERY_FEE_REVENUE', credit: o.delivery_fee },
        delta >= 0 ? { account: 'MERCHANT_PAYABLE', merchant_id: o.merchant_id, credit: delta }
                   : { account: 'MERCHANT_RECEIVABLE', merchant_id: o.merchant_id, debit: -delta }]);
    } else {
      post(db, 'order_delivered', o.id, `order #${o.id}: delivered`, [
        { account: 'CASH', debit: o.cash_due + o.delivery_fee },
        { account: 'ORDER_HOLD', customer_id: o.customer_id, debit: o.wallet_used },
        { account: 'MERCHANT_PAYABLE', merchant_id: o.merchant_id, credit: o.merchant_due },
        { account: 'COMMISSION_REVENUE', merchant_id: o.merchant_id, credit: o.commission },
        { account: 'DELIVERY_FEE_REVENUE', credit: o.delivery_fee }]);
    }
    const ts = now();
    if (o.wallet_used) db.prepare("INSERT INTO wallet_transactions(customer_id,order_id,type,amount,ts) VALUES(?,?,?,?,?)").run(o.customer_id, o.id, 'REDEEM', o.wallet_used, ts);
    // A clawback the wallet could not cover last time comes off this cashback before anything new is credited.
    const pend = db.prepare('SELECT pending_clawback_due p FROM customers WHERE id=?').get(o.customer_id).p;
    const absorbed = Math.min(pend, o.cashback);
    const earned = o.cashback - absorbed;
    if (absorbed) {
      db.prepare('UPDATE customers SET pending_clawback_due=pending_clawback_due-? WHERE id=?').run(absorbed, o.customer_id);
      db.prepare('UPDATE orders SET cashback_offset=? WHERE id=?').run(absorbed, o.id);
    }
    if (earned) {
      post(db, 'cashback_issued', o.id, `order #${o.id}: cashback on cash paid` + (absorbed ? `, ${absorbed} off an old return clawback` : ''), [
        { account: 'CASHBACK_EXPENSE', merchant_id: o.merchant_id, debit: earned }, { account: 'WALLET_LIAB', customer_id: o.customer_id, credit: earned }]);
      db.prepare("INSERT INTO wallet_transactions(customer_id,order_id,type,amount,ts) VALUES(?,?,?,?,?)").run(o.customer_id, o.id, 'EARN', earned, ts);
    }
    // lifetime savings: cashback actually credited, plus what the delivery would have cost
    if (earned) db.prepare("INSERT INTO savings_ledger(customer_id,order_id,kind,amount,ts) VALUES(?,?,'CASHBACK',?,?)").run(o.customer_id, o.id, earned, ts);
    const savedDelivery = o.pass_used ? setting(db, 'fallback_delivery_fee') : 0;
    if (savedDelivery) db.prepare("INSERT INTO savings_ledger(customer_id,order_id,kind,amount,ts) VALUES(?,?,'DELIVERY',?,?)").run(o.customer_id, o.id, savedDelivery, ts);
    if (o.driver_id && o.driver_fee > 0) post(db, 'driver_fee', o.id, `order #${o.id}: driver fee`, [
      { account: 'DRIVER_FEE_EXPENSE', debit: o.driver_fee }, { account: 'DRIVER_PAYABLE', credit: o.driver_fee }]);
    advanceOrder(db, o.id, 'delivered', { at: ts });
  })();
}

// One invoice across stores. The customer sees a single order and pays once; inside, each store gets its
// own sub-order so commission, cashback, merchant payable and settlement stay per store and per rate.
// Wallet spend is split in proportion to each store's share of the invoice (remainder to the largest store),
// because cashback is earned on the cash a store actually received. The delivery pass or fee is charged once,
// on the first store's sub-order, so the invoice never pays two delivery fees.
function createGroupOrder(db, customer_id, { lines, items, use_wallet = false, address = '', prescriptions = [], prescription_id = null, method = 'cash', reference = null, booking_at = null, collection_mode = null }) {
  const pay = payMethod({ method, reference });
  const raw = (lines && lines.length ? lines : items) || [];
  if (!raw.length) throw new Error('السلة فاضية');
  return db.transaction(() => {
    const byStore = new Map();
    for (const l of raw) {
      const mid = +(l.merchant_id || 0);
      if (!mid) throw new Error('منتج غير صالح');
      const m = db.prepare('SELECT * FROM merchants WHERE id=?').get(mid);
      if (!m || !m.active) throw new Error('المتجر غير متاح');
      const p = storeProduct(db, mid, l.product_id);
      if (!p) throw new Error('منتج غير صالح');
      const qty = saleQty(l.qty, p.unit);
      if (!(qty > 0)) throw new Error('منتج غير صالح');
      if (p.price_on_request) throw new Error(`سعر ${p.name} عند الطلب: الصيدلي يأكده قبل الطلب. كلّم الصيدلية أو شيله من السلة.`);
      if (!(p.price > 0)) throw new Error('سعر المنتج غير صالح: ' + p.name);
      if (!p.in_stock) throw new Error('المنتج غير متوفر: ' + p.name);
      const vs = variantsFor(db, p.id);
      let v = null;
      if (vs.length) {
        v = l.variant_id ? vs.find(x => x.id === +l.variant_id) : null;
        if (!v) throw new Error('اختار المقاس واللون: ' + p.name);
        if (v.stock < qty) throw new Error('الكمية المطلوبة غير متاحة: ' + p.name + ' ' + variantLabel(v));
      }
      if (!byStore.has(mid)) byStore.set(mid, { m, rows: [] });
      byStore.get(mid).rows.push({ p, qty, v });
    }
    const stores = [...byStore.values()];
    // One invoice, one collector: a customer pays a single counter, so a shop-collected invoice is one store.
    const cmode = collection_mode ? orderMode(collection_mode) : null;
    if (cmode === 'MERCHANT_COLLECTED' && stores.length > 1) throw new Error('الدفع عند المحل لفاتورة من متجر واحد بس');
    const shares = stores.map(st => st.rows.reduce((a, r) => a + lineTotal(unitPrice(r.p, r.v), r.qty), 0));
    const gross = shares.reduce((a, b) => a + b, 0);
    // the wallet is split across the shops in proportion to their share of the invoice;
    // a pickup shop takes it too, and the rest of its invoice is cash at the counter
    const payShares = shares.slice();
    const cap = payShares.reduce((a, b) => a + b, 0);
    const wallet_used = use_wallet ? Math.min(walletBalance(db, customer_id), cap) : 0;
    const alloc = payShares.map(g => wallet_used && cap ? Math.floor(wallet_used * g / cap) : 0);
    const left = wallet_used - alloc.reduce((a, b) => a + b, 0);
    if (left > 0) alloc[payShares.indexOf(Math.max(...payShares))] += left;
    const cust = db.prepare('SELECT remaining_deliveries r FROM customers WHERE id=?').get(customer_id);
    const delivers = stores.some(st => !noDelivery(st.m));
    const del = deliveryFor(db, { delivers, pass_remaining: cust.r });
    const delivery_fee = del.fee, pass_used = del.pass_used;
    if (pass_used) useDeliveryPass(db, customer_id);
    const feeIndex = Math.max(0, stores.findIndex(st => !noDelivery(st.m)));   // -1 when nothing is delivered
    const ts = now();
    const gid = db.prepare(`INSERT INTO order_groups(customer_id,gross,wallet_used,cash_due,delivery_fee,pass_used,address,status,created_at)
      VALUES(?,?,?,?,?,?,?,'placed',?)`).run(customer_id, gross, wallet_used, gross - wallet_used, delivery_fee, pass_used, address, ts).lastInsertRowid;
    const ids = [];
    const insItem = db.prepare('INSERT INTO order_items(order_id,product_id,name,qty,unit_price,variant_id,variant_label) VALUES(?,?,?,?,?,?,?)');
    const dec = db.prepare('UPDATE product_variants SET stock=stock-? WHERE id=? AND stock>=?');
    stores.forEach((st, i) => {
      const storeGross = shares[i], storeWallet = alloc[i], storeCash = storeGross - storeWallet;
      const commission = pct(storeGross, st.m.commission_bp);
      const cashback = pct(storeCash, st.m.cashback_bp);
      const fee = i === feeIndex ? delivery_fee : 0;   // the delivery charge sits on the shop that delivers
      const rx_required = st.rows.some(r => r.p.rx) ? 1 : 0;
      const storeMode = cmode || st.m.collection_mode || 'PLATFORM_COLLECTED';
      const id = db.prepare(`INSERT INTO orders(customer_id,merchant_id,status,gross,wallet_used,cash_due,commission,cashback,merchant_due,commission_bp,cashback_bp,delivery_fee,pass_used,address,created_at,rx_required,group_id,payment_method,payment_ref,payment_verified,booking_at,collection_mode)
        VALUES(?,?,'placed',?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
        .run(customer_id, st.m.id, storeGross, storeWallet, storeCash, commission, cashback, storeGross - commission,
          st.m.commission_bp, st.m.cashback_bp, fee, i === feeIndex ? pass_used : 0, address, ts, rx_required, gid, pay.method, pay.ref, pay.verified, booking_at, storeMode).lastInsertRowid;
      for (const { p: prod, qty, v } of st.rows) {
        insItem.run(id, prod.id, prod.name, qty, unitPrice(prod, v), v ? v.id : null, v ? variantLabel(v) : null);
        if (v) dec.run(qty, v.id, qty);
      }
      // the customer collects this one himself, so it leaves the shop against a one-use code
      if (noDelivery(st.m)) attachPickupCode(db, id);
      ids.push(id);
    });
    if (wallet_used) post(db, 'wallet_hold', ids[0], `invoice #${gid}: wallet reserved across ${stores.length} store(s)`, [
      { account: 'WALLET_LIAB', customer_id, debit: wallet_used }, { account: 'ORDER_HOLD', customer_id, credit: wallet_used }]);
    return { group_id: gid, order_ids: ids };
  })();
}

// A human checks the transfer against the wallet/statement, then marks it seen. Only then can the order
// be delivered and settled, and only then is cashback credited.
function verifyOrderPayment(db, orderId, { by = 'admin' } = {}) {
  return db.transaction(() => {
    const o = db.prepare('SELECT * FROM orders WHERE id=?').get(orderId);
    if (!o) throw new Error('الأوردر غير موجود');
    if (o.payment_method === 'cash') return { already: true };
    if (o.payment_verified) return { already: true };
    db.prepare('UPDATE orders SET payment_verified=1 WHERE id=?').run(orderId);
    try { db.prepare('INSERT INTO audit_log(ts,actor_id,actor_role,actor_name,action,target,target_id,detail) VALUES(?,?,?,?,?,?,?,?)')
      .run(now(), null, 'admin', String(by), 'payment_verified', 'order', orderId, `${o.payment_method} ${o.payment_ref || ''}`); } catch (e) { /* never break the confirmation */ }
    return { verified: true };
  })();
}

// ---- returns, after delivery ----
// The customer is credited in the wallet at once, out of our own liquidity: a return never waits for the shop.
// The shop's side is one debt with two ways to settle: the cash it collected for the returned items
// (merchant_cash_refund_due) comes back to us either as a remittance or netted off the weekly settlement.
// The cashback already earned on the returned part is clawed back first; the wallet never goes negative,
// and whatever the wallet cannot cover becomes pending_clawback_due, taken off the next delivered order.
function returnOrder(db, orderId, { amount = null, items = null, reason = '', by = 'system' } = {}) {
  return db.transaction(() => {
    const o = db.prepare('SELECT * FROM orders WHERE id=?').get(orderId);
    if (!o) throw new Error('الأوردر غير موجود');
    if (o.status !== 'delivered') throw new Error('الاسترجاع بعد التسليم بس');
    // No amount and no items means the whole thing came back: the remaining value of the order is the refund.
    let amt = amount == null && !(items && items.length) ? Math.max(0, o.gross - o.returned_amount) : Math.round(+amount || 0), lines = null;
    if (items && items.length) {
      const rows = db.prepare('SELECT * FROM order_items WHERE order_id=?').all(o.id);
      amt = 0; lines = [];
      for (const it of items) {
        const row = rows.find(r => r.id === +it.order_item_id);
        if (!row) throw new Error('الصنف مش في الأوردر');
        const q = Math.round(+it.qty || 0);
        if (!(q > 0) || q > row.qty) throw new Error('كمية الاسترجاع غير صحيحة');
        amt += row.unit_price * q; lines.push({ order_item_id: row.id, name: row.name, qty: q, unit_price: row.unit_price });
      }
    }
    const left = o.gross - o.returned_amount;
    if (!(amt > 0)) throw new Error('مبلغ الاسترجاع لازم يكون أكبر من صفر');
    if (amt > left) throw new Error(`أقصى مبلغ للاسترجاع ${left}`);
    const p = amt / o.gross;
    const wallet_share = Math.round(o.wallet_used * p);
    const cash_share = amt - wallet_share;                                   // what the shop actually collected for it
    const commission = pct(amt, o.commission_bp);                            // proportional commission on the returned part
    const merchant_share = amt - commission;                                 // the shop's net for the returned part
    const prior = db.prepare('SELECT COALESCE(SUM(amount),0) a, COALESCE(SUM(clawback),0) c FROM returns WHERE order_id=?').get(o.id);
    const clawback = Math.max(0, Math.min(o.cashback - prior.c, Math.round(o.cashback * amt / o.gross)));
    const offset = Math.min(clawback, amt);                                  // clawed inside the refund
    const wallet_credit = amt - offset;
    const extra = clawback - offset;                                         // beyond the refund: off the balance, then pending
    const avail = walletBalance(db, o.customer_id);
    const taken = Math.min(extra, avail);
    const pending = extra - taken;
    const ts = now();
    const cash_refund_due = o.collection_mode === 'MERCHANT_COLLECTED' ? cash_share : 0;
    if (o.collection_mode === 'MERCHANT_COLLECTED') {
      // We hold none of the shop's cash: the refund is ours to fund, so the shop owes us the cash it took,
      // and the wallet money it never took comes off what we owe it. Commission reverses proportionally.
      const goods = wallet_share - commission;                               // >0: we owe them less; <0: they owe us more
      post(db, 'order_returned', o.id, `order #${o.id}: returned ${amt}, shop collected the cash`, [
        { account: 'COMMISSION_REVENUE', merchant_id: o.merchant_id, debit: commission },
        goods >= 0 ? { account: 'MERCHANT_PAYABLE', merchant_id: o.merchant_id, debit: goods }
                   : { account: 'MERCHANT_RECEIVABLE', merchant_id: o.merchant_id, credit: -goods },
        { account: 'MERCHANT_RECEIVABLE', merchant_id: o.merchant_id, debit: cash_share },
        { account: 'WALLET_LIAB', customer_id: o.customer_id, credit: wallet_credit },
        { account: 'CASHBACK_EXPENSE', merchant_id: o.merchant_id, credit: offset }]);
    } else {
      post(db, 'order_returned', o.id, `order #${o.id}: returned ${amt}`, [
        { account: 'COMMISSION_REVENUE', merchant_id: o.merchant_id, debit: commission },
        { account: 'MERCHANT_PAYABLE', merchant_id: o.merchant_id, debit: merchant_share },
        { account: 'WALLET_LIAB', customer_id: o.customer_id, credit: wallet_credit },
        { account: 'CASHBACK_EXPENSE', merchant_id: o.merchant_id, credit: offset }]);
    }
    if (taken) post(db, 'return_clawback', o.id, `order #${o.id}: clawback ${taken} off the wallet balance`, [
      { account: 'WALLET_LIAB', customer_id: o.customer_id, debit: taken }, { account: 'CASHBACK_EXPENSE', merchant_id: o.merchant_id, credit: taken }]);
    if (pending) db.prepare('UPDATE customers SET pending_clawback_due=pending_clawback_due+? WHERE id=?').run(pending, o.customer_id);
    const tx = (type, amount) => { if (amount) db.prepare('INSERT INTO wallet_transactions(customer_id,order_id,type,amount,ts) VALUES(?,?,?,?,?)').run(o.customer_id, o.id, type, amount, ts); };
    tx('REFUND', wallet_credit); tx('CLAWBACK', taken);
    const total_returned = o.returned_amount + amt;
    db.prepare('UPDATE orders SET returned_amount=? WHERE id=?').run(total_returned, o.id);
    if (total_returned >= o.gross) advanceOrder(db, o.id, 'returned');
    const who = String(by || 'system').trim().slice(0, 60);
    // The whole order came back, so the trip is not paid for either: the driver's fee is reversed out of what
    // we owe him. A partial return keeps it - he did the delivery, and only part of it was refused.
    const driver_reversed = total_returned >= o.gross && o.driver_id && o.driver_fee > 0 ? o.driver_fee : 0;
    if (driver_reversed) post(db, 'driver_fee_reversed', o.id, `order #${o.id}: returned in full, driver fee reversed`, [
      { account: 'DRIVER_PAYABLE', debit: driver_reversed }, { account: 'DRIVER_FEE_EXPENSE', credit: driver_reversed }]);
    const rid = db.prepare(`INSERT INTO returns(order_id,customer_id,merchant_id,amount,commission,merchant_share,wallet_share,merchant_cash_refund_due,
      clawback,wallet_credit,clawback_taken,clawback_pending,collection_mode,items,reason,status,created_at,returned_by) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
      .run(o.id, o.customer_id, o.merchant_id, amt, commission, merchant_share, wallet_share, cash_refund_due, clawback, wallet_credit, taken, pending,
        o.collection_mode, lines ? JSON.stringify(lines) : null, String(reason || '').slice(0, 200), 'returned', ts, who).lastInsertRowid;
    return { return_id: rid, amount: amt, commission, merchant_share, wallet_share, merchant_cash_refund_due: cash_refund_due,
      clawback, wallet_credit, clawback_taken: taken, clawback_pending: pending, wallet_after: walletBalance(db, o.customer_id),
      driver_fee_reversed: driver_reversed, returned_by: who, fully_returned: total_returned >= o.gross };
  })();
}

// Cancelling. The ladder decides for the customer and the shop. The owner has one more path: he may cancel an
// order a driver has already taken, but only with a written reason, and the order keeps his name against it.
// Nothing is left hanging when he does: the wallet hold is released, the pass that paid for the delivery comes
// back, no cashback is credited (it is only ever credited at delivery), and the driver is not paid for a trip
// whose order was cancelled - his fee is booked at delivery, so cancelling before it means there is nothing to
// reverse, and cancelling after it is a return, not a cancel.
const DRIVER_STAGES = ['claimed', 'picked_up', 'on_way'];
function cancelOrder(db, orderId, { by = 'system', reason = '', override = false } = {}) {
  return db.transaction(() => {
    const o = db.prepare('SELECT * FROM orders WHERE id=?').get(orderId);
    if (!o) throw new Error('الأوردر مش موجود');
    const driverHasIt = DRIVER_STAGES.includes(o.status);
    if (driverHasIt) {
      if (!override || !String(by || '').startsWith('admin:')) throw new Error('الأوردر مع المندوب: الإدارة بس تقدر تلغيه، بسبب مكتوب');
      if (!String(reason || '').trim()) throw new Error('لازم تكتب سبب الإلغاء');
    } else if (!(ORDER_FLOW[o.status] || []).includes('cancelled')) throw new Error('الأوردر لا يمكن إلغاؤه');
    const who = String(by || 'system').trim().slice(0, 60);
    const why = String(reason || '').trim().slice(0, 200);
    if (o.wallet_used) post(db, 'wallet_release', o.id, `order #${o.id}: cancelled, held wallet returned`, [
      { account: 'ORDER_HOLD', customer_id: o.customer_id, debit: o.wallet_used }, { account: 'WALLET_LIAB', customer_id: o.customer_id, credit: o.wallet_used }]);
    if (o.pass_used) returnDeliveryPass(db, o.customer_id);
    db.prepare('UPDATE orders SET cancelled_by=?, cancel_reason=?, cancelled_at=? WHERE id=?').run(who, why, now(), o.id);
    advanceOrder(db, o.id, 'cancelled', { override: driverHasIt });
    return { order_id: o.id, cancelled_by: who, cancel_reason: why, was_with_driver: driverHasIt ? o.status : null };
  })();
}

// Delivery pass: nothing activates on a typed reference. The purchase sits بانتظار المطابقة until an admin
// matches the transfer to the account; only then do the deliveries land and the 30 EGP is booked as revenue.
// A pack also keeps its own count of what was used, so cancelling it can say exactly what it returns.
const PACK_METHODS = ['instapay', 'vodafone_cash'];
const PACK_DEST = { instapay: 'instapay_handle', vodafone_cash: 'vodafone_cash_number' };
function buyDeliveryPack(db, customer_id, { method, reference } = {}) {
  return db.transaction(() => {
    reference = String(reference || '').trim();
    if (!PACK_METHODS.includes(method)) throw new Error('اختار طريقة الدفع: انستا باي أو فودافون كاش');
    // No address to send the money to means no pass to sell: the flow is closed, not a button that does nothing.
    if (!tsetting(db, PACK_DEST[method])) throw new Error('الدفع بالطريقة دي مش متاح دلوقتي');
    if (reference.length < 4 || reference.length > 40) throw new Error('اكتب رقم العملية بشكل صحيح');
    if (db.prepare('SELECT 1 FROM pack_purchases WHERE reference=?').get(reference)) throw new Error('رقم العملية ده مستخدم قبل كده');
    const price = setting(db, 'pack_price'), deliveries = setting(db, 'pack_deliveries');
    return db.prepare('INSERT INTO pack_purchases(customer_id,price,deliveries,method,reference,status,verified,created_at) VALUES(?,?,?,?,?,?,0,?)')
      .run(customer_id, price, deliveries, method, reference, 'active', now()).lastInsertRowid;
  })();
}
// A delivery spends the newest pass that was actually granted, so each pass knows how many of its own
// deliveries were used - that count is what makes a cancellation honest later.
function useDeliveryPass(db, customer_id) {
  const p = db.prepare(`SELECT * FROM pack_purchases WHERE customer_id=? AND status='active' AND granted_at IS NOT NULL AND used<deliveries ORDER BY id DESC LIMIT 1`).get(customer_id);
  db.prepare('UPDATE customers SET remaining_deliveries=MAX(0,remaining_deliveries-1) WHERE id=?').run(customer_id);
  if (p) db.prepare('UPDATE pack_purchases SET used=used+1 WHERE id=?').run(p.id);
}
// An order that is cancelled or returned hands its delivery back, and the pass that paid for it gets it back too.
function returnDeliveryPass(db, customer_id) {
  db.prepare('UPDATE customers SET remaining_deliveries=remaining_deliveries+1 WHERE id=?').run(customer_id);
  const p = db.prepare(`SELECT * FROM pack_purchases WHERE customer_id=? AND used>0 ORDER BY id DESC LIMIT 1`).get(customer_id);
  if (p) db.prepare('UPDATE pack_purchases SET used=used-1 WHERE id=?').run(p.id);
}
function verifyPack(db, id) {
  return db.transaction(() => {
    const p = db.prepare("SELECT * FROM pack_purchases WHERE id=? AND status='active'").get(id);
    if (!p) throw new Error('الباقة غير موجودة أو ملغية');
    if (p.verified) throw new Error('الباقة دي متطابقة قبل كده');
    const ts = now();
    db.prepare('UPDATE pack_purchases SET verified=1, verified_at=?, granted_at=COALESCE(granted_at,?) WHERE id=?').run(ts, ts, id);
    // A pack bought under the old rule was granted the moment the reference was typed; only the ones that
    // were not granted need the deliveries and the revenue now.
    if (!p.granted_at) {
      db.prepare('UPDATE customers SET remaining_deliveries=remaining_deliveries+? WHERE id=?').run(p.deliveries, p.customer_id);
      post(db, 'pack_paid', null, `delivery pack #${id} matched: ${p.method} ${p.reference}`, [{ account: 'CASH', debit: p.price }, { account: 'SUBSCRIPTION_REVENUE', credit: p.price }]);
    }
    return { id, deliveries: p.deliveries, granted: !p.granted_at };
  })();
}
// Cancelling a pack says what it took back: what was bought, what was used, what returns, and whether the
// money booked for it is reversed. A verified pack can be revoked too - that is how a transfer that never
// arrived is undone after the fact.
function revokePack(db, id, { reason = '' } = {}) {
  return db.transaction(() => {
    const p = db.prepare("SELECT * FROM pack_purchases WHERE id=? AND status='active'").get(id);
    if (!p) throw new Error('الباقة غير موجودة أو ملغية');
    const used = Math.min(p.used || 0, p.deliveries), remaining = p.deliveries - used;
    if (p.granted_at && remaining) db.prepare('UPDATE customers SET remaining_deliveries=MAX(0,remaining_deliveries-?) WHERE id=?').run(remaining, p.customer_id);
    const reversed = p.verified ? p.price : 0;
    if (reversed) post(db, 'pack_revoked', null, `delivery pack #${id} cancelled: ${used} used, ${remaining} returned`,
      [{ account: 'SUBSCRIPTION_REVENUE', debit: p.price }, { account: 'CASH', credit: p.price }]);
    db.prepare("UPDATE pack_purchases SET status='revoked', revoked_at=?, revoked_note=? WHERE id=?")
      .run(now(), String(reason || '').slice(0, 200), id);
    return { id, purchased: p.deliveries, used, remaining, money_reversed: reversed };
  })();
}

// Lifetime savings: cashback credited plus delivery savings, cumulative from the first order and never
// reduced. `as_of` reads the same counter at any past date, so five months or two years back is one query.
function savingsTotal(db, customer_id, { as_of = null } = {}) {
  const rows = db.prepare('SELECT kind, COALESCE(SUM(amount),0) s, COUNT(*) n FROM savings_ledger WHERE customer_id=? AND (? IS NULL OR ts<=?) GROUP BY kind').all(customer_id, as_of, as_of);
  const g = k => (rows.find(r => r.kind === k) || { s: 0 }).s;
  const cashback = g('CASHBACK'), delivery = g('DELIVERY');
  return { total: cashback + delivery, cashback, delivery,
    orders_counted: rows.reduce((a, r) => a + r.n, 0), as_of: as_of || now(),
    first_at: (db.prepare('SELECT MIN(ts) t FROM savings_ledger WHERE customer_id=?').get(customer_id) || {}).t || null,
    // slices of the same total, never separate counters: month and year start in Cairo time
    ...(() => {
      const ref = as_of ? new Date(as_of) : new Date();
      const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(ref).map(x => [x.type, x.value]));
      const cairoMidnight = (y, m) => { const guess = Date.UTC(y, m - 1, 1); const off = new Date(guess).toLocaleString('en-US', { timeZone: 'Africa/Cairo', hour12: false, hour: '2-digit' }); return new Date(guess - (+off % 24) * 3600e3).toISOString(); };
      const sum = from => db.prepare('SELECT COALESCE(SUM(amount),0) s FROM savings_ledger WHERE customer_id=? AND ts>=? AND ts<=?').get(customer_id, from, as_of || '9999').s;
      return { this_month: sum(cairoMidnight(+parts.year, +parts.month)), this_year: sum(cairoMidnight(+parts.year, 1)) };
    })() };
}

// "مستحق على المحلات": cash a shop collected that belongs to us. Two components: the cash it took for
// returned items and has not remitted yet, and any net over-collection on shop-collected orders that the
// settlement has not netted off. The ledger receivable is the total these two add up to.
function merchantCashDue(db) {
  const refund_due_open = db.prepare("SELECT COALESCE(SUM(merchant_cash_refund_due),0) d FROM returns WHERE cleared_at IS NULL").get().d;
  const total = balance(db, 'MERCHANT_RECEIVABLE');
  // the rest is net cash over-collected on shop-collected orders, after the commission reversed on returns
  // has been taken off it, so it always equals the ledger balance minus the open return cash
  return { total, refund_due_open, over_collected: total - refund_due_open, reconciles: total >= refund_due_open - 0 };
}
// the rows behind the card, so the figure can be traced like every other one
function merchantCashDueRows(db) {
  return {
    returns: db.prepare(`SELECT r.id, r.order_id, r.merchant_id, m.name merchant_name, r.created_at, r.amount, r.merchant_cash_refund_due, r.cleared_at
      FROM returns r JOIN merchants m ON m.id=r.merchant_id WHERE r.cleared_at IS NULL ORDER BY r.id`).all(),
    orders: db.prepare(`SELECT o.id, o.merchant_id, m.name merchant_name, o.delivered_at, o.gross, o.cash_due, o.delivery_fee, o.merchant_due,
      (cash_due + delivery_fee - merchant_due) over_collected FROM orders o JOIN merchants m ON m.id=o.merchant_id
      WHERE o.collection_mode='MERCHANT_COLLECTED' AND o.status='delivered' AND o.settlement_id IS NULL AND cash_due + delivery_fee - merchant_due > 0 ORDER BY o.id`).all(),
  };
}

// ---- dashboards ----
// Every figure is computed by the same query its drill-down runs, so a total and the rows behind it
// cannot disagree. Admin sees every shop, a merchant sees only its own, and both read the same words.
// A shop's "today" is the day on his own phone, not the UTC date: every headline period starts at Cairo midnight.
function cairoOffsetMinutes(ref) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'Africa/Cairo', hour12: false,
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })
    .formatToParts(ref).map(x => [x.type, x.value]));
  const asUTC = Date.UTC(+p.year, +p.month - 1, +p.day, (+p.hour) % 24, +p.minute, +p.second);
  return (asUTC - Math.floor(ref.getTime() / 1000) * 1000) / 60000;
}
function cairoDay(ref = new Date()) {
  const off = cairoOffsetMinutes(ref);
  const local = new Date(ref.getTime() + off * 60000);
  const y = local.getUTCFullYear(), m = local.getUTCMonth(), d = local.getUTCDate();
  const guess = Date.UTC(y, m, d);
  const offAt = cairoOffsetMinutes(new Date(guess - off * 60000));
  const from = new Date(guess - offAt * 60000).toISOString();
  return { date: `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`, from, to: new Date(new Date(from).getTime() + 864e5).toISOString() };
}
const DASH_METRICS = ['sales', 'commission', 'cashback_redeemed', 'orders', 'settlement_balance'];
function merchantDashboard(db, merchant_id, { from = null, to = null } = {}) {
  const m = db.prepare('SELECT id,name,name_en,sector,commission_bp,cashback_bp,collection_mode FROM merchants WHERE id=?').get(merchant_id);
  if (!m) throw new Error('المتجر غير موجود');
  const r = inRange(from, to);
  const t = db.prepare(`SELECT COUNT(*) orders, COALESCE(SUM(gross),0) sales, COALESCE(SUM(commission),0) commission,
      COALESCE(SUM(wallet_used),0) cashback_redeemed, COALESCE(SUM(cashback - cashback_offset),0) cashback_issued,
      COALESCE(SUM(CASE WHEN collection_mode='MERCHANT_COLLECTED' THEN cash_due + delivery_fee ELSE 0 END),0) cash_by_merchant, COALESCE(SUM(CASE WHEN collection_mode='PLATFORM_COLLECTED' THEN cash_due + delivery_fee ELSE 0 END),0) cash_by_cashloop, COALESCE(SUM(merchant_due),0) merchant_net
    FROM orders WHERE merchant_id=? AND status IN ('delivered','returned')${r.clause}`).get(merchant_id, ...r.args);
  const rt = db.prepare('SELECT COUNT(*) n, COALESCE(SUM(amount),0) amount, COALESCE(SUM(commission),0) commission FROM returns WHERE merchant_id=?').get(merchant_id);
  const payable = balance(db, 'MERCHANT_PAYABLE', { merchant_id });
  const receivable = balance(db, 'MERCHANT_RECEIVABLE', { merchant_id });
  const net = payable - receivable;
  // The shop's own headline: today, the period he picked, and the balance that runs from the first day. Three
  // labelled numbers, because a period total and a running balance are not the same thing and must never share a card.
  const day = cairoDay();
  const td = db.prepare(`SELECT COUNT(*) orders, COALESCE(SUM(gross),0) sales, COALESCE(SUM(commission),0) commission,
      COALESCE(SUM(CASE WHEN collection_mode='PLATFORM_COLLECTED' THEN commission ELSE 0 END),0) commission_kept,
      COALESCE(SUM(CASE WHEN collection_mode='MERCHANT_COLLECTED' AND settlement_id IS NULL THEN commission ELSE 0 END),0) commission_open
    FROM orders WHERE merchant_id=? AND status IN ('delivered','returned') AND delivered_at>=? AND delivered_at<?`).get(merchant_id, day.from, day.to);
  const tdr = db.prepare(`SELECT COUNT(*) n, COALESCE(SUM(amount),0) amount, COALESCE(SUM(commission),0) commission
    FROM returns WHERE merchant_id=? AND created_at>=? AND created_at<?`).get(merchant_id, day.from, day.to);
  const allTime = db.prepare(`SELECT COUNT(*) orders, COALESCE(SUM(gross),0) sales FROM orders WHERE merchant_id=? AND status IN ('delivered','returned')`).get(merchant_id);
  const allReturns = db.prepare('SELECT COALESCE(SUM(amount),0) amount FROM returns WHERE merchant_id=?').get(merchant_id).amount;
  const cashInShop = db.prepare(`SELECT COALESCE(SUM(cash_due + delivery_fee),0) c FROM orders
    WHERE merchant_id=? AND status='delivered' AND settlement_id IS NULL AND collection_mode='MERCHANT_COLLECTED'`).get(merchant_id).c;
  const stl = db.prepare('SELECT COUNT(*) n, COALESCE(SUM(payout),0) payout, MAX(created_at) last_at FROM settlements WHERE merchant_id=?').get(merchant_id);
  const headline = {
    today: { date: day.date, orders: td.orders - tdr.n, sales: td.sales - tdr.amount, commission: td.commission - tdr.commission,
      // the commission we kept out of cash we hold, and the commission still sitting in cash the shop holds
      commission_kept: td.commission_kept, commission_open: td.commission_open },
    settlements: { count: stl.n, payout: stl.payout, last_at: stl.last_at },
    all_time: { orders: allTime.orders, sales: allTime.sales - allReturns, balance: net, direction: net > 0 ? 'TO_MERCHANT' : net < 0 ? 'FROM_MERCHANT' : 'NOTHING' },
    cash_with_shop: cashInShop,
  };
  return { merchant: m, from, to, headline,
    metrics: {
      sales: t.sales - rt.amount,                        // net of returns
      commission: t.commission - rt.commission,          // what the shop owes us after returns
      cashback_redeemed: t.cashback_redeemed,
      orders: t.orders,
      settlement_balance: net,
    },
    direction: net > 0 ? 'TO_MERCHANT' : net < 0 ? 'FROM_MERCHANT' : 'NOTHING',
    detail: { sales_gross: t.sales, returns_amount_total: rt.amount, merchant_net_after_returns: t.merchant_net - (rt.amount - rt.commission), commission_gross: t.commission, commission_reversed: rt.commission, cashback_issued: t.cashback_issued,
      cash_by_merchant: t.cash_by_merchant, cash_by_cashloop: t.cash_by_cashloop, merchant_net: t.merchant_net, returns_count: rt.n, returns_amount: rt.amount,
      merchant_payable: payable, merchant_receivable: receivable,
      cash_refund_due_open: db.prepare("SELECT COALESCE(SUM(merchant_cash_refund_due),0) d FROM returns WHERE merchant_id=? AND cleared_at IS NULL").get(merchant_id).d } };
}
// The rows behind one figure. Same filters as the total above, so they always add up.
function merchantDrilldown(db, merchant_id, metric, { from = null, to = null } = {}) {
  const r = inRange(from, to);
  const rows = db.prepare(`SELECT id, delivered_at, status, collection_mode, gross, wallet_used, cash_due, delivery_fee, commission, cashback, cashback_offset, merchant_due, returned_amount,
      (merchant_due - CASE WHEN collection_mode='MERCHANT_COLLECTED' THEN cash_due + delivery_fee ELSE 0 END) settlement_delta
    FROM orders WHERE merchant_id=? AND status IN ('delivered','returned')${r.clause} ORDER BY delivered_at, id`).all(merchant_id, ...r.args);
  const value = o => metric === 'sales' ? o.gross : metric === 'commission' ? o.commission : metric === 'cashback_redeemed' ? o.wallet_used : metric === 'orders' ? 1 : o.settlement_delta;
  const returns = db.prepare('SELECT id, order_id, created_at, amount, commission, merchant_share, merchant_cash_refund_due, wallet_credit, clawback, cleared_at FROM returns WHERE merchant_id=? ORDER BY id').all(merchant_id);
  const total = metric === 'sales' ? rows.reduce((s, o) => s + value(o), 0) - returns.reduce((s, x) => s + x.amount, 0)
    : metric === 'commission' ? rows.reduce((s, o) => s + value(o), 0) - returns.reduce((s, x) => s + x.commission, 0)
    : metric === 'settlement_balance' ? balance(db, 'MERCHANT_PAYABLE', { merchant_id }) - balance(db, 'MERCHANT_RECEIVABLE', { merchant_id })
    : rows.reduce((s, o) => s + value(o), 0);
  const lines = metric === 'settlement_balance'
    ? db.prepare(`SELECT l.id, l.journal_id, j.ts, j.kind, l.account, l.debit, l.credit FROM lines l JOIN journal j ON j.id=l.journal_id
        WHERE l.merchant_id=? AND l.account IN ('MERCHANT_PAYABLE','MERCHANT_RECEIVABLE') ORDER BY l.id`).all(merchant_id)
    : null;
  return { metric, total, rows: rows.map(o => ({ ...o, value: value(o) })), returns, lines };
}
// ---- settlement (period filter on delivered_at; only delivered orders count) ----
const inRange = (from, to) => ({ clause: ' AND (? IS NULL OR delivered_at >= ?) AND (? IS NULL OR delivered_at < ?)', args: [from || null, from || null, to || null, to || null] });
function settlementView(db, { from = null, to = null } = {}) {
  const r = inRange(from, to);
  return db.prepare('SELECT * FROM merchants ORDER BY id').all().map(m => {
    const t = db.prepare(`SELECT COUNT(*) n, COALESCE(SUM(gross),0) gross, COALESCE(SUM(commission),0) commission,
      COALESCE(SUM(cashback - cashback_offset),0) cashback_issued, COALESCE(SUM(wallet_used),0) cashback_redeemed,
      COALESCE(SUM(CASE WHEN collection_mode='PLATFORM_COLLECTED' THEN 1 ELSE 0 END),0) n_platform,
      COALESCE(SUM(CASE WHEN collection_mode='MERCHANT_COLLECTED' THEN 1 ELSE 0 END),0) n_merchant,
      COALESCE(SUM(CASE WHEN collection_mode='MERCHANT_COLLECTED' THEN cash_due + delivery_fee ELSE 0 END),0) cash_by_merchant,
      COALESCE(SUM(CASE WHEN collection_mode='PLATFORM_COLLECTED' THEN cash_due + delivery_fee ELSE 0 END),0) cash_by_cashloop,
      COALESCE(SUM(CASE WHEN collection_mode='MERCHANT_COLLECTED' THEN settlement_delta_calc ELSE 0 END),0) settlement_delta,
      COALESCE(SUM(CASE WHEN collection_mode='MERCHANT_COLLECTED' THEN wallet_used ELSE 0 END),0) wallet_in_shop_orders
      FROM (SELECT o.*, (merchant_due - CASE WHEN collection_mode='MERCHANT_COLLECTED' THEN cash_due + delivery_fee ELSE 0 END) settlement_delta_calc
            FROM orders o WHERE o.merchant_id=? AND o.status='delivered' AND o.settlement_id IS NULL${r.clause.replace(/delivered_at/g, 'o.delivered_at')})`).get(m.id, ...r.args);
    const rt = db.prepare(`SELECT COUNT(*) n, COALESCE(SUM(amount),0) amount, COALESCE(SUM(commission),0) commission,
      COALESCE(SUM(wallet_credit),0) wallet_credit, COALESCE(SUM(merchant_cash_refund_due),0) cash_refund_due, COALESCE(SUM(clawback),0) clawback
      FROM returns WHERE merchant_id=? AND status='returned'`).get(m.id);
    const cash_refund_due_open = db.prepare(`SELECT COALESCE(SUM(merchant_cash_refund_due),0) d FROM returns WHERE merchant_id=? AND status='returned' AND cleared_at IS NULL`).get(m.id).d;
    const payable = balance(db, 'MERCHANT_PAYABLE', { merchant_id: m.id });
    const receivable = balance(db, 'MERCHANT_RECEIVABLE', { merchant_id: m.id });
    const net = payable - receivable;      // + : we pay the shop. - : the shop pays us.
    const paid = db.prepare('SELECT COALESCE(SUM(payout),0) p FROM settlements WHERE merchant_id=?').get(m.id).p;
    return { merchant: m, ...t, returns_count: rt.n, returns_amount: rt.amount, returns_commission: rt.commission,
      returns_wallet_credit: rt.wallet_credit, returns_cash_refund_due: rt.cash_refund_due, returns_clawback: rt.clawback,
      cash_refund_due_open,
      commission_after_returns: t.commission - rt.commission, merchant_net_after_returns: t.gross - rt.amount - (t.commission - rt.commission),
      net_profit: t.commission - t.cashback_issued, merchant_payable: payable, merchant_receivable: receivable,
      net_settlement_balance: net, settlement_direction: net > 0 ? 'TO_MERCHANT' : net < 0 ? 'FROM_MERCHANT' : 'NOTHING',
      payout: net, paid_out_to_date: paid };
  });
}
function settleMerchant(db, merchant_id, { from = null, to = null } = {}) {
  return db.transaction(() => {
    const v = settlementView(db, { from, to }).find(x => x.merchant.id === merchant_id);
    if (!v) throw new Error('المتجر غير موجود');
    if (!v.n && !v.net_settlement_balance) throw new Error('لا توجد أوردرات للتسوية');
    const sid = db.prepare('INSERT INTO settlements(merchant_id,period_from,period_to,orders_count,gross,commission,cashback_issued,cashback_redeemed,payout,created_at) VALUES(?,?,?,?,?,?,?,?,?,?)')
      .run(merchant_id, from, to, v.n, v.gross, v.commission, v.cashback_issued, v.cashback_redeemed, v.net_settlement_balance, now()).lastInsertRowid;
    const r = inRange(from, to);
    db.prepare(`UPDATE orders SET settlement_id=? WHERE merchant_id=? AND status='delivered' AND settlement_id IS NULL${r.clause}`).run(sid, merchant_id, ...r.args);
    // Both ways of clearing the shop's debt land on the same balance: a remittance arrives in the vault, a
    // settlement nets it off. Either way the receivable from the return is what closes.
    if (v.net_settlement_balance > 0)
      post(db, 'merchant_payout', null, `payout to merchant #${merchant_id}`, [{ account: 'MERCHANT_PAYABLE', merchant_id, debit: v.net_settlement_balance }, { account: 'CASH', credit: v.net_settlement_balance }]);
    else if (v.net_settlement_balance < 0)
      post(db, 'merchant_settles', null, `merchant #${merchant_id} settles what it owes`, [{ account: 'CASH', debit: -v.net_settlement_balance }, { account: 'MERCHANT_RECEIVABLE', merchant_id, credit: -v.net_settlement_balance }]);
    db.prepare("UPDATE returns SET cleared_at=? WHERE merchant_id=? AND status='returned' AND cleared_at IS NULL").run(now(), merchant_id);
    return sid;
  })();
}
// The shop remits the return cash on its own, outside a settlement.
function clearReturnCash(db, merchant_id, { amount = null } = {}) {
  return db.transaction(() => {
    const open = db.prepare("SELECT COALESCE(SUM(merchant_cash_refund_due),0) d FROM returns WHERE merchant_id=? AND status='returned' AND cleared_at IS NULL").get(merchant_id).d;
    if (!open) throw new Error('لا يوجد كاش مرتجع مستحق على المحل');
    const amt = amount == null ? open : Math.round(+amount);
    if (!(amt > 0) || amt > open) throw new Error(`المستحق على المحل ${open}`);
    post(db, 'return_cash_received', null, `merchant #${merchant_id} remitted return cash`, [{ account: 'CASH', debit: amt }, { account: 'MERCHANT_RECEIVABLE', merchant_id, credit: amt }]);
    let left = amt;
    for (const row of db.prepare("SELECT id,merchant_cash_refund_due d FROM returns WHERE merchant_id=? AND status='returned' AND cleared_at IS NULL ORDER BY id").all(merchant_id)) {
      if (left >= row.d) { db.prepare('UPDATE returns SET cleared_at=? WHERE id=?').run(now(), row.id); left -= row.d; }
    }
    return { received: amt, remaining: open - amt };
  })();
}

// Rule 3 (his words): vault cash must cover wallet balances + retained profit. Ours is stricter: it also covers held wallet and unpaid merchant dues.

// ---------- one users table, four roles ----------
// role: customer | merchant | driver | admin. Each row points at the customer, merchant or driver it acts for.
function addUser(db, { role, name = null, phone = null, username = null, password = null, customer_id = null, merchant_id = null, driver_id = null, doctor_id = null, active = 1 }) {
  if (!['customer', 'merchant', 'driver', 'admin', 'doctor'].includes(role)) throw new Error('دور غير معروف');
  return db.prepare(`INSERT INTO users(role,name,phone,username,pass_hash,customer_id,merchant_id,driver_id,doctor_id,active,created_at)
    VALUES(?,?,?,?,?,?,?,?,?,?,?)`).run(role, name, phone, username, password ? hashPw(password) : null, customer_id, merchant_id, driver_id, doctor_id, active ? 1 : 0, now()).lastInsertRowid;
}
const userByToken = (db, token) => (token ? db.prepare('SELECT * FROM users WHERE token=? AND active=1').get(token) : null);
function userByLogin(db, identifier) {
  const id = String(identifier || '').trim();
  if (!id) return null;
  // a suspended account is still found here, so the sign-in can say it is suspended instead of "wrong details"
  return db.prepare('SELECT * FROM users WHERE username=? OR phone=?').get(id, id.replace(/\D/g, '')) || null;
}
// A customer signs in with the phone and the password he set when he registered. An account the owner has not
// approved yet cannot sign in, and is told that plainly instead of being told the password is wrong.
function userLogin(db, { identifier, password = '', role = null }) {
  const u = userByLogin(db, identifier);
  if (!u) throw new Error('بيانات الدخول غير صحيحة');
  if (role && u.role !== role) throw new Error('الدور مش مطابق للحساب ده');
  if (u.pass_hash && !checkPw(String(password), u.pass_hash)) throw new Error('بيانات الدخول غير صحيحة');
  if (!u.pass_hash && u.role !== 'customer') throw new Error('بيانات الدخول غير صحيحة');
  // A phone number alone never opens an account. An account with no password waits until the owner sets one
  // from the Users screen and hands it over, the same way a shop login is handed over.
  if (u.role === 'customer' && !u.pass_hash) throw new Error('الحساب ده لسه من غير باسورد، الإدارة بتحددلك واحد وتسلمه لك');
  if (u.role === 'customer' && u.customer_id) {
    const c = db.prepare('SELECT status FROM customers WHERE id=?').get(u.customer_id);
    if (c && c.status === 'pending') throw new Error('حسابك مستني موافقة الإدارة، وهنبلغك أول ما يتفعّل');
    if (c && c.status === 'refused') throw new Error('الحساب ده مرفوض. كلّم الإدارة لو في مشكلة');
  }
  if (!u.active) throw new Error('الحساب موقوف، كلّم الإدارة');
  const token = crypto.randomBytes(16).toString('hex');
  db.prepare('UPDATE users SET token=? WHERE id=?').run(token, u.id);
  if (u.customer_id) db.prepare('UPDATE customers SET token=? WHERE id=?').run(token, u.customer_id);
  return { token, id: u.id, role: u.role, name: u.name, customer_id: u.customer_id, merchant_id: u.merchant_id, driver_id: u.driver_id, doctor_id: u.doctor_id || null };
}
const setUserActive = (db, id, active) => db.prepare('UPDATE users SET active=?, token=CASE WHEN ? THEN token ELSE NULL END WHERE id=?').run(active ? 1 : 0, active ? 1 : 0, id);
const listUsers = (db, role = null) => (role ? db.prepare('SELECT id,role,name,phone,username,customer_id,merchant_id,driver_id,active FROM users WHERE role=? ORDER BY id').all(role)
  : db.prepare('SELECT id,role,name,phone,username,customer_id,merchant_id,driver_id,active FROM users ORDER BY id').all());
// One-time link: existing customers and staff become users, so nothing has to log in again.
function migrateUsers(db) {
  const has = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='users'").get();
  if (!has) return;
  const count = db.prepare('SELECT COUNT(*) n FROM users').get().n;
  db.transaction(() => {
    for (const c of db.prepare('SELECT * FROM customers').all()) {
      if (db.prepare('SELECT 1 x FROM users WHERE customer_id=?').get(c.id)) continue;
      addUser(db, { role: 'customer', name: c.name, phone: c.phone, customer_id: c.id });
    }
    for (const st of db.prepare('SELECT * FROM staff').all()) {
      if (db.prepare('SELECT 1 x FROM users WHERE username=?').get(st.username)) continue;
      const u = addUser(db, { role: st.role === 'admin' ? 'admin' : 'merchant', name: st.username, username: st.username, merchant_id: st.merchant_id || null });
      db.prepare('UPDATE users SET pass_hash=? WHERE id=?').run(st.pass_hash, u);   // keep the same password hash
    }
  })();
  return db.prepare('SELECT COUNT(*) n FROM users').get().n - count;
}

// ---------- doctors ----------
function addDoctor(db, { name, specialty = null, phone = null, active = 1 }) {
  if (!String(name || '').trim()) throw new Error('اسم الدكتور مطلوب');
  return db.prepare('INSERT INTO doctors(name,specialty,phone,active,created_at) VALUES(?,?,?,?,?)')
    .run(String(name).trim(), specialty, phone, active ? 1 : 0, now()).lastInsertRowid;
}
// Every doctor can have a login: his own username and password, tied to the doctor record, so the desk
// shows him only his own cases and his own money.
function setDoctorLogin(db, doctor_id, { username, password = null, active = 1 }) {
  const d = db.prepare('SELECT * FROM doctors WHERE id=?').get(+doctor_id);
  if (!d) throw new Error('الدكتور مش موجود');
  const user = String(username || '').trim();
  if (!user) throw new Error('اسم المستخدم مطلوب');
  const clash = db.prepare('SELECT id,doctor_id FROM users WHERE (username=? OR phone=?) AND COALESCE(doctor_id,0)<>?').get(user, String(d.phone || '').replace(/\D/g, ''), d.id);
  if (clash) throw new Error('اسم المستخدم مستخدم بالفعل');
  const existing = db.prepare('SELECT * FROM users WHERE doctor_id=? AND role=?').get(d.id, 'doctor');
  if (existing) {
    db.prepare('UPDATE users SET username=?, name=?, phone=?, active=?, pass_hash=COALESCE(?, pass_hash) WHERE id=?')
      .run(user, d.name, d.phone, active ? 1 : 0, password ? hashPw(password) : null, existing.id);
    return existing.id;
  }
  if (!password) throw new Error('لازم كلمة سر أول مرة');
  return addUser(db, { role: 'doctor', name: d.name, phone: d.phone, username: user, password, doctor_id: d.id, active });
}
function setDoctor(db, id, { name, specialty, phone, active }) {
  const d = db.prepare('SELECT * FROM doctors WHERE id=?').get(+id);
  if (!d) throw new Error('الدكتور مش موجود');
  db.prepare('UPDATE doctors SET name=?, specialty=?, phone=?, active=? WHERE id=?')
    .run(String(name || d.name).trim(), specialty === undefined ? d.specialty : specialty, phone === undefined ? d.phone : phone,
      active === undefined ? d.active : (active ? 1 : 0), d.id);
  // the login follows the doctor record, and a stopped doctor cannot sign in
  db.prepare('UPDATE users SET name=?, phone=?, active=? WHERE doctor_id=?').run(String(name || d.name).trim(), phone === undefined ? d.phone : phone,
    active === undefined ? d.active : (active ? 1 : 0), d.id);
}
const listDoctors = db => db.prepare(`SELECT d.*, u.username, u.active login_active,
  (SELECT COUNT(*) FROM consultations c WHERE c.doctor_id=d.id) consultations,
  (SELECT COALESCE(SUM(c.doctor_due),0) FROM consultations c WHERE c.doctor_id=d.id AND c.status IN ('accepted','closed') AND c.doctor_paid=0) owed
  FROM doctors d LEFT JOIN users u ON u.doctor_id=d.id ORDER BY d.active DESC, d.id`).all();
// What a doctor is owed: consultations the platform has recognised money for, accepted or closed, not yet paid out.
const doctorOwed = (db, id) => db.prepare(`SELECT COALESCE(SUM(doctor_due),0) v, COUNT(*) n FROM consultations
  WHERE doctor_id=? AND doctor_paid=0 AND status IN ('accepted','closed')`).get(+id);
function doctorConsultations(db, id) {
  return db.prepare(`SELECT c.id,c.specialty,c.status,c.method,c.fee,c.doctor_due,c.doctor_paid,c.created_at,c.complaint,c.customer_id,
      cu.name customer_name,
      (SELECT COUNT(*) FROM consult_messages m WHERE m.consultation_id=c.id) messages
    FROM consultations c JOIN customers cu ON cu.id=c.customer_id
    WHERE c.doctor_id=? ORDER BY CASE c.status WHEN 'accepted' THEN 0 WHEN 'requested' THEN 1 ELSE 2 END, c.id DESC`).all(+id);
}
// Admin pays a doctor: the payable leaves the books as cash, and the consultations it covered are marked paid.
function settleDoctor(db, doctor_id, { from = null, to = null } = {}) {
  return db.transaction(() => {
    const d = db.prepare('SELECT * FROM doctors WHERE id=?').get(+doctor_id);
    if (!d) throw new Error('الدكتور مش موجود');
    const rows = db.prepare(`SELECT id, doctor_due FROM consultations WHERE doctor_id=? AND doctor_paid=0
      AND status IN ('accepted','closed') AND (? IS NULL OR created_at >= ?) AND (? IS NULL OR created_at < ?)`)
      .all(d.id, from || null, from || null, to || null, to || null);
    const amount = rows.reduce((a, r) => a + r.doctor_due, 0);
    if (!amount) throw new Error('مفيش مستحقات للدكتور في الفترة دي');
    post(db, 'doctor_settled', null, `doctor #${d.id} (${d.name}) settled: ${rows.length} consultation(s)`, [
      { account: 'DOCTOR_PAYABLE', debit: amount }, { account: 'CASH', credit: amount }]);
    const mark = db.prepare('UPDATE consultations SET doctor_paid=1 WHERE id=?');
    for (const r of rows) mark.run(r.id);
    return db.prepare('INSERT INTO doctor_settlements(doctor_id,amount,consultations,created_at) VALUES(?,?,?,?)')
      .run(d.id, amount, rows.length, now()).lastInsertRowid;
  })();
}
const logVoiceConfirm = (db, { customer_id, order_id, transcript, phrase, total }) => db.prepare(
  'INSERT INTO voice_confirmations(customer_id,order_id,transcript,phrase,total,created_at) VALUES(?,?,?,?,?,?)')
  .run(customer_id, order_id || null, String(transcript || ''), String(phrase || ''), total || null, now());
const voiceConfirmations = (db, customer_id = null) => db.prepare(`SELECT v.*, c.name customer_name FROM voice_confirmations v
  JOIN customers c ON c.id=v.customer_id ${customer_id ? 'WHERE v.customer_id=?' : ''} ORDER BY v.id DESC LIMIT 50`).all(...(customer_id ? [+customer_id] : []));

const doctorSettlements = (db, id = null) => db.prepare(`SELECT s.*, d.name doctor_name FROM doctor_settlements s JOIN doctors d ON d.id=s.doctor_id
  ${id ? 'WHERE s.doctor_id=?' : ''} ORDER BY s.id DESC LIMIT 50`).all(...(id ? [+id] : []));

// ---------- drivers ----------
function addDriver(db, { name, phone = null, vehicle = null, fee_per_order = 1000, active = 1 }) {
  if (!String(name || '').trim()) throw new Error('اسم السائق مطلوب');
  return db.prepare('INSERT INTO drivers(name,phone,vehicle,fee_per_order,active,created_at) VALUES(?,?,?,?,?,?)')
    .run(String(name).trim(), phone, vehicle, Math.max(0, Math.round(+fee_per_order || 0)), active ? 1 : 0, now()).lastInsertRowid;
}
const listDrivers = db => db.prepare(`SELECT d.*, u.username, u.active AS login_active,
  (SELECT COUNT(*) FROM orders o WHERE o.driver_id=d.id AND o.status='delivered') delivered,
  (SELECT COALESCE(SUM(o.driver_fee),0) FROM orders o WHERE o.driver_id=d.id AND o.status='delivered') earned
  FROM drivers d LEFT JOIN users u ON u.driver_id=d.id ORDER BY d.id`).all();
// The owner sets what a driver is paid per order, and can change it later: the fee is copied onto the
// order when it is claimed, so a change here never rewrites an order that is already running.
const setDriverFee = (db, id, fee) => {
  const d = db.prepare('SELECT id FROM drivers WHERE id=?').get(id);
  if (!d) throw new Error('المندوب مش موجود');
  if (!Number.isInteger(fee) || fee < 0 || fee > 200000) throw new Error('أجر غير صالح');
  db.prepare('UPDATE drivers SET fee_per_order=? WHERE id=?').run(fee, id);
};
const setDriverActive = (db, id, active) => {
  db.prepare('UPDATE drivers SET active=? WHERE id=?').run(active ? 1 : 0, id);
  db.prepare("UPDATE users SET active=?, token=CASE WHEN ? THEN token ELSE NULL END WHERE driver_id=?").run(active ? 1 : 0, active ? 1 : 0, id);
};
// What a driver sees: orders ready for pickup that nobody took, plus the ones he already has.
// One invoice, one driver: the driver takes the whole order, collects the invoice's cash plus the fee
// once, and every store's sub-order is delivered together. A legacy single-store order is just an
// invoice with one sub-order, so the same code path serves both.
function invoiceRows(db, where, args = []) {
  const rows = db.prepare(`SELECT COALESCE(o.group_id,o.id) gid, o.*, m.name merchant_name, m.phone merchant_phone, m.address merchant_address,
      c.name customer_name, c.phone customer_phone
    FROM orders o JOIN merchants m ON m.id=o.merchant_id JOIN customers c ON c.id=o.customer_id ${where} ORDER BY gid, o.id`).all(...args);
  const map = new Map();
  for (const r of rows) {
    if (!map.has(r.gid)) map.set(r.gid, { id: r.gid, order_ids: [], stores: [], items: [], status: 'ready', delivery_status: r.delivery_status,
      address: r.address, created_at: r.created_at, customer_name: r.customer_name, customer_phone: r.customer_phone,
      cash_due: 0, delivery_fee: 0, gross: 0, driver_fee: 0, driver_id: r.driver_id });
    const g = map.get(r.gid);
    g.order_ids.push(r.id); g.stores.push(r.merchant_name);
    g.cash_due += r.cash_due; g.delivery_fee += r.delivery_fee; g.gross += r.gross; g.driver_fee += r.driver_fee || 0;
    if (!g.delivery_status && r.delivery_status) g.delivery_status = r.delivery_status;
    for (const it of db.prepare('SELECT name,qty,unit_price,variant_label FROM order_items WHERE order_id=?').all(r.id)) g.items.push({ ...it, store: r.merchant_name });
    if (r.status !== 'ready') g.status = r.status;      // one store not ready means the invoice is not ready
  }
  return [...map.values()].map(g => ({ ...g, merchant_name: [...new Set(g.stores)].join(' · '), cash_to_collect: g.cash_due + g.delivery_fee }));
}
function driverBoard(db, driver_id) {
  // A driver's board is two questions: what is ready and unclaimed, and what is mine. Both are plain
  // queries on orders - this used to hand a WHERE clause to invoiceRows, which expects an order id, so
  // the board was always empty and no driver could ever pick up an order.
  const rows = (sql, ...args) => db.prepare(`SELECT o.*, m.name merchant_name, c.name customer_name, c.phone customer_phone
    FROM orders o JOIN merchants m ON m.id=o.merchant_id JOIN customers c ON c.id=o.customer_id ${sql}`).all(...args)
    .map(o => ({ ...o, items: db.prepare('SELECT id,name,qty,unit_price,variant_label FROM order_items WHERE order_id=?').all(o.id) }));
  const ready = rows("WHERE o.status='ready' AND o.driver_id IS NULL ORDER BY o.id");
  const mine = rows('WHERE o.driver_id=? ORDER BY o.id', driver_id);
  return { ready, mine: mine.sort((a, b) => (a.delivery_status === 'delivered') - (b.delivery_status === 'delivered') || a.id - b.id) };
}
// A group id and an order id come from two different sequences. Ask the group table which one we were handed,
// so a group call can never reach an unrelated order that happens to carry the same number.
function invoiceRows(db, gid) {
  return db.prepare('SELECT 1 x FROM order_groups WHERE id=?').get(gid)
    ? db.prepare('SELECT * FROM orders WHERE group_id=? ORDER BY id').all(gid)
    : db.prepare('SELECT * FROM orders WHERE id=?').all(gid);
}
function claimOrder(db, driver_id, gid) {
  return db.transaction(() => {
    const d = db.prepare('SELECT * FROM drivers WHERE id=? AND active=1').get(driver_id);
    if (!d) throw new Error('السائق غير متاح');
    const rows = invoiceRows(db, gid);
    if (!rows.length) throw new Error('الأوردر غير موجود');
    if (rows.some(o => o.status !== 'ready')) throw new Error('الأوردر مش جاهز للاستلام');
    if (rows.some(o => o.driver_id)) throw new Error('الأوردر اتاخد من سائق تاني');
    rows.forEach((o, i) => {
      db.prepare('UPDATE orders SET driver_id=?, driver_fee=? WHERE id=?')
        .run(driver_id, i === 0 ? d.fee_per_order : 0, o.id);   // the fee is earned once per invoice, not once per store
      advanceOrder(db, o.id, 'claimed');
    });
    db.prepare('UPDATE order_groups SET driver_id=? WHERE id=?').run(driver_id, gid);
    return { order_id: gid, driver_fee: d.fee_per_order, delivery_status: 'claimed' };
  })();
}
// The driver's own steps, on the same ladder: he cannot skip one, and a group takes every step together.
const DRIVER_FLOW = { claimed: ['picked_up'], picked_up: ['on_way'], on_way: ['delivered'] };
// One invoice is delivered all-or-nothing: every store settles inside this one transaction, so a refusal on the
// second store rolls the first one back instead of leaving the customer's single invoice half delivered.
function driverSetStatus(db, driver_id, gid, status) {
  return db.transaction(() => {
    const rows = invoiceRows(db, gid);
    if (!rows.length) throw new Error('الأوردر غير موجود');
    if (rows.some(o => o.driver_id !== driver_id)) throw new Error('الأوردر مش بتاعك');
    const cur = deliveryStage((rows.find(o => deliveryStage(o.status)) || {}).status);
    if (!(DRIVER_FLOW[cur] || []).includes(status)) throw new Error('تغيير الحالة غير مسموح');
    if (status === 'delivered') {
      for (const o of rows) completeOrderAndSettle(db, o.id);   // settles and moves the ladder in one transaction
      return { order_id: gid, delivery_status: 'delivered' };
    }
    for (const o of rows) advanceOrder(db, o.id, status);
    return { order_id: gid, delivery_status: status };
  })();
}
const driverEarnings = (db, driver_id) => db.prepare(`SELECT COUNT(*) orders, COALESCE(SUM(driver_fee),0) earned FROM orders WHERE driver_id=? AND status='delivered'`).get(driver_id);

// ---------------- consultations ----------------
const SPECIALTY_FEE = (db, id) => { const r = db.prepare('SELECT fee FROM consult_specialties WHERE id=? AND active=1').get(+id); return r ? r.fee : null; };
const listSpecialties = (db, { includeHidden = false } = {}) => db.prepare(`SELECT * FROM consult_specialties ${includeHidden ? '' : 'WHERE active=1'} ORDER BY sort, id`).all();
function setSpecialty(db, id, { fee, active, name_ar }) {
  const cur = db.prepare('SELECT * FROM consult_specialties WHERE id=?').get(+id);
  if (!cur) throw new Error('التخصص مش موجود');
  const f = fee === undefined ? cur.fee : Math.round(Number(fee) * 100);
  if (!(f >= 0)) throw new Error('سعر الاستشارة غير صالح');
  db.prepare('UPDATE consult_specialties SET fee=?, active=?, name_ar=? WHERE id=?')
    .run(f, active === undefined ? cur.active : (active ? 1 : 0), String(name_ar || cur.name_ar).trim(), +id);
}
function addSpecialty(db, { name_ar, name_en = null, fee }) {
  const n = String(name_ar || '').trim(); if (!n) throw new Error('اكتب اسم التخصص');
  const f = Math.round(Number(fee || 0) * 100); if (!(f >= 0)) throw new Error('سعر الاستشارة غير صالح');
  const sort = (db.prepare('SELECT COALESCE(MAX(sort),0) s FROM consult_specialties').get().s || 0) + 1;
  return db.prepare('INSERT INTO consult_specialties(name_ar,name_en,fee,sort) VALUES(?,?,?,?)').run(n, name_en, f, sort).lastInsertRowid;
}
// A consultation is requested and paid in one step: wallet money leaves the wallet at once, cash stays a
// due amount until the doctor (or the desk) marks it collected. Either way the fee is consultation revenue.
// The doctor's share is a cost the platform owes, posted the moment the money for the consultation is recognised,
// so the payable is never a number kept outside the books.
function postConsultDoctorShare(db, id, doctor_due) {
  if (!(doctor_due > 0)) return;
  const c = db.prepare('SELECT doctor_id FROM consultations WHERE id=?').get(id);
  post(db, 'consult_doctor_share', null, `consultation #${id}: doctor share`, [
    { account: 'CONSULT_DOCTOR_EXPENSE', debit: doctor_due }, { account: 'DOCTOR_PAYABLE', credit: doctor_due }]);
}
function requestConsultation(db, customer_id, { specialty_id, complaint, method = 'wallet' }) {
  return db.transaction(() => {
    const sp = db.prepare('SELECT * FROM consult_specialties WHERE id=? AND active=1').get(+specialty_id);
    if (!sp) throw new Error('اختار التخصص');
    const text = String(complaint || '').trim();
    if (text.length < 10) throw new Error('اكتب تفاصيل الحالة، 10 حروف على الأقل');
    if (text.length > 2000) throw new Error('الكلام طويل أوي، اختصره');
    if (!['wallet', 'cash'].includes(method)) throw new Error('اختار طريقة الدفع: من المحفظة أو كاش');
    // the fee is the owner's setting; a specialty may carry its own price and then that wins
    const fee = sp.fee > 0 ? sp.fee : setting(db, 'consult_fee');
    // paid out of cashback, the doctor gets the lower figure; paid cash, the full fee
    const doctor_due = method === 'wallet' ? Math.min(setting(db, 'consult_cashback_payout'), fee) : fee;
    let wallet_used = 0, cash_due = 0;
    if (method === 'wallet') {
      if (walletBalance(db, customer_id) < fee) throw new Error('رصيد المحفظة مش كافي. اختار الدفع كاش أو اشحن المحفظة الأول.');
      wallet_used = fee;
    } else cash_due = fee;
    const ts = now();
    const id = db.prepare(`INSERT INTO consultations(customer_id,specialty_id,specialty,complaint,status,fee,method,wallet_used,cash_due,doctor_due,created_at)
      VALUES(?,?,?,?,'requested',?,?,?,?,?,?)`).run(customer_id, sp.id, sp.name_ar, text, fee, method, wallet_used, cash_due, doctor_due, ts).lastInsertRowid;
    if (wallet_used) {
      post(db, 'consult_paid', null, `consultation #${id} (${sp.name_ar}) paid from wallet`, [
        { account: 'WALLET_LIAB', customer_id, debit: wallet_used }, { account: 'CONSULT_REVENUE', credit: wallet_used }]);
      db.prepare("INSERT INTO wallet_transactions(customer_id,order_id,type,amount,ts) VALUES(?,?,?,?,?)").run(customer_id, null, 'REDEEM', wallet_used, ts);
      postConsultDoctorShare(db, id, doctor_due);
    }
    db.prepare('INSERT INTO consult_messages(consultation_id,role,text,ts) VALUES(?,?,?,?)').run(id, 'customer', text, ts);
    return id;
  })();
}
const consultRow = (db, id) => db.prepare(`SELECT c.*, cu.name customer_name, cu.phone customer_phone FROM consultations c JOIN customers cu ON cu.id=c.customer_id WHERE c.id=?`).get(+id);
function listConsultations(db, customer_id) {
  return db.prepare(`SELECT c.id,c.specialty,c.status,c.fee,c.method,c.wallet_used,c.cash_due,c.cash_collected,c.doctor,c.created_at,c.closed_at,
      (SELECT text FROM consult_messages m WHERE m.consultation_id=c.id ORDER BY m.id DESC LIMIT 1) last_message,
      (SELECT COUNT(*) FROM consult_messages m WHERE m.consultation_id=c.id) messages
    FROM consultations c WHERE c.customer_id=? ORDER BY c.id DESC`).all(customer_id);
}
const notMine = () => Object.assign(new Error('الاستشارة مش موجودة'), { status: 404 });
const consultThread = (db, id, customer_id = null) => {
  const c = consultRow(db, id);
  if (!c || (customer_id && c.customer_id !== customer_id)) throw notMine();
  c.messages = db.prepare('SELECT id,role,text,ts FROM consult_messages WHERE consultation_id=? ORDER BY id').all(c.id);
  return c;
};
function consultMessage(db, id, role, text, { customer_id = null } = {}) {
  return db.transaction(() => {
    const c = consultRow(db, id);
    if (!c || (customer_id && c.customer_id !== customer_id)) throw notMine();
    if (c.status === 'closed' || c.status === 'cancelled') throw new Error('الاستشارة مقفولة');
    const t = String(text || '').trim();
    if (!t) throw new Error('اكتب رسالة');
    if (t.length > 2000) throw new Error('الرسالة طويلة أوي');
    db.prepare('INSERT INTO consult_messages(consultation_id,role,text,ts) VALUES(?,?,?,?)').run(c.id, role, t, now());
    // a customer writing first is what the doctor picks up; the doctor writing first accepts the case
    if (role === 'doctor' && c.status === 'requested') db.prepare("UPDATE consultations SET status='accepted', accepted_at=?, doctor=? WHERE id=?").run(now(), role === 'doctor' ? (arguments[0] || c.doctor) : c.doctor, c.id);
    return c.id;
  })();
}
function acceptConsultation(db, id, doctor, doctor_id = null) {
  const c = consultRow(db, id);
  if (!c) throw new Error('الاستشارة مش موجودة');
  if (c.status !== 'requested') throw new Error('الاستشارة اتقبلت قبل كده');
  const d = doctor_id ? db.prepare('SELECT * FROM doctors WHERE id=?').get(+doctor_id) : null;
  const name = d ? d.name : (String(doctor || '').trim() || 'دكتور متخصص');
  db.prepare("UPDATE consultations SET status='accepted', accepted_at=?, doctor=?, doctor_id=? WHERE id=?").run(now(), name, d ? d.id : null, c.id);
  db.prepare('INSERT INTO consult_messages(consultation_id,role,text,ts) VALUES(?,?,?,?)')
    .run(c.id, 'system', `قبل الاستشارة ${name}`, now());
}
function closeConsultation(db, id) {
  const c = consultRow(db, id);
  if (!c) throw new Error('الاستشارة مش موجودة');
  if (['closed', 'cancelled'].includes(c.status)) throw new Error('الاستشارة مقفولة بالفعل');
  db.prepare("UPDATE consultations SET status='closed', closed_at=? WHERE id=?").run(now(), c.id);
}
function collectConsultCash(db, id) {
  return db.transaction(() => {
    const c = consultRow(db, id);
    if (!c) throw new Error('الاستشارة مش موجودة');
    if (!c.cash_due) throw new Error('الاستشارة مدفوعة من المحفظة، مفيش كاش');
    if (c.cash_collected) throw new Error('الكاش اتسجل قبل كده');
    post(db, 'consult_cash', null, `consultation #${c.id} (${c.specialty}) cash collected`, [
      { account: 'CASH', debit: c.cash_due }, { account: 'CONSULT_REVENUE', credit: c.cash_due }]);
    postConsultDoctorShare(db, c.id, c.doctor_due);
    db.prepare('UPDATE consultations SET cash_collected=1 WHERE id=?').run(c.id);
  })();
}
// Cancelling gives the money back the way it came: wallet back to the wallet, collected cash back out of the till.
function cancelConsultation(db, id, { customer_id = null } = {}) {
  return db.transaction(() => {
    const c = consultRow(db, id);
    if (!c || (customer_id && c.customer_id !== customer_id)) throw notMine();
    if (c.status === 'cancelled') throw new Error('الاستشارة ملغية بالفعل');
    if (c.wallet_used) {
      post(db, 'consult_refund', null, `consultation #${c.id}: cancelled, wallet refunded`, [
        { account: 'CONSULT_REVENUE', debit: c.wallet_used }, { account: 'WALLET_LIAB', customer_id: c.customer_id, credit: c.wallet_used }]);
      db.prepare("INSERT INTO wallet_transactions(customer_id,order_id,type,amount,ts) VALUES(?,?,?,?,?)").run(c.customer_id, null, 'EARN', c.wallet_used, now());
    }
    if (c.cash_collected) post(db, 'consult_refund_cash', null, `consultation #${c.id}: cancelled, cash refunded`, [
      { account: 'CONSULT_REVENUE', debit: c.cash_due }, { account: 'CASH', credit: c.cash_due }]);
    if (c.doctor_due > 0 && (c.wallet_used || c.cash_collected)) post(db, 'consult_doctor_share_reverse', null,
      `consultation #${c.id}: cancelled, doctor share reversed`, [
      { account: 'DOCTOR_PAYABLE', debit: c.doctor_due }, { account: 'CONSULT_DOCTOR_EXPENSE', credit: c.doctor_due }]);
    db.prepare("UPDATE consultations SET status='cancelled', closed_at=? WHERE id=?").run(now(), c.id);
  })();
}
// What a doctor sees before a case is his: which specialty, what it costs, how long it has waited, and the
// customer's first name. The case text stays with the customer until a doctor has taken it.
const queueConsults = db => db.prepare(`SELECT c.id, c.specialty, c.status, c.method, c.fee, c.created_at, cu.name customer_name,
    (SELECT COUNT(*) FROM consult_messages m WHERE m.consultation_id=c.id) messages
  FROM consultations c JOIN customers cu ON cu.id=c.customer_id WHERE c.status='requested' ORDER BY c.id`).all()
  .map(c => ({ ...c, customer_name: String(c.customer_name || '').trim().split(/\s+/)[0] }));
const openConsults = db => db.prepare(`SELECT c.*, cu.name customer_name, cu.phone customer_phone,
    (SELECT COUNT(*) FROM consult_messages m WHERE m.consultation_id=c.id) messages
  FROM consultations c JOIN customers cu ON cu.id=c.customer_id
  WHERE c.status IN ('requested','accepted') ORDER BY CASE c.status WHEN 'requested' THEN 0 ELSE 1 END, c.id DESC`).all();

// ---------- pickup: the customer collects the order himself, against a one-use code ----------
// He asked for the same shape as the offer code screen: a code and a barcode on the customer's phone,
// the cashier types it, it works once, and the validity is written on it.
const PICKUP_CODE_DAYS = 7;
function newPickupCode(db) {
  for (let i = 0; i < 40; i++) {
    const code = String(Math.floor(100000 + Math.random() * 900000));
    const clash = db.prepare('SELECT 1 FROM orders WHERE pickup_code=? AND pickup_code_used_at IS NULL').get(code);
    if (!clash) return code;
  }
  throw new Error('مش قادر أطلع كود استلام، جرّب تاني');
}
// The code is valid until it is used, and for seven days from the order. The card shows the date.
const pickupValidUntil = o => (o && o.created_at ? new Date(Date.parse(o.created_at) + PICKUP_CODE_DAYS * 864e5).toISOString() : null);
function attachPickupCode(db, order_id) {
  const code = newPickupCode(db);
  db.prepare('UPDATE orders SET pickup_code=? WHERE id=?').run(code, order_id);
  return code;
}
// The cashier at the shop types the code off the customer's phone. It must be this shop's order, still open,
// not used yet and inside its validity. Handing it over is what makes it delivered: the cashback lands here.
function verifyPickupCode(db, { merchant_id = null, code = '' } = {}) {
  const c = String(code || '').replace(/\s+/g, '');
  if (!/^\d{6}$/.test(c)) throw new Error('كود الاستلام ٦ أرقام');
  const o = db.prepare('SELECT o.*, m.name merchant_name FROM orders o JOIN merchants m ON m.id=o.merchant_id WHERE o.pickup_code=?').get(c);
  if (!o) throw new Error('الكود ده مش موجود. راجع الأرقام مع العميل');
  if (merchant_id && o.merchant_id !== +merchant_id) throw new Error('الكود ده مش لمحلّك');
  if (o.pickup_code_used_at) throw new Error('الكود ده اتستخدم قبل كده، والأوردر اتسلّم');
  rxGate(db, o);
  if (o.status === 'cancelled') throw new Error('الأوردر ده ملغي، مفيش استلام');
  if (o.status === 'delivered') throw new Error('الأوردر ده متسلّم بالفعل');
  if (o.pickup_code_used_at === null && pickupValidUntil(o) && pickupValidUntil(o) < now()) throw new Error('الكود ده انتهت صلاحيته');
  db.prepare('UPDATE orders SET pickup_code_used_at=? WHERE id=?').run(now(), o.id);
  completeOrderAndSettle(db, o.id);
  const after = db.prepare('SELECT * FROM orders WHERE id=?').get(o.id);
  return { order_id: after.id, merchant_name: o.merchant_name, gross: after.gross, wallet_used: after.wallet_used,
    cash_due: after.cash_due, cashback: after.cashback, pickup_code_used_at: after.pickup_code_used_at };
}

// ---------- offers: a discount at the counter, and a commission we are owed for it ----------
const OFFER_STATUS_AR = { draft: 'مسودة', live: 'شغال', paused: 'موقوف', ended: 'خلص' };
const offerDiscount = (o, full) => o.discount_kind === 'percent'
  ? Math.min(pct(full, o.discount_value), full)                 // percent is kept in basis points
  : Math.min(o.discount_value, full);                           // fixed is kept in piasters
// His rule: the commission is on the full price before the discount, because the customer's money never
// passes through us. 500 with 20% off is still 75 at 15%, and the shop keeps 400 - 75 = 325.
const offerCommission = (o, full) => pct(full, o.commission_bp);

function createOffer(db, merchant_id, d = {}) {
  return db.transaction(() => {
    const m = db.prepare('SELECT * FROM merchants WHERE id=? AND active=1').get(+merchant_id);
    if (!m) throw new Error('المتجر مش موجود');
    const title = String(d.title || '').trim();
    if (title.length < 3) throw new Error('اكتب عنوان العرض');
    const kind = d.discount_kind === 'fixed' ? 'fixed' : 'percent';
    const value = Math.round(+d.discount_value || 0);
    if (!(value > 0)) throw new Error('الخصم لازم يكون أكبر من صفر');
    if (kind === 'percent' && value > 10000) throw new Error('الخصم مش ممكن يزيد عن ١٠٠٪');
    const starts = String(d.starts_at || now());
    const ends = String(d.ends_at || starts);
    if (!(Date.parse(ends) > Date.parse(starts))) throw new Error('نهاية العرض لازم تكون بعد بدايته');
    const cap = Math.max(0, Math.round(+d.cap || 0));
    // His rule: an offer pays 5% like any order, on the full bill before the discount, and it is not
    // stacked on the shop's sales commission because the shop already cut its own price.
    // The rate lives in settings so he can change it without touching code; an offer may still carry its own.
    const bp = d.commission_bp != null ? Math.round(+d.commission_bp) : setting(db, 'offer_commission_bp');
    const id = db.prepare(`INSERT INTO offers(merchant_id,title,description,discount_kind,discount_value,terms,branch,category,
        starts_at,ends_at,cap,commission_bp,status,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,'draft',?)`)
      .run(m.id, title, d.description || null, kind, value, d.terms || null, d.branch || m.address || null,
        d.category || null, starts, ends, cap, bp, now()).lastInsertRowid;
    return id;
  })();
}
function getOffer(db, id) { return db.prepare('SELECT * FROM offers WHERE id=?').get(+id); }
function publishOffer(db, id, merchant_id = null) {
  const o = getOffer(db, id);
  if (!o) throw new Error('العرض مش موجود');
  if (merchant_id && o.merchant_id !== +merchant_id) throw new Error('العرض ده مش بتاعك');
  if (o.status === 'live') return o.id;
  db.prepare("UPDATE offers SET status='live', published_at=? WHERE id=?").run(now(), o.id);
  return o.id;
}
function setOfferStatus(db, id, status, merchant_id = null) {
  const o = getOffer(db, id); if (!o) throw new Error('العرض مش موجود');
  if (merchant_id && o.merchant_id !== +merchant_id) throw new Error('العرض ده مش بتاعك');
  if (!['draft', 'live', 'paused', 'ended'].includes(status)) throw new Error('حالة غير معروفة');
  db.prepare('UPDATE offers SET status=? WHERE id=?').run(status, o.id); return o.id;
}
// what the customer sees: live, inside its window, and not used up
function listOffers(db, { merchant_id = null, live_only = false, at = null } = {}) {
  const t = at || now();
  let rows = db.prepare(`SELECT o.*, m.name merchant_name, m.emoji, m.address merchant_address, m.phone merchant_phone, m.sector
    FROM offers o JOIN merchants m ON m.id=o.merchant_id WHERE m.active=1`).all();
  if (merchant_id) rows = rows.filter(r => r.merchant_id === +merchant_id);
  if (live_only) rows = rows.filter(r => r.status === 'live' && r.starts_at <= t && r.ends_at >= t && (!r.cap || r.used < r.cap));
  return rows;
}
function offerCodes(db, { offer_id = null, customer_id = null, status = null } = {}) {
  let q = 'SELECT c.*, o.title, o.merchant_id, m.name merchant_name FROM offer_codes c JOIN offers o ON o.id=c.offer_id JOIN merchants m ON m.id=o.merchant_id WHERE 1=1';
  const a = [];
  if (offer_id) { q += ' AND c.offer_id=?'; a.push(+offer_id); }
  if (customer_id) { q += ' AND c.customer_id=?'; a.push(+customer_id); }
  if (status) { q += ' AND c.status=?'; a.push(status); }
  return db.prepare(q + ' ORDER BY c.id DESC').all(...a);
}
const newCode = () => 'CL' + Array.from({ length: 8 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 32)]).join('');
// A customer asks for the code: one live code per customer per offer, so a second tap does not eat the cap.
function issueOfferCode(db, offer_id, customer_id) {
  return db.transaction(() => {
    const o = getOffer(db, offer_id);
    if (!o) throw new Error('العرض مش موجود');
    if (o.status !== 'live') throw new Error('العرض مش شغال دلوقتي');
    const t = now();
    if (t < o.starts_at) throw new Error('العرض لسه مبدأش');
    if (t > o.ends_at) throw new Error('العرض خلص');
    if (o.cap && o.used >= o.cap) throw new Error('العرض خلصت كميته');
    const have = db.prepare("SELECT * FROM offer_codes WHERE offer_id=? AND customer_id=? AND status='issued'").get(o.id, +customer_id);
    if (have) return have;
    const code = newCode();
    const id = db.prepare("INSERT INTO offer_codes(offer_id,customer_id,code,status,issued_at) VALUES(?,?,?,'issued',?)")
      .run(o.id, +customer_id, code, t).lastInsertRowid;
    return db.prepare('SELECT * FROM offer_codes WHERE id=?').get(id);
  })();
}
// The shop types the code and the bill. The discount comes from the offer, the customer pays the rest, and
// the commission is booked on the full price. A second use, an expired code or a used-up offer is refused.
function redeemOfferCode(db, code, { bill_full, merchant_id = null, redeemed_by = null } = {}) {
  return db.transaction(() => {
    const c = db.prepare('SELECT * FROM offer_codes WHERE code=?').get(String(code || '').trim().toUpperCase());
    if (!c) throw new Error('الكود مش موجود');
    if (c.status === 'redeemed') throw new Error('الكود ده اتستخدم قبل كده');
    if (c.status !== 'issued') throw new Error('الكود ده مش صالح');
    const o = getOffer(db, c.offer_id);
    if (!o || o.status !== 'live') throw new Error('العرض مش شغال');
    if (merchant_id && o.merchant_id !== +merchant_id) throw new Error('العرض ده مش بتاعك');
    const t = now();
    if (t > o.ends_at) throw new Error('العرض خلص');
    if (t < o.starts_at) throw new Error('العرض لسه مبدأش');
    const full = Math.round(+bill_full || 0);
    if (!(full > 0)) throw new Error('اكتب قيمة الفاتورة');
    const discount = offerDiscount(o, full);
    const paid = full - discount;
    const commission = offerCommission(o, full);
    db.prepare(`UPDATE offer_codes SET status='redeemed', redeemed_at=?, bill_full=?, discount=?, bill_paid=?, commission=?, redeemed_by=? WHERE id=?`)
      .run(t, full, discount, paid, commission, redeemed_by, c.id);
    db.prepare('UPDATE offers SET used=used+1 WHERE id=?').run(o.id);
    const after = getOffer(db, o.id);
    if (after.cap && after.used >= after.cap) db.prepare("UPDATE offers SET status='ended' WHERE id=?").run(o.id);
    if (commission > 0) post(db, 'offer_redeemed', null, `offer #${o.id} (${o.title}) redeemed: ${full / 100} bill, ${discount / 100} off, commission ${commission / 100}`, [
      { account: 'OFFER_RECEIVABLE', merchant_id: o.merchant_id, debit: commission },
      { account: 'OFFER_COMMISSION_REVENUE', merchant_id: o.merchant_id, credit: commission }]);
    return db.prepare('SELECT * FROM offer_codes WHERE id=?').get(c.id);
  })();
}
// The shop settles what it owes: in the app, or in cash at the shop recorded by an admin.
function settleOfferCommission(db, merchant_id, { method = 'cash_at_shop', reference = null, note = null } = {}) {
  return db.transaction(() => {
    const rows = db.prepare('SELECT * FROM offer_codes WHERE status=? AND settled=0 AND commission>0 AND offer_id IN (SELECT id FROM offers WHERE merchant_id=?)')
      .all('redeemed', +merchant_id);
    const amount = rows.reduce((a, r) => a + r.commission, 0);
    if (!amount) throw new Error('مفيش مستحقات عروض على المتجر ده');
    if (!['instapay', 'vodafone_cash', 'cash_at_shop', 'wallet'].includes(method)) throw new Error('طريقة دفع غير معروفة');
    const sid = db.prepare('INSERT INTO offer_settlements(merchant_id,amount,redemptions,method,reference,created_at,note) VALUES(?,?,?,?,?,?,?)')
      .run(+merchant_id, amount, rows.length, method, reference, now(), note).lastInsertRowid;
    post(db, 'offer_settled', null, `offer commission settled by merchant #${merchant_id}: ${amount / 100} via ${method}`, [
      { account: 'CASH', debit: amount }, { account: 'OFFER_RECEIVABLE', merchant_id: +merchant_id, credit: amount }]);
    const mark = db.prepare('UPDATE offer_codes SET settled=1, settlement_id=? WHERE id=?');
    for (const r of rows) mark.run(sid, r.id);
    return { id: sid, amount, redemptions: rows.length };
  })();
}
// What one shop owes us and what it has already paid: the admin screen reads this.
function offerAccount(db, merchant_id = null) {
  const where = merchant_id ? 'WHERE o.merchant_id=?' : '';
  const a = merchant_id ? [+merchant_id] : [];
  const rows = db.prepare(`SELECT o.merchant_id, m.name merchant_name, COUNT(c.id) redemptions,
      COALESCE(SUM(c.bill_full),0) bills, COALESCE(SUM(c.discount),0) discounts, COALESCE(SUM(c.commission),0) commission,
      COALESCE(SUM(CASE WHEN c.settled=1 THEN c.commission ELSE 0 END),0) settled,
      COALESCE(SUM(CASE WHEN c.settled=0 THEN c.commission ELSE 0 END),0) outstanding
    FROM offers o JOIN merchants m ON m.id=o.merchant_id LEFT JOIN offer_codes c ON c.offer_id=o.id AND c.status='redeemed'
    ${where} GROUP BY o.merchant_id ORDER BY outstanding DESC`).all(...a);
  return rows;
}

function treasury(db) {
  const cash = balance(db, 'CASH'), wallets = balance(db, 'WALLET_LIAB'), hold = balance(db, 'ORDER_HOLD'), payable = balance(db, 'MERCHANT_PAYABLE');
  const commission = balance(db, 'COMMISSION_REVENUE'), cashback = balance(db, 'CASHBACK_EXPENSE');
  const sub = balance(db, 'SUBSCRIPTION_REVENUE'), fees = balance(db, 'DELIVERY_FEE_REVENUE');
  const consult = balance(db, 'CONSULT_REVENUE'), consultCost = balance(db, 'CONSULT_DOCTOR_EXPENSE'), doctorPayable = balance(db, 'DOCTOR_PAYABLE');
  const offerRevenue = balance(db, 'OFFER_COMMISSION_REVENUE'), receivable = balance(db, 'OFFER_RECEIVABLE');
  const merchantReceivable = balance(db, 'MERCHANT_RECEIVABLE');   // return cash a shop collected and owes back
  const merchantDue = merchantCashDue(db);
  const driverExpense = balance(db, 'DRIVER_FEE_EXPENSE'), driverPayable = balance(db, 'DRIVER_PAYABLE');
  const profit = commission + offerRevenue - cashback;   // merchant commissions, offer commissions, less cashback
  const retained = profit + sub + fees + consult - consultCost - driverExpense;   // retained incl. delivery and consultation revenue, net of driver fees
  const unverified = db.prepare("SELECT COALESCE(SUM(price),0) p FROM pack_purchases WHERE status='active' AND verified=0").get().p; // claimed transfers not yet confirmed
  const dr = db.prepare('SELECT COALESCE(SUM(debit),0) d, COALESCE(SUM(credit),0) c FROM lines').get();
  const owed = wallets + hold + payable + driverPayable + doctorPayable + retained;
  // an unpaid offer commission is money owed to us, not money we have: it covers part of what we owe,
  // and it disappears from here the moment the shop settles.
  return { cash, wallets, hold, payable, profit, commission, cashback_issued: cashback, subscription_revenue: sub, delivery_fee_revenue: fees, retained,
    offer_revenue: offerRevenue, offer_receivable: receivable, merchant_receivable: merchantReceivable,
    assets: cash + receivable + merchantReceivable,
    driver_payable: driverPayable, driver_expense: driverExpense, consult_revenue: consult,
    consult_doctor_expense: consultCost, doctor_payable: doctorPayable,
    merchant_cash_due: merchantDue.total, merchant_cash_due_components: merchantDue,
    wallet_covered: cash + merchantDue.total >= wallets + hold,
    coverage_note: 'تغطية أرصدة العملاء = الكاش في الخزنة + المستحق على المحلات. الجزء المستحق على المحلات جزء من التغطية لحد ما المحل يورّده أو يتخصم من تسويته.',
    required: owed, unverified_pack_cash: unverified, covered: cash + receivable + merchantReceivable >= owed, spec_covered: cash + merchantDue.total >= wallets + hold + retained, // spec form: cash >= wallet liabilities (+ retained). unverified_pack_cash is part of cash and of retained revenue, flagged until verified
    surplus: cash + receivable + merchantReceivable - owed, equation_ok: cash + receivable + merchantReceivable === owed, books_balanced: dr.d === dr.c };
}
// The rows behind the savings meter: one line per order, cashback and delivery saving, so the number on the
// screen can be pointed at and found in the ledger. It counts what was actually earned on delivered orders,
// never a quote for a basket that has not been ordered.
function savingsLedger(db, customer_id, { limit = 60 } = {}) {
  const rows = db.prepare('SELECT order_id, kind, amount, ts FROM savings_ledger WHERE customer_id=? ORDER BY ts DESC, id DESC LIMIT ?')
    .all(customer_id, +limit);
  const by = new Map();
  for (const r of rows) {
    if (!by.has(r.order_id)) by.set(r.order_id, { order_id: r.order_id, ts: r.ts, cashback: 0, delivery: 0 });
    const e = by.get(r.order_id);
    if (r.kind === 'CASHBACK') e.cashback += r.amount; else e.delivery += r.amount;
  }
  return [...by.values()].map(e => ({ ...e, total: e.cashback + e.delivery }));
}
// ---- shop onboarding: a login per shop, and the seed shops as an archivable group ----
// The password is generated here and handed back once; only its hash is stored.
const PW_ALPHABET = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const genPassword = (n = 12) => Array.from(crypto.randomBytes(n), b => PW_ALPHABET[b % PW_ALPHABET.length]).join('');
function resetShopLogin(db, merchant_id) {
  const m = db.prepare('SELECT id,name FROM merchants WHERE id=?').get(merchant_id); if (!m) throw new Error('المتجر غير موجود');
  const password = genPassword();
  const u = db.prepare("SELECT id,username FROM users WHERE role='merchant' AND merchant_id=? ORDER BY id LIMIT 1").get(merchant_id);
  if (u) { db.prepare('UPDATE users SET pass_hash=?, token=NULL, active=1 WHERE id=?').run(hashPw(password), u.id); return { username: u.username, password }; }
  let username = 'shop' + merchant_id;
  while (db.prepare('SELECT 1 FROM users WHERE username=?').get(username)) username += 'x';
  addUser(db, { role: 'merchant', name: m.name, username, password, merchant_id });
  return { username, password };
}
// A shop applies from a public form. The application is one row: no shop, no login, nothing a customer can see,
// until the owner approves it and the login is handed over once.
function applyMerchant(db, d = {}) {
  const name = String(d.name || '').trim();
  if (name.length < 3) throw new Error('اكتب اسم المحل');
  if (!SECTORS[d.sector]) throw new Error('اختار نوع المحل');
  const phone = String(d.phone || '').trim();
  if (!/^01\d{9}$/.test(phone)) throw new Error('رقم الموبايل لازم يبدأ بـ 01 ويكون ١١ رقم');
  if (db.prepare("SELECT 1 x FROM merchant_applications WHERE phone=? AND status='pending'").get(phone))
    throw new Error('فيه طلب بالرقم ده مستني الرد بالفعل');
  const id = db.prepare(`INSERT INTO merchant_applications(name,sector,kind,fulfilment,collection_mode,phone,address,note,status,created_at)
    VALUES(?,?,?,?,?,?,?,?,'pending',?)`).run(name, d.sector, d.kind === 'online' ? 'online' : 'local',
    d.fulfilment === 'COLLECTED' ? 'COLLECTED' : 'DELIVERED', d.collection_mode === 'MERCHANT_COLLECTED' ? 'MERCHANT_COLLECTED' : 'PLATFORM_COLLECTED',
    phone, String(d.address || '').trim() || null, String(d.note || '').trim() || null, now()).lastInsertRowid;
  return { id, status: 'pending' };
}
function listApplications(db, status = 'pending') {
  const rows = status === 'all' ? db.prepare('SELECT * FROM merchant_applications ORDER BY id DESC').all()
    : db.prepare('SELECT * FROM merchant_applications WHERE status=? ORDER BY id DESC').all(status);
  return rows.map(a => ({ ...a, sector_ar: SECTORS[a.sector] ? SECTORS[a.sector].ar : a.sector }));
}
// Approving is one transaction: the shop, its own login (returned once), and the application marked decided.
// Refusing writes the decision and creates nothing at all.
function decideApplication(db, id, action, opts = {}) {
  return db.transaction(() => {
    const a = db.prepare('SELECT * FROM merchant_applications WHERE id=?').get(+id);
    if (!a) throw new Error('الطلب مش موجود');
    if (a.status !== 'pending') throw new Error('الطلب ده اتحسم قبل كده');
    if (action === 'refuse') {
      db.prepare("UPDATE merchant_applications SET status='refused', decided_at=? WHERE id=?").run(now(), a.id);
      return { status: 'refused' };
    }
    if (action !== 'approve') throw new Error('قرار غير معروف');
    const mid = addMerchant(db, { name: a.name, sector: a.sector, kind: a.kind, fulfilment: a.fulfilment, collection_mode: a.collection_mode,
      phone: a.phone, address: a.address, commission_bp: opts.commission_bp, cashback_bp: opts.cashback_bp, emoji: opts.emoji || '🏪' });
    const login = resetShopLogin(db, mid);
    db.prepare("UPDATE merchant_applications SET status='approved', decided_at=?, merchant_id=? WHERE id=?").run(now(), mid, a.id);
    return { status: 'approved', merchant_id: mid, login };
  })();
}
// Archive, never delete: the seed shops go inactive (hidden from customers, logins off) and come back with one
// call. Only is_demo shops are ever touched, so a real shop cannot be hit by this.
function archiveDemo(db) {
  return db.transaction(() => {
    const ids = db.prepare('SELECT id FROM merchants WHERE is_demo=1 AND archived_at IS NULL').all().map(r => r.id), ts = now();
    for (const id of ids) {
      db.prepare('UPDATE merchants SET active=0, archived_at=? WHERE id=? AND is_demo=1').run(ts, id);
      db.prepare("UPDATE users SET active=0, token=NULL WHERE role='merchant' AND merchant_id=?").run(id);
    }
    return { archived: ids.length };
  })();
}
function restoreDemo(db) {
  return db.transaction(() => {
    const ids = db.prepare('SELECT id FROM merchants WHERE is_demo=1 AND archived_at IS NOT NULL').all().map(r => r.id);
    for (const id of ids) {
      db.prepare('UPDATE merchants SET active=1, archived_at=NULL WHERE id=? AND is_demo=1').run(id);
      db.prepare("UPDATE users SET active=1 WHERE role='merchant' AND merchant_id=?").run(id);
    }
    return { restored: ids.length };
  })();
}
const demoStatus = db => ({ demo_shops: db.prepare('SELECT COUNT(*) n FROM merchants WHERE is_demo=1').get().n,
  archived: db.prepare('SELECT COUNT(*) n FROM merchants WHERE is_demo=1 AND archived_at IS NOT NULL').get().n,
  real_shops: db.prepare('SELECT COUNT(*) n FROM merchants WHERE is_demo=0').get().n });
// Cross-check: wallet_transactions (+ held) must equal ledger wallet liabilities, per customer.
function walletConsistency(db) {
  return db.prepare('SELECT id FROM customers').all().every(c => {
    const t = db.prepare("SELECT COALESCE(SUM(CASE type WHEN 'EARN' THEN amount WHEN 'REFUND' THEN amount ELSE -amount END),0) b FROM wallet_transactions WHERE customer_id=?").get(c.id).b;
    return t === walletBalance(db, c.id) + balance(db, 'ORDER_HOLD', { customer_id: c.id });
  });
}

// ---------- reference band: the market reading that sits behind a merchant's own price ----------
// It is never a sale price and never reaches a customer. How long a reading stays visible belongs to its
// source: poultry is quoted twice a week and goes stale in four days, eggs move daily and go stale in two,
// meat and fish come weekly and last ten. His rule stands either way: a number never looks fresher than it
// is, and a blank beats a wrong one.
const REFERENCE_LIFE_DAYS = { 'لحوم': 10, 'أسماك': 10, 'دواجن': 4, 'بيض': 2 };
// Vegetables and fruit are out on purpose: those wait for the merchant's own list, not a newspaper roundup.
const REFERENCE_CATEGORIES = ['لحوم', 'دواجن', 'بيض', 'أسماك'];
// Where each category's reading comes from, and how often. Printed on the tab so the merchant can judge it.
const REFERENCE_SOURCES = [
  { category: 'دواجن', source_ar: 'المصري اليوم - أسعار الفراخ بأسواق المنيا', cadence_ar: 'مرتين في الأسبوع', life_days: 4 },
  { category: 'بيض', source_ar: 'بورصة البيض (سعر بورصة، مش سعر محل في المنيا)', cadence_ar: 'يوميًا', life_days: 2 },
  { category: 'لحوم', source_ar: 'الوفد - أسعار اللحوم بالمنيا', cadence_ar: 'كل أسبوع', life_days: 10 },
  { category: 'أسماك', source_ar: 'الوفد - أسعار الأسماك بالمنيا', cadence_ar: 'كل أسبوع', life_days: 10 },
];
const refLifeDays = row => Number(row && row.max_age_days) > 0 ? Number(row.max_age_days) : (REFERENCE_LIFE_DAYS[row && row.category] || 4);

function referenceDays(fromDate, toDate) {
  const a = Date.parse(fromDate + 'T00:00:00Z'), b = Date.parse(toDate + 'T00:00:00Z');
  if (!(a === a) || !(b === b)) return null;
  return Math.round((b - a) / 864e5);
}
// What a merchant or the admin sees: the current readings, or every reading for an audit.
function referenceItems(db, { includeExpired = false, today = cairoDay().date } = {}) {
  const rows = db.prepare('SELECT * FROM reference_prices ORDER BY category, name_ar').all();
  const all = rows.map(r => {
    const age = referenceDays(r.read_date, today);
    const life = refLifeDays(r);
    return { ...r, age_days: age, life_days: life, expired: age === null || age > life };
  });
  return {
    policy: { today,
      // per-source life, printed on the tab: a ten-day meat reading and a four-day poultry reading are both
      // honest as long as each says its own date and its own limit
      sources: REFERENCE_SOURCES,
      // when the newest reading was taken, so the screen can say why the band is empty without showing a price
      last_read_date: rows.length ? rows.map(r => r.read_date).sort().pop() : null,
      note_ar: 'سعر مرجعي من السوق، مش سعر بيع. كل قراءة بتفضل ظاهرة لحد ما تنتهي مدتها حسب مصدرها، وبتتشال بعد كده من غير ما نعرض رقم قديم.' },
    items: includeExpired ? all : all.filter(i => !i.expired),
    // The items the band covers whose reading has lapsed: name and unit only, never the old number, so a
    // merchant still knows what the band tracks and can set their own price while the reading is missing.
    tracked: includeExpired ? [] : all.filter(i => i.expired).map(i => ({ item_key: i.item_key, name_ar: i.name_ar, category: i.category, unit: i.unit, last_read_date: i.read_date, life_days: i.life_days, product_id: i.product_id })),
    expired_count: all.filter(i => i.expired).length,
  };
}
// Loading a reading. Every row must carry its own source and the day it was read; anything that does not is
// refused rather than guessed, and a category outside the four is refused too.
function upsertReference(db, rows) {
  const ins = db.prepare(`INSERT INTO reference_prices(item_key,name_ar,category,unit,price,price_low,price_high,basis,
      source_name,source_url,read_date,confidence,geography,max_age_days,kind_ar,created_at)
    VALUES(@item_key,@name_ar,@category,@unit,@price,@price_low,@price_high,@basis,@source_name,@source_url,@read_date,@confidence,@geography,@max_age_days,@kind_ar,@created_at)
    ON CONFLICT(item_key) DO UPDATE SET name_ar=excluded.name_ar, category=excluded.category, unit=excluded.unit, price=excluded.price,
      price_low=excluded.price_low, price_high=excluded.price_high, basis=excluded.basis, source_name=excluded.source_name,
      source_url=excluded.source_url, read_date=excluded.read_date, confidence=excluded.confidence, geography=excluded.geography,
      max_age_days=excluded.max_age_days, kind_ar=excluded.kind_ar`);
  const out = { loaded: 0, refused: [] };
  const run = db.transaction(() => {
    for (const r of rows) {
      const key = String(r.item_key || r.id || '').trim();
      const name = String(r.name_ar || '').trim();
      const cat = String(r.category || '').trim();
      const egp = Number(r.price_egp);
      const why = !key ? 'no item_key'
        : !name ? 'no Arabic name'
        : !REFERENCE_CATEGORIES.includes(cat) ? 'category outside meat, poultry, eggs, fish: ' + cat
        : !(egp > 0) ? 'no price'
        : !String(r.source_name || '').trim() ? 'no source'
        : !/^https?:\/\//.test(String(r.source_url || '')) ? 'no source link'
        : !/^\d{4}-\d{2}-\d{2}$/.test(String(r.read_date || '')) ? 'no read date'
        : null;
      if (why) { out.refused.push({ item_key: key || name || '?', why }); continue; }
      const p = v => (v === null || v === undefined || v === '' || !(Number(v) > 0)) ? null : Math.round(Number(v) * 100);
      ins.run({ item_key: key, name_ar: name, category: cat, unit: String(r.unit || 'كيلو'), price: Math.round(egp * 100),
        price_low: p(r.price_low), price_high: p(r.price_high), basis: r.basis || null,
        source_name: String(r.source_name).trim(), source_url: String(r.source_url).trim(), read_date: String(r.read_date),
        confidence: r.confidence || null, geography: r.geography || null,
        max_age_days: Number(r.max_age_days) > 0 ? Math.round(Number(r.max_age_days)) : null,
        kind_ar: r.kind_ar ? String(r.kind_ar).trim() : null, created_at: now() });
      out.loaded++;
    }
  });
  run();
  return out;
}
// The merchant's own price for the item the reading is about. That price is what a customer sees; the band
// stays behind it, for the merchant and the admin only.
function referenceApprove(db, merchant_id, { item_key, product_id, price_egp }) {
  const item = db.prepare('SELECT * FROM reference_prices WHERE item_key=?').get(String(item_key || ''));
  if (!item) throw Object.assign(new Error('البند المرجعي مش موجود'), { status: 404 });
  const pid = +product_id;
  if (!db.prepare('SELECT 1 x FROM store_products WHERE merchant_id=? AND product_id=?').get(merchant_id, pid)) throw Object.assign(new Error('المنتج مش في متجرك'), { status: 403 });
  const price = Math.round(Number(price_egp) * 100);
  if (!(price > 0)) throw Object.assign(new Error('السعر غير صالح'), { status: 400 });
  const base = db.prepare('SELECT price FROM products WHERE id=?').get(pid).price;
  db.prepare('UPDATE store_products SET price=? WHERE merchant_id=? AND product_id=?').run(price === base ? null : price, merchant_id, pid);
  db.prepare('UPDATE reference_prices SET product_id=? WHERE item_key=?').run(pid, item.item_key);
  return { item_key: item.item_key, product_id: pid, approved_price: price };
}

module.exports = {
  packLabel, referenceItems, upsertReference, referenceApprove, REFERENCE_LIFE_DAYS, REFERENCE_SOURCES, REFERENCE_CATEGORIES, storeGrid, storeShelfPage, GRID_TILES, SECTORS, DEFAULT_SETTINGS, createGroupOrder, listSynonyms, loadSynonymMap, addSynonym, removeSynonym, DEFAULT_TEXT_SETTINGS, pct, open, setting, setSetting, tsetting, setTsetting,
  setUnits, isUnitVariant, splitName, backfillNames, addUser, registerCustomer, setCustomerStatus, deleteCustomer, setCustomerPassword, pendingCustomers, PHONE_RE, userLogin, userByToken, userByLogin, setUserActive, listUsers, migrateUsers, addDriver, listDrivers, setDriverActive, setDriverFee, driverBoard, claimOrder, driverSetStatus, driverEarnings, addPrescription, listPrescriptions, quotePrescription, confirmPrescriptionQuote, setStoreRx, isControlled, markControlled, post, balance, walletBalance, addCustomer, addStaff, staffLogin, addMerchant, updateMerchant, addProduct, storeProducts, storeProduct, variantsFor, withVariants, setVariants, variantLabel, unitPrice, storeSections, saveSections, selectProducts, unselectProducts,
  openingWallet, createOrder, placeOrder: createOrder, verifyOrderPayment, PAY_METHODS, setOrderStatus, acceptOrder, rxGate, confirmRx, completeOrderAndSettle, deliverOrder: completeOrderAndSettle, cancelOrder, buyDeliveryPack, verifyPack, revokePack, useDeliveryPass, returnDeliveryPass,
  noDelivery, deliveryFor, shopCollects, walletCap, KINDS, FULFILMENTS, genPassword, resetShopLogin, archiveDemo, restoreDemo, demoStatus, settlementView, settleMerchant, clearReturnCash, returnOrder, savingsTotal, savingsLedger, merchantCashDue, merchantCashDueRows, applyMerchant, listApplications, decideApplication, merchantDashboard, merchantDrilldown, DASH_METRICS, cairoDay, cairoOffsetMinutes, settlementDelta, orderMode, ORDER_MODES, treasury, walletConsistency,
  listSpecialties, addSpecialty, setSpecialty, requestConsultation, listConsultations, consultThread, consultMessage,
  acceptConsultation, closeConsultation, collectConsultCash, cancelConsultation, openConsults, queueConsults, SPECIALTY_FEE,
  isWeighed, saleQty, lineTotal, qtyLabel, basketCounts, junkName, refreshJunk, addDoctor, setDoctor, setDoctorLogin, listDoctors, doctorOwed, doctorConsultations, settleDoctor, doctorSettlements,
  logVoiceConfirm, voiceConfirmations,
  storeShelf, SENSITIVE, newPickupCode, attachPickupCode, verifyPickupCode, pickupValidUntil, PICKUP_CODE_DAYS,
  OFFER_STATUS_AR, offerDiscount, offerCommission, createOffer, getOffer, publishOffer, setOfferStatus, listOffers,
  offerCodes, issueOfferCode, redeemOfferCode, settleOfferCommission, offerAccount };
