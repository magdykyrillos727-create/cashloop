// Gemini speech. The key lives in the server environment only (GEMINI_API_KEY or GOOGLE_API_KEY) and
// never reaches the browser: the phone asks this server for audio and gets a WAV back.
// With no key the endpoint says so plainly and the phone falls back to its own voice.
// The current speech model on this key; the 2.5 preview still exists and is the fallback if this one is retired.
const MODEL = process.env.GEMINI_TTS_MODEL || 'gemini-3.8-flash-tts';
const FALLBACK_MODEL = 'gemini-2.5-flash-preview-tts';
const VOICE = process.env.GEMINI_TTS_VOICE || 'Kore';
const KEY = () => process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '';

const hasKey = () => !!KEY();

// Gemini returns raw 16-bit PCM; wrap it in a WAV header so any browser can play it.
function pcmToWav(pcm, rate = 24000, channels = 1) {
  const header = Buffer.alloc(44);
  const byteRate = rate * channels * 2;
  header.write('RIFF', 0); header.writeUInt32LE(36 + pcm.length, 4); header.write('WAVE', 8);
  header.write('fmt ', 12); header.writeUInt32LE(16, 16); header.writeUInt16LE(1, 20); header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(rate, 24); header.writeUInt32LE(byteRate, 28); header.writeUInt16LE(channels * 2, 32); header.writeUInt16LE(16, 34);
  header.write('data', 36); header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]);
}

async function synth(text) {
  if (!hasKey()) return { ok: false, reason: 'no_key' };
  const body = {
    contents: [{ parts: [{ text: String(text || '').slice(0, 900) }] }],
    generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: VOICE } } } },
  };
  // try the current model, then the older preview: a retired model must not silently mute the assistant
  let lastReason = 'api';
  for (const model of [MODEL, FALLBACK_MODEL].filter((m, i, a) => m && a.indexOf(m) === i)) {
    const r = await callModel(model, body);
    if (r.ok) return r;
    lastReason = r.reason;
  }
  return { ok: false, reason: lastReason };
}
async function callModel(model, body) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${KEY()}`;
  const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  if (!r.ok) return { ok: false, reason: 'api_' + r.status };
  const j = await r.json();
  const part = j && j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts && j.candidates[0].content.parts[0];
  const data = part && part.inlineData && part.inlineData.data;
  if (!data) return { ok: false, reason: 'no_audio' };
  const rate = (() => { const m = /rate=(\d+)/.exec((part.inlineData.mimeType || '')); return m ? +m[1] : 24000; })();
  return { ok: true, wav: pcmToWav(Buffer.from(data, 'base64'), rate), mime: 'audio/wav' };
}

module.exports = { synth, hasKey, VOICE, MODEL };
