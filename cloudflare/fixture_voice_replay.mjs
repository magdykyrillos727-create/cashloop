// Replays the captured real extraction (no model call) through the whole decision.
import { runVoiceFlow } from './src/assistant.js';
const CAP = { transcript: 'عايز اتنين ميوكول كريم وخمسه أنكريسين 25/30 مج وتلاتة دورابيوتيك مج', store_hint: 'pharmacy',
  items: [{ spoken_name: 'ميوكول كريم', qty: 2 }, { spoken_name: 'أنكريسين 25/30 مج', qty: 5 }, { spoken_name: 'دورابيوتيك مج', qty: 3 }] };
const R = (id, n, p) => ({ id, name_ar: n, price_cents: p, merchant_id: 3, merchant_name: 'صيدلية', merchant_sector: 'pharmacy', unit: 'علبة' });
const MASSAGE = R(3635, 'ميوكول كريم مساج 60جم', 7100), PLAIN = R(3636, 'ميوكول كريم 30جم', 5000);
const rows = { 'ميوكول كريم': [MASSAGE], 'أنكريسين 25/30 مج': [R(1, 'لوربرينا 25 مجم 30 قرص', 9000)], 'دورابيوتيك مج': [R(2, 'دورابيوتيك 500 مجم 8 كبسولات', 6000)] };
const ctx = { wallet_cents: 0, pass: false, delivery_fee: 2000, cashback_bp: 300 };
const f = runVoiceFlow(CAP, (n) => rows[n] || [], ctx);
console.log(JSON.stringify(f.decisions), '\nreview:', JSON.stringify(f.review), '\ninvoice lines:', f.invoice.items.length);
const names = f.review.map((r) => r.spoken_name);
const t1 = !f.decisions.some((d) => d.status === 'confirmed' && d.spoken_name === 'ميوكول كريم');
// the glued conjunction ("وتلاتة") is read as the count 3, so the third line passes both guards and is invoiced
const t2 = f.invoice.items.length === 1 && f.invoice.items[0].qty === 3 && names.length === 2 && names.includes('ميوكول كريم') && names.includes('أنكريسين 25/30 مج');
const f2 = runVoiceFlow({ ...CAP, items: [CAP.items[0]] }, () => [PLAIN], ctx);
const t3 = f2.decisions[0].status === 'confirmed';
// guards disagree: the model said 3 but the transcript has no readable count next to the name -> held, not dropped
const f3 = runVoiceFlow({ transcript: 'دورابيوتيك مج', store_hint: 'pharmacy', items: [{ spoken_name: 'دورابيوتيك مج', qty: 3 }] }, (n) => rows[n] || [], ctx);
const t4 = f3.invoice.items.length === 0 && f3.review.length === 1 && f3.review[0].source === 'line_guard';
console.log('massage cream is not confirmed from "ميوكول كريم":', t1 ? 'PASS' : 'FAIL');
console.log('"وتلاتة" reads as 3: line invoiced, other two in review:', t2 ? 'PASS' : 'FAIL');
console.log('exact full-name product still confirms:', t3 ? 'PASS' : 'FAIL');
console.log('guards disagree -> held in review, never dropped:', t4 ? 'PASS' : 'FAIL');
process.exit(t1 && t2 && t3 && t4 ? 0 : 1);
