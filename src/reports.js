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
  const m = db.prepare('SELECT id,name,sector,commission_bp,cashback_bp FROM merchants WHERE id=?').get(merchant_id);
  if (!m) throw new Error('المتجر غير موجود');
  const orders = db.prepare(`SELECT id, delivered_at, gross, wallet_used, cash_due, commission, cashback, merchant_due, settlement_id,
      CASE WHEN settlement_id IS NULL THEN 'PENDING' ELSE 'SETTLED' END status
    FROM orders WHERE merchant_id=? AND status='delivered' AND delivered_at>=? AND delivered_at<? ORDER BY delivered_at, id`).all(merchant_id, from, to);
  const sum = k => orders.reduce((s, o) => s + o[k], 0);
  const pending = orders.filter(o => o.status === 'PENDING');
  return { merchant: m, from, to, orders,
    totals: { orders: orders.length, gross: sum('gross'), wallet_used: sum('wallet_used'), commission: sum('commission'), net_payable: sum('merchant_due'),
      pending_payable: pending.reduce((s, o) => s + o.merchant_due, 0), status: !orders.length ? 'PENDING' : pending.length ? 'PENDING' : 'SETTLED' } };
}

function treasuryReport(db, q = {}) {
  const { from, to } = range(q);
  const t = C.treasury(db);
  const merchants = db.prepare('SELECT id,name,sector FROM merchants ORDER BY id').all().map(m => {
    const s = merchantStatement(db, m.id, { from, to });
    const cb = db.prepare("SELECT COALESCE(SUM(cashback),0) c FROM orders WHERE merchant_id=? AND status='delivered' AND delivered_at>=? AND delivered_at<?").get(m.id, from, to).c;
    return { id: m.id, name: m.name, sector: m.sector, orders: s.totals.orders, gross: s.totals.gross, commission: s.totals.commission, wallet_used: s.totals.wallet_used,
      cashback_issued: cb, net_profit: s.totals.commission - cb, net_payable: s.totals.net_payable, pending_payable: s.totals.pending_payable };
  });
  const p = db.prepare("SELECT COALESCE(SUM(cash_due+delivery_fee),0) c FROM orders WHERE status='delivered' AND delivered_at>=? AND delivered_at<?").get(from, to).c;
  const packs = db.prepare("SELECT COALESCE(SUM(price),0) c FROM pack_purchases WHERE status='active' AND created_at>=? AND created_at<?").get(from, to).c;
  return { from, to, merchants,
    period: { cash_collected_from_customers: p + packs, order_cash: p, pack_cash: packs, net_payable_to_merchants: merchants.reduce((s, m) => s + m.net_payable, 0) },
    treasury: { vault_cash: t.cash, net_payable_unpaid: t.payable, wallet_liabilities: t.wallets, held_wallet: t.hold, cumulative_platform_profit: t.profit,
      subscription_revenue: t.subscription_revenue, unverified_pack_cash: t.unverified_pack_cash, delivery_fee_revenue: t.delivery_fee_revenue, surplus: t.surplus },
    health: { spec_check: t.spec_covered, strict_check: t.covered, equation_ok: t.equation_ok, books_balanced: t.books_balanced, wallets_match_transactions: C.walletConsistency(db) } };
}

// ---- CSV (UTF-8 with BOM so Excel shows Arabic) ----
const csvCell = v => { const s = v == null ? '' : String(v); return /[",\n\r]/.test(s) || /^[=+\-@]/.test(s) ? '"' + (/^[=+\-@]/.test(s) ? "'" : '') + s.replace(/"/g, '""') + '"' : s; };
const toCsv = rows => '\ufeff' + rows.map(r => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
const egp = c => (c / 100).toFixed(2);
function statementCsv(st) {
  const rows = [['كشف تسوية', st.merchant.name], ['من', st.from], ['إلى', st.to], ['عدد الأوردرات', st.totals.orders], ['إجمالي المبيعات', egp(st.totals.gross)], ['إجمالي العمولة', egp(st.totals.commission)],
    ['صافي المستحق', egp(st.totals.net_payable)], ['حالة التسوية', st.totals.status], [], ['رقم الأوردر', 'التاريخ', 'إجمالي الفاتورة', 'المدفوع من المحفظة', 'العمولة', 'صافي نصيب التاجر', 'الحالة']];
  st.orders.forEach(o => rows.push([o.id, o.delivered_at, egp(o.gross), egp(o.wallet_used), egp(o.commission), egp(o.merchant_due), o.status]));
  return toCsv(rows);
}
function treasuryCsv(r) {
  const rows = [['تقرير الخزنة', ''], ['من', r.from], ['إلى', r.to], [], ['كاش محصل من العملاء (الفترة)', egp(r.period.cash_collected_from_customers)], ['صافي مستحق للتجار (الفترة)', egp(r.period.net_payable_to_merchants)],
    ['الكاش في الخزنة', egp(r.treasury.vault_cash)], ['التزامات محافظ العملاء', egp(r.treasury.wallet_liabilities)], ['الأرباح التراكمية للمنصة', egp(r.treasury.cumulative_platform_profit)],
    ['إيراد اشتراكات التوصيل', egp(r.treasury.subscription_revenue)], ['إيراد رسوم التوصيل', egp(r.treasury.delivery_fee_revenue)], ['الفحص المحاسبي', r.health.strict_check ? 'سليم' : 'خلل'], [],
    ['التاجر', 'القطاع', 'أوردرات', 'إجمالي', 'عمولة', 'كاش باك صادر', 'صافي ربح', 'صافي مستحق للتاجر', 'غير مدفوع']];
  r.merchants.forEach(m => rows.push([m.name, m.sector, m.orders, egp(m.gross), egp(m.commission), egp(m.cashback_issued), egp(m.net_profit), egp(m.net_payable), egp(m.pending_payable)]));
  return toCsv(rows);
}
module.exports = { weekRange, merchantStatement, treasuryReport, statementCsv, treasuryCsv, toCsv };
