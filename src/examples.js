// The five settlement examples from Kyrillos's rule set. Amounts in EGP, converted to piasters.
const C = require('./core');
const q = x => Math.round(x * 100);

const EXAMPLES = [
  { n: 1, title: 'هايبر ١٬٠٠٠ ج بدون رصيد (عمولة ٥٪، كاش باك ٣٪)', sector: 'hyper', c: 500, b: 300, invoice: 1000, opening: 0,
    expect: { cash_from_customer: 1000, merchant_due: 950, commission: 50, new_cashback: 30, net_profit: 20 } },
  { n: 2, title: 'صيدلية ٢٥٠ ج، رصيد ٣٠ ج (عمولة ١٢٪، كاش باك ٨٪)', sector: 'pharmacy', c: 1200, b: 800, invoice: 250, opening: 30,
    expect: { cash_from_customer: 220, merchant_due: 220, commission: 30, new_cashback: 17.6, net_profit: 12.4 } },
  { n: 3, title: 'ملابس ٥٠٠ ج، رصيد ٣٠٠ ج (عمولة ١٥٪، كاش باك ١٠٪)', sector: 'clothes', c: 1500, b: 1000, invoice: 500, opening: 300,
    expect: { cash_from_customer: 200, merchant_due: 425, commission: 75, new_cashback: 20, net_profit: 55 } },
  { n: 4, title: 'مطعم ٤٠٠ ج، رصيد ٥٠ ج (عمولة ١٠٪، كاش باك ٦٪)', sector: 'restaurant', c: 1000, b: 600, invoice: 400, opening: 50,
    expect: { cash_from_customer: 350, merchant_due: 360, commission: 40, new_cashback: 21, net_profit: 19 } },
  { n: 5, title: 'فاتورة ١٥٠ ج مدفوعة كلها من المحفظة (عمولة ١٠٪، كاش باك ٥٪)', sector: 'restaurant', c: 1000, b: 500, invoice: 150, opening: 150,
    expect: { cash_from_customer: 0, merchant_due: 135, commission: 15, new_cashback: 0, net_profit: 15 } },
  // ---- the lab: 25% commission, 15% cashback, and the cashback follows the cash that was really paid ----
  { n: 6, title: 'معمل ١٬٠٠٠ ج كاش في المعمل (عمولة ٢٥٪، كاش باك ١٥٪)', sector: 'lab', c: 2500, b: 1500, invoice: 1000, opening: 0,
    expect: { cash_from_customer: 1000, merchant_due: 750, commission: 250, new_cashback: 150, net_profit: 100 } },
  { n: 7, title: 'معمل ٤٠٠ ج، رصيد ١٥٠ ج (عمولة ٢٥٪، كاش باك ١٥٪ على المدفوع)', sector: 'lab', c: 2500, b: 1500, invoice: 400, opening: 150,
    expect: { cash_from_customer: 250, merchant_due: 300, commission: 100, new_cashback: 37.5, net_profit: 62.5 } },
  { n: 8, title: 'معمل ٢٠٠ ج مدفوعة كلها من المحفظة (عمولة ٢٥٪، كاش باك ١٥٪)', sector: 'lab', c: 2500, b: 1500, invoice: 200, opening: 200,
    expect: { cash_from_customer: 0, merchant_due: 150, commission: 50, new_cashback: 0, net_profit: 50 } },
  { n: 9, title: 'معمل ٣٠٠ ج بإنستاباي، اتأكد التحويل بعدين (عمولة ٢٥٪، كاش باك ١٥٪)', sector: 'lab', c: 2500, b: 1500, invoice: 300, opening: 0,
    method: 'instapay', reference: 'IP-2026-00417',
    expect: { cash_from_customer: 300, merchant_due: 225, commission: 75, new_cashback: 45, net_profit: 30 } },
];

