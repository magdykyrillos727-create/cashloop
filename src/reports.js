// Reports: merchant settlement statement and admin treasury/escrow report. Dates: ISO strings, [from, to) on delivered_at.
const C = require('./core');

// Default period = current Egyptian week (Saturday 00:00 to next Saturday), computed in Africa/Cairo.
function weekRange(ref = new Date()) {
  const cairo = new Date(ref.toLocaleString('en-US', { timeZone: 'Africa/Cairo' }));
  const dow = (cairo.getDay() + 1) % 7;                       // Sat=0 ... Fri=6
  const start = new Date(cairo); start.setHours(0, 0, 0, 0); start.setDate(start.getDate() - dow);
  const end = new Date(start); end.setDate(end.getDate() + 7);
  const off = ref.getTime() - cairo.getTime();                // convert Cairo wall-clock back to real instants
  return { from: new Date(start.getTime() + off).toISOString(), to: new Date(end.getTime() + off).toISOString() };
}
const range = (q = {}) => { const w = weekRange(); return { from: q.from || w.from, to: q.to || w.to }; };

function merchantStatement(db, merchant_id, q = {}) {
  const { from, to } = range(q);
  const m = db.prepare('SELECT id,name,sector,commission_bp,cashback_bp,collection_mode FROM merchants WHERE id=?').get(merchant_id);
  if (!m) throw new Error('المتجر غير موجود');
  const orders = db.prepare(`SELECT id, delivered_at, collection_mode, gross, wallet_used, cash_due, delivery_fee, commission, cashback, merchant_due, returned_amount,
      (merchant_due - CASE WHEN collection_mode='MERCHANT_COLLECTED' THEN cash_due + delivery_fee ELSE 0 END) settlement_delta,
      CASE WHEN collection_mode='MERCHANT_COLLECTED' THEN cash_due + delivery_fee ELSE 0 END cash_by_merchant,
      CASE WHEN collection_mode='PLATFORM_COLLECTED' THEN cash_due + delivery_fee ELSE 0 END cash_by_cashloop,
      settlement_id, CASE WHEN settlement_id IS NULL THEN 'PENDING' ELSE 'SETTLED' END status
    FROM orders WHERE merchant_id=? AND status IN ('delivered','returned') AND delivered_at>=? AND delivered_at<? ORDER BY delivered_at, id`).all(merchant_id, from, to);
  const returns = db.prepare(`SELECT id, order_id, created_at, collection_mode, amount, commission, merchant_share, wallet_share, merchant_cash_refund_due,
      clawback, wallet_credit, cleared_at FROM returns WHERE merchant_id=? AND created_at>=? AND created_at<? ORDER BY id`).all(merchant_id, from, to);
  const sum = (rows, k) => rows.reduce((s, o) => s + o[k], 0);
  const sum_ = k => sum(orders, k);
  const pending = orders.filter(o => o.status === 'PENDING');
  const payable = C.balance(db, 'MERCHANT_PAYABLE', { merchant_id });
  const receivable = C.balance(db, 'MERCHANT_RECEIVABLE', { merchant_id });
  const net = payable - receivable;
  return { merchant: m, from, to, orders, returns,
    totals: {
      orders: orders.length, gross: sum_('gross'), wallet_used: sum_('wallet_used'), commission: sum_('commission'),
      net_payable: sum_('merchant_due'), pending_payable: pending.reduce((s, o) => s + o.merchant_due, 0),
      status: !orders.length ? 'PENDING' : pending.length ? 'PENDING' : 'SETTLED',
      orders_platform_collected: orders.filter(o => o.collection_mode === 'PLATFORM_COLLECTED').length,
      orders_merchant_collected: orders.filter(o => o.collection_mode === 'MERCHANT_COLLECTED').length,
      cash_collected_by_merchant: sum_('cash_by_merchant'),
      cash_collected_by_cashloop: sum_('cash_by_cashloop'),
      settlement_delta: sum_('settlement_delta'),
      returns_count: returns.length, returns_amount: sum(returns, 'amount'), returns_commission: sum(returns, 'commission'),
      returns_wallet_credit: sum(returns, 'wallet_credit'), returns_clawback: sum(returns, 'clawback'),
      merchant_cash_refund_due: sum(returns, 'merchant_cash_refund_due'),
      merchant_cash_refund_due_open: returns.filter(r => !r.cleared_at).reduce((s, r) => s + r.merchant_cash_refund_due, 0),
      commission_after_returns: sum_('commission') - sum(returns, 'commission'),
      net_payable_after_returns: sum_('merchant_due') - sum(returns, 'merchant_share'),
    },
    // live, not period: what is owed right now, whichever way it gets cleared
    balance: { merchant_payable: payable, merchant_receivable: receivable, net_settlement_balance: net,
      settlement_direction: net > 0 ? 'TO_MERCHANT' : net < 0 ? 'FROM_MERCHANT' : 'NOTHING' } };
}

