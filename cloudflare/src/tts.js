// Gemini TTS: text in, a WAV out. One small module so the shape of the request can be read and tested
// without a model and without a key.
//
// The reason this exists: our clips were made by a text-to-speech engine that reads a sentence flat, and
// they sounded like a translator. The Gemini TTS models take a verbatim transcript plus a turn-level style
// and inline vocal tags, and Egyptian Arabic is one of the languages they support, so the delivery can be
// directed instead of hoped for.
export const TTS_MODEL = 'gemini-3.8-flash-tts';
export const TTS_URL = 'https://generativelanguage.googleapis.com/v1beta/interactions';
export const TTS_VOICE = 'Kore';
// Sustained delivery belongs in the style, not in the transcript: a transcript with stage directions in it
// is read out loud as words.
export const TTS_STYLE = 'speaking casually in Egyptian Arabic, like a customer at a shop counter: warm, quick, natural, not reading aloud';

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
