// The ear: the phone's recogniser first, the model only as an optional second ear, and an honest line when
// neither can hear. On 2026-12-11 the model quota was spent, so every recording answered 502
// «مقدرتش أسمع التسجيل», and the page sat on that error instead of handing the microphone back to the phone.
//
//   node cloudflare/test_voice_fallback.mjs
import { readdirSync, readFileSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
import worker from './src/index.js';

const here = dirname(fileURLToPath(import.meta.url));
const FILE = '/tmp/cashloop-voice-fallback.db';
rmSync(FILE, { force: true });
const db = new Database(FILE);
for (const f of readdirSync(join(here, 'migrations')).filter((x) => x.endsWith('.sql')).sort()) {
  db.exec(readFileSync(join(here, 'migrations', f), 'utf8'));
}
const stmt = (sql) => {
  let a = [];
  const st = {
    bind(...x) { a = x; return st; },
    async first() { return db.prepare(sql).get(...a) ?? null; },
    async all() { return { results: db.prepare(sql).all(...a) }; },
    async run() { return { success: true, meta: db.prepare(sql).run(...a) }; },
  };
  return st;
};
const env = { DB: { prepare: stmt } };   // no GEMINI_API_KEY: the model ear is unavailable, as it was live

const out = [];
const check = (name, ok, extra = '') => { out.push(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ' - ' + extra : ''}`); return ok; };

// 1. the Worker says why it could not hear, in a code the page can act on
{
  const r = await worker.fetch(new Request('https://x/api/assistant/voice', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ audio: 'UklGRg==', mime: 'audio/webm' }),
  }), env);
  const body = await r.json().catch(() => ({}));
  check('a recording it cannot hear is not a bare 502', r.status === 503, String(r.status));
  check('and it carries the code the page switches on', body.code === 'stt_unavailable', JSON.stringify(body.code));
  check('and it tells the customer to type, not that the network broke',
    /اكتب/.test(String(body.error || '')) && !/الشبكة/.test(String(body.error || '')), String(body.error || '').slice(0, 60));
}

// 2. the page: the recording is started first, the recogniser is the fallback (كيرلس، ٢٤ ديسمبر)
{
  const src = readFileSync(join(here, 'site', 'voice2.js'), 'utf8');
  const start = src.slice(src.indexOf('function ai2Start('), src.indexOf('function ai2CanRecord'));
  const recogAt = start.indexOf('ai2StartRecogniser(handsFree)');
  const recAt = start.indexOf('ai2StartRecorder()');
  check('ai2Start starts the recorder first, the recogniser is the fallback', recAt > -1 && (recogAt === -1 || recAt < recogAt), `recorder@${recAt} recogniser@${recogAt}`);
  check('a browser with no recogniser is told plainly that voice is not available here',
    /VOICE_UNAVAILABLE/.test(start), 'VOICE_UNAVAILABLE in ai2Start');
  check('the page handles stt_unavailable by handing the ear back to the phone',
    /stt_unavailable/.test(src) && /ai2StartRecogniser/.test(src.slice(src.indexOf('stt_unavailable'), src.indexOf('stt_unavailable') + 900)),
    'fallback present');
  check('and it offers typing when there is no recogniser to hand back to',
    /VOICE_TRY_TYPE/.test(src), 'VOICE_TRY_TYPE used');
}

// 2b. the ear keeps listening: a silence restarts it, a long silence closes it quietly, and only a browser
//     that will not listen at all earns a message. The rule is read out of the page itself, not copied.
{
  const src = readFileSync(join(here, 'site', 'voice2.js'), 'utf8');
  const at = src.indexOf('function ai2EarDecision');
  const body = src.slice(at, src.indexOf('\n}', at) + 2);
  const AI2_SILENT_LIMIT = 15000;
  const decide = new Function('AI2_SILENT_LIMIT', `${body}; return ai2EarDecision;`)(AI2_SILENT_LIMIT);
  const D = (o) => decide({ armed: true, heard: false, sessionMs: 3000, quickEnds: 0, sinceHeardMs: 3000, limit: AI2_SILENT_LIMIT, ...o });
  check('a session ended by silence starts itself again', D({}) === 'restart', D({}));
  check('and it says nothing to the customer about it', !/no-speech[\s\S]{0,120}ai2MicFail/.test(src), 'no-speech is not a failure');
  check('a mic switched off does nothing at all', D({ armed: false }) === 'ignore', D({ armed: false }));
  check('a long silence closes quietly instead of erroring', D({ sinceHeardMs: 16000 }) === 'quiet', D({ sinceHeardMs: 16000 }));
  check('the long silence is 15 seconds', /AI2_SILENT_LIMIT = 15000/.test(src), '15 s');
  // The server voice is the only voice. When the TTS call fails or the day's allowance is spent, the words go up as
// text and the phone's own voice does not step in: a second voice reading the same line is a different person.
check('a failed server voice falls back to text, not to the phone voice', (() => {
  const fail = src.indexOf('ai2RevealAt(full, text, 1);');
  const device = src.indexOf('if (ai2SpeakDevice(text, finish))');
  const returns = /ai2RevealAt\(full, text, 1\);\s*\n\s*AI2\.speaking = false;[\s\S]{0,160}?return;/.test(src);
  return fail > 0 && device > fail && returns;
})(), 'the failure branch has to end before the device voice is reached');
check('the quiet close speaks a normal sentence', /QUIET_CLOSE/.test(src) && /ai2Speak\(QUIET_CLOSE\)/.test(src), 'spoken, not an error');
  check('three sessions that end in a blink are the only failure', D({ sessionMs: 100, quickEnds: 3 }) === 'fail', D({ sessionMs: 100, quickEnds: 3 }));
  check('and one blink on its own is just a restart', D({ sessionMs: 100, quickEnds: 1 }) === 'restart', D({ sessionMs: 100, quickEnds: 1 }));
  check('speech that was heard resets the silence clock', D({ heard: true, sinceHeardMs: 20000 }) === 'restart', D({ heard: true, sinceHeardMs: 20000 }));
}

// 3. the counters are per kind: a spent text allowance is not a spent voice allowance
{
  const cols = db.prepare("SELECT name FROM pragma_table_info('model_usage')").all().map((r) => r.name);
  check('model_usage counts per kind', cols.includes('kind'), cols.join(','));
  const tts = readFileSync(join(here, 'src', 'tts.js'), 'utf8');
  check('the speech counter writes its own kind', /'tts'/.test(tts) && /kind/.test(tts), 'tts kind');
  const asst = readFileSync(join(here, 'src', 'assistant.js'), 'utf8');
  check('a quota (429) is marked for the day and a temporary fault only cools down',
    /r\.quota\) await markModelDown/.test(asst) && /coolDown\(env, model\)/.test(asst), 'quota vs cooldown');
}

console.log(out.join('\n'));
const failed = out.filter((l) => l.startsWith('FAIL'));
console.log(`\n${out.length - failed.length}/${out.length} passed`);
process.exit(failed.length ? 1 : 0);