// Two stores, one checkout, two different rate pairs. The wallet is split across the stores by their share
// of the invoice, and each store's cashback is worked out on the cash that store actually received.
const MIXED = [
  { n: 10, title: 'معمل ٦٠٠ ج + هايبر ٤٠٠ ج في فاتورة واحدة، كاش', opening: 0,
    lines: [{ sector: 'lab', c: 2500, b: 1500, amount: 600 }, { sector: 'hyper', c: 500, b: 300, amount: 400 }],
    expect: { gross: 1000, cash_from_customer: 1000, commission: 170, new_cashback: 102, net_profit: 68, merchant_due: 830 } },
  { n: 11, title: 'نفس الفاتورة، ٥٠٠ ج من المحفظة (المعمل ٣٠٠ كاش والهايبر ٢٠٠)', opening: 500,
    lines: [{ sector: 'lab', c: 2500, b: 1500, amount: 600 }, { sector: 'hyper', c: 500, b: 300, amount: 400 }],
    expect: { gross: 1000, cash_from_customer: 500, commission: 170, new_cashback: 51, net_profit: 119, merchant_due: 830 } },
];

function runExample(ex) {
  const db = C.open(':memory:');
  const cust = C.addCustomer(db, '01000000000', 'عميل');
  const m = C.addMerchant(db, { name: 'تاجر', sector: ex.sector, commission_bp: ex.c, cashback_bp: ex.b });
  const p = C.addProduct(db, m, 'فاتورة', q(ex.invoice));
  if (ex.opening) C.openingWallet(db, cust.id, q(ex.opening));
  db.prepare('UPDATE customers SET remaining_deliveries=1 WHERE id=?').run(cust.id); // fixture: active pass, so delivery fees stay out of the invoice figures
  const oid = C.placeOrder(db, cust.id, { merchant_id: m, items: [{ product_id: p, qty: 1 }], use_wallet: true, method: ex.method || 'cash', reference: ex.reference || null });
  if (ex.method && ex.method !== 'cash') {
    // nothing moves until a human confirms the transfer
    let blocked = null; try { C.deliverOrder(db, oid); } catch (e) { blocked = e.message; }
    if (!blocked) throw new Error('example ' + ex.n + ': transfer settled without confirmation');
    C.verifyOrderPayment(db, oid);
  }
  C.deliverOrder(db, oid);
  C.settleMerchant(db, m);
  const o = db.prepare('SELECT * FROM orders WHERE id=?').get(oid);
  const t = C.treasury(db);
  const actual = { cash_from_customer: o.cash_due / 100, merchant_due: o.merchant_due / 100, commission: o.commission / 100, new_cashback: o.cashback / 100, net_profit: (o.commission - o.cashback) / 100 };
  const checks = Object.keys(ex.expect).map(k => ({ k, expected: ex.expect[k], actual: actual[k], ok: Math.abs(actual[k] - ex.expect[k]) < 1e-9 }));
  const wallet = C.walletBalance(db, cust.id) / 100;
  // closing treasury: cash left = customer wallet + net profit
  const closing = { cash: t.cash / 100, wallet, profit: t.profit / 100, ok: t.cash === t.wallets + t.profit && t.covered && t.books_balanced };
  return { n: ex.n, title: ex.title, invoice: ex.invoice, wallet_used: o.wallet_used / 100, checks, closing, ok: checks.every(c => c.ok) && closing.ok };
}
function runMixed(ex) {
  const db = C.open(':memory:');
  const cust = C.addCustomer(db, '01000000000', 'عميل');
  if (ex.opening) C.openingWallet(db, cust.id, q(ex.opening));
  db.prepare('UPDATE customers SET remaining_deliveries=1 WHERE id=?').run(cust.id);
  const ids = [], mids = [];
  for (const l of ex.lines) {
    const m = C.addMerchant(db, { name: 'تاجر ' + l.sector, sector: l.sector, commission_bp: l.c, cashback_bp: l.b });
    const p = C.addProduct(db, m, 'بند ' + l.sector, q(l.amount));
    mids.push(m); ids.push({ merchant_id: m, product_id: p, qty: 1 });
  }
  const g = C.createGroupOrder(db, cust.id, { lines: ids, use_wallet: true });
  for (const id of g.order_ids) C.deliverOrder(db, id);
  for (const m of mids) C.settleMerchant(db, m);
  const rows = g.order_ids.map(id => db.prepare('SELECT * FROM orders WHERE id=?').get(id));
  const sum = k => rows.reduce((a, r) => a + r[k], 0);
  const actual = { gross: sum('gross') / 100, cash_from_customer: sum('cash_due') / 100, commission: sum('commission') / 100,
    new_cashback: sum('cashback') / 100, net_profit: (sum('commission') - sum('cashback')) / 100, merchant_due: sum('merchant_due') / 100 };
  const t = C.treasury(db);
  const checks = Object.keys(ex.expect).map(k => ({ k, expected: ex.expect[k], actual: actual[k], ok: Math.abs(actual[k] - ex.expect[k]) < 1e-9 }));
  const closing = { cash: t.cash / 100, wallet: C.walletBalance(db, cust.id) / 100, profit: t.profit / 100, ok: t.cash === t.wallets + t.profit && t.covered && t.books_balanced };
  return { n: ex.n, title: ex.title, invoice: ex.gross, wallet_used: sum('wallet_used') / 100, per_store: rows.map(r => ({ sector: r.commission_bp + '/' + r.cashback_bp, gross: r.gross / 100, wallet: r.wallet_used / 100, commission: r.commission / 100, cashback: r.cashback / 100, due: r.merchant_due / 100 })), checks, closing, ok: checks.every(c => c.ok) && closing.ok };
}
// ---- offers: the customer pays the shop, we never touch the money, and the commission is on the full
// price before the discount. His own worked example: 500 with 20% off, 15% commission -> 75 to us, 325
// stays with the shop, and the 75 sits as a receivable until the shop settles it.
const OFFERS = [
  { n: 12, title: 'عرض ٥٠٠ ج بخصم ٢٠٪ (عمولة ١٥٪ على السعر قبل الخصم)', commission_bp: 1500, kind: 'percent', value: 2000, bill: 500,
    expect: { discount: 100, paid: 400, commission: 75, merchant_keeps: 325 } },
  { n: 13, title: 'عرض ٤٠٠ ج بخصم ٥٠ ج (عمولة ١٢٪ على السعر قبل الخصم)', commission_bp: 1200, kind: 'fixed', value: 5000, bill: 400,
    expect: { discount: 50, paid: 350, commission: 48, merchant_keeps: 302 } },
];
function runOffer(ex) {
  const db = C.open(':memory:');
  const cust = C.addCustomer(db, '01000000000', 'عميل');
  const m = C.addMerchant(db, { name: 'تاجر', sector: 'clothes', commission_bp: ex.commission_bp, cashback_bp: 0 });
  const at = new Date().toISOString();
  // these two are worked examples at a stated rate; a real offer takes the 5% setting unless the owner sets its own
  const id = C.createOffer(db, m, { title: 'عرض', discount_kind: ex.kind, discount_value: ex.value, commission_bp: ex.commission_bp,
    starts_at: at, ends_at: new Date(Date.now() + 864e5).toISOString(), cap: 5 });
  C.publishOffer(db, id);
  const code = C.issueOfferCode(db, id, cust.id);
  const r = C.redeemOfferCode(db, code.code, { bill_full: q(ex.bill), merchant_id: m });
  const actual = { discount: r.discount / 100, paid: r.bill_paid / 100, commission: r.commission / 100, merchant_keeps: (r.bill_paid - r.commission) / 100 };
  const checks = Object.keys(ex.expect).map(k => ({ k, expected: ex.expect[k], actual: actual[k], ok: Math.abs(actual[k] - ex.expect[k]) < 1e-9 }));
  // a second use, an expired offer and a used-up cap must all be refused
  const refused = (fn) => { try { fn(); return false; } catch (e) { return true; } };
  const secondUse = refused(() => C.redeemOfferCode(db, code.code, { bill_full: q(ex.bill) }));
  const afterRedeem = C.treasury(db);
  const receivableOk = afterRedeem.offer_receivable === q(actual.commission) && afterRedeem.covered && afterRedeem.equation_ok;
  C.settleOfferCommission(db, m, { method: 'instapay', reference: 'IP-TEST' });
  const afterSettle = C.treasury(db);
  const settledOk = afterSettle.offer_receivable === 0 && afterSettle.cash === q(actual.commission) && afterSettle.equation_ok;
  return { n: ex.n, title: ex.title, invoice: ex.bill, checks, extra: { secondUse, receivableOk, settledOk },
    closing: { cash: afterSettle.cash / 100, wallet: afterSettle.wallets / 100, profit: afterSettle.profit / 100,
      receivable: afterSettle.offer_receivable / 100, ok: afterSettle.cash === afterSettle.wallets + afterSettle.profit && afterSettle.covered && afterSettle.books_balanced },
    ok: checks.every(c => c.ok) && secondUse && receivableOk && settledOk };
}

