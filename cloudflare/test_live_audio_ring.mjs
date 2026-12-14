// The ring buffer on its own: one clock, sample-accurate, and a cancel that actually clears it.
//
// The page's own worklet source is loaded and run here, with a fake AudioContext whose render is driven by the test, so
// what is checked is the code that ships, not a description of it.
//   node test_live_audio_ring.mjs
import vm from 'node:vm';
import fs from 'node:fs';
import assert from 'node:assert/strict';

const SRC = fs.readFileSync('site/live.js', 'utf8');
const WORKLET = /const RING_WORKLET = "((?:[^"\\]|\\.)*)";/.exec(SRC)[1].replace(/\\"/g, '"').replace(/\\\\/g, '\\');

function make() {
  const sandbox = {};
  const nodes = [];
  class Ctx {
    constructor() {
      this.sampleRate = 24000; this.currentTime = 0; this.state = 'running'; this.destination = { kind: 'dest' };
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
    localStorage: { getItem: () => null, setItem() {} }, location: { search: '', hash: '' },
    fetch: async () => ({ ok: true, status: 200, json: async () => ({ token: 't' }) }),
    addEventListener() {},
    document: { visibilityState: 'visible', addEventListener() {}, getElementById: () => ({ textContent: '', className: '', scrollTop: 0, scrollHeight: 0, appendChild() {}, querySelector: () => null }), createElement: () => ({ style: {}, setAttribute() {}, srcObject: null, paused: true, play() { this.paused = false; return Promise.resolve(); } }), head: { appendChild() {} }, body: { appendChild() {}, classList: { add() {}, remove() {} } } },
    navigator: { userActivation: { isActive: true }, mediaDevices: { getUserMedia: async () => ({ getTracks: () => [{ stop() {} }], getAudioTracks: () => [{ muted: false, getSettings: () => ({}) }] }) } },
    WebSocket: class { constructor() { this.readyState = 0; setTimeout(() => { this.readyState = 1; this.onopen && this.onopen(); }, 0); } send() {} close() {} },
  });
  vm.createContext(sandbox);
  vm.runInContext('let cart={m:null,i:{}};', sandbox);
  vm.runInContext(SRC.replace('  window.liveRunTool = runTool;', '  window.liveRunTool = runTool; window.testContent = onContent; window.testTrace = () => trace;'), sandbox);
  return { g: sandbox, nodes };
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

const { g, nodes } = make();
g.liveVoiceToggle();
await tick(60);
const ctx = nodes.find((n) => n.node);
const node = ctx.node;
check('the ring worklet is built on the session context', !!node && !!node.__proc, node ? 'node ready' : 'no node');
check('the ring is connected to the route it was told to use', !!node?.connected, node?.connected?.kind || 'none');
check('the ring buffer is 8 s at the context rate', node.__proc.ring.length === 192000, `${node.__proc.ring?.length} frames`);

// Three chunks in, the same samples out, in order and unchanged.
const A = 2400, B = 1200, C = 3600;
g.testContent({ modelTurn: { parts: [{ inlineData: { data: pcm(A), mimeType: 'audio/pcm;rate=24000' } }] } });
g.testContent({ modelTurn: { parts: [{ inlineData: { data: pcm(B), mimeType: 'audio/pcm;rate=24000' } }] } });
g.testContent({ modelTurn: { parts: [{ inlineData: { data: pcm(C), mimeType: 'audio/pcm;rate=24000' } }] } });
const total = A + B + C;
const got = drain(node, total);
const expected = [];
for (const [n] of [[A], [B], [C]]) for (let i = 0; i < n; i++) expected.push(Math.round(Math.sin((2 * Math.PI * 220 * i) / 24000) * 0.5 * 32767) / 32768);
let maxDiff = 0;
for (let i = 0; i < expected.length; i++) maxDiff = Math.max(maxDiff, Math.abs(got[i] - expected[i]));
check('every sample that went in comes out, in order and unchanged', got.length >= total && maxDiff < 1e-4, `${total} frames in, ${got.length} rendered (last block padded), max sample diff ${maxDiff.toExponential(2)}`);
const tr = g.testTrace ? g.testTrace() : null;

// Nothing left in the ring: the next render is silence, and the worklet counts it as an underrun.
const underBefore = node.__proc.under;
const silent = drain(node, 512);
check('an empty ring renders silence and counts it', silent.every((v) => v === 0) && node.__proc.under - underBefore === 512, `under +${node.__proc.under - underBefore} for 512 frames`);

// The mic gate: while the ring is playing, the capture is attenuated, and it opens again a beat after the last sample.
// The page cannot see the ring's own clock, so it keeps its own reading of when the audio it wrote will be heard.
{
  const gatedEvents = () => (g.testTrace()?.events || []).filter((e) => e[2] === 'mic.gated');
  g.testFrames(new Float32Array(4096));
  const first = gatedEvents();
  check('the mic is attenuated while the ring is playing', first.length === 1 && first[0][3] === true, `${first.length} gate events, ${JSON.stringify(first.map((e) => e[3]))}`);
  ctx.currentTime = 30; // well past the last written sample
  g.testFrames(new Float32Array(4096));
  const second = gatedEvents();
  check('and it opens again a beat after the last sample', second.length === 2 && second[1][3] === false, JSON.stringify(second.map((e) => e[3])));
}

// The counters that say the ring was actually played, not just fed: the old trace could show silence on a ring that
// was playing the whole time, because every counter it had described the BufferSource path.
{
  await tick(600); // let the depth/played report come back
  const pcm = g.testTrace()?.pcm || {};
  check('the trace counts what was written into the ring', (pcm.ringWrittenMs || 0) > 0, `${pcm.ringWrittenMs} ms written`);
  check('and what came out of it', (pcm.ringPlayedMs || 0) > 0, `${pcm.ringPlayedMs} ms played`);
}

// The provider interrupted: on this phone that is usually its own speaker reaching the mic, so the sentence it was
// saying keeps playing instead of vanishing mid-word.
g.testContent({ modelTurn: { parts: [{ inlineData: { data: pcm(4800), mimeType: 'audio/pcm;rate=24000' } }] } });
g.testContent({ interrupted: true });
const kept = drain(node, 512);
check('a provider interrupt keeps what is already in the ring', kept.some((v) => v !== 0), `${kept.filter((v) => v !== 0).length} of 512 frames still playing`);

// Stopping the session does empty it: nothing of the old utterance survives a real end.
g.testContent({ modelTurn: { parts: [{ inlineData: { data: pcm(4800), mimeType: 'audio/pcm;rate=24000' } }] } });
g.liveVoiceToggle();
const after = drain(node, 1024);
check('stopping the session clears the ring', after.every((v) => v === 0), 'silence after the session closed');

// The route switch reconnects the same node, so one build serves both routes.
g.liveAudioRoute('direct');
check('switching to the direct route reconnects the ring to the destination', node.connected?.kind === 'dest', node.connected?.kind || 'none');
g.liveAudioRoute('element');
check('and back to the element route', node.connected?.kind === 'stream', node.connected?.kind || 'none');

console.log(out.join('\n'));
console.log(`\nring: ${node.__proc.ring.length} frames, samples compared ${expected.length}, max diff ${maxDiff.toExponential(2)}`);
console.log(`\n${out.length - failed}/${out.length} checks passed`);
process.exit(failed ? 1 : 0);
