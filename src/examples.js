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
];

function runExample(ex) {
  const db = C.open(':memory:');
  const cust = C.addCustomer(db, '01000000000', 'عميل');
  const m = C.addMerchant(db, { name: 'تاجر', sector: ex.sector, commission_bp: ex.c, cashback_bp: ex.b });
  const p = C.addProduct(db, m, 'فاتورة', q(ex.invoice));
  if (ex.opening) C.openingWallet(db, cust.id, q(ex.opening));
  db.prepare('UPDATE customers SET remaining_deliveries=1 WHERE id=?').run(cust.id); // fixture: active pass, so delivery fees stay out of the invoice figures
  const oid = C.placeOrder(db, cust.id, { merchant_id: m, items: [{ product_id: p, qty: 1 }], use_wallet: true });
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
const runAll = () => EXAMPLES.map(runExample);
module.exports = { runAll, EXAMPLES };
if (require.main === module) {
  const r = runAll();
  for (const e of r) {
    console.log(`\n#${e.n} ${e.title}  ${e.ok ? 'OK' : 'FAIL'}`);
    for (const c of e.checks) console.log(`  ${c.ok ? '✓' : '✗'} ${c.k}: expected ${c.expected}, got ${c.actual}`);
    console.log(`  treasury: cash ${e.closing.cash} = wallet ${e.closing.wallet} + profit ${e.closing.profit}  ${e.closing.ok ? '✓' : '✗'}`);
  }
  process.exit(r.every(e => e.ok) ? 0 : 1);
}
