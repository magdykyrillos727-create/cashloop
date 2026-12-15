// Who is allowed to interrupt the model: his voice, at the level his own phone showed, and nothing else.
//
// The real trace: echoPeak 0.224 with barge-in firing at 0.171 and again at 0.224, and a provider.interrupted - the
// assistant interrupted itself twice while it was speaking. The bar was a fixed 0.16, guessed from an earlier phone
// reading of 0.093. These are the numbers from the trace, replayed through the shipped capture code.
//
//   node test_live_barge.mjs
import vm from 'node:vm';
import fs from 'node:fs';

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

const check = (name, ok, extra = '') => { out.push(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ' - ' + extra : ''}`); return ok; };

// A page with the model already speaking, so the gate is shut.
async function speaking() {
  const { g, nodes, wsSent } = make();
  g.liveVoiceToggle();
  await tick(80);
  g.testContent({ modelTurn: { parts: [{ inlineData: { data: pcm(24000 * 8), mimeType: 'audio/pcm;rate=24000' } }] } });
  g.testFrames(new Float32Array(128).fill(0.02));
  return { g, wsSent };
}
const events = (g, name) => (g.testTrace()?.events || []).filter((e) => e[2] === name);
const feed = (g, level, frames) => { for (let i = 0; i < frames; i++) g.testFrames(new Float32Array(128).fill(level)); };

// 1. The echo his phone actually produced, frame after frame, for a second and a half.
{
  const { g, wsSent } = await speaking();
  wsSent.length = 0;
  feed(g, 0.224, 190);
  const pcmT = g.testTrace()?.pcm || {};
  check('the echo he measured, 0.224, never opens the gate', events(g, 'mic.bargein').length === 0, `${events(g, 'mic.bargein').length} barge-ins, echoRms ${pcmT.echoRms}, bar ${pcmT.bargeAt}`);
  check('and the provider receives nothing while it is speaking', wsSent.filter((d) => String(d).includes('realtimeInput')).length === 0, `${wsSent.length} messages sent`);
  check('the bar is set above that echo, from the echo itself', (pcmT.bargeAt || 0) > 0.224, `bar ${pcmT.bargeAt}, echo ${pcmT.echoRms}`);
}

// 2. An echo swell, not a voice: three frames well above the echo, then back down.
{
  const { g } = await speaking();
  feed(g, 0.224, 40);
  feed(g, 0.32, 3);
  feed(g, 0.224, 40);
  check('a short swell in the echo does not interrupt it either', events(g, 'mic.bargein').length === 0, `${events(g, 'mic.bargein').length} barge-ins`);
}

// 3. His voice, over that same echo: 0.45, louder than anything the speaker put back.
{
  const { g, wsSent } = await speaking();
  feed(g, 0.224, 40);
  wsSent.length = 0;
  feed(g, 0.45, 30);
  const pcmT = g.testTrace()?.pcm || {};
  const barge = events(g, 'mic.bargein');
  check('his voice at 0.45 opens the gate over that echo', barge.length === 1, `${barge.length} barge-ins at ${barge.map((e) => e[3]).join(',')}, bar ${pcmT.bargeAt}`);
  check('and what he said is sent', wsSent.filter((d) => String(d).includes('realtimeInput')).length > 0, `${wsSent.length} messages sent`);
}

// 3b. A normal voice, not a shout: 0.33 over the same echo has to open it too.
{
  const { g } = await speaking();
  feed(g, 0.224, 40);
  feed(g, 0.33, 20);
  const barge = events(g, 'mic.bargein');
  check('a normal voice at 0.33 opens the gate over the echo', barge.length === 1, `${barge.length} barge-ins at ${barge.map((e) => e[3]).join(',')}`);
}

// 3c. An echo swell that lasts four frames is not a voice, even at the lower bar.
{
  const { g } = await speaking();
  feed(g, 0.224, 40);
  feed(g, 0.34, 4);
  feed(g, 0.224, 40);
  check('four loud frames of echo do not open it', events(g, 'mic.bargein').length === 0, `${events(g, 'mic.bargein').length} barge-ins`);
}

// 3d. A barge that only just clears the echo is counted, so a self-interruption cannot hide in the trace.
{
  const { g } = await speaking();
  feed(g, 0.224, 40);
  feed(g, 0.32, 20);
  const pcmT = g.testTrace()?.pcm || {};
  check('a marginal crossing is counted as an echo barge', (pcmT.bargeEcho || 0) >= 1, `bargeEcho ${pcmT.bargeEcho}, bargein ${pcmT.bargein}, echo ${pcmT.echoRms}`);
}

// 4. The gate must never lock itself shut: his voice arriving before the page has heard any echo at all.
{
  const { g } = await speaking();
  feed(g, 0.5, 20);
  check('a voice that arrives before any echo is measured still opens the gate', events(g, 'mic.bargein').length === 1, `${events(g, 'mic.bargein').length} barge-ins`);
}

// 5. A short answer right after the assistant stops speaking must reach the transcriber, not be swallowed by the
//    tail of the gate. A quiet frame, far below any barge bar, is sent once the model's audio is over.
{
  const { g, nodes, wsSent } = make();
  g.liveVoiceToggle();
  await tick(80);
  g.testContent({ modelTurn: { parts: [{ inlineData: { data: pcm(24000 * 1), mimeType: 'audio/pcm;rate=24000' } }] } });
  g.testFrames(new Float32Array(128).fill(0.02));
  wsSent.length = 0;
  for (const n of nodes) n.currentTime = 3;
  feed(g, 0.02, 20);
  check('a quiet word right after the assistant stops is sent, not swallowed', wsSent.length > 0, `${wsSent.length} chunks sent`);
}

console.log(out.join('\n'));
const fails = out.filter((l) => l.startsWith('FAIL')).length;
console.log(`\n${out.length - fails}/${out.length} checks passed`);
process.exit(fails ? 1 : 0);