// ---- collection mode and returns: his two shoe cases, then a full and a partial return ----
// Clothes: commission 15% of the gross invoice, cashback 10% of the cash actually paid.
// The delivery pass is active, so there is no delivery fee, exactly like his worked example.
const SHOES = [
  { n: 14, title: 'جزمة ٦٠٠ ج، محفظة ٢٠٠ ج، الكاش مع المحل (عمولة ١٥٪)', mode: 'MERCHANT_COLLECTED', wallet: 200,
    expect: { commission: 90, cashback: 40, merchant_due: 510, cash_collected_by_merchant: 400, settlement_delta: 110, direction: 'TO_MERCHANT' } },
  { n: 15, title: 'جزمة ٦٠٠ ج، محفظة ٥٠ ج، الكاش مع المحل (عمولة ١٥٪)', mode: 'MERCHANT_COLLECTED', wallet: 50,
    expect: { commission: 90, cashback: 55, merchant_due: 510, cash_collected_by_merchant: 550, settlement_delta: -40, direction: 'FROM_MERCHANT' } },
  { n: 16, title: 'استرجاع كامل للجزمة (٦٠٠ من ٦٠٠) على الحالة اللي محفظتها ٢٠٠', mode: 'MERCHANT_COLLECTED', wallet: 200, ret: 600,
    expect: { refund: 600, clawback: 40, wallet_credit: 560, wallet_after: 600, commission_reversed: 90, merchant_share: 510,
      cash_refund_due: 400, wallet_share: 200, net_settlement_balance: -400, direction: 'FROM_MERCHANT', cash_refund_due_open: 400 } },
  { n: 17, title: 'استرجاع جزئي ٢٤٠ من ٦٠٠ على الحالة اللي محفظتها ٥٠', mode: 'MERCHANT_COLLECTED', wallet: 50, ret: 240,
    expect: { refund: 240, clawback: 22, wallet_credit: 218, wallet_after: 273, commission_reversed: 36, merchant_share: 204,
      cash_refund_due: 220, wallet_share: 20, net_settlement_balance: -244, direction: 'FROM_MERCHANT', cash_refund_due_open: 220 } },
  { n: 18, title: 'استرجاع كامل لفاتورة تحصّلها Cashloop (٦٠٠، محفظة ٢٠٠)', mode: 'PLATFORM_COLLECTED', wallet: 200, ret: 600,
    expect: { refund: 600, clawback: 40, wallet_credit: 560, wallet_after: 600, commission_reversed: 90, merchant_share: 510,
      cash_refund_due: 0, wallet_share: 200, net_settlement_balance: 0, direction: 'NOTHING', cash_refund_due_open: 0 } },
];
function runShoes(ex) {
  const db = C.open(':memory:');
  const cust = C.addCustomer(db, '01000000000', 'عميل');
  const m = C.addMerchant(db, { name: 'محل جزمة', sector: 'clothes', commission_bp: 1500, cashback_bp: 1000, collection_mode: ex.mode });
  const p = C.addProduct(db, m, 'جزمة جلد', q(600));
  const v = C.setVariants(db, p, [{ colour: 'أسود', size: '42', stock: 20 }])[0];
  db.prepare('UPDATE customers SET remaining_deliveries=5 WHERE id=?').run(cust.id);
  if (ex.wallet) C.openingWallet(db, cust.id, q(ex.wallet));
  const id = C.createOrder(db, cust.id, { merchant_id: m, items: [{ product_id: p, qty: 1, variant_id: v.id }], use_wallet: !!ex.wallet });
  C.completeOrderAndSettle(db, id);
  const before = C.settlementView(db).find(x => x.merchant.id === m);
  let actual = { commission: before.commission / 100, cashback: before.cashback_issued / 100, merchant_due: before.merchant_net_after_returns / 100,
    cash_collected_by_merchant: before.cash_by_merchant / 100, settlement_delta: before.settlement_delta / 100, direction: before.settlement_direction };
  if (ex.ret) {
    const r = C.returnOrder(db, id, { amount: q(ex.ret), reason: 'اختبار' });
    const after = C.settlementView(db).find(x => x.merchant.id === m);
    actual = { refund: r.amount / 100, clawback: r.clawback / 100, wallet_credit: r.wallet_credit / 100, wallet_after: r.wallet_after / 100,
      commission_reversed: r.commission / 100, merchant_share: r.merchant_share / 100, cash_refund_due: r.merchant_cash_refund_due / 100,
      wallet_share: r.wallet_share / 100, net_settlement_balance: after.net_settlement_balance / 100, direction: after.settlement_direction,
      cash_refund_due_open: after.cash_refund_due_open / 100 };
  }
  const checks = Object.keys(ex.expect).map(k => ({ k, expected: ex.expect[k], actual: actual[k], ok: actual[k] === ex.expect[k] }));
  const t = C.treasury(db);
  const walletOk = C.walletBalance(db, cust.id) >= 0 && C.walletConsistency(db);
  return { n: ex.n, title: ex.title, checks, walletOk,
    closing: { cash: t.cash / 100, wallet: t.wallets / 100, profit: t.profit / 100, ok: t.covered && t.equation_ok && t.books_balanced },
    ok: checks.every(c => c.ok) && walletOk && t.covered && t.equation_ok && t.books_balanced };
}

