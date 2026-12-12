import vm from 'node:vm'; import fs from 'node:fs'; import assert from 'node:assert/strict';
const SRC = fs.readFileSync('site/live.js', 'utf8');
function make({ tokenStatus = 200, tokenBody = { token: 'auth_tokens/x' }, worklet = true, appleSession = false, fetchThrows = false, mic = 'ok' } = {}) {
  const log = [], rows = [], browserEvents = {}, documentEvents = {}, contexts = [], captureModes = [];  let pcm = 0, stopped = 0; let copied = '';  const wsList = [];
  const stateEl = { textContent: '' };
  const fakeTrack = { stop() {} };
  class WS { constructor(u) { this.url = u; this.readyState = 0; this.sent = []; wsList.push(this); setTimeout(() => { this.readyState = 1; this.onopen && this.onopen(); }, 0); }
    send(x) { this.sent.push(x); } close(c) { this.readyState = 3; this.onclose && this.onclose({ code: c || 1000 }); } }
  class Ctx { constructor() { contexts.push(this); this.sampleRate = 48000; this.currentTime = 0; this.state = 'running'; this.destination = {}; if (worklet) this.audioWorklet = { addModule: async () => {} }; }
    createBuffer(ch,n,rate) { pcm++; return { duration:n/rate, copyToChannel(){} }; } createBufferSource(){return {connect(){},start(){},stop(){stopped++}};} resume() { this.state='running'; return Promise.resolve(); } close() {}  createMediaStreamSource() { return { connect() {}, disconnect() {} }; } createGain() { return { gain: {}, connect() {}, disconnect() {} }; }
    createScriptProcessor() { const n = { connect() {}, disconnect() {} }; ctx.sp = n; return n; } }
  const ctx = { sp: null };
  const g = { performance, console: { error() {}, log() {}, warn() {} }, setTimeout, clearTimeout, URL: { createObjectURL: () => 'blob:x' }, Blob, TextDecoder, btoa, atob, Uint8Array, Int16Array, Float32Array,
    localStorage: { getItem: (k) => (k === 'cl_token' ? 't' : null) }, location: { hash: '' },
    fetch: async () => { if (fetchThrows) throw new Error('net'); return { ok: tokenStatus === 200, status: tokenStatus, json: async () => tokenBody }; },
    addEventListener:(name,fn)=>{browserEvents[name]=fn;},
    document: { visibilityState:'visible', addEventListener:(name,fn)=>{documentEvents[name]=fn;}, getElementById: (id) => (id === 'lv-state' ? stateEl : id === 'ai2' ? { appendChild: (r) => rows.push(r), scrollTop: 0, scrollHeight: 0 } : null),
      createElement: () => ({ style: {}, set textContent(v) { this._t = v; }, get textContent() { return this._t; } }), head: { appendChild() {} }, body: { classList: { add() {}, remove() {} } } },
    navigator: { clipboard:{async writeText(text){copied=text;}}, userActivation:{isActive:true}, mediaDevices: { getUserMedia: async () => { captureModes.push(g.navigator.audioSession?.type); if (mic === 'denied') { const e = new Error('x'); e.name = 'NotAllowedError'; throw e; } return { getTracks: () => [fakeTrack] }; } } },
    WebSocket: WS, AudioContext: Ctx, ai2Speak: (s) => log.push(s) };
  if (appleSession) {g.navigator.audioSession={type:'auto'};g.navigator.standalone=true;}
  if (worklet) g.AudioWorkletNode = class { constructor() { this.port = {}; ctx.node = this; } connect() {} disconnect() {} };
  g.window = g; vm.createContext(g); vm.runInContext('let cart={m:null,i:{}};', g); vm.runInContext(SRC, g);
  return { g, stateEl, rows, browserEvents, documentEvents, contexts, captureModes, wsList, ctx, log, pcm: () => pcm, stopped: () => stopped, copied: () => copied };
}
const tick = (ms = 20) => new Promise((r) => setTimeout(r, ms));
const rowText = (rows) => rows.map((r) => r.textContent).join(' | ');

// 1. owner-only gate is shown in the conversation, not just under the button
let t = make({ tokenStatus: 403 }); t.g.liveVoiceToggle(); await tick();
assert.match(t.stateEl.textContent, /صاحب التطبيق/); assert.match(rowText(t.rows), /⚠/);

// 2. network down
t = make({ fetchThrows: true }); t.g.liveVoiceToggle(); await tick();
assert.match(t.stateEl.textContent, /مش قادر أوصل/);

// 3. token not issued: the status is in the message, and the next tap is not blocked (starting reset)
t = make({ tokenStatus: 502, tokenBody: { error: 'token failed' } }); t.g.liveVoiceToggle(); await tick();
assert.match(t.stateEl.textContent, /502/);
t.g.liveVoiceToggle(); await tick(); assert.match(t.stateEl.textContent, /502/);          // it tried again