function treasuryReport(db, q = {}) {
  const { from, to } = range(q);
  const t = C.treasury(db);
  const merchants = db.prepare('SELECT id,name,sector FROM merchants ORDER BY id').all().map(m => {
    const s = merchantStatement(db, m.id, { from, to });
    const cb = db.prepare("SELECT COALESCE(SUM(cashback),0) c FROM orders WHERE merchant_id=? AND status='delivered' AND delivered_at>=? AND delivered_at<?").get(m.id, from, to).c;
    return { id: m.id, name: m.name, sector: m.sector, orders: s.totals.orders, gross: s.totals.gross, commission: s.totals.commission, wallet_used: s.totals.wallet_used,
      cashback_issued: cb, net_profit: s.totals.commission - cb, net_payable: s.totals.net_payable, pending_payable: s.totals.pending_payable,
      collection_mode: s.merchant.collection_mode, cash_collected_by_merchant: s.totals.cash_collected_by_merchant,
      cash_collected_by_cashloop: s.totals.cash_collected_by_cashloop, merchant_cash_refund_due: s.totals.merchant_cash_refund_due_open,
      returns_amount: s.totals.returns_amount, net_settlement_balance: s.balance.net_settlement_balance, settlement_direction: s.balance.settlement_direction };
  });
  const p = db.prepare("SELECT COALESCE(SUM(cash_due+delivery_fee),0) c FROM orders WHERE status='delivered' AND delivered_at>=? AND delivered_at<?").get(from, to).c;
  const packs = db.prepare("SELECT COALESCE(SUM(price),0) c FROM pack_purchases WHERE status='active' AND created_at>=? AND created_at<?").get(from, to).c;
  return { from, to, merchants,
    period: { cash_collected_from_customers: p + packs, order_cash: p, pack_cash: packs, net_payable_to_merchants: merchants.reduce((s, m) => s + m.net_payable, 0) },
    treasury: { vault_cash: t.cash, net_payable_unpaid: t.payable, wallet_liabilities: t.wallets, held_wallet: t.hold, cumulative_platform_profit: t.profit,
      subscription_revenue: t.subscription_revenue, merchant_receivable: t.merchant_receivable, offer_receivable: t.offer_receivable, doctor_payable: t.doctor_payable, driver_payable: t.driver_payable, retained: t.retained, consult_net: t.consult_revenue - t.consult_doctor_expense - 0, required: t.required, assets: t.assets, unverified_pack_cash: t.unverified_pack_cash, delivery_fee_revenue: t.delivery_fee_revenue, surplus: t.surplus },
    health: { spec_check: t.spec_covered, strict_check: t.covered, equation_ok: t.equation_ok, books_balanced: t.books_balanced, wallets_match_transactions: C.walletConsistency(db) } };
}

