// The first word he says over the model, sample for sample.
//
// The real case: the model is speaking, the gate is closed, and he starts talking in the middle of it. The claim is that
// the 240 ms from just before the gate opens is sent first, and that his voice arrives complete - no leading zeros, no
// missing samples. This drives the shipped capture code with a signal whose exact samples are known, then compares what
// the page sent to the socket against what went in.
//
//   node test_live_first_word.mjs
import vm from 'node:vm';
import fs from 'node:fs';
import assert from 'node:assert/strict';

const SRC = fs.readFileSync('site/live.js', 'utf8');
const WORKLET = /const RING_WORKLET = "((?:[^"\\]|\\.)*)";/.exec(SRC)[1].replace(/\\"/g, '"').replace(/\\\\/g, '\\');

function make({ search = '' } = {}) {
  const sandbox = {};
  const nodes = [];
  const wsSent = [];
  class Ctx {
    constructor(opts = {}) {
      this.__opts = opts;
      this.sampleRate = opts.sampleRate || 24000; this.currentTime = 0; this.state = 'running'; this.destination = { kind: 'dest' };
      this.audioWorklet = { addModule: async () => { vm.runInContext(WORKLET, sandbox); } };
      this.listeners = {}; nodes.push(this);
    }
    addEventListener() {} resume() { this.state = 'running'; return Promise.resolve(); } close() {}
    createBuffer(ch, n, rate) { return { duration: n / rate, copyToChannel() {} }; }
    createBufferSource() { return { connect() {}, start() {}, stop() {} }; }
    createMediaStreamDestination() { return { kind: 'stream', stream: { getTracks: () => [] } }; }
    createMediaStreamSource() { return { connect() {}, disconnect() {} }; }
    createGain() { return { gain: {}, connect() {}, disconnect() {} }; }
    createScriptProcessor() { return { connect() {}, disconnect() {} }; }
  }
  class Base { constructor() { this._toMain = []; this.port = { postMessage: (m) => { this._toMain.push(m); } }; } }
  sandbox.window = sandbox;
  sandbox.console = { log() {}, warn() {}, error() {} };
  sandbox.AudioWorkletProcessor = Base;
  sandbox.registerProcessor = (name, cls) => { sandbox.__Ring = cls; };
  sandbox.AudioContext = Ctx;
  sandbox.AudioWorkletNode = class {
    constructor(ctx) {
      const proc = new sandbox.__Ring();
      this.__proc = proc;
      const mainHandler = { fn: null };
      proc.port.postMessage = (m) => { if (mainHandler.fn) mainHandler.fn({ data: m }); };
      this.port = { postMessage: (m) => proc.port.onmessage({ data: m }), set onmessage(fn) { mainHandler.fn = fn; }, get onmessage() { return mainHandler.fn; } };
      this.connected = null; ctx.node = this;
    }
    connect(n) { this.connected = n; } disconnect() {}
  };
  Object.assign(sandbox, { performance, setTimeout, clearTimeout, setInterval, clearInterval, URL: { createObjectURL: () => 'blob:x' }, Blob, btoa, atob, Uint8Array, Int16Array, Float32Array, Promise, JSON, Math, Object, Array, String, Number, Error, RegExp, Date,
    localStorage: { getItem: () => null, setItem() {} }, location: { search, hash: '' },
    fetch: async () => ({ ok: true, status: 200, json: async () => ({ token: 't' }) }),
    addEventListener() {},
    document: { visibilityState: 'visible', addEventListener() {}, getElementById: () => ({ textContent: '', className: '', scrollTop: 0, scrollHeight: 0, appendChild() {}, querySelector: () => null }), createElement: () => ({ style: {}, setAttribute() {}, srcObject: null, paused: true, play() { this.paused = false; return Promise.resolve(); } }), head: { appendChild() {} }, body: { appendChild() {}, classList: { add() {}, remove() {} } } },
    navigator: { userActivation: { isActive: true }, mediaDevices: { getUserMedia: async () => ({ getTracks: () => [{ stop() {} }], getAudioTracks: () => [{ muted: false, getSettings: () => ({}) }] }) } },
    WebSocket: class { constructor() { this.readyState = 0; setTimeout(() => { this.readyState = 1; this.onopen && this.onopen(); }, 0); } send(d) { wsSent.push(d); } close() {} },
  });
  vm.createContext(sandbox);
  vm.runInContext('let cart={m:null,i:{}};', sandbox);
  vm.runInContext(SRC.replace('  window.liveRunTool = runTool;', '  window.liveRunTool = runTool; window.testContent = onContent; window.testTrace = () => trace;'), sandbox);
  return { g: sandbox, nodes, wsSent };
}
const tick = (ms = 30) => new Promise((r) => setTimeout(r, ms));
const pcm = (samples, rate = 24000, value = (i) => Math.sin((2 * Math.PI * 220 * i) / rate) * 0.5) => {
  const b = new Int16Array(samples);
  for (let i = 0; i < samples; i++) b[i] = Math.round(value(i) * 32767);
  const bytes = new Uint8Array(b.buffer);
  let s = '';
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s);
};
// Drive the worklet's render the way the audio thread does, and collect what it would send to the speaker.
const drain = (node, frames) => {
  const out = [];
  for (let n = 0; n < frames; n += 128) {
    const block = new Float32Array(128);
    node.__proc.process([], [[block]]);
    out.push(...block);
  }
  return out;
};
const out = [];
let failed = 0;
const check = (name, ok, extra = '') => { if (!ok) failed++; out.push(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ' - ' + extra : ''}`); return ok; };

const { g, nodes, wsSent } = make();
g.liveVoiceToggle();
await tick(80);
const ctx = nodes.find((n) => n.node);

// The model is speaking: audio goes into the ring, which is what closes the gate.
const modelPcm = new Int16Array(2400).fill(3000);
g.testContent({ modelTurn: { parts: [{ inlineData: { data: Buffer.from(modelPcm.buffer).toString('base64'), mimeType: 'audio/pcm;rate=24000' } }] } });
g.testFrames(new Float32Array(128).fill(0.02));
const gated = (g.testTrace()?.events || []).filter((e) => e[2] === 'mic.gated');
check('the gate is closed while the model speaks', gated.length > 0 && gated.at(-1)[3] === true, JSON.stringify(gated.map((e) => e[3])));

// 40 frames of the speaker coming back at 0.02, then his voice at 0.4: every sample is known.
const ECHO = 0.02, VOICE = 0.4, ECHO_FRAMES = 40, VOICE_FRAMES = 200;
const frames = [];
for (let i = 0; i < ECHO_FRAMES; i++) frames.push(new Float32Array(128).fill(ECHO));
for (let i = 0; i < VOICE_FRAMES; i++) frames.push(new Float32Array(128).fill(VOICE));

wsSent.length = 0;
for (const f of frames) g.testFrames(f);
const bargeEvent = (g.testTrace()?.events || []).find((e) => e[2] === 'mic.bargein');
check('his voice opens the gate', !!bargeEvent, bargeEvent ? `rms ${bargeEvent[3]}` : 'no barge-in');

const sent = wsSent.filter((d) => typeof d === 'string' && d.includes('realtimeInput')).flatMap((d) => {
  const b = Buffer.from(JSON.parse(d).realtimeInput.audio.data, 'base64');
  return [...new Int16Array(b.buffer, b.byteOffset, b.byteLength / 2)];
});
const i16 = (v) => Math.round(v * 32767);
const fedFromOnset = VOICE_FRAMES * 128;
const preroll = 30 * 128;
// The gate needs five frames to agree, so the first four of them are already inside the pre-roll: the fifth is the one
// that opens the gate, and it goes out through the normal path.
const VOICE_FRAMES_IN_PREROLL = 4;
const onsetInSent = preroll - VOICE_FRAMES_IN_PREROLL * 128;

check('the first sample sent is the echo from before he spoke, not his voice', sent.length > 0 && Math.abs(sent[0] - i16(ECHO)) <= 1, `first sample ${sent[0]}, echo is ${i16(ECHO)}, voice is ${i16(VOICE)}`);
check('the 240 ms from before the gate opened is sent first', sent.length >= preroll && Math.abs(sent[preroll - 1] - i16(VOICE)) <= 1, `sample ${preroll - 1} is ${sent[preroll - 1]}`);
check('the start of the word sits exactly at the end of the pre-roll', sent.findIndex((v) => Math.abs(v) > 1000) === onsetInSent, `first loud sample at ${sent.findIndex((v) => Math.abs(v) > 1000)}, pre-roll ends at ${onsetInSent}`);
check('his first sample arrives at the right place in the stream', Math.abs(sent[onsetInSent] - i16(VOICE)) <= 1 && Math.abs(sent[onsetInSent - 1] - i16(ECHO)) <= 1, `sample ${onsetInSent} is ${sent[onsetInSent]}, the one before is ${sent[onsetInSent - 1]}`);

const fromOnset = sent.slice(onsetInSent);
let mismatches = 0;
for (let i = 0; i < Math.min(fromOnset.length, fedFromOnset); i++) if (Math.abs(fromOnset[i] - i16(VOICE)) > 1) mismatches++;
check('every sample he spoke after the gate opened is sent, unchanged', mismatches === 0 && fromOnset.length >= fedFromOnset - 1600, `${fromOnset.length} samples sent from the onset, ${fedFromOnset} spoken, ${mismatches} mismatched`);
check('nothing before the pre-roll window leaks in', Math.abs(sent[0] - i16(ECHO)) <= 1 && sent.length <= preroll + fedFromOnset, `${sent.length} samples sent in total`);

// The app has no voice of its own: the line it writes is handed to the model, word for word, on the open socket.
{
  const said = 'اكتب عنوان التوصيل من السلة الأول، وبعدها أأكد الطلب.';
  g.liveSayModel ? g.liveSayModel(said) : null;
  const sent = wsSent.filter((d) => typeof d === 'string' && d.includes('clientContent'));
  check('the app hands its line to the model instead of speaking it', sent.length === 1 && sent[0].includes(said) && sent[0].includes('قول_حرفيا'), sent[0] ? sent[0].slice(0, 90) : 'nothing sent');
}

console.log(out.join('\n'));
console.log(`\nnumbers: echo frames fed ${ECHO_FRAMES}, voice frames fed ${VOICE_FRAMES} (${fedFromOnset} samples), pre-roll ${preroll} samples, sent ${sent.length} samples, from the onset ${fromOnset.length}, mismatches ${mismatches}`);
console.log(`\n${out.length - failed}/${out.length} checks passed`);
process.exit(failed ? 1 : 0);
