// The schema audit: what the database itself enforces, and the migrations that close the gaps.
//
// His rule: the database is the last line, not the application. A wallet must not be able to go negative, a
// piastre is an integer, a code is unique, one order earns one cashback. Where SQLite can enforce it, it does.
const MONEY_COLUMNS = [
  ['orders', ['gross', 'wallet_used', 'cash_due', 'commission', 'cashback', 'merchant_due', 'delivery_fee', 'returned_amount']],
  ['wallet_transactions', ['amount']],
  ['settlements', ['gross', 'commission', 'cashback_issued', 'cashback_redeemed', 'payout']],
  ['returns', ['amount', 'wallet_credit', 'clawback']],
  ['pack_purchases', ['amount']],
  ['journal', ['debit', 'credit']],
];

function audit(db) {
  const tables = db.prepare("SELECT name, sql FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").all();
  const indexes = db.prepare("SELECT name, sql FROM sqlite_master WHERE type='index' AND sql IS NOT NULL").all();
  const triggers = db.prepare("SELECT name FROM sqlite_master WHERE type='trigger'").all();
  const fkProblems = db.pragma('foreign_key_check');
  const noIndex = tables.filter(t => !indexes.some(i => new RegExp(`ON ${t.name}\\b`, 'i').test(i.sql || '')));
  return {
    foreign_keys_on: db.pragma('foreign_keys', { simple: true }) === 1,
    tables: tables.length,
    tables_with_foreign_keys: tables.filter(t => /REFERENCES/i.test(t.sql || '')).length,
    tables_with_checks: tables.filter(t => /CHECK/i.test(t.sql || '')).length,
    indexes: indexes.length,
    unique_indexes: indexes.filter(i => /UNIQUE/i.test(i.sql)).length,
    triggers: triggers.length,
    foreign_key_violations: fkProblems.length,
    tables_without_any_index: noIndex.map(t => t.name),
  };
}

// Ordered migrations. Each one is idempotent, so running it on a live database twice changes nothing.
function enforce(db) {
  const done = [];
  const run = (label, fn) => { try { fn(); done.push(label); } catch (e) { if (!/already exists|duplicate/i.test(e.message)) throw e; } };

  // 1. one pickup code per order, and no two live codes alike
  run('orders.pickup_code unique', () => db.exec(
    "CREATE UNIQUE INDEX IF NOT EXISTS ux_orders_pickup_code ON orders(pickup_code) WHERE pickup_code IS NOT NULL"));
  // 2. an offer code is one code
  run('offer_codes.code unique', () => db.exec(
    "CREATE UNIQUE INDEX IF NOT EXISTS ux_offer_codes_code ON offer_codes(code)"));
  // 3. one cashback credit per order, whatever happens upstream
  run('one cashback per order', () => db.exec(
    "CREATE UNIQUE INDEX IF NOT EXISTS ux_wallet_cashback_once ON wallet_transactions(order_id) WHERE type='EARN' AND order_id IS NOT NULL"));
  // 4. one settlement row per shop per period
  run('one settlement per shop per period', () => db.exec(
    "CREATE UNIQUE INDEX IF NOT EXISTS ux_settlement_period ON settlements(merchant_id, period_from, period_to)"));
  // 5. the indexes the queries actually need: baskets by customer, orders by shop, ledger by customer
  for (const [label, sql] of [
    ['index orders.customer_id', 'CREATE INDEX IF NOT EXISTS ix_orders_customer ON orders(customer_id, id)'],
    ['index orders.merchant_id', 'CREATE INDEX IF NOT EXISTS ix_orders_merchant ON orders(merchant_id, id)'],
    ['index wallet by customer', 'CREATE INDEX IF NOT EXISTS ix_wallet_customer ON wallet_transactions(customer_id, id)'],
    ['index order_items by order', 'CREATE INDEX IF NOT EXISTS ix_items_order ON order_items(order_id)'],
    ['index store_products by product', 'CREATE INDEX IF NOT EXISTS ix_sp_product ON store_products(product_id)'],
    ['index products by name', 'CREATE INDEX IF NOT EXISTS ix_products_name ON products(name)'],
    ['index products by name_ar', 'CREATE INDEX IF NOT EXISTS ix_products_name_ar ON products(name_ar)'],
  ]) run(label, () => db.exec(sql));

  // 6. money is whole piastres: a fractional amount never lands, on any money table
  for (const [table, cols] of MONEY_COLUMNS) {
    for (const col of cols) {
      const exists = db.prepare(`PRAGMA table_info(${table})`).all().some(c => c.name === col);
      if (!exists) continue;
      run(`${table}.${col} whole`, () => db.exec(`CREATE TRIGGER IF NOT EXISTS trg_${table}_${col}_whole
        BEFORE INSERT ON ${table} FOR EACH ROW WHEN NEW.${col} IS NOT NULL AND NEW.${col} != CAST(NEW.${col} AS INTEGER)
        BEGIN SELECT RAISE(ABORT, 'money must be whole piastres: ${table}.${col}'); END`));
      run(`${table}.${col} whole on update`, () => db.exec(`CREATE TRIGGER IF NOT EXISTS trg_${table}_${col}_whole_upd
        BEFORE UPDATE ON ${table} FOR EACH ROW WHEN NEW.${col} IS NOT NULL AND NEW.${col} != CAST(NEW.${col} AS INTEGER)
        BEGIN SELECT RAISE(ABORT, 'money must be whole piastres: ${table}.${col}'); END`));
    }
  }

  // 7. a wallet can never be written negative: a redeem or a clawback larger than the balance is refused here,
  //    not only in the code that happens to call it
  run('wallet never negative', () => db.exec(`CREATE TRIGGER IF NOT EXISTS trg_wallet_no_negative
    BEFORE INSERT ON wallet_transactions FOR EACH ROW
    WHEN NEW.type IN ('REDEEM','CLAWBACK') AND NEW.amount > (
      SELECT COALESCE(SUM(CASE WHEN t.type IN ('EARN','REFUND') THEN t.amount ELSE -t.amount END), 0)
      FROM wallet_transactions t WHERE t.customer_id = NEW.customer_id)
    BEGIN SELECT RAISE(ABORT, 'wallet cannot go negative'); END`));

  return done;
}

module.exports = { audit, enforce, MONEY_COLUMNS };
