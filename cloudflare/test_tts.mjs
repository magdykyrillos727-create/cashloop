// The TTS route, without a model and without a key: the request we would send, the audio we would keep,
// and the flag that keeps the route shut.
//   node cloudflare/test_tts.mjs
import worker from './src/index.js';
import { ttsBody, pickAudio, TTS_MODEL, TTS_URL, TTS_VOICE, TTS_STYLE } from './src/tts.js';

const out = [];
const check = (name, ok, extra = '') => { out.push(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ' - ' + extra : ''}`); return ok; };

const body = ttsBody({ text: 'هاتلي تلات مياه نستله <short pause> وكيلو رز', style: 'casual' });
check('the model is the TTS one', body.model === TTS_MODEL, body.model);
check('the transcript is the text, verbatim', body.input[0].content[0].text.includes('هاتلي تلات مياه نستله'), body.input[0].content[0].text);
check('the style rides in speech_metadata, not in the transcript',
  body.input[0].content[0].annotations[0].type === 'speech_metadata' && body.input[0].content[0].annotations[0].style === 'casual');
check('the voice is the one he hears from Instinct', body.generation_config.speech_config[0].voice === 'Achird', JSON.stringify(body.generation_config));
check('the style direction is the short one, not a paragraph', (() => {
  const st = ttsBody({}).input[0].content[0].annotations[0].style;
  return /calm and confident/.test(st) && /Egyptian/.test(st) && st.length < 260
    && /product and its price/.test(st) && /then one question/.test(st)
    && /no greeting/.test(st) && /no filler/.test(st);
})(), ttsBody({}).input[0].content[0].annotations[0].style);
check('the answer is asked for as WAV', body.response_format.type === 'audio' && body.response_format.mime_type === 'audio/wav');

const ok = { steps: [{ content: [{ mime_type: 'audio/wav', data: 'UklGRg==' }] }] };
const picked = pickAudio(ok);
check('the audio is found in steps[].content[]', picked && picked.audio === 'UklGRg==' && picked.mime === 'audio/wav');
check('a text answer is not audio', pickAudio({ steps: [{ content: [{ text: 'مرحبا' }] }] }) === null);
check('an empty answer is not audio', pickAudio({}) === null);

const db = { prepare: () => ({ bind() { return this; }, first: async () => null, all: async () => ({ results: [] }), run: async () => ({}) }) };
const call = async (env, b) => {
  const req = new Request('https://x.test/api/tts', {
    method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://cashloop.pages.dev' },
    body: JSON.stringify(b),
  });
  const res = await worker.fetch(req, env);
  return { status: res.status, body: await res.json().catch(() => ({})) };
};

const seen = [];
const fakeFetch = async (url, init) => {
  seen.push({ url, body: JSON.parse(init.body) });
  return { ok: true, status: 200, text: async () => JSON.stringify({ steps: [{ content: [{ mime_type: 'audio/wav', data: 'QUJD' }] }] }) };
};

{
  const env = { DB: db, GEMINI_API_KEY: 'k' };
  const shut = await call(env, { text: 'اختبار' });
  check('with the flag off the route does not exist', shut.status === 404, String(shut.status));
  check('and nothing was spent', seen.length === 0);
}
{
  const env = { DB: db, GEMINI_API_KEY: 'k', TTS_ENABLED: '1', __ttsFetch: fakeFetch };
  const open = await call(env, { text: 'هاتلي تلات مياه نستله' });
  check('with the flag on it answers with audio', open.status === 200 && open.body.audio === 'QUJD' && open.body.mime === 'audio/wav', JSON.stringify(open.body).slice(0, 120));
  check('it posted to the interactions endpoint', seen[0] && seen[0].url === TTS_URL, seen[0] && seen[0].url);
  check('the transcript went out as sent', seen[0] && seen[0].body.input[0].content[0].text === 'هاتلي تلات مياه نستله');
  const empty = await call(env, { text: '' });
  check('an empty text is refused before any call', empty.status === 400 && seen.length === 1, String(empty.status));
}
{
  const env = { DB: db, GEMINI_API_KEY: 'k', TTS_ENABLED: '1', __ttsFetch: async () => ({ ok: false, status: 429, text: async () => '{"error":"quota"}' }) };
  const r = await call(env, { text: 'اختبار' });
  check('a quota refusal comes back as 429, not as silence', r.status === 429, String(r.status));
}
{
  const env = { DB: db, GEMINI_API_KEY: 'k', TTS_ENABLED: '1', __ttsFetch: async () => ({ ok: true, status: 200, text: async () => JSON.stringify({ steps: [{ content: [{ text: 'no audio here' }] }] }) }) };
  const r = await call(env, { text: 'اختبار' });
  check('an answer with no audio is an error, not a file', r.status === 502, String(r.status));
}

{
  // No ceiling of ours on spoken answers any more: a spent counter must not refuse before Google does. When
  // Google's own quota is gone the call fails on its own and the phone speaks with its own voice.
  let called = 0;
  const full = { prepare: () => ({ bind() { return this; }, first: async () => ({ calls: 60 }), all: async () => ({ results: [] }), run: async () => ({}) }) };
  const env = { DB: full, GEMINI_API_KEY: 'k', TTS_ENABLED: '1', __ttsFetch: async () => { called++; return { ok: true, status: 200, text: async () => JSON.stringify({ steps: [{ content: [{ mime_type: 'audio/wav', data: 'QUJD' }] }] }) }; } };
  const r = await call(env, { text: 'اختبار' });
  check('a spent counter does not refuse before Google does', r.status !== 429 && called === 1, String(r.status) + '/' + called);
}
{
  // A spoken answer that worked is counted, so the count only moves on the calls that actually spent quota.
  let ran = 0;
  const counting = { prepare: (sql) => ({ bind() { return this; }, first: async () => null, all: async () => ({ results: [] }), run: async () => { if (/model_usage/i.test(sql)) ran++; return {}; } }) };
  const env = { DB: counting, GEMINI_API_KEY: 'k', TTS_ENABLED: '1', __ttsFetch: async () => ({ ok: true, status: 200, text: async () => JSON.stringify({ steps: [{ content: [{ mime_type: 'audio/wav', data: 'QUJD' }] }] }) }) };
  const r = await call(env, { text: 'اختبار' });
  check('a spoken answer is counted against the day', r.status === 200 && ran === 1, String(r.status) + '/' + ran);
}

console.log(out.join('\n'));
const failed = out.filter((l) => l.startsWith('FAIL'));
console.log(`\n${out.length - failed.length}/${out.length} passed`);
process.exit(failed.length ? 1 : 0);