// 4. happy path with worklet: setup sent, setupComplete -> mic node, frames reach the socket
t = make(); t.g.liveVoiceToggle(); await tick();
let ws = t.wsList[0];
assert.match(JSON.parse(ws.sent[0]).setup.model, /^models\/gemini/);
ws.onmessage({ data: JSON.stringify({ setupComplete: {} }) }); await tick(50);
assert.equal(t.stateEl.textContent, 'اتكلم عادي');
assert.ok(t.ctx.node, 'worklet node created');
t.ctx.node.port.onmessage({ data: new Float32Array(48000 * 0.2).fill(0.1) });                // 200 ms of mic
assert.ok(ws.sent.some((x) => String(x).includes('realtimeInput')), 'audio frames are sent');

// 5. no AudioWorklet (older phone): the script processor carries the same audio
t = make({ worklet: false }); t.g.liveVoiceToggle(); await tick();
ws = t.wsList[0]; ws.onmessage({ data: JSON.stringify({ setupComplete: {} }) }); await tick(50);
assert.ok(t.ctx.sp && typeof t.ctx.sp.onaudioprocess === 'function', 'script processor fallback is wired');
t.ctx.sp.onaudioprocess({ inputBuffer: { getChannelData: () => new Float32Array(48000 * 0.2).fill(0.1) } });
assert.ok(ws.sent.some((x) => String(x).includes('realtimeInput')), 'fallback sends audio too');

// 6. mic refused: said in the conversation
t = make({ mic: 'denied' }); t.g.liveVoiceToggle(); await tick(50);
assert.match(t.stateEl.textContent, /رفض المايك/); assert.match(rowText(t.rows), /⚠/);

// 7. socket closes before the session starts (1006): says why it is likely, and a tap starts again
t = make(); t.g.liveVoiceToggle(); await tick();
t.wsList[0].onclose({ code: 1006, reason: '' }); await tick();
assert.match(t.stateEl.textContent, /1006/); assert.match(rowText(t.rows), /⚠/);
t.g.liveVoiceToggle(); await tick(); assert.equal(t.wsList.length, 2, 'a second tap opens a new session');

// 8. mic opens but no audio arrives: it is said after 4 seconds
t = make(); t.g.liveVoiceToggle(); await tick();
t.wsList[0].onmessage({ data: JSON.stringify({ setupComplete: {} }) }); await tick(4300);
assert.match(rowText(t.rows), /مفيش صوت داخل/);
t.g.liveVoiceToggle(); await tick();
// 9. PCM starts before transcription and turnComplete. Only provider interruption stops it.
t = make(); t.g.liveVoiceToggle(); await tick();
ws = t.wsList[0]; ws.onmessage({data:JSON.stringify({setupComplete:{}})}); await tick();
const server = (content) => ws.onmessage({ data: JSON.stringify({ serverContent: content }) });
const audio = { modelTurn: { parts: [{ inlineData: { data: 'AAAAAA==', mimeType: 'audio/pcm;rate=24000' } }] } };
server(audio); await tick(); assert.equal(t.pcm(), 1);
server({ ...audio, turnComplete: true }); await tick(); assert.equal(t.pcm(), 2); assert.equal(t.stopped(), 0);
t.ctx.node.port.onmessage({ data: new Float32Array(128).fill(0.1) });
assert.equal(t.stopped(), 0, 'one loud microphone frame cannot cancel any output');
server({ interrupted:true }); await tick(); assert.equal(t.stopped(), 2);
server({ outputTranscription: { text: 'قوللي اسم المنتج' }, turnComplete: true });
await tick(); assert.match(rowText(t.rows), /قوللي اسم المنتج/);
const button={textContent:''};await t.g.liveCopyAudioTrace(button);
const trace=JSON.parse(t.copied());
assert.equal(trace.pcm.scheduled,2);assert.equal(trace.cuts.provider,2);
assert.equal(trace.events.find(e=>e[2]==='tap')[3][0],true);
assert.ok(!t.copied().includes('قوللي اسم المنتج') && !t.copied().includes('AAAAAA==') && !t.copied().includes('auth_tokens'));
t.g.liveVoiceToggle(); await tick();
// iOS audio policy is scoped to capture; return to an active page resumes interrupted contexts.
t = make({appleSession:true}); t.g.liveVoiceToggle(); await tick();
assert.deepEqual(t.captureModes, ['play-and-record']);
t.contexts[0].state='interrupted';t.contexts[1].state='suspended';
t.g.document.visibilityState='hidden';t.documentEvents.visibilitychange({type:'visibilitychange'});
assert.equal(t.contexts[0].state,'interrupted');
t.g.document.visibilityState='visible';t.documentEvents.visibilitychange({type:'visibilitychange'});
assert.equal(t.contexts[0].state,'running');assert.equal(t.contexts[1].state,'running');
t.contexts[0].state='interrupted';t.browserEvents.pageshow({type:'pageshow'});assert.equal(t.contexts[0].state,'running');
t.g.liveVoiceToggle();await tick(); assert.equal(t.g.navigator.audioSession.type,'auto');
await t.g.liveCopyAudioTrace(button);assert.equal(JSON.parse(t.copied()).standalone,true);
console.log('LIVE FLOW OK');
process.exit(0);
