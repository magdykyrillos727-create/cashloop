// The voice flow from the owner's spec, proved without a model call: what the extraction would return is the
// fixture, the match decision and the invoice arithmetic are the real code.
import { decideMatch, invoiceFromOrder } from './src/assistant.js';

const ROW = (id, name, price) => ({ id, name_ar: name, name_en: '', unit: 'أقراص', price_cents: price, merchant_id: 3, merchant_name: 'صيدلية الشفاء', merchant_sector: 'pharmacy', image_url: '', emoji: '💊', price_on_request: 0, show_cashback: 0 });
const INC = ROW(2420, 'انكريسينك 25/30مجم 7 اقراص', 7500);
const BAR = ROW(1154, 'بارنيتيل 10 مجم 10 قرص', 440);

// Step 1 would return this shape from one Gemini call: transcript, store hint, spoken items with qty or null.
const EXTRACT = {
  transcript: 'عايز اتنين ميوكريم وخمسة انكريسينك وخمسه وعشرين على تلاتين وثلاثه دورابيوتيك',
  store_hint: 'pharmacy',
  items: [
    { spoken_name: 'ميوكريم', qty: 2 },
    { spoken_name: 'انكريسينك', qty: 5 },
    { spoken_name: 'دورابيوتيك', qty: 3 },
  ],
};
const CASES = [
  ['spoken drug not in the catalogue', decideMatch('ميوكريم', 2, [INC, BAR])],
  ['spoken drug matched', decideMatch('انكريسينك', 5, [INC, BAR])],
  ['spoken drug with nothing close', decideMatch('دورابيوتيك', 3, [INC, BAR])],
  ['quantity not a whole number 1-20', decideMatch('انكريسينك', 500, [INC, BAR])],
  ['quantity missing', decideMatch('انكريسينك', null, [INC, BAR])],
];

let ok = true;
console.log('== match decisions');
for (const [label, d] of CASES) {
  console.log(` ${label}: ${d.status}${d.reason ? ' (' + d.reason + ')' : ''} closest=${d.closest ? d.closest.name + ' ' + d.closest.score : 'none'}`);
}
const confirmed = CASES.filter(([, d]) => d.status === 'confirmed').map(([, d]) => d.row);
const review = CASES.filter(([, d]) => d.status === 'review');
ok = ok && confirmed.length === 1 && review.length === 4;

// Step 4: the invoice is plain code. Confirmed line 5 x 75.00, no pass, wallet empty.
const inv = invoiceFromOrder(confirmed, { items: confirmed.map((r) => ({ product_id: r.id, qty: 5 })), recommendations: [{ product_id: BAR.id, reason: 'بديل' }] }, { wallet_cents: 0, delivery_fee: 2000, cashback_bp: 300, pass: false, store_hint: 'pharmacy', text: 'خمسة انكريسينك' });
const nums = { goods: inv.goods, delivery: inv.delivery, wallet_used: inv.walletUsed, cash_goods: inv.cashGoods, cash_to_pay: inv.cashToPay, cashback: inv.cashback, recs: inv.recs.length };
console.log('\n== invoice', JSON.stringify(nums));
ok = ok && nums.goods === 37500 && nums.delivery === 2000 && nums.wallet_used === 0 && nums.cash_goods === 37500 && nums.cash_to_pay === 39500 && nums.cashback === 1125 && nums.recs === 0;

// The same basket with a wallet balance: wallet is the smaller of balance and goods, cashback only on cash.
const inv2 = invoiceFromOrder(confirmed, { items: [{ product_id: INC.id, qty: 5 }], recommendations: [] }, { wallet_cents: 10000, delivery_fee: 2000, cashback_bp: 300, pass: false, store_hint: 'pharmacy', text: 'خمسة انكريسينك' });
const n2 = { goods: inv2.goods, wallet_used: inv2.walletUsed, cash_goods: inv2.cashGoods, cash_to_pay: inv2.cashToPay, cashback: inv2.cashback };
console.log('== invoice with 100.00 wallet', JSON.stringify(n2));
ok = ok && n2.wallet_used === 10000 && n2.cash_goods === 27500 && n2.cash_to_pay === 29500 && n2.cashback === 825;

console.log(ok ? '\nALL PASS' : '\nFAILED');
process.exit(ok ? 0 : 1);
