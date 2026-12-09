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
const t1 = f.invoice.items.length === 0 && !f.decisions.some((d) => d.status === 'confirmed' && d.spoken_name === 'ميوكول كريم');
const t2 = names.includes('دورابيوتيك مج') && names.includes('ميوكول كريم') && names.includes('أنكريسين 25/30 مج');
const f2 = runVoiceFlow({ ...CAP, items: [CAP.items[0]] }, () => [PLAIN], ctx);
const t3 = f2.decisions[0].status === 'confirmed';
console.log('massage cream is not confirmed from "ميوكول كريم":', t1 ? 'PASS' : 'FAIL');
console.log('all three spoken items are in review, none vanish:', t2 ? 'PASS' : 'FAIL');
console.log('exact full-name product still confirms:', t3 ? 'PASS' : 'FAIL');
process.exit(t1 && t2 && t3 ? 0 : 1);
