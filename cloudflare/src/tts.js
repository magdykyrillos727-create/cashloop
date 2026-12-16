// Gemini TTS: text in, a WAV out. One small module so the shape of the request can be read and tested
// without a model and without a key.
//
// The reason this exists: our clips were made by a text-to-speech engine that reads a sentence flat, and
// they sounded like a translator. The Gemini TTS models take a verbatim transcript plus a turn-level style
// and inline vocal tags, and Egyptian Arabic is one of the languages they support, so the delivery can be
// directed instead of hoped for.
export const TTS_MODEL = 'gemini-3.8-flash-tts';
export const TTS_URL = 'https://generativelanguage.googleapis.com/v1beta/interactions';
// Achird is the voice he hears from Instinct, and the style below is the part that makes it sound the same:
// the same voice read flat is a different person. Short on purpose - a long direction is read as acting.
export const TTS_VOICE = 'Achird';
// Sustained delivery belongs in the style, not in the transcript: a transcript with stage directions in it
// is read out loud as words.
// The shape is part of the direction, not a hope: he picked a reply that carries the product and its price in one
// short sentence and ends with one question. A voice model left to itself drifts back to a chatty register - a
// greeting, a repeat of what he said, a filler - so the shape is written where the delivery is directed.
export const TTS_STYLE = 'calm and confident, unhurried; warm but not sugary; natural Egyptian colloquial Arabic; one short sentence with the product and its price, then one question; no greeting, no preamble, no repeating what he said, no filler';

export function ttsBody({ text, voice = TTS_VOICE, style = TTS_STYLE, model = TTS_MODEL }) {
  return {
    model,
    input: [{
      type: 'user_input',
      content: [{
        type: 'text',
        text: String(text || '').slice(0, 1500),
        annotations: [{ type: 'speech_metadata', style }],
      }],
    }],
    response_format: { type: 'audio', mime_type: 'audio/wav' },
    generation_config: { speech_config: [{ voice }] },
  };
}

// The audio comes back base64 in steps[].content[].data. Anything that is not audio is not played: a text
// answer or an error must never reach the customer's ears as a noise.
export function pickAudio(json) {
  for (const step of (json && json.steps) || []) {
    for (const part of (step && step.content) || []) {
      const mime = String((part && (part.mime_type || part.mimeType)) || '');
      if (part && part.data && /^audio\//.test(mime)) return { audio: part.data, mime };
    }
  }
  return null;
}

export async function synthesize(env, opts) {
  const key = env && env.GEMINI_API_KEY;
  if (!key) return { error: 'no key', code: 503 };
  const call = (env && env.__ttsFetch) || fetch;
  let r;
  try {
    r = await call(TTS_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify(ttsBody(opts || {})),
    });
  } catch (e) {
    return { error: 'network', code: 502 };
  }
  const t = await r.text();
  if (!r.ok) return { error: 'http ' + r.status, body: t.slice(0, 300), code: r.status === 429 ? 429 : 502 };
  let json;
  try { json = JSON.parse(t); } catch (e) { return { error: 'bad json', code: 502 }; }
  const a = pickAudio(json);
  if (!a) return { error: 'no audio', code: 502 };
  return { audio: a.audio, mime: a.mime, model: (opts && opts.model) || TTS_MODEL, chars: String((opts && opts.text) || '').length };
}

// What the day's spoken answers are counted under. The free tier is small and shared, so the app counts its
// own calls before Google refuses them, and the phone falls back to its own voice when the count is spent.
export const TTS_BUDGET_KEY = 'tts:' + TTS_MODEL;

// Pacific midnight is when Google's own daily allowance resets, so the counter's day is the Pacific day and
// not the UTC one: counting in UTC would hand back a fresh allowance three hours early.
export function ttsDay(now = Date.now()) {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles' }).format(new Date(now));
  } catch (e) {
    return new Date(now - 8 * 3600 * 1000).toISOString().slice(0, 10);
  }
}

export async function ttsCallsToday(env) {
  try {
    const row = await env.DB.prepare('SELECT calls FROM model_usage WHERE day = ? AND model = ? AND kind = ?')
      .bind(ttsDay(), TTS_BUDGET_KEY, 'tts').first();
    return row ? Number(row.calls) || 0 : 0;
  } catch (e) {
    return 0;
  }
}

export async function noteTtsCall(env) {
  try {
    await env.DB.prepare(
      `INSERT INTO model_usage (day, model, kind, calls, prompt_tokens, output_tokens, total_tokens) VALUES (?, ?, 'tts', 1, 0, 0, 0)
       ON CONFLICT(day, model, kind) DO UPDATE SET calls = calls + 1`
    ).bind(ttsDay(), TTS_BUDGET_KEY).run();
  } catch (e) {
    // A counter that cannot be written must not turn a spoken answer into silence.
  }
}
