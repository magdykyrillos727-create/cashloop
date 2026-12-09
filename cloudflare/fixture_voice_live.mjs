// The live /assistant/voice path with a recording, a mocked model and a mocked catalogue: same held/confirmed split
// and the same invoice as the replay, and the proof route answers identically. No model request, no network.
import worker from './src/index.js';
const CAP = { transcript: 'عايز اتنين ميوكول كريم وخمسه أنكريسين 25/30 مج وتلاتة دورابيوتيك مج', store_hint: 'pharmacy',
  items: [{ spoken_name: 'ميوكول كريم', qty: 2 }, { spoken_name: 'أنكريسين 25/30 مج', qty: 5 }, { spoken_name: 'دورابيوتيك مج', qty: 3 }] };
const R = (id, n, p) => ({ id, name_ar: n, price_cents: p, merchant_id: 3, merchant_name: 'صيدلية', merchant_sector: 'pharmacy', unit: 'علبة' });
const ROWS = {
  'ميوكول كريم': [R(3635,'ميوكول كريم مساج 60جم',7100),R(3636,'ميوكول جل مساج كولد 60جم',8500),R(3637,'ميوكول جل التدليك 60جم',8500),R(3638,'ميوكول سبراي تدليك 200مل',27000)],
  'أنكريسين 25/30 مج': [R(1,'لوربرينا 25 مجم 30 قرص',9000)],
  'دورابيوتيك مج': [R(5198,'دورابيوتيك 500 مجم 8 كبسولات',900)],
};
let modelCalls = 0;
const db = { prepare: () => ({ bind() { return this; }, first: async () => null, all: async () => ({ results: [] }), run: async () => ({}) }) };
const calls = [];
const env = { DB: db, __voiceCaller: async () => { modelCalls++; return { text: JSON.stringify(CAP), usage: { prompt: 1276, output: 146 } }; }, __voiceSearch: async (n) => { calls.push(n); return n === 'ميوكول' ? ROWS['ميوكول كريم'] : (ROWS[n] || []); } };
const call = async (path) => {
  const req = new Request('https://x.test' + path, { method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://cashloop.pages.dev', 'x-device-id': 'dev1' }, body: JSON.stringify({ audio: 'AAA', mime: 'audio/mpeg' }) });
  const res = await worker.fetch(req, env);
  return { status: res.status, body: await res.json() };
};
const live = await call('/api/assistant/voice');
const proof = await call('/api/voice/order');
console.log('live', live.status, 'proof', proof.status, 'model calls', modelCalls);
const L = live.body;
console.log('items:', JSON.stringify((L.items || []).map((i) => [i.name, i.qty, i.line_total])));
console.log('held:', JSON.stringify((L.held || []).map((h) => [h.spoken_name, h.reason, (h.options || []).length])));
console.log('searches:', JSON.stringify(calls.slice(0,5)));
console.log('missing:', JSON.stringify(L.missing));
console.log('totals:', JSON.stringify([L.total, L.delivery_fee, L.cash_to_pay, L.cashback]));
const same = (k) => JSON.stringify(L[k]) === JSON.stringify(proof.body[k]);
const t1 = live.status === 200 && L.items.length === 1 && L.items[0].qty === 3 && L.items[0].name.includes('دورابيوتيك');
const t2 = L.held.length === 1 && L.held[0].reason === 'several_forms' && L.held[0].options.length === 4 && L.missing.length === 1 && L.missing[0].includes('أنكريسين');
const t3 = ['items', 'held', 'total', 'cash_to_pay', 'cashback', 'delivery_fee'].every(same);
const t4 = modelCalls === 2 && !Object.keys(L).includes('model_json');
console.log('live path: one confirmed line, one held with 4 forms, one not available, none on the invoice by guess:', t1 && t2 ? 'PASS' : 'FAIL');
console.log('live path == proof route (items, held, totals):', t3 ? 'PASS' : 'FAIL');
console.log('only the mocked model was called (once per request):', t4 ? 'PASS' : 'FAIL');
process.exit(t1 && t2 && t3 && t4 ? 0 : 1);
