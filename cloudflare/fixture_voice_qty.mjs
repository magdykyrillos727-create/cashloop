// Replays the 10:31:55 spoken request through the invoice builder with no model call at all: the transcript and
// the model's own JSON are the captured fixture. It proves the two release-gate rules - a line whose quantity
// the words do not carry never reaches the invoice, and a pharmacy never gets a substitute suggested.
import { invoiceFromOrder } from './src/assistant.js';

const ROWS = [
  { id: 2420, name_ar: 'انكريسينك 25/30مجم 7 اقراص', name_en: 'INCRESYNC 25/30 MG 7 TABS', unit: 'أقراص', price_cents: 7500, merchant_id: 3, merchant_name: 'صيدلية الشفاء', merchant_sector: 'pharmacy', image_url: '', emoji: '💊', price_on_request: 0, show_cashback: 0 },
  { id: 1154, name_ar: 'بارنيتيل 10 مجم 10 قرص', name_en: '', unit: 'قرص', price_cents: 440, merchant_id: 3, merchant_name: 'صيدلية الشفاء', merchant_sector: 'pharmacy', image_url: '', emoji: '💊', price_on_request: 0, show_cashback: 0 },
  { id: 460, name_ar: 'ديليكورل 10 مجم 10 قرص', name_en: '', unit: 'قرص', price_cents: 700, merchant_id: 3, merchant_name: 'صيدلية الشفاء', merchant_sector: 'pharmacy', image_url: '', emoji: '💊', price_on_request: 0, show_cashback: 0 },
];
const CTX = { wallet_cents: 0, delivery_fee: 2000, cashback_bp: 300, pass: false };

// 1) The real capture: خمسة came back as 500, and the model answered qty 2 for it.
const SAID = 'عايز اتنين ميوكريم و 500 انكريسين و 25 على 30 مج و3 درابيوتيك مج';
const MODEL = { items: [{ product_id: 2420, qty: 2 }], recommendations: [{ product_id: 1154, reason: 'بديل مقترح لتهدئة الأعصاب' }, { product_id: 460, reason: 'بديل مهدئ متاح' }] };
const a = invoiceFromOrder(ROWS, MODEL, { ...CTX, text: SAID });

// 2) Positive control: the same row with a quantity the words really carry.
const b = invoiceFromOrder(ROWS, { items: [{ product_id: 2420, qty: 2 }], recommendations: MODEL.recommendations }, { ...CTX, text: 'عايز اتنين انكريسينك ٢٥ على ٣٠' });
// 3) A name the catalogue does not carry: the model still picked the nearest row, but the words do not support it.
const c = invoiceFromOrder(ROWS, { items: [{ product_id: 2420, qty: 2 }], recommendations: [] }, { ...CTX, text: 'عايز اتنين بنادول' });

const show = (name, r) => {
  console.log(`\n== ${name}`);
  console.log('  items :', JSON.stringify(r.items.map((i) => ({ id: i.product_id, name: i.name, qty: i.qty, line: i.line_total })), null, 0));
  console.log('  held  :', JSON.stringify(r.held || []));
  console.log('  recs  :', JSON.stringify(r.recs.map((x) => x.row.name_ar)));
  console.log('  goods :', r.goods, ' delivery:', r.delivery, ' cash:', r.cashToPay, ' cashback:', r.cashback);
};
show('captured 10:31:55 request', a);
show('control: quantity really said', b);
show('control: name not in the catalogue', c);

const ok1 = a.items.length === 0 && (a.held || []).length === 1 && a.recs.length === 0;
const ok2 = b.items.length === 1 && b.items[0].qty === 2 && b.recs.length === 0;
const ok3 = c.items.length === 0 && (c.held || []).length === 1 && c.held[0].reason === 'name' && c.held[0].suggestedAlternative === null;
console.log('\nRULE 1 (unspoken quantity never invoiced):', ok1 ? 'PASS' : 'FAIL');
console.log('RULE 2 (no medicine substitute offered)   :', ok2 ? 'PASS' : 'FAIL');
console.log('RULE 3 (unsupported name goes to review)  :', ok3 ? 'PASS' : 'FAIL');
console.log(ok1 && ok2 && ok3 ? '\nALL PASS' : '\nFAILED');
process.exit(ok1 && ok2 && ok3 ? 0 : 1);