// ---- CSV (UTF-8 with BOM so Excel shows Arabic) ----
const csvCell = v => { const s = v == null ? '' : String(v); return /[",\n\r]/.test(s) || /^[=+\-@]/.test(s) ? '"' + (/^[=+\-@]/.test(s) ? "'" : '') + s.replace(/"/g, '""') + '"' : s; };
const toCsv = rows => '\ufeff' + rows.map(r => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
const egp = c => (c / 100).toFixed(2);
const DIRECTION = { TO_MERCHANT: 'مستحق للمحل (إحنا بندفع)', FROM_MERCHANT: 'مستحق علينا من المحل (المحل بيدفع)', NOTHING: 'مفيش مستحق' };
const MODE_AR = { PLATFORM_COLLECTED: 'كاش مع Cashloop', MERCHANT_COLLECTED: 'كاش مع المحل' };
function statementCsv(st) {
  const t = st.totals, b = st.balance;
  const rows = [['كشف تسوية', st.merchant.name], ['من', st.from], ['إلى', st.to], ['طريقة التحصيل', MODE_AR[st.merchant.collection_mode] || ''],
    ['عدد الأوردرات', t.orders], ['إجمالي المبيعات', egp(t.gross)], ['إجمالي العمولة', egp(t.commission)],
    ['عمولة بعد المرتجعات', egp(t.commission_after_returns)], ['صافي المستحق', egp(t.net_payable)], ['صافي بعد المرتجعات', egp(t.net_payable_after_returns)],
    ['كاش محصل بواسطة المحل', egp(t.cash_collected_by_merchant)], ['كاش محصل بواسطة Cashloop', egp(t.cash_collected_by_cashloop)],
    ['كاش مرتجع مستحق على المحل', egp(t.merchant_cash_refund_due_open)], ['إجمالي المرتجعات', egp(t.returns_amount)],
    ['صافي رصيد التسوية', egp(b.net_settlement_balance)], ['اتجاه الرصيد', DIRECTION[b.settlement_direction]],
    ['حالة التسوية', t.status], [],
    ['رقم الأوردر', 'التاريخ', 'طريقة التحصيل', 'إجمالي الفاتورة', 'المدفوع من المحفظة', 'كاش المحل', 'العمولة', 'صافي نصيب التاجر', 'فرق التسوية', 'الحالة']];
  st.orders.forEach(o => rows.push([o.id, o.delivered_at, MODE_AR[o.collection_mode] || '', egp(o.gross), egp(o.wallet_used), egp(o.cash_by_merchant), egp(o.commission), egp(o.merchant_due), egp(o.settlement_delta), o.status]));
  if (st.returns.length) {
    rows.push([], ['المرتجعات', '', '', '', '', '', '', '', '', '']);
    rows.push(['رقم الاسترجاع', 'الأوردر', 'التاريخ', 'المبلغ', 'العمولة المرتجعة', 'صافي المحل', 'كاش مستحق على المحل', 'كاش باك مرتجع', 'رصيد المحفظة المسترد', 'الحالة']);
    st.returns.forEach(r => rows.push([r.id, r.order_id, r.created_at, egp(r.amount), egp(r.commission), egp(r.merchant_share), egp(r.merchant_cash_refund_due), egp(r.clawback), egp(r.wallet_credit), r.cleared_at ? 'اتحصل' : 'مستحق']));
  }
  return toCsv(rows);
}
function treasuryCsv(r) {
  const rows = [['تقرير الخزنة', ''], ['من', r.from], ['إلى', r.to], [], ['كاش محصل من العملاء (الفترة)', egp(r.period.cash_collected_from_customers)], ['صافي مستحق للتجار (الفترة)', egp(r.period.net_payable_to_merchants)],
    ['الكاش في الخزنة', egp(r.treasury.vault_cash)], ['التزامات محافظ العملاء', egp(r.treasury.wallet_liabilities)], ['الأرباح التراكمية للمنصة', egp(r.treasury.cumulative_platform_profit)],
    ['إيراد اشتراكات التوصيل', egp(r.treasury.subscription_revenue)], ['إيراد رسوم التوصيل', egp(r.treasury.delivery_fee_revenue)], ['الفحص المحاسبي', r.health.strict_check ? 'سليم' : 'خلل'], [],
    ['التاجر', 'القطاع', 'طريقة التحصيل', 'أوردرات', 'إجمالي', 'عمولة', 'كاش باك صادر', 'صافي ربح', 'صافي مستحق للتاجر', 'غير مدفوع',
      'كاش محصل بواسطة المحل', 'كاش محصل بواسطة Cashloop', 'كاش مرتجع مستحق على المحل', 'صافي رصيد التسوية', 'اتجاه الرصيد']];
  r.merchants.forEach(m => rows.push([m.name, m.sector, MODE_AR[m.collection_mode] || '', m.orders, egp(m.gross), egp(m.commission), egp(m.cashback_issued), egp(m.net_profit), egp(m.net_payable), egp(m.pending_payable),
    egp(m.cash_collected_by_merchant), egp(m.cash_collected_by_cashloop), egp(m.merchant_cash_refund_due), egp(m.net_settlement_balance), DIRECTION[m.settlement_direction]]));
  return toCsv(rows);
}
module.exports = { weekRange, merchantStatement, treasuryReport, statementCsv, treasuryCsv, toCsv, DIRECTION, MODE_AR };
