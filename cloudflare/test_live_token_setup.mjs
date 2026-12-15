// What the session is told before it opens, and how the quote is fetched.
//
// The browser sends only the model name; the language, the tools and the voice are set on the token the Worker mints, so
// this is where the listening language lives. The quote runs on every cart open, so its two statements share one round
// trip. Both are checked here against the real handler.
//
//   node test_live_token_setup.mjs
import { readdirSync, readFileSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
import worker from './src/index.js';

const here = dirname(fileURLToPath(import.meta.url));
const FILE = '/tmp/cashloop-live-token-setup.db';
rmSync(FILE, { force: true });
const db = new Database(FILE);
for (const f of readdirSync(join(here, 'migrations')).filter((x) => x.endsWith('.sql')).sort()) db.exec(readFileSync(join(here, 'migrations', f), 'utf8'));

let batchCalls = 0;
const stmt = (sql) => {
  let a = [];
  const st = {
    bind(...x) { a = x; return st; },
    async first() { return db.prepare(sql).get(...a) ?? null; },
    async all() { return { results: db.prepare(sql).all(...a) }; },
    async run() { return { success: true, meta: db.prepare(sql).run(...a) }; },
    __sql: sql, __args: () => a,
  };
  return st;
};
const DB = {
  prepare: stmt,
  async batch(list) { batchCalls++; return Promise.all(list.map((s) => s.all())); },
};

const now = new Date().toISOString();
db.prepare('INSERT INTO users(id,phone,name,created_at,active,token,token_issued_at) VALUES(?,?,?,?,1,?,?)')
  .run('u-owner', '01000000001', 'owner', now, 'tok-owner', now);
db.prepare("INSERT INTO merchants(id,name,sector,sector_ar,cashback_bp,show_cashback,emoji) VALUES(3,'صيدلية الشفاء','pharmacy','صيدلية',200,1,'💊')").run();
db.prepare("INSERT INTO products(id,merchant_id,sku,name_ar,category,price_cents,in_stock,hidden) VALUES(15539,3,'S1','كلير اير 10 مجم 7 أقراص','أدوية',5000,1,0)").run();

const env = { DB, LIVE_TEST: '1', GEMINI_API_KEY: 'test-key' };
const out = [];
let failed = 0;
const check = (name, ok, extra = '') => { if (!ok) failed++; out.push(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ' - ' + extra : ''}`); return ok; };

// ── the session setup ────────────────────────────────────────────────────────────────────────────────
const minted = [];
const realFetch = globalThis.fetch;
const stub = (responder) => { globalThis.fetch = async (url, init) => { if (!String(url).includes('auth_tokens')) return realFetch(url, init); minted.push(JSON.parse(init.body)); return responder(minted.length); }; };
const token = () => worker.fetch(new Request('https://cashloop.test/live/token', { method: 'POST', headers: { authorization: 'Bearer tok-owner', 'content-type': 'application/json' }, body: JSON.stringify({ model: 'gemini-3.8-live' }) }), env);

stub(() => new Response(JSON.stringify({ name: 'auth_tokens/t1' }), { status: 200 }));
let r = await token();
const setup = minted.at(-1)?.bidiGenerateContentSetup || {};
check('the session opens', r.status === 200, `status ${r.status}`);
check('it listens in Egyptian Arabic', setup.generationConfig?.speechConfig?.languageCode === 'ar-EG', JSON.stringify(setup.generationConfig?.speechConfig?.languageCode));
check('the approved voice is kept', !!setup.generationConfig?.speechConfig?.voiceConfig?.prebuiltVoiceConfig?.voiceName, 'voice set');
check('the transcription is on for both directions', 'inputAudioTranscription' in setup && 'outputAudioTranscription' in setup);
check('the listening language is pinned to Egyptian Arabic, not left to detection', JSON.stringify(setup.inputAudioTranscription?.languageCodes) === JSON.stringify(['ar-EG']) && JSON.stringify(setup.outputAudioTranscription?.languageCodes) === JSON.stringify(['ar-EG']), JSON.stringify(setup.inputAudioTranscription));
check('the browser cannot choose the model', setup.model === 'models/gemini-3.8-live', setup.model);
// A short answer right after the assistant stops speaking was being missed: the start of speech has to be sensitive
// enough for ordinary speech, not only for a loud, clean one.
check('the start of speech is sensitive to a normal voice', setup.realtimeInputConfig?.automaticActivityDetection?.startOfSpeechSensitivity === 'START_SENSITIVITY_HIGH', JSON.stringify(setup.realtimeInputConfig?.automaticActivityDetection));
check('and the end of speech does not cut the last word', setup.realtimeInputConfig?.automaticActivityDetection?.endOfSpeechSensitivity === 'END_SENSITIVITY_MEDIUM', JSON.stringify(setup.realtimeInputConfig?.automaticActivityDetection));

// A provider that refuses the language hint must not leave him with a page that cannot connect.
minted.length = 0;
stub((n) => (n === 1
  ? new Response('{"error":{"message":"languageCode is not supported for this model"}}', { status: 400 })
  : new Response(JSON.stringify({ name: 'auth_tokens/t2' }), { status: 200 })));
r = await token();
check('a refused language hint retries without it instead of failing the session', r.status === 200 && minted.length === 2 && !('languageCode' in (minted[1].bidiGenerateContentSetup.generationConfig.speechConfig || {})) && !('inputAudioTranscription' in minted[1].bidiGenerateContentSetup), `status ${r.status}, ${minted.length} mints`);

// ── the quote, in one round trip ─────────────────────────────────────────────────────────────────────
batchCalls = 0;
const qr = await worker.fetch(new Request('https://cashloop.test/api/quote', { method: 'POST', headers: { authorization: 'Bearer tok-owner', 'content-type': 'application/json' }, body: JSON.stringify({ items: [{ merchant_id: 3, product_id: 15539, qty: 1 }] }) }), env);
const q = await qr.json();
check('the quote answers', qr.status === 200 && q.cash_to_pay === 7000, `status ${qr.status}, cash_to_pay ${q.cash_to_pay}`);
check('both statements travel in one batch', batchCalls === 1, `${batchCalls} batch calls`);
check('the price and the delivery are the shelf and the fee', q.stores?.[0]?.lines?.[0]?.price === 5000 && q.delivery_due === 2000, `${q.stores?.[0]?.lines?.[0]?.price} + ${q.delivery_due}`);

globalThis.fetch = realFetch;
console.log(out.join('\n'));
console.log(`\n${out.length - failed}/${out.length} checks passed`);
process.exit(failed ? 1 : 0);