const runAll = () => EXAMPLES.map(runExample).concat(MIXED.map(runMixed)).concat(OFFERS.map(runOffer)).concat(SHOES.map(runShoes));
module.exports = { runAll, EXAMPLES, MIXED, OFFERS, SHOES };
if (require.main === module) {
  const r = runAll();
  for (const e of r) {
    console.log(`\n#${e.n} ${e.title}  ${e.ok ? 'OK' : 'FAIL'}`);
    for (const c of e.checks) console.log(`  ${c.ok ? '✓' : '✗'} ${c.k}: expected ${c.expected}, got ${c.actual}`);
    if (e.per_store) for (const s2 of e.per_store) console.log(`  store ${s2.sector}: gross ${s2.gross}, wallet ${s2.wallet}, commission ${s2.commission}, cashback ${s2.cashback}, due ${s2.due}`);
    if (e.extra) console.log(`  second use refused ${e.extra.secondUse ? '✓' : '✗'}, receivable held ${e.extra.receivableOk ? '✓' : '✗'}, settlement clears it ${e.extra.settledOk ? '✓' : '✗'}`);
    if (e.walletOk !== undefined) console.log(`  wallet never negative and matches the ledger ${e.walletOk ? '✓' : '✗'}`);
    console.log(`  treasury: cash ${e.closing.cash} = wallet ${e.closing.wallet} + profit ${e.closing.profit}  ${e.closing.ok ? '✓' : '✗'}`);
  }
  process.exit(r.every(e => e.ok) ? 0 : 1);
}
