// The live /assistant/voice path with a recording, a mocked ear and a mocked catalogue. The words that were heard
// go through the same assistant the typed path uses, so a spoken sentence reaches the tools; the deterministic
// spoken flow is still there as the fallback, and the proof route still answers. No model request, no network.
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
console.log('live', live.status, 'proof', proof.status, 'ear calls', modelCalls);
const L = live.body;
console.log('transcript:', JSON.stringify(L.transcript));
console.log('answer:', JSON.stringify(String(L.answer || '').slice(0, 120)));
console.log('items:', JSON.stringify((L.items || []).map((i) => [i.name, i.qty, i.line_total])));
const t1 = live.status === 200 && L.transcript === CAP.transcript;
const t2 = typeof L.answer === 'string' && L.answer.length > 0;
// Nothing on the shelf in this mock, so no price may appear in the words: a blank beats a wrong number.
const t3 = !/\d+\s*(جنيه|ج\b)/.test(String(L.answer || ''));
const t4 = proof.status === 200 && proof.body && typeof proof.body.answer === 'string';
const t5 = modelCalls === 2;
console.log('the voice request hears the recording once:', t1 ? 'PASS' : 'FAIL');
console.log('the words reach the assistant and come back answered:', t2 ? 'PASS' : 'FAIL');
console.log('no price the catalogue never gave:', t3 ? 'PASS' : 'FAIL');
console.log('the deterministic spoken flow still answers the proof route:', t4 ? 'PASS' : 'FAIL');
console.log('one ear call per request:', t5 ? 'PASS' : 'FAIL');
process.exit(t1 && t2 && t3 && t4 && t5 ? 0 : 1);
