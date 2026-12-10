// The voice flow from the owner's spec, proved without a model call: what the extraction would return is the
// fixture, the match decision and the invoice arithmetic are the real code.
import { decideMatch, invoiceFromOrder } from './src/assistant.js';

// The shop's own rate rides on the row, because that is what a real search returns (m.cashback_bp) and the
// invoice reads the rate per line so a basket from two shops is not priced at one shop's rate. Without it the
// line falls back to 0 bp and the cashback assertion below could never hold.
const ROW = (id, name, price) => ({ id, name_ar: name, name_en: '', unit: 'أقراص', price_cents: price, merchant_id: 3, merchant_name: 'صيدلية الشفاء', merchant_sector: 'pharmacy', image_url: '', emoji: '💊', price_on_request: 0, show_cashback: 0, cashback_bp: 300 });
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

console.log(ok ? '\nMATCH + INVOICE PASS' : '\nMATCH + INVOICE FAILED');

// --- the two model calls, with the model mocked: no network, no quota -------------------------------
import { extractVoice, replyVoice, resolveRecs } from './src/assistant.js';

const FAKE_EXTRACT = {
  transcript: 'عايز اتنين ميوكريم وخمسة انكريسينك',
  store_hint: 'pharmacy',
  items: [{ spoken_name: 'ميوكريم', qty: 2 }, { spoken_name: 'انكريسينك', qty: null }, { spoken_name: '', qty: 3 }],
};
const fakeExtractCaller = async () => ({ text: JSON.stringify(FAKE_EXTRACT), usage: { prompt: 900, output: 40 } });
const ex = await extractVoice({}, { data: 'AAA', mime: 'audio/mpeg' }, fakeExtractCaller);
console.log('\n== extraction (mocked model)', JSON.stringify(ex));
const exOk = ex && ex.store_hint === 'pharmacy' && ex.items.length === 2 && ex.items[1].qty === null && ex.transcript.includes('ميوكريم');
console.log('extraction shape, blank names dropped, null qty kept:', exOk ? 'PASS' : 'FAIL');

const HYPER = { id: 900, name_ar: 'لبن جهينة ١ لتر', price_cents: 3200, merchant_id: 1, merchant_sector: 'hyper', image_url: '' };
const DRUG = { id: 1154, name_ar: 'بارنيتيل 10 مجم', price_cents: 440, merchant_id: 3, merchant_sector: 'pharmacy', image_url: '' };
const fakeReplyCaller = async () => ({ text: JSON.stringify({ reply: 'تمام، الانكريسينك محتاج كمية.', rec_ids: [900, 1154, 777] }), usage: { prompt: 300, output: 30 } });
const rp = await replyVoice({}, 'عايز اتنين ميوكريم وخمسة انكريسينك', [{ name: 'انكريسينك', qty: 5, line_total: 37500 }], [HYPER, DRUG], fakeReplyCaller);
const recs = resolveRecs([HYPER, DRUG], rp.rec_ids);
console.log('== reply (mocked model)', JSON.stringify(rp), '-> resolved', JSON.stringify(recs));
const recOk = recs.length === 1 && recs[0].id === 900 && recs[0].price_cents === 3200;
console.log('a drug id and an unknown id are dropped, price comes from the row:', recOk ? 'PASS' : 'FAIL');
console.log(exOk && recOk ? 'MODEL CALLS PASS' : 'MODEL CALLS FAILED');
const all = ok && exOk && recOk;
console.log(all ? '\nALL PASS' : '\nFAILED');
process.exit(all ? 0 : 1);
