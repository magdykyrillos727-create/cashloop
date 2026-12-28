// The live voice, inside the app's own assistant screen.
//
// Same rules as the test page: the key never reaches the browser (the Worker mints a short-lived token for the
// owner's own session), the session speaks as Cashloop with the catalogue in front of it, and every word it
// says about a price came from the shelf. What is different here is that it can act: adding to the real cart,
// removing from it and reading the invoice happen through the app's own /cart endpoints, on the same D1 rows
// the rest of the app uses.
(function () {
  const API = 'https://cashloop-api.cashloop.workers.dev';
  const WSBASE = 'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained?access_token=';
  const DEFAULT_MODEL = 'gemini-live-1';
  const FALLBACK_MODELS = ['gemini-4-live', 'gemini-3.8-live'];
  let MODEL = DEFAULT_MODEL;
  let modelTryIdx = 0, tapStartedAt = 0, wsOpenedAt = 0;

  let ws = null, inCtx = null, outCtx = null, micNode = null, micStream = null, srcNode = null, zeroGain = null;
  // On iOS Safari a page that holds the microphone is in play-and-record, where WebKit de-prioritises the AudioContext's
  // own output: it goes to the earpiece, quiet, or nowhere, and there is no defaultToSpeaker switch on the web. A media
  // element fed by a MediaStream from the same context is routed as media, so everything we play goes out through it.
  let sinkEl = null, sinkDest = null;
  // مخرج الصوت هو اللي بيتكلم: لو الـ<audio> المخفي فاضل paused بعد ما الصوت بدأ، العميل بيشوف
  // صمت تام والـring بيقول إنه كتب ولعب. بنسجّل حالته، بنجرّب play()، وبعد ٤٠٠ مللي بنحوّل
  // للمسار المباشر ونعيد التوصيل — وبنكتب sink.dead_fallback في الـtrace.
  let sinkChecked = false;
  // الفحص بيتعاد كل دور: العنصر بيموت في نص الجلسة (مكالمة، تغيير audio session) فمرة واحدة مش كفاية.
  function armSinkCheck(reset) {
    if (reset) sinkChecked = false;
    if (sinkChecked) return;
    sinkChecked = true;
    // العنصر ممكن ميكونش اتعمل لسه: نعمله هنا، ولو فشل التحويل للمسار المباشر على طول بدل ما نرجع
    // من غير أي حاجة (كان بيحصل: route='element' وsinkEl=null فالدالة بتخرج صامتة).
    if (route === 'element' && !sinkEl) { try { outputNode(); } catch (e) {} }
    if (route === 'element' && !sinkEl) {
      route = 'direct';
      if (trace) traceEvent('sink.no_element', ['direct']);
      try { ringNode?.disconnect(); } catch (e) {}
      try { if (ringNode && outCtx) ringNode.connect(outCtx.destination); } catch (e) {}
      return;
    }
    if (trace) traceEvent('sink.state', sinkEl ? [!!sinkEl.paused, sinkEl.readyState, !!sinkEl.muted, sinkEl.volume, route] : ['no-el']);
    setTimeout(() => {
      if (route !== 'element' || !sinkEl) return;
      try { void sinkEl.play()?.catch?.(() => {}); } catch (e) {}
      // paused:false مش دليل إن فيه صوت: العنصر ممكن يكون "شغال" والساعة واقفة. القياس هو تقدّم
      // currentTime، مش الحالة.
      const t0 = sinkEl.currentTime;
      setTimeout(() => {
        if (route !== 'element' || !sinkEl) return;
        const advanced = sinkEl.currentTime - t0;
        // readyState>=2 معناها العنصر عنده بيانات فعلًا. بعض المتصفحات بتسيب currentTime صفر
        // وهي شغالة، فتقدّم الساعة لوحده كان هيحوّل لـdirect على iOS = السماعة الداخلية = صمت.
        const alive = !sinkEl.paused && (advanced > 0.2 || sinkEl.readyState >= 2);
        if (trace) traceEvent('sink.probe', [alive, Math.round(advanced * 1000) / 1000, sinkEl.readyState, route]);
        if (alive) return;
        if (trace) traceEvent('sink.dead_fallback', [!!sinkEl.paused, Math.round(advanced * 1000) / 1000, sinkEl.readyState]);
        route = 'direct';
        // على iOS مسار التشغيل جوه play-and-record محتاج audioSession نوعه playback، وإلا الصوت بيفضل صامت.
        try { if (navigator.audioSession) { navigator.audioSession.type = 'playback'; if (trace) traceEvent('sink.audiosession', [navigator.audioSession.type]); } } catch (e) {}
        try { ringNode?.disconnect(); } catch (e) {}
        try { if (ringNode && outCtx) ringNode.connect(outCtx.destination); } catch (e) {}
      }, 450);
    }, 60);
  }

  function outputNode() {
    const ctx = outCtx;
    if (!ctx) return null;
    if (!sinkDest) {
      try {
        sinkDest = ctx.createMediaStreamDestination();
        sinkEl = document.createElement('audio');
        sinkEl.playsInline = true; sinkEl.setAttribute('playsinline', ''); sinkEl.autoplay = true;
        sinkEl.srcObject = sinkDest.stream; sinkEl.style.display = 'none';
        (document.body || document.documentElement).appendChild(sinkEl);
      } catch (e) { sinkDest = null; sinkEl = null; traceEvent('sink.fail', safeError(e)); }
    }
    if (sinkEl && sinkEl.paused) { try { void sinkEl.play()?.catch?.(() => {}); } catch (e) {} }
    return sinkDest || ctx.destination;
  }
  // The model streams 24 kHz PCM. A context at the hardware rate (44.1/48 kHz) resamples every chunk on its own, and the
  // seams between independently resampled chunks tick. A 24 kHz context plays them as they are; 'playback' asks for a
  // larger hardware buffer, which trades a few ms of latency for far fewer dropouts on a busy phone.
  function makeOutCtx() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) throw new Error('no audio context');
    try { return new AC({ sampleRate: 24000, latencyHint: 'playback' }); } catch (e) {}
    try { return new AC({ latencyHint: 'playback' }); } catch (e) {}
    return new AC();
  }
  // ── the ring ─────────────────────────────────────────────────────────────────────────────────────────────────────
  // Every chunk the model sends is written into ONE ring buffer that an AudioWorklet drains at the context's own clock,
  // so there is one clock and one owner of it. The old path, one BufferSource per chunk, is kept only for a browser
  // with no AudioWorklet. Two routes out of the ring: 'direct' straight to ctx.destination, and 'element' through a
  // MediaStreamDestination and a hidden <audio>, which is the only route iOS treats as media while the mic is open.
  const RING_WORKLET = "class Ring extends AudioWorkletProcessor{constructor(){super();this.ring=new Float32Array(0);this.r=0;this.w=0;this.under=0;this.played=0;this.port.onmessage=(e)=>{const d=e.data||{};if(d.ring){this.ring=new Float32Array(d.ring);this.r=0;this.w=0;}else if(d.write&&this.ring.length){const a=d.write;for(let i=0;i<a.length;i++){this.ring[this.w]=a[i];this.w=(this.w+1)%this.ring.length;}if(this.w===this.r)this.r=(this.r+1)%this.ring.length;}else if(d.clear){this.r=this.w;this.under=0;}else if(d.ask){this.port.postMessage({depth:(this.w-this.r+this.ring.length)%this.ring.length,under:this.under,played:this.played});this.under=0;}};}process(i,o){const out=o[0]&&o[0][0];if(!out)return true;if(!this.ring.length){out.fill(0);return true;}let avail=(this.w-this.r+this.ring.length)%this.ring.length;for(let i2=0;i2<out.length;i2++){if(avail>0){out[i2]=this.ring[this.r];this.r=(this.r+1)%this.ring.length;avail--;this.played++;}else{out[i2]=0;this.under++;}}return true;}}registerProcessor('ring',Ring);";
  const RING_SECONDS = 8;
  let ringNode = null, ringRate = 0, ringDepth = 0, ringUnder = 0, ringTimer = null;
  // قياس مخرج الـring: analyser على فرع من الـring نفسه، عشان نعرف الصمت من البيانات مش من الميك.
  let outAn = null, outAnBuf = null;
  // What the ring has been given and what it has actually played, in frames and in ms: the old counters only ever spoke
  // about the BufferSource path, so a trace could show silence on a ring that was playing the whole time.
  let ringPlayed = 0, ringPlayedSeen = 0, ringPlayedUntil = 0;
  // A route left in localStorage from an earlier test was still silencing the phone days later, and nothing on screen
  // said which one was active. The choice now lasts one session: the address bar or the console, then it is gone.
  // A tab left on ?route=direct kept silencing the phone, and nothing on screen said why. The address bar can now only
  // ask for the route that works; direct is a console experiment (liveAudioRoute('direct')).
  const routeFromUrl = (() => { try { const m = /[?&]route=(direct|element)/.exec(String(location.search || '')); return m && m[1] === 'element' ? 'element' : null; } catch (e) { return null; } })();
  let route = routeFromUrl === 'direct' ? 'direct' : 'element';
  const routeName = () => (route === 'direct' ? 'المسار المباشر' : 'مسار الوسيط');
  // The route is his to try on his phone, from the address bar or from the console: liveAudioRoute('direct'|'element').
  window.liveAudioRoute = function (next) {
    if (next === 'direct' || next === 'element') {
      route = next;
      if (ringNode) { try { ringNode.disconnect(); } catch (e) {} connectRing(); }
      traceEvent('audio.route', next);
      line('bot', 'الصوت بقى على ' + routeName() + '.');
    }
    return route;
  };
  function connectRing() {
    if (!ringNode || !outCtx) return;
    try { ringNode.connect(route === 'direct' ? outCtx.destination : (outputNode() || outCtx.destination)); }
    catch (e) { traceEvent('ring.connect_fail', safeError(e)); }
  }
  async function ensureRing() {
    if (ringNode || !outCtx) return ringNode;
    if (!outCtx.audioWorklet || typeof AudioWorkletNode !== 'function') return null;
    try {
      const url = URL.createObjectURL(new Blob([RING_WORKLET], { type: 'application/javascript' }));
      await outCtx.audioWorklet.addModule(url);
      const node = new AudioWorkletNode(outCtx, 'ring');
      if (!node.port || typeof node.port.postMessage !== 'function') return null;
      ringNode = node;
      ringRate = outCtx.sampleRate;
      try {
        outAn = outCtx.createAnalyser(); outAn.fftSize = 1024;
        outAnBuf = new Float32Array(outAn.fftSize);
        ringNode.connect(outAn);
      } catch (e) { outAn = null; outAnBuf = null; }
      ringNode.port.onmessage = (e) => { const d = e.data || {}; ringDepth = d.depth || 0; ringUnder = d.under || 0; ringPlayed = d.played || 0; };
      ringNode.port.postMessage({ ring: Math.max(1, Math.round(ringRate * RING_SECONDS)) });
      connectRing();
      traceEvent('ring.ready', [route, ringRate]);
      clearInterval(ringTimer);
      ringTimer = setInterval(() => {
        try { ringNode?.port.postMessage({ ask: 1 }); } catch (e) { return; }
        if (trace) {
          // الـworklet بيعدّ الـunderrun من أول ما اتخلق، فعدّاد الخمول كان بيتحسب كأنه عطل.
          // بنجمّعه بس وهو جوّه رد (فيه بايتات وصلت في آخر ١.٥ ثانية).
          const inTurn = trace.lastPcm && (wall() - trace.lastPcm) < 1500;
          if (inTurn) trace.pcm.ringDepth = ringDepth;
          trace.pcm.ringUnder = (trace.pcm.ringUnder || 0) + (inTurn ? ringUnder : 0);
          // underrun جوّه الرد = الـring بيقرا أسرع مما بنكتب (معدل العيّنة مش مطابق) فالصوت بيطلع صمت.
          // الحارس القديم (٢٤٠٠٠) كان مستحيل يشتغل لأن التيك ٥٠٠ مللي = ١٢٠٠٠ عيّنة كتير.
          if (inTurn && ringUnder > 6000 && ringNode) {
            traceEvent('ring.off', [ringUnder, ringDepth]);
            try { ringNode.disconnect(); } catch (e) {}
            ringNode = null; ringUnder = 0;
          } else { ringUnder = 0; }
          const delta = Math.max(0, ringPlayed - ringPlayedSeen); ringPlayedSeen = ringPlayed;
          // عطل البيانات بيتقاس من مخرج الـring نفسه (outRms) مش من الميك: الميك بيتصفّر لما
          // بيتقفل أثناء كلام المساعد، فكان هيقول «صامت» في كل دور.
          if (!trace.pcm.silentFlag && (trace.pcm.ringPlayedMs || 0) > 500 && outAn && outAnBuf) {
            try {
              outAn.getFloatTimeDomainData(outAnBuf);
              let sq = 0; for (let i = 0; i < outAnBuf.length; i++) sq += outAnBuf[i] * outAnBuf[i];
              const outRms = Math.sqrt(sq / outAnBuf.length);
              if (outRms < 0.001) { trace.pcm.silentFlag = 1; traceEvent('out.silent', [Math.round(outRms * 10000) / 10000, route]); }
            } catch (e) {}
          }
          trace.pcm.ringPlayedMs = Math.round((trace.pcm.ringPlayedMs || 0) + (delta / (ringRate || 24000)) * 1000);
        }
      }, 500);
      return ringNode;
    } catch (e) { traceEvent('ring.fail', safeError(e)); ringNode = null; return null; }
  }
  function ringWrite(f32) {
    if (!ringNode) return false;
    try { ringNode.port.postMessage({ write: f32 }); } catch (e) { return false; }
    // The ring plays off its own clock, so the page has to keep its own reading of when the last written sample will
    // have been heard. Without it the mic gate below believed nothing was ever playing.
    const rate = ringRate || outCtx?.sampleRate || 24000;
    ringPlayedUntil = Math.max(outCtx ? outCtx.currentTime : 0, ringPlayedUntil) + f32.length / rate;
    if (trace) trace.pcm.ringWrittenMs = Math.round((trace.pcm.ringWrittenMs || 0) + (f32.length / rate) * 1000);
    return true;
  }
  function ringClear() { try { ringNode?.port.postMessage({ clear: 1 }); } catch (e) {} }
  let playHead = 0, playing = [], acc = [], running = false, starting = false;
  // A session exists only because he tapped the mic. Nothing else may open one or ask for the microphone.
  let startedByTap = false;
  let pcmWait = [], pcmWaitBusy = false;

  // A small, session-local trace. No content is stored or sent. Only the user's Copy tap exports it.
  let trace = null;
  // `performance` مش موجود في كل بيئة (هارنس التست في Node). الحارس ده بيخلي التتبع والأدوات
  // تشتغل برضه بدل ما ترمي ReferenceError.
  const wall = () => (typeof performance !== 'undefined' && performance && typeof performance.now === 'function') ? performance.now() : Date.now();
  const ms = seconds => Math.round((Number(seconds) || 0) * 1000);
  function traceEvent(kind, detail) {
    if (!trace) return;
    const c = outCtx;
    const events = trace.events;
    if (events.length >= 60) events.shift();
    events.push([Math.round(wall() - trace.at), c ? ms(c.currentTime) : null, kind, detail]);
  }
  const watchedContexts = new WeakMap();
  function traceContext(c, type) {
    if (!trace || !c) return;
    traceEvent(`${type}.context`, [c.state, c.sampleRate, ms(c.baseLatency), c.outputLatency == null ? null : ms(c.outputLatency)]);
    if (!watchedContexts.has(c)) {
      watchedContexts.set(c, type);
      c.addEventListener?.('statechange', () => traceEvent(`${type}.state`, [c.state, c.sampleRate, c.outputLatency == null ? null : ms(c.outputLatency)]));
      c.addEventListener?.('sinkchange', () => traceEvent(`${type}.sinkchange`));
    }
  }
  function resumeAudio(c, type) {
    const t = trace;
    if (t) { t.resume[type][0]++; if (t.resume[type][0] === 1) traceEvent(`${type}.resume.request`, c.state); }
    const p = c.resume();
    if (t && p?.then) p.then(() => {
      if (++t.resume[type][1] === 1 && t === trace) traceEvent(`${type}.resume.ok`, c.state);
    }, e => {
      if (++t.resume[type][2] === 1 && t === trace) traceEvent(`${type}.resume.fail`, safeError(e));
    });
    return p;
  }
  function safeError(e) {
    return ['NotAllowedError','NotSupportedError','InvalidStateError','AbortError','NotReadableError','SecurityError','NotFoundError'].includes(e?.name) ? e.name : 'other';
  }
  function traceMic(stream) {
    const t = trace;
    if (!t) return;
    const track = stream.getAudioTracks?.()[0];
    if (!track) { traceEvent('mic.track', 'none'); return; }
    const s = track.getSettings?.() || {};
    traceEvent('mic.track', [s.sampleRate || null, s.channelCount || null, typeof s.echoCancellation === 'boolean' ? s.echoCancellation : null, !!track.muted]);
    for (const event of ['mute','unmute','ended']) track.addEventListener?.(event, () => { if (trace === t) traceEvent(`mic.${event}`); });
  }
  function beginTrace() {
    if (typeof performance === 'undefined') return;
    trace = { at:wall(), events:[], resume:{out:[0,0,0],in:[0,0,0]}, pcm:{received:0,invalid:0,nonPcm:0,scheduled:0,naturalEnds:0,endedAfterCancel:0,bytes:0,scheduledMs:0,rates:{},maxGapMs:0,minLeadMs:null,maxLeadMs:0,underruns:0,maxLateMs:0,maxSources:0,suppressed:0,dropped:0,snaps:0,ringDepth:0,ringUnder:0,ringWrittenMs:0,ringPlayedMs:0,echoPeak:0,bargein:0}, echoFrames:0, appFallback:0, heardFromModel:0, modelExec:0, toolMs:{}, thinkMs:0, cuts:{}, lastPcm:0 };
    traceEvent('tap', [navigator.userActivation?.isActive ?? null, document.visibilityState || null, outCtx?.state || null, inCtx?.state || null, outCtx?.sampleRate || null]);
  }
  function resumeOnReturn(event) {
    traceEvent(event.type, document.visibilityState || null);
    if (document.visibilityState === 'hidden') return;
    // A session that died while the page was away has to be built again, not merely resumed: his trace came back after
    // nine minutes to a closed input and a socket nobody reopened.
    // A session that is still being built (the token request is in flight) is not a dead one: tearing it down here
    // closed the input a couple of seconds after the mic appeared, with no socket to show for it.
    if (starting) { traceEvent('session.starting', document.visibilityState || null); return; }
    // Only a session a tap started is repaired here. This used to start one on pageshow, which meant the page asked for
    // the microphone, entered play-and-record and opened a Live session before he touched anything, and his first tap
    // then closed the session it found instead of opening one.
    if (!startedByTap) { traceEvent('session.idle', document.visibilityState || null); return; }
    if (!running || !ws || ws.readyState > 1) {
      traceEvent('session.reconnect', [running, ws ? ws.readyState : null]);
      teardown('reconnect');
      const mic = micPromise;   // the stream the tap already opened; a reconnect never asks for the microphone again
      if (!mic) { traceEvent('mic.gone', null); return; }
      void start(mic).catch(() => {});
      return;
    }
    // iOS closes the microphone's audio context when the page is backgrounded, and a closed context never resumes:
    // the capture has to be built again or the rest of the session is deaf (the 55-second silence in his trace).
    if (!inCtx || inCtx.state === 'closed') {
      try { micNode?.port && (micNode.port.onmessage = null); micNode?.disconnect(); } catch (e) {}
      try { srcNode?.disconnect(); } catch (e) {}
      micNode = null; srcNode = null; inCtx = null;
      if (micStream) { try { micStream.getTracks().forEach((t) => t.stop()); } catch (e) {} micStream = null; }
      traceEvent('mic.rebuild', null);
      void startMic(micPromise || primeAudio('retry')).catch(() => {});
      return;
    }
    for (const [ctx, type] of [[outCtx, 'out'], [inCtx, 'in']]) {
      if (ctx?.state !== 'suspended' && ctx?.state !== 'interrupted') continue;
      try { void resumeAudio(ctx, type)?.catch(() => {}); } catch (e) { traceEvent(`${type}.resume.fail`, safeError(e)); }
    }
  }
  document.addEventListener?.('visibilitychange', resumeOnReturn);
  window.addEventListener?.('pageshow', resumeOnReturn);
  if (typeof navigator !== 'undefined') navigator.mediaDevices?.addEventListener?.('devicechange', () => traceEvent('devicechange'));
  window.liveCopyAudioTrace = async function (button) {
    const t = trace;
    if (!t) { button.textContent = 'افتح اللايف الأول'; return; }
    const summary = {version:1, standalone:!!(navigator.standalone || window.matchMedia?.('(display-mode: standalone)').matches), outputRate:outCtx?.sampleRate || null, inputRate:inCtx?.sampleRate || lastInputRate, outputLatencyMs:outCtx?.outputLatency == null ? null : ms(outCtx.outputLatency), wallMs:Math.round(wall()-t.at), audioMs:outCtx ? ms(outCtx.currentTime) : null, outputState:outCtx?.state || null, activeSources:playing.length, sink:sinkEl ? {paused:!!sinkEl.paused, muted:!!sinkEl.muted, volume:sinkEl.volume} : null, audioSession:(navigator.audioSession && navigator.audioSession.type) || null, pcm:t.pcm, echoFrames:t.echoFrames, appFallback:t.appFallback, heardFromModel:t.heardFromModel, modelExec:t.modelExec, resume:t.resume, cuts:t.cuts, toolMs:t.toolMs, thinkMs:t.thinkMs, events:t.events};
    const text = JSON.stringify(summary);
    try {
      await navigator.clipboard.writeText(text);
      button.textContent = 'اتنسخ تشخيص الصوت';
    } catch (_) {
      const field = document.getElementById('lv-audio-trace-copy');
      if (field) { field.hidden = false; field.value = text; field.focus(); field.select(); }
      button.textContent = 'انسخ التشخيص من الخانة';
    }
  };

  window.liveTestAudioTone = async function (button) {
    if (!trace) beginTrace();
    button.textContent = 'اختبار النغمة…';
    try {
      if (!outCtx) outCtx = makeOutCtx();
      const c = outCtx;
      traceContext(c, 'out');
      traceEvent('tone.tap', [c.state, navigator.userActivation?.isActive ?? null, !!micStream]);
      if (c.state !== 'running') {
        await Promise.race([resumeAudio(c, 'out'), new Promise(resolve => setTimeout(resolve, 900))]);
      }
      if (c.state !== 'running') { traceEvent('tone.blocked', c.state); button.textContent = 'المتصفح ما شغّلش النغمة'; return; }
      const oscillator = c.createOscillator(), gain = c.createGain(), start = c.currentTime + .02;
      oscillator.frequency.value = 610;
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(.08, start+.02);
      gain.gain.linearRampToValueAtTime(0, start+.19);
      oscillator.connect(gain); gain.connect(outputNode() || c.destination);
      oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); traceEvent('tone.ended'); button.textContent='جرّب نغمة الصوت'; };
      oscillator.start(start); oscillator.stop(start+.2);
      traceEvent('tone.started');
    } catch (e) { traceEvent('tone.fail', safeError(e)); button.textContent = 'النغمة ما اشتغلتش'; }
  };

  const session = () => localStorage.getItem('cl_token') || localStorage.getItem('token') || '';
  // The name index takes about a second to unpack, and it used to be unpacked inside the first search - so the first
  // thing he said after opening the page waited for it. It is asked for now, while he is still on the page, and the
  // answer is ignored: this is a warm-up, never something the screen waits for.
  const warmNames = () => {
    const tok = session();
    if (!tok) return;
    try { fetch('/api/live/warm', { headers: { authorization: 'Bearer ' + tok } }).catch(() => {}); } catch (_) { /* nothing to warm */ }
  };
  const authHeaders = () => (session() ? { authorization: 'Bearer ' + session() } : {});

  function ui() { return document.getElementById('lv-state'); }
  function setState(s) { const el = ui(); if (el) el.textContent = s; }
  // **ساعة الصمت (٢٤ ديسمبر).** جلسة Live سابت ٩.٩ ثانية من غير أي صوت وهو مستني — من غير أي إشارة
  // على الشاشة، فالشاشة بتبان معلّقة. لو مفيش صوت وصل ٢.٥ ثانية والعميل مستني (بند أو أداة شغالة)،
  // السطر بيكتب «بفكر…» ويرجع «اتكلم عادي» أول ما أول حزمة صوت توصل.
  let thinkTimer = null, toolInFlight = 0, thinkSince = 0;
  function clearThink() {
    if (thinkTimer && typeof clearTimeout === 'function') { clearTimeout(thinkTimer); thinkTimer = null; }
    if (thinkSince && trace) { trace.thinkMs = (trace.thinkMs || 0) + Math.round(wall() - thinkSince); }
    thinkSince = 0;
  }
  function armThink() {
    // نفس الحكاية: `setTimeout` مش موجود في كل هارنس. من غيره الساعة بتتقفل والشغل بيكمل عادي.
    if (typeof setTimeout !== 'function') return;
    if (thinkTimer) return;
    thinkTimer = setTimeout(() => {
      thinkTimer = null;
      if (toolInFlight > 0 || (trace && trace.lastPcm && wall() - trace.lastPcm > 2000)) {
        thinkSince = wall(); setState('بفكر…');
        if (trace) traceEvent('think.on', [toolInFlight, trace.lastPcm ? Math.round(wall() - trace.lastPcm) : -1]);
      }
    }, 2500);
  }
  // A failure is shown where the customer is looking - a yellow row in the conversation - and not only in the small
  // grey line under the button, which a thumb covers. Every failure path ends here, so none is silent.
  function problem(msg, err) {
    setState(msg);
    const row = line('bot', '⚠ ' + msg);
    if (row) row.style.cssText = 'background:#fff3cd;color:#664d03';
    try { console.error('[live]', msg, err || ''); } catch (e) {}
  }
  function line(who, text) {
    const log = document.getElementById('ai2');
    if (!log) return null;
    const row = document.createElement('div');
    row.className = 'v-line lv-' + who;
    row.textContent = text;
    log.appendChild(row);
    log.scrollTop = log.scrollHeight;
    return row;
  }
  let pendingReply = '';

  // ── cart tools ───────────────────────────────────────────────────────────────────────────────────
  // The storefront keeps the basket in this browser (localStorage.cart = {m, i:{"merchant:product": qty}}),
  // and the order is placed from those lines. So the voice edits that same basket: a line it adds is a line
  // the cart bar shows. Names and prices never come from here: read_cart asks the Worker's /quote, which
  // prices the lines from the shelf.
  const lastHits = new Map();   // product_id -> merchant_id, from the search the model just ran
  const localCart = () => (typeof cart === 'object' && cart && cart.i) ? cart : null;
  function refreshCartUi() {
    try { if (typeof saveCart === 'function') saveCart(); } catch (e) {}
    try { if (typeof cartBar === 'function') cartBar(); } catch (e) {}
    try { if (location.hash.indexOf('cart') >= 0 && typeof cartRedraw === 'function') cartRedraw(); } catch (e) {}
    // The live screen's own basket bar is painted here and not only from renderLive: an add that lands while the
    // panel is being rebuilt (a route render replaces #lv-structured) used to write «ضفت للسلة» and leave the bar
    // saying 0 صنف. The count comes from the cart that was just written, so it cannot be stale.
    try { renderBasketBar(); } catch (e) {}
  }
  function cartLines() {
    const c = localCart();
    if (!c) return [];
    return Object.entries(c.i).map(([k, qty]) => {
      const [m, pid, vid] = String(k).split(':');
      return { merchant_id: +m, product_id: +pid, variant_id: vid ? +vid : null, qty: Number(qty) || 1, key: k };
    });
  }
  const liveState = { hits: [], quote: null, quoteKey: null, invoice: false, error: '' };
  let lastModelQuery = '';
  let latinAsks = 0;
  let discardModelTurn = false;
  const resultBatches = [];
  let resultHost = null, renderedBatches = 0, hint = null, invoiceNode = null, searchSeq = 0, displaySearchStarted = false;
  const basketCards = new Map();
  let checkout = null, heard = '', quoteSeq = 0, offered = null, offeredThisTurn = false, cashReply = null, spelling = null, offeredGroup = [], basketOpenedThisTurn = false;
  const pounds = (c) => (Number(c || 0) / 100).toFixed(2) + ' ج';
  const checkoutCart = () => cartLines().map(({ key, ...l }) => l);
  const cartSignature = () => JSON.stringify(checkoutCart().map(l => `${l.merchant_id}:${l.product_id}:${l.variant_id || 0}:${l.qty}`).sort());
  // The assistant's voice is the model's voice, and nothing else. Every line the app used to say out loud - a missing
  // address, an empty basket, a changed price, the confirmation prompt - is written on the screen instead, and the app
  // never opens its own mouth: no TTS request, no phone voice, no second voice cutting across the model.
  // The app has no voice of its own: every line it writes is also handed to the model to say, word for word. One
  // sentence, one voice - the model's - and the same text on the screen, so nothing is said twice and nothing he reads
  // is missing from what he hears.
  let lastModelSay = '';
  const modelSay = (text) => {
    const say = String(text || '').trim();
    if (!say) return false;
    lastModelSay = say;
    if (!ws || ws.readyState !== 1) { traceEvent('say.model', ['not_open', say.slice(0, 40)]); return false; }
    try {
      ws.send(JSON.stringify({ clientContent: { turns: [{ role: 'user', parts: [{ text: '[[قول_حرفيا]] ' + say }] }], turnComplete: true } }));
      traceEvent('say.model', say.slice(0, 40));
      return true;
    } catch (e) { traceEvent('say.model', ['failed', say.slice(0, 40)]); return false; }
  };
  window.liveLastModelSay = () => lastModelSay;
  window.liveSayModel = modelSay;
  const announce = (text, done, bubble = true) => {
    const say = String(text || '').trim();
    if (say) {
      // Everything the app used to say is written, including the lines that were only spoken before: a message he cannot
      // see is a message he does not have.
      line(bubble ? 'bot' : 'note', say);
      traceEvent('app.say', say.slice(0, 40));
      // A card prompt is the card's own line and the model already speaks around it; the app's own statements are the
      // ones the model has to say out loud.
      if (bubble) modelSay(say);
    }
    try { done?.(true); } catch (e) {}
  };
  // Use the storefront's Arabic/Latin split; preserve the exact strength after the catalogue separator.
  function productWords(p) {
    const [original, ...extra] = String(p.name || '').split('|');
    const name = original.trim(), pack = extra.join(' · ').trim();
    const mixed = /\p{Script=Arabic}/u.test(name) && name.match(/[A-Za-z]/);
    if (!mixed) return {title:name, latin:p.name_en && p.name_en !== name ? p.name_en : '', pack};
    const split = mixed.index, title = name.slice(0,split).trim().replace(/[-,:]+$/u,'').trim();
    const latin = name.slice(split).trim();
    return {title:title || name, latin:title ? latin : '', pack};
  }
  const imageLookups = new Map();
  const localProductImage = (path) => typeof path === 'string' && /^\/img\/products\/[\w./-]+(?:\?v=\d+)?$/u.test(path) && !path.split('?')[0].split('/').includes('..');
  function storefrontImage(merchantId, productId) {
    if (!Number.isSafeInteger(merchantId) || merchantId < 1 || !Number.isSafeInteger(productId) || productId < 1) return Promise.resolve(null);
    const key = `${merchantId}:${productId}`;
    if (!imageLookups.has(key)) {
      // The storefront intercepts /api/p and looks up the exact product in its built catalogue.
      const request = fetch(`/api/p/${merchantId}/${productId}`).then(async r => {
        if (!r.ok) return null;
        const p = (await r.json()).product;
        return Number(p?.id) === productId && Number(p?.merchant_id) === merchantId && localProductImage(p.image_url) ? p.image_url : null;
      }).catch(() => null);
      if (imageLookups.size >= 100) imageLookups.clear();
      imageLookups.set(key, request);
      request.then(url => { if (!url && imageLookups.get(key) === request) imageLookups.delete(key); });
    }
    return imageLookups.get(key);
  }
  // The invoice used to print the address only after the order was prepared, and the only field that could set one was
  // in the cart drawer - so from the assistant's own invoice the order could never be confirmed by a guest who had
  // never typed it. This is the same value, the same storage key and the same rule as the drawer's field.
  let addr = '';
  try { addr = String(localStorage.addr || ''); } catch (e) {}

  // One address, read from wherever it is on the screen. The invoice's own field is not a second copy: the storefront's
  // cart drawer writes the same value into its own field and into localStorage, so the checkout reads the field that is
  // on screen - the invoice's bar first, then the drawer's - and only then the copy kept in memory or in storage.
  function currentAddress() {
    for (const id of ['lv-addr', 'addr']) {
      const node = document.getElementById(id);
      const typed = node && typeof node.value === 'string' ? node.value.trim() : '';
      if (typed) return typed;
    }
    const kept = typeof addr === 'string' ? addr.trim() : '';
    if (kept) return kept;
    try { return String(localStorage.addr || '').trim(); } catch (e) { return ''; }
  }
  // The field itself. It used to live only inside the invoice drawer, under the total: his phone showed the drawer cut
  // off at the bottom edge, the app said «اكتب عنوان التوصيل» and the field was nowhere he could see. While the
  // address is missing the input sits in a bar pinned above the composer, over the conversation, and it goes away the
  // moment there is an address.
  let addrBar = null, addrInput = null;
  function addressBar() {
    const need = !!liveState.invoice && !currentAddress();
    if (!need) {
      if (addrBar) { try { addrBar.remove(); } catch (e) {} addrBar = null; addrInput = null; }
      return;
    }
    if (addrBar) return;
    const bar = el('div', '', 'lv-addr-bar', document.body);
    el('b', 'عنوان التوصيل مطلوب', '', bar);
    const input = el('input', '', 'lv-addr-input', bar);
    input.id = 'lv-addr';
    input.type = 'text';
    input.setAttribute?.('inputmode', 'text');
    input.placeholder = 'الشارع، العلامة المميزة، أقرب حاجة معروفة';
    input.value = '';
    input.oninput = () => {
      addr = input.value;
      try { localStorage.addr = addr; } catch (e) {}
      if (addr.trim()) { addressBar(); renderLive(); }
    };
    addrBar = bar; addrInput = input;
  }
  // Kept for the storefront's own cart, and for a test to find the field the same way a thumb would.
  window.liveAddressField = () => addrInput;
  window.liveAddressFocus = () => { addressBar(); try { addrInput?.focus?.({ preventScroll: true }); } catch (e) {} };
  function addressField(into) {
    const value = currentAddress();
    const box = el('div', '', 'lv-addr-box', into);
    el('b', 'عنوان التوصيل', '', box);
    if (value) { el('div', value, 'lv-addr-known', box); return; }
    // The invoice is where he confirms, so the field he is missing is asked for there, above the button that needs it:
    // a bar further up the screen was out of sight and «أكد الطلب» answered «اكتب العنوان» about something he could
    // not see. The bar above the composer is removed while the invoice owns the field, so there is only one.
    if (addrBar) { try { addrBar.remove(); } catch (e) {} addrBar = null; }
    const hint = el('p', 'اكتب عنوان التوصيل عشان نكمّل الطلب:', 'lv-confirm-hint', box);
    // The invoice is redrawn on every cart, quote and tool event (19 call sites), so the field is made once and moved
    // into the fresh box on each draw. Rebuilding it wiped what he had typed and dropped the keyboard - he said «انا
    // مش عارف اكتب العنوان» on a field that was being replaced under his finger. Nothing here re-renders on typing.
    let field = addrInput;
    if (!field) {
      field = document.createElement('input');
      field.type = 'text';
      field.className = 'lv-addr-input';
      field.placeholder = 'العنوان بالتفصيل';
      field.setAttribute('autocomplete', 'street-address');
      field.oninput = () => { addr = field.value; try { localStorage.addr = field.value; } catch (e) {} };
      field.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); save?.click?.(); } };
    }
    field.value = field.value || addr || '';
    field.setAttribute('aria-label', hint.textContent);
    box.appendChild(field);
    const save = el('button', 'حفظ العنوان', 'lv-add', box);
    save.type = 'button';
    save.onclick = () => {
      const v = field.value.trim();
      if (v.length < 6) { field.focus(); return; }
      addr = v;
      try { localStorage.addr = v; } catch (e) {}
      addrInput = null;
      renderLive();
    };
    addrInput = field;
  }
  const el = (tag, text, css, into) => {
    const n = document.createElement(tag);
    n.className = css || '';
    if (text) n.textContent = text;
    into?.appendChild(n); return n;
  };
  let barTimer;
  function renderBasketBar() {
    const dock = document.getElementById('lv-basket-dock');
    if (!dock) return;
    clearTimeout(barTimer);
    const lines = checkoutCart(), q = window.basketQuote.peek(lines, false);
    const count = lines.length;
    // What the bar is about to say, and what it is counting: the number in the trace is the one on the screen.
    if (trace) traceEvent('cart.count', [count, lines.map((l) => l.key).join(',')]);
    const button = dock.querySelector('button') || el('button', '', 'lv-basket-button', dock);
    button.type = 'button';
    button.setAttribute('aria-expanded', String(liveState.invoice));
    button.setAttribute('aria-controls', 'lv-structured');
    button.replaceChildren();
    const icon = el('span', '', 'lv-basket-icon', button);
    icon.setAttribute('aria-hidden', 'true');
    icon.innerHTML = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="m3 9 2 11h14l2-11H3Zm5 0 4-6 4 6M9 12v5m6-5v5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    const info = el('span', '', 'lv-basket-info', button);
    el('strong', 'السلة', '', info);
    el('small', count === 1 ? 'صنف واحد' : count === 2 ? 'صنفين' : count >= 3 && count <= 10 ? `${count} أصناف` : `${count} صنف`, '', info);
    if (count && q && q.stores.length && !q.missing?.length && !q.has_price_on_request) {
      el('bdi', pounds(q.cash_to_pay), 'lv-basket-total', button);
      barTimer = setTimeout(renderBasketBar, window.basketQuote.remaining(lines, false));
    }
    el('span', liveState.invoice ? 'قفل الفاتورة' : 'عرض الفاتورة', 'lv-basket-action', button);
    button.onclick = () => {
      if (liveState.invoice) closeInvoice();
      else {
        offered = null; window.speechSynthesis?.cancel();
        void readCart(true);
        document.getElementById('lv-structured')?.scrollIntoView({block:'start'});
      }
    };
  }
  // He could not see «أكّد الطلب» below the fold and concluded there was no button at all. A fallback he cannot see is
  // not a fallback, so the invoice brings its own buttons into the visible area, once per state.
  let revealedFor = null;
  function revealConfirm(host, button, key) {
    if (revealedFor === key) return;
    revealedFor = key;
    // Synchronous, because the section is already in the document when its buttons are built: a timer would fire after
    // the next render replaced them, and the scroll would land on a node nobody can see.
    try { button?.scrollIntoView?.({ block: 'center', behavior: 'smooth' }); } catch (e) {}
  }
  function closeInvoice() {
    if (checkout?.committing || checkout?.uncertain) return;
    checkout = null; ++quoteSeq; liveState.invoice = false; renderLive();
  }
  function changeInvoiceLine(key, delta, weighed) {
    if (!liveState.invoice || checkout?.committing || checkout?.uncertain) return;
    const c = localCart(), old = Number(c?.i[key]);
    if (!Number.isFinite(old) || old <= 0) return;
    const step = weighed || !Number.isInteger(old) ? 0.25 : 1;
    const qty = delta === null ? 0 : Math.round((delta > 0 ? Math.min(20, old + step) : old - step) * 1000) / 1000;
    if (qty === old) return;
    const row = liveState.quote?.stores.flatMap(st => st.lines.map(l => ({ ...l, merchant_id: st.id })))
      .find(l => `${l.merchant_id}:${l.product_id}${l.variant_id ? ':' + l.variant_id : ''}` === key);
    if (row && qty > 0 && !basketCards.has(key)) basketCards.set(key, { ...row, price_egp: row.price / 100 });
    if (qty < 0.05) { delete c.i[key]; basketCards.delete(key); } else c.i[key] = qty;
    if (qty < 0.05 && lastAddedKey === key) lastAddedKey = null;
    if (!Object.keys(c.i).length) c.m = null;
    checkout = null; heard = '';
    refreshCartUi();
    // Immediately invalidate the displayed total. The shared cache debounces rapid quantity taps.
    void readCart(true, false, true);
  }
  function invoiceLine(into, item, key, exact) {
    const row = el('div', '', 'lv-invoice-row', into), part = el('div', '', 'lv-invoice-item', row);
    const {title,latin,pack} = productWords(item);
    el('strong', title, '', part);
    if (latin) { const label = el('small', latin, 'lv-latin', part); label.dir = 'ltr'; }
    if (pack) el('small', pack, '', part);
    el('small', `${item.qty} × ${item.price_on_request ? 'السعر عند الطلب' : item.price == null ? '…' : pounds(item.price)}`, '', part);
    if (key) {
      const controls = el('div', '', 'lv-line-controls', part);
      const weighed = /^(كجم|كيلو|كج|كيلوجرام|kg|kilo)$/i.test(String(item.unit || '').split('·')[0].trim());
      for (const [glyph, desc, delta] of [['+', 'زوّد الكمية', 1], ['−', 'قلّل الكمية', -1], ['', 'احذف الصنف', null]]) {
        const button = el('button', glyph, delta === null ? 'lv-line-remove' : '', controls);
        button.type = 'button'; button.setAttribute('aria-label', `${desc}: ${item.name}`);
        button.setAttribute('data-lv-line', `${key}/${delta}`);
        if (delta === null) button.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 10v7m4-7v7"/></svg>';
        if (checkout?.committing || checkout?.uncertain || (delta === 1 && item.qty >= 20)) button.disabled = true;
        button.onclick = () => changeInvoiceLine(key, delta, weighed);
      }
    }
    if (exact && !item.price_on_request) el('bdi', pounds(item.line), '', row);
  }
  window.liveRender = renderLive;
  window.basketQuote?.onUpdate(renderBasketBar);
  function renderLive(animate = false) {
    const host = document.getElementById('lv-structured');
    if (!host) return;
    renderBasketBar();
    const focusKey = document.activeElement?.getAttribute('data-lv-line');
    if (resultHost?.parentNode !== host) {
      resultHost = el('div', '', 'lv-result-history', host);
      renderedBatches = 0; invoiceNode = null;
      hint = el('p', '', 'lv-confirm-hint', resultHost);
    }
    const card = (into, p, index, animate) => {
      const tile = el('article', '', `lv-card${animate ? ' lv-enter' : ''}`, into);
      if (animate) tile.style.setProperty('--lv-delay', `${Math.min(index, 4) * 30}ms`);
      // The picture that stands in when a row has none, by the kind of shop it is: a plate for a restaurant, a hanger
      // for clothes, and the pharmacy or the hypermarket for the other two. A pizza used to get the hypermarket bag.
      const sector = String(p.sector || '').toLowerCase();
      const fallback = sector === 'pharmacy' || Number(p.merchant_id) === 3 ? '/img/fb-pharmacy.svg'
        : sector === 'restaurant' ? '/img/fb-rest.svg'
        : sector === 'clothes' ? '/img/fb-clothes.svg'
        : '/img/fb-hyper.svg';
      const photo = el('div', '', 'lv-photo', tile);
      const img = el('img', '', 'lv-product-img', photo);
      img.alt = ''; img.loading = 'lazy';
      // If even the stand-in cannot be fetched, the tile keeps the shop's own emoji on a brand tint instead of the
      // browser's broken-image icon: a card with no picture is fine, a card with a torn picture is not.
      const showEmoji = () => {
        img.remove?.(); photo.classList.add('lv-no-photo');
        if (!photo.__emoji) photo.__emoji = el('span', String(p.emoji || '🛍️'), 'lv-photo-emoji', photo);
      };
      const showFallback = () => {
        photo.classList.add('lv-no-photo');
        img.onerror = showEmoji;
        img.src = fallback;
        img.className = 'lv-product-img lv-placeholder';
      };
      const showAsset = src => { img.onload = () => photo.classList.remove('lv-no-photo'); img.onerror = showFallback; img.className = 'lv-product-img'; img.src = src; };
      const lookup = () => storefrontImage(Number(p.merchant_id), Number(p.product_id)).then(src => {
        if (src && img.getAttribute('src') !== src) showAsset(src);
      });
      if (localProductImage(p.image_url)) {
        showAsset(p.image_url);
        img.onerror = () => { showFallback(); lookup(); };
      } else { showFallback(); lookup(); }
      const detail = el('div', '', 'lv-card-detail', tile);
      if (p.shop) el('small', p.shop, 'lv-shop', detail);
      const {title,latin,pack} = productWords(p);
      el('h3', title, 'lv-name', detail);
      if (latin) { const label = el('small', latin, 'lv-latin', detail); label.dir = 'ltr'; }
      const unit = String(p.unit || '').trim();
      // مقاس واحد مكتوب بحرف (S/M/L) زي ما المنيو كتبه: بيتكتب «الحجم M» مش حرف سايب لوحده، لأن الحرف لوحده
      // مش بيقول إنه مقاس. الحرف نفسه ما بيتغيرش، والحاجة اللي في المنيو بقت بتبان.
      const loneSize = /^(?:S|M|L|XL|XXL)$/i.test(unit) ? unit : '';
      const unitNode = unit || pack ? el('small', loneSize ? `الحجم ${loneSize}` : [...new Set([unit, pack].filter(Boolean))].join(' · '), 'lv-pack', detail) : null;
      const price = p.price_egp == null ? null : Math.round(p.price_egp * 100);
      // The card's price is the price of what he asked for: a quarter kilo of a 1 kg pack is 6.49, not 25.95.
      // The pack price stays underneath as the unit he is buying a share of, so nothing is hidden from him.
      const packQty = offerQuantity(p);
      const askedCents = p.requested_grams && packQty != null && price != null ? Math.round(price * packQty) : null;
      if (askedCents != null) el('small', `${massLabel(p.requested_grams)} · ${packQty} من عبوة ${pounds(price)}`, 'lv-pack', detail);
      const priceNode = el('bdi', price == null || p.price_on_request ? 'السعر عند الطلب' : pounds(askedCents ?? price), 'lv-price', detail);
      // A dish sold in more than one size: the sizes are taps on the card and the price follows the tap. Nothing is
      // added until one is picked, because the size is the price - «وسط» at 160 and «كبير» at 190 are the same dish.
      let chosen = p.variant_id ? { variant_id: p.variant_id, size: p.size || '', price_egp: p.price_egp } : null;
      const sizes = Array.isArray(p.variants) ? p.variants.filter((v) => v && v.variant_id) : [];
      let sizeRow = null;
      if (!chosen && sizes.length > 1) {
        sizeRow = el('div', '', 'lv-sizes', detail);
        el('small', 'اختار الحجم', 'lv-sizes-label', sizeRow);
        const chips = el('div', '', 'lv-size-row', sizeRow);
        for (const v of sizes) {
          const chip = el('button', v.size || 'حجم', 'lv-size', chips);
          chip.type = 'button';
          if (!v.in_stock) chip.disabled = true;
          chip.onclick = () => {
            chosen = v;
            for (const c of Array.from(sizeRow.querySelectorAll('.lv-size') || [])) c.classList.remove('on');
            chip.classList.add('on');
            // The line under the name says the size he picked, not the one the row happens to be filed under.
            if (unitNode) unitNode.textContent = [v.size, pack].filter(Boolean).join(' · ');
            priceNode.textContent = pounds(Math.round(Number(v.price_egp) * 100));
            if (addBtn) { addBtn.disabled = false; addBtn.textContent = 'أضف ' + (v.size || ''); }
          };
        }
      }
      if (p.cashback?.show_chip && p.cashback.cents > 0) el('small', `كاش باك ${pounds(p.cashback.cents)}`, 'lv-cashback lv-cashback-chip', detail);
      // The same add as saying «ضيف», for a phone that cannot hear the word or a room too loud to speak in.
      // It is still his own tap that adds: the card never adds on its own, and the button says what will go
      // in before he presses it. A weight with no readable pack size has nothing honest to offer, so its
      // button is dead rather than adding a whole pack.
      let addBtn = null;
      if (!p.price_on_request) {
        const addQty = offerQuantity(p), addLabel = sizeRow ? 'اختار الحجم' : addQty == null ? 'الوزن محتاج مراجعة' : p.requested_grams ? `أضف ${massLabel(p.requested_grams)}` : 'أضف للسلة';
        const add = addBtn = el('button', addLabel, 'lv-add', detail);
        add.type = 'button';
        if (addQty == null) add.disabled = true;
        else {
          // With more than one size the button waits for a tap on a size, and says so; the tap on the size is
          // what prices it, so an add before that would be the app choosing for him.
          add.disabled = !!sizeRow;
          add.onclick = () => {
          if (sizeRow && !chosen) { announce('اختار الحجم الأول.'); return; }
          const done = acceptOffer([Number(chosen?.product_id || p.product_id)], chosen?.variant_id || null, chosen);
          // A card from an older search is no longer part of the live offer set, so the tap has nothing to add
          // to. Say that instead of leaving a dead button that looks like it worked.
          if (!done?.added) { announce('الصنف ده مش في نتائج البحث الحالية. دوّر عليه تاني وأضفه.'); return; }
          add.textContent = 'اتضاف ✓'; add.classList.add('lv-added');
          setTimeout(() => { add.textContent = p.requested_grams ? `أضف ${massLabel(p.requested_grams)} كمان` : 'أضف واحد كمان'; add.classList.remove('lv-added'); }, 1400);
          };
        }
      }
    };
    // What the screen actually drew, and out of how many rows: the trace had no event for this at all, so a session
    // where the cards never appeared looked exactly like one where they did.
    traceEvent('cards.render', [resultBatches.length, liveState.hits.length, renderedBatches, resultHost.hidden ? 1 : 0]);
    while (renderedBatches < resultBatches.length) {
      const batch = resultBatches[renderedBatches++];
      const cards = el('section', '', 'lv-search');
      for (const prior of resultHost.querySelectorAll('.lv-search')) prior.classList.add('lv-search-compact');
      resultHost.insertBefore(cards, hint);
      el('strong', batch.query, 'lv-section-label', cards);
      if (batch.items.length) batch.items.filter((p) => !p.merged_into).forEach((p,i) => card(cards,p,i,animate));
      // كارت العيلة، بنفس بيانات كارت الصفحة: اسم العيلة، عدد الأصناف، مدى السعر، والمقاسات. الضغط عليه بيدوّر
      // على اسم العيلة في نفس الصفحة - نفس الصفوف اللي الباندل جمّعها، ومفيش أي إضافة للسلة من هنا.
      // كارت العيلة: كارت واحد بالعرض، جواه صف أصناف العيلة — صورة صغيرة، تحتها التصنيف، تحتها السعر، وتحتها
      // زرار «+» بيضيف الصنف ده للسلة بنفس مسار الإضافة اللي في الكارت العادي. مفيش زرار «شوف الأصناف».
      if (batch.family && batch.family.count > 1) {
        const f = batch.family;
        const range = f.from && f.to && f.from !== f.to ? ` · من ${pounds(f.from)} لحد ${pounds(f.to)}` : (f.from ? ` · ${pounds(f.from)}` : '');
        const famEl = el('article', '', 'lv-card lv-family', cards);
        const hd = el('div', '', 'lv-family-hd', famEl);
        el('strong', f.name, 'lv-family-name', hd);
        el('small', `${f.count} أصناف${range}`, 'lv-family-sub', hd);
        const strip = el('div', '', 'lv-family-strip', famEl);
        const rows = (batch.items || []).filter((p) => String(p.family || '') === f.name).slice(0, 12);
        for (const p of rows) {
          const it = el('div', '', 'lv-family-item', strip);
          const ph = el('div', '', 'lv-family-ph', it);
          const img = el('img', '', '', ph);
          img.alt = ''; img.loading = 'lazy';
          if (p.image_url) { img.src = p.image_url; img.onerror = () => { img.remove?.(); ph.textContent = String(p.emoji || '🛍️'); }; }
          else { ph.textContent = String(p.emoji || '🛍️'); }
          const cap = String(p.name || p.name_ar || '').split(f.name).join('').replace(/^[\s\-–—·|]+/u, '').trim() || String(p.unit || '');
          el('small', cap, 'lv-family-cap', it);
          el('bdi', p.price_egp == null ? '—' : pounds(Math.round(Number(p.price_egp) * 100)), 'lv-family-price', it);
          const plus = el('button', '+', 'lv-family-plus', it);
          plus.type = 'button';
          plus.setAttribute('aria-label', `أضف ${cap}`);
          plus.onclick = () => {
            const done = acceptOffer([Number(p.product_id)], p.variant_id || null, p.variant_id ? { variant_id: p.variant_id, size: p.size || '', price_egp: p.price_egp } : null);
            if (!done?.added) { announce('الصنف ده مش في نتائج البحث الحالية. دوّر عليه تاني وأضفه.'); return; }
            plus.textContent = '✓'; plus.classList.add('lv-added');
            setTimeout(() => { plus.textContent = '+'; plus.classList.remove('lv-added'); }, 1200);
          };
        }
      }
      if (!batch.items.length && !batch.correction) { const missing = el('article', '', 'lv-card lv-empty-result', cards); el('strong', batch.error || 'مش لاقي الصنف ده عندنا.', '', missing); }
      if (animate && !liveState.invoice && cards.getBoundingClientRect().top > innerHeight - 210) {
        cards.scrollIntoView({block:'start',behavior:'instant'});
      }
    }
    hint.textContent = spelling?.prompt || liveState.qtyQuestion || offerPrompt();
    resultHost.hidden = liveState.invoice || !resultBatches.length;
    invoiceNode?.remove(); invoiceNode = null;
    addressBar();
    if (!liveState.invoice) return;
    const section = invoiceNode = el('section', '', 'lv-card-list lv-invoice', host);
    el('h2', 'الفاتورة', 'lv-invoice-title', section);
    const cartItems = cartLines();
    const q = liveState.quoteKey === window.basketQuote.key(checkoutCart(), false) ? liveState.quote : null;
    const items = (q?.stores || []).flatMap(s => (s.lines || []).map(l => ({ ...l, merchant_id: s.id })));
    if (!cartItems.length) el('small', 'مفيش أصناف في السلة لسه', '', section);
    if ((!q || q.missing?.length) && cartItems.length) {
      for (const l of cartItems) {
        const p = basketCards.get(l.key) || liveState.hits.find(p => Number(p.product_id) === l.product_id && Number(p.merchant_id) === l.merchant_id && !l.variant_id);
        const quoted = items.find(x => x.product_id === l.product_id && x.merchant_id === l.merchant_id && (x.variant_id || null) === l.variant_id);
        const missing = q?.missing?.find(x => x.product_id === l.product_id);
        const known = quoted || (p ? {name:p.name, unit:p.unit, price:p.price_egp == null ? null : Math.round(p.price_egp * 100), price_on_request:p.price_on_request}
          : typeof localLine === 'function' ? localLine(l.key,l.qty) : {name:missing?.name || 'صنف',price:null});
        invoiceLine(section, { ...known, qty:l.qty }, l.key, false);
      }
      el('small', q?.missing?.length ? 'في أصناف مش متاحة دلوقتي، راجع السلة.' : liveState.error || 'بنجيب إجمالي الفاتورة…', '', section);
      if (liveState.error) {
        const retry = el('button', 'جرّب تاني', 'btn sm alt', section);
        retry.type = 'button'; retry.onclick = () => void readCart(true, true);
      }
    }
    if (q?.has_price_on_request) el('small', 'في صنف سعره عند الطلب. راجع السلة الأول.', '', section);
    if (q && !q.missing?.length && items.length) {
      const inv = section;
      for (const l of items) {
        const key = cartItems.find(x => x.product_id === l.product_id && x.merchant_id === l.merchant_id && (x.variant_id || null) === (l.variant_id || null))?.key;
        invoiceLine(inv, l, key, true);
      }
      el('div', `التوصيل: ${pounds(q.delivery_due ?? q.delivery_fee)}`, '', inv);
      if (!q.missing?.length && !q.has_price_on_request) {
        el('strong', `الإجمالي: ${pounds(q.cash_to_pay)}`, 'lv-invoice-total', inv);
        el('div', `الكاش باك: ${pounds(q.new_cashback)}`, 'lv-cashback', inv);
      }
      if (checkout?.uncertain) el('p', 'راجع صفحة طلباتك الأول. التأكيد متوقف في الجلسة دي.', 'lv-confirm-hint', inv);
      else if (checkout?.id) {
        addressField(inv);
        el('p', 'لو السلة تمام، قول أيوه أكد الطلب. الدفع كاش عند الاستلام.', 'lv-confirm-hint', inv);
        // The on-screen half of the double confirmation his rule asks for: the spoken total is already above, and
        // this tap is his yes. Both buttons are dead while the order is being written, and neither exists before
        // the invoice has been prepared and priced.
        const yesBtn = el('button', 'أيوه، أكّد الطلب', 'lv-add lv-confirm', inv), noBtn = el('button', 'لا، سيبه', 'lv-add lv-cancel', inv);
        yesBtn.type = noBtn.type = 'button';
        yesBtn.disabled = noBtn.disabled = !!checkout.committing || !checkout.armed;
        yesBtn.onclick = () => { yesBtn.disabled = noBtn.disabled = true; void handleCheckoutAnswer('ايوه اكد', checkout); };
        noBtn.onclick = () => { yesBtn.disabled = noBtn.disabled = true; void handleCheckoutAnswer('لا', checkout); };
        revealConfirm(inv, yesBtn, String(checkout.id));
      }
      else if (!q.missing?.length && !q.has_price_on_request) {
        addressField(inv);
        el('p', 'لو السلة تمام، قول أيوه وأنا أأكد الطلب. الدفع كاش عند الاستلام.', 'lv-confirm-hint', inv);
        // The button is the fallback for a phone that did not hear him, and it does the same one step his voice does.
        const go = el('button', 'أيوه، أكّد الطلب', 'lv-add lv-confirm', inv);
        const noGo = el('button', 'لا، سيبه', 'lv-add lv-cancel', inv);
        go.type = noGo.type = 'button';
        go.onclick = () => { go.disabled = noGo.disabled = true; void confirmOneGo(); };
        noGo.onclick = () => { go.disabled = noGo.disabled = true; cancelInvoice(); };
        revealConfirm(inv, go, 'open');
      }
    }
    if (focusKey) {
      const next = Array.from(host.querySelectorAll?.('[data-lv-line]') || []).find(button => button.getAttribute('data-lv-line') === focusKey && !button.disabled);
      (next || document.getElementById('lv-basket-dock')?.querySelector('button'))?.focus({preventScroll:true});
    }
  }
  async function readCart(showInvoice = false, force = false, debounce = false) {
    const items = checkoutCart(), Q = window.basketQuote, key = Q.key(items, false);
    const seq = showInvoice ? ++quoteSeq : quoteSeq;
    const same = () => seq === quoteSeq && key === Q.key(checkoutCart(), false);
    let q = force ? null : Q.peek(items, false);
    if (showInvoice) {
      ++searchSeq; offered = null; offeredGroup = []; offeredThisTurn = false; spelling = null; liveState.qtyQuestion = null;
      liveState.invoice = true; liveState.invoiceAt = Date.now(); liveState.quote = q; liveState.quoteKey = key; liveState.error = '';
      stopPlayback('invoice'); pendingReply = ''; discardModelTurn = true; renderLive();
    }
    try {
      if (!q && items.length) {
        if (debounce) {
          Q.warm(items, false);
          await new Promise(resolve => setTimeout(resolve, 150));
          if (!same() || !liveState.invoice) return { error: 'cart_changed' };
        }
        q = await Q.get(items, false, force);
      }
      if (!same()) return { error: 'cart_changed' };
      if (showInvoice && liveState.invoice && !checkout && liveState.quote !== q) {
        liveState.quote = q; liveState.quoteKey = key; renderLive();
      }
      if (!q) return { items: [], total_egp: 0, cashback_egp: 0, empty: true };
      const priced = (q.stores || []).flatMap(s => (s.lines || []).map(l => ({ name: l.name, qty: l.qty, price_egp: l.price / 100, line_egp: l.line / 100, shop: s.name, price_on_request: !!l.price_on_request, cashback: l.cashback })));
      return { items: priced, subtotal_egp: q.subtotal / 100, delivery_egp: (q.delivery_due ?? (q.pass_active ? 0 : q.delivery_fee)) / 100,
        total_egp: (q.cash_to_pay ?? q.subtotal + q.delivery_fee) / 100, cashback_egp: Number(q.new_cashback || 0) / 100,
        has_price_on_request: !!q.has_price_on_request, missing: q.missing || [] };
    } catch (e) {
      if (showInvoice && same() && liveState.invoice && !checkout) {
        liveState.quote = null; liveState.error = 'مش قادرين نجيب إجمالي الفاتورة دلوقتي.'; renderLive();
      }
      return { error: 'quote_failed', status: e.status };
    }
  }
  async function orderRequest(path, body) {
    const r = await fetch(API + path, { method: 'POST', headers: { 'content-type': 'application/json', ...authHeaders() }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || j.error || j.ok === false) throw Object.assign(new Error(j.error || 'مقدرناش نتأكد. راجع طلباتك قبل ما تحاول تاني.'), { status: r.status, rule: j.rule });
    return j;
  }
  async function beginCheckout(input) {
    // Every way out of this function used to be able to return in total silence: no line, no voice, no trace. He said
    // «أيوه» and nothing at all happened, with nothing in the trace to say why. A block is now always spoken.
    const prepBlocked = (reason, say) => {
      traceEvent('checkout.blocked', [reason, liveState.invoice ? 1 : 0, liveState.quote ? 1 : 0, document.getElementById('lv-structured') ? 1 : 0]);
      // Said once per session, not once per attempt: he said «أكد الطلب» six times and got the same sentence six times,
      // which reads like the app is broken. After the first time the page points at the step instead of talking.
      if (say && !saidBlocks.has(reason)) {
        saidBlocks.add(reason);
        announce(say);
      }
      if (reason === 'address_required') {
        // The field is brought to the screen and marked instead of only being talked about.
        addressBar();
        const field = addrInput || document.getElementById('lv-addr');
        try { field?.scrollIntoView?.({ block: 'center', behavior: 'smooth' }); } catch (e) {}
        try { field?.focus?.({ preventScroll: true }); } catch (e) {}
        try { field?.parentNode?.classList?.add('need'); } catch (e) {}
      }
      return { status: reason, placed: false, blocked: reason, say };
    };
    if (checkout) { traceEvent('checkout.already', checkout.armed ? 'armed' : 'preparing'); return { status: 'awaiting_customer', placed: false }; }
    if (!liveState.invoice || !document.getElementById('lv-structured')) {
      try { void readCart(true); } catch (e) {}
      return prepBlocked('show_basket_first', 'بجهز الفاتورة دلوقتي. قول أكد الطلب تاني بعد لحظة.');
    }
    // Preparing is not spending: the model's place_order is the request now. The money gate is the submit below,
    // which needs the armed invoice and his own explicit yes.
    const items = checkoutCart(), sig = cartSignature();
    if (!items.length) return prepBlocked('empty', 'السلة فاضية. ضيف الأصناف الأول.');
    const shown = liveState.quote;
    if (!shown || shown.missing?.length || shown.has_price_on_request) {
      try { void readCart(true, true); } catch (e) {}
      return prepBlocked('quote_required', 'محتاج أجيب أسعار السلة الأول. بجيبها دلوقتي، قول أكد الطلب تاني بعد لحظة.');
    }
    if (liveState.quoteKey !== window.basketQuote.key(items, false) || !window.basketQuote.peek(items, false)) {
      // One retry, once the prices have landed, instead of dropping the request he just made.
      if (!prepRetry) {
        prepRetry = 1;
        void (async () => { try { await readCart(true, true); } catch (e) {} if (!checkout && liveState.invoice) { prepRetry = 0; try { await beginCheckout(input); } catch (e) {} } })();
      }
      return prepBlocked('quote_refresh', 'الأسعار بتتحدث. استنى لحظة، وبعدها قول أكد الطلب تاني.');
    }
    const address = currentAddress();
    if (!address) return prepBlocked('address_required', 'اكتب عنوان التوصيل من السلة الأول، وبعدها أأكد الطلب.');
    const state = checkout = { sig, address, key:liveState.quoteKey, armed: false, expires: 0 };
    try {
      const prep = await orderRequest('/live/prepare-order', { items, address });
      if (checkout !== state || sig !== cartSignature() || state.key !== window.basketQuote.key(checkoutCart(),false) || !prep.intent_id || !prep.quote?.stores?.length) throw new Error('السلة اتغيرت، اطلب الفاتورة تاني.');
      state.id = prep.intent_id; state.expires = Date.now() + 90_000;
      // Armed here, at the moment the frozen total exists: the yes gate below reads this, and nothing can show a
      // second confirmation for an order that is already prepared.
      state.armed = true; state.armedAt = Date.now();
      liveState.quote = prep.quote; liveState.invoice = true; liveState.invoiceAt = Date.now();
      if (prep.quote.cash_to_pay !== shown.cash_to_pay || prep.quote.delivery_due !== shown.delivery_due || prep.quote.new_cashback !== shown.new_cashback) {
        line('bot', 'الأرقام اتغيرت. راجع الفاتورة الجديدة قبل ما تأكد.');
      }
      stopPlayback('prepare'); discardModelTurn = true;
      // Only a fresh user turn after this one can confirm the displayed snapshot.
      renderLive();
      return { status: 'awaiting_customer', placed: false };
    } catch (e) {
      if (checkout === state) checkout = null;
      traceEvent('checkout.blocked', ['prepare_failed', String((e && e.message) || '').slice(0, 60)]);
      line('bot', e.message);
      announce(String((e && e.message) || 'مقدرتش أجهز الفاتورة.').slice(0, 120));
      if (e.rule === 'cart_changed') void readCart(true, true);
      return { status: 'not_prepared', placed: false };
    }
  }
  // One yes, one order. The frozen quote is prepared and submitted in the same step, so a single «أيوه» places it and
  // a second yes while that runs does nothing. This is the voice path; the button below calls the same function for a
  // phone that did not hear him.
  let oneGo = false, prepRetry = 0;
  const saidBlocks = new Set();
  async function confirmOneGo() {
    if (oneGo || checkout?.committing || checkout?.uncertain) return;
    oneGo = true;
    try {
      if (!checkout) await beginCheckout('اكد الطلب');
      // A confirmation the model asked for at the same moment is prepared a beat later: wait for it to arm instead of
      // asking him to say yes twice.
      for (let i = 0; i < 30 && checkout && !checkout.armed && !checkout.committing; i++) await new Promise((r) => setTimeout(r, 100));
      if (checkout?.armed) await handleCheckoutAnswer('ايوه اكد', checkout);
    } finally { oneGo = false; }
  }
  // «لا» on an open invoice closes it. Nothing is prepared, nothing is placed, and the cart stays as it is.
  function cancelInvoice() {
    if (checkout?.committing) return;
    checkout = null; closeInvoice();
    line('bot', 'تمام، قفلت الفاتورة. مفيش حاجة اتأكدت والسلة زي ما هي.');
    renderLive();
  }

  async function handleCheckoutAnswer(input, state) {
    if (!state.armed || state.committing || state.uncertain) return;
    const answer = normalizeVoice(input), yes = isConfirm(input);
    if (!yes) {
      checkout = null;
      renderLive();
      line('bot', 'الطلب لسه مش متسجل. لو عايز تأكد، قول أكد الطلب تاني.');
      return;
    }
    if (!liveState.invoice || !document.getElementById('lv-structured') || state.expires < Date.now() || state.sig !== cartSignature() || state.key !== window.basketQuote.key(checkoutCart(), false) || state.address !== currentAddress()) {
      checkout = null;
      renderLive(); line('bot', 'السلة أو العنوان اتغيروا أو الفاتورة قديمة. اطلب الفاتورة تاني قبل التأكيد.'); return;
    }
    state.committing = true; renderLive();
    try {
      const reply = await orderRequest('/orders/confirm', { intent_id: state.id, payment: 'cash', address: state.address, items: checkoutCart() });
      const o = reply.order;
      if (!Number.isSafeInteger(o?.id) || o.id < 1 || typeof o.public_id !== 'string' || !o.public_id.trim() || !['placed','confirmed','packed','out_for_delivery','delivered'].includes(o.status)) {
        throw new Error('مقدرناش نتأكد إن الطلب اتسجل. راجع طلباتك قبل ما تحاول تاني.');
      }
      const c = localCart();
      if (c && state.sig === cartSignature()) { lastAddedKey=null; c.i = {}; c.m = null; refreshCartUi(); window.basketQuote.warm([], false); basketCards.clear(); liveState.quote = null; liveState.invoice = false; renderLive(); }
      try { if (window.qbankLog) window.qbankLog({ event: 'buy', product_id: String((checkoutCart()[0] || {}).product_id || ''), shown: checkoutCart().length }); } catch (e) {}
      announce(`تم الطلب، رقمه ${o.public_id}.`);
    } catch (e) {
      state.refresh = ['price_changed', 'expired', 'stock', 'gone'].includes(e.rule);
      state.uncertain = !e.status || e.status >= 500 || e.rule === 'order_unverified';
      line('bot', state.uncertain ? 'مقدرناش نتأكد إن الطلب اتسجل. راجع صفحة طلباتك قبل ما تحاول تاني.' : `${e.message} السلة زي ما هي. راجع الفاتورة وحاول تاني.`);
    } finally { if (checkout === state && !state.uncertain) checkout = null; renderLive(); }
    if (state.refresh) void readCart(true, true);
  }

  // **كل أداة بقت بتقاس (٢٤ ديسمبر).** `tool.result` كان بيقول الأداة نجحت، مش قعدت قد إيه — فالفراغ
  // ٩.٩ ثانية في اللوج مكانش ينفع يتنسب لنداء أداة ولا لصمت الموديل. الغلاف ده بيسجّل المدة في الـtrace
  // وبيسلّح ساعة الصمت طول ما الأداة شغالة.
  async function runTool(fc, localDisplay = false, batch = null) {
    const t0 = wall(); toolInFlight++; armThink();
    try { return await runToolInner(fc, localDisplay, batch); }
    finally {
      toolInFlight--;
      const d = Math.round(wall() - t0);
      if (trace) { const k = String(fc && fc.name || '?'); trace.toolMs[k] = Math.max(trace.toolMs[k] || 0, d); }
      traceEvent('tool.ms', [String(fc && fc.name || '?'), d]);
    }
  }
  async function runToolInner(fc, localDisplay = false, batch = null) {
    const a = fc.args || {};
    // On the phone the transcriber sometimes hands back nothing while the model heard him clearly. The model may
    // repeat the customer's words in the call; the page still checks them against the same anchored patterns, so it
    // is a second source for the same guard, never the model's permission to act on its own.
    const quoted = String(a.heard || '').trim();
    // The model's quote is the current sentence: it is fresher than `heard`, which now survives until the next
    // utterance so a tool call that lands late still has his words.
    const said = quoted || cleanMarkers(heard).trim();
    if (!cleanMarkers(heard).trim() && quoted) { if (trace) trace.heardFromModel = (trace.heardFromModel || 0) + 1; }
    if (fc.name === 'search_products') {
      const explicit = productDisplayRequest(heard);
      // A stale spelling question must not swallow the next search: the model owns search now, so each call stands
      // on its own and the question is re-raised only from the result in hand.
      spelling = null;
      // A search is the model's call and it stands on its own. It is only refused while an order is being written;
      // if one was merely prepared, searching means he moved on, so it is dropped first.
      // The invoice is the last screen before money. While it is open a search is refused outright: it used to
      // close the invoice and start again, so the step he was standing on disappeared under him and the model
      // answered a name the shelf does not have instead of confirming the order in front of him.
      if (liveState.invoice) {
        traceEvent('tool.refused', ['search_products', 'invoice_open']);
        return { status: 'invoice_open', answer: 'الفاتورة مفتوحة على الشاشة. اقفلها الأول لو عايز تدور على حاجة تانية، أو أكّد الطلب.' };
      }
      if (checkout?.committing) return { status: 'waiting_for_customer_answer' };
      if (checkout) { checkout = null; closeInvoice(); }
      // The model owns the query now: what it sends is what is searched. His words are the fallback only when the
      // call carries no query of its own, so a stale sentence cannot hijack the next search.
      const query = String(a.q || explicit || (localDisplay ? productDisplayRequest(heard) : '') || '').trim().slice(0,200);
      const spokenTypo = /^(?:فيلكس(?: بخاخ)?|بخاخ فيلكس)$/u.test(normalizeVoice(heard));
      const requestQuery = String(a.q || (spokenTypo ? heard : '') || explicit || '').trim().slice(0,200);
      // What was searched and what the model says he said, side by side: a name the shelf does not have is either
      // the transcriber's or the model's, and this is the pair that settles which.
      lastModelQuery = requestQuery;
      // الجملة اللي هتتبعت للحاجز الطبي: كلام العميل زي ما هو. لو الترجمة فاضية (كتابة على الكيبورد)
      // بناخد اقتباس الموديل لكلامه — الاتنين أقرب للجملة الأصلية من النص المستخرج.
      const rawSaid = String(a.heard || '').trim().slice(0,200) || cleanMarkers(heard).trim().slice(0,200) || String(window.__ai2Said || '').trim().slice(0,200);
      traceEvent('search.q', [requestQuery.slice(0,40), (rawSaid || '').slice(0,40)]);
      if (!query) return { items: [] };
      if (explicit || spokenTypo) displaySearchStarted = true;
      const isBatch = !!(batch && batch.count > 1);
      const seq = isBatch ? batch.seq : ++searchSeq;
      if (!isBatch || !batch.started) {
        if (isBatch) batch.started = true;
        offered = null; offeredGroup = []; offeredThisTurn = false; weightedOffer=false; lastHits.clear();
        if (isBatch) liveState.hits = [];
        renderLive();
      }
      let result;
      try {
        // The shop he is standing in, when the page knows it: the cart's shop, or the shop of the last result. The
        // Worker uses it as a preference - a row from his own shop comes first - never as a filter.
        const sectorNow = (() => {
          try {
            const line = cartLines()[0];
            const fromCart = line && typeof PC === 'object' && PC ? (PC[line.product_id] || {}).sector : '';
            if (fromCart) return String(fromCart);
            const hit = (liveState.hits || []).find((h) => h && h.sector);
            return hit ? String(hit.sector) : '';
          } catch (e) { return ''; }
        })();
        // **زمن البحث بقى في الـtrace (٢٤ ديسمبر).** الرد بيرجّع `timing` (search/skeleton/total) لما
        // LIVE_TEST=1؛ تسجيله هو اللي يخلي «زمن الرد» رقم من اللوج مش إحساس.
        const tSearch = wall();
        const r = await fetch(API + '/live/search?q=' + encodeURIComponent(requestQuery) + (rawSaid ? '&raw=' + encodeURIComponent(rawSaid) : '') + (sectorNow ? '&sector=' + encodeURIComponent(sectorNow) : ''), { headers: authHeaders() });
        const j = await r.json().catch(() => ({}));
        traceEvent('search.ms', [Math.round(wall() - tSearch), (j && j.timing) || null, requestQuery.slice(0, 30)]);
        result = r.ok ? {items:(j.items || []), onRequest: !!j.on_request, qtyQuestion: j.qty_question || null, correction:j.correction, corrected:j.corrected || null, askCount:j.ask_count, families: j.families || null, didYouMean: j.did_you_mean || null, semanticIds: j.semantic_ids || null, semanticSection: j.semantic_section || null, escalate: !!j.escalate, say: j.say || null} : {items:[],error:'search_failed',status:r.status};
      } catch (_) { result = {items:[],error:'search_failed'}; }
      if (seq !== searchSeq || liveState.invoice || checkout) return {status:'search_superseded'};
      // A Latin-only query that found nothing is the transcriber's spelling of an Arabic name, not a product he asked for
      // by that name. Searching it and answering «مش لاقي» blames the shelf for a transcription problem, so the call is
      // refused and the model is told to ask him to repeat it, instead of a card that says the item does not exist.
      const latinOnly = /[A-Za-z]/.test(requestQuery) && !/[\u0621-\u064A]/.test(requestQuery);
      if (latinOnly && !(result.items || []).length) {
        // Asked twice at most, then dropped: the question is honest, but on every utterance it becomes the only thing
        // the assistant ever says.
        latinAsks = (latinAsks || 0) + 1;
        traceEvent('tool.refused', ['search_products', 'latin_no_match', requestQuery.slice(0, 40), latinAsks]);
        if (latinAsks > 2) return { status: 'latin_query_rejected', say: 'متعيدش السؤال ده تاني في الجلسة دي. قول له مرة واحدة: «مش لاقي الاسم ده، اكتبه في الشات أو قوله تاني» وخلاص.' };
        return { status: 'latin_query_rejected', ask_repeat: latinAsks, say: 'الاسم وصلني بحروف إنجليزي ومفيش صنف بالحروف دي. اسأله يعيد الاسم بالعربي أو يتهجاه حرف حرف، ومتقولش إن الصنف مش موجود.' };
      }
      // الحاجز الطبي: الـAPI بيرجّع escalate بصفر صفوف. الصفحة كانت بتاخد الصفوف بس وترمي escalate،
      // فكانت بتكمل بحث وتوري منتجات لحالة خطرة. دلوقتي الجملة بتوصل زي ما هي ومفيش صف ولا «أقرب حاجة».
      if (result.escalate) {
        if (!isBatch) { liveState.hits = []; lastHits.clear(); }
        liveState.family = null;
        return { status: 'escalated', escalate: true, items: [],
          say: result.say || 'الحالة دي محتاجة دكتور. استشير دكتور قبل أي دوا.' };
      }
      const thisHits = result.items.filter(it => !it.approximate);
      if (isBatch) {
        const merged = Array.isArray(liveState.hits) ? liveState.hits.slice() : [];
        const seenIds = new Set(merged.map(x => Number(x.product_id)));
        for (const it of thisHits) {
          const pid = Number(it.product_id);
          if (!seenIds.has(pid)) { merged.push(it); seenIds.add(pid); }
        }
        liveState.hits = merged;
        batch.groups.push(thisHits);
      } else {
        liveState.hits = result.items.filter(it => !it.approximate); lastHits.clear();
      }
      // كارت العيلة: الـWorker بيرجّعه في نفس رد البحث (`families`)، فمفيش طلب زيادة لكل كلمة اتقالت. الكارت
      // بيظهر بس لما العيلة فيها أكتر من صنف واحد من اللي على الشاشة - كارت لصنف لوحده ضوضاء.
      liveState.family = null;
      if (thisHits.length && result.families) {
        const shown = String((thisHits[0] || {}).name || '');
        for (const [k, v] of Object.entries(result.families)) {
          if (!v || Number(v.count) < 2) continue;
          const mine = (v.sizes || []).some((n) => String(n) === shown);
          if (mine) { liveState.family = { name: k, count: Number(v.count), sizes: (v.sizes || []).slice(0, 4), from: Number(v.from) || 0, to: Number(v.to) || 0 }; break; }
        }
      }
      // A weight he said a moment ago still stands while he is choosing which row he meant: answering the
      // question with a brand name («ميزة») must not quietly turn a quarter kilo into a whole pack. It is
      // re-applied only to a row he was already shown for that same ask, and only until the offer is made.
      const askedGrams = thisHits.map(p=>p.requested_grams).find(g=>g>0) || null;
      if (!askedGrams && weightAsk) for (const it of thisHits) if (!it.requested_grams && weightAsk.ids.has(Number(it.product_id))) it.requested_grams = weightAsk.grams;
      for (const it of thisHits) if (!spelling && !result.qtyQuestion && it.merchant_id != null && it.in_stock && it.price_egp != null && offerQuantity(it) != null) lastHits.set(Number(it.product_id), Number(it.merchant_id));
      if (result.correction?.from === 'فيلكس' && result.correction?.to === 'فليكس') spelling={prompt:'ملقتش فيلكس، تقصد فليكس؟',q:'فليكس بخاخ',ready:localDisplay};
      // One clear family: the card is shown and the page says what it understood, instead of asking him first.
      if (result.corrected?.to && (result.items || []).length) line('note', `فهمتها ${result.corrected.to}. لو مش هو، قول مش هو.`);
      // نفس اللي المتجر بيقوله: الكلمة اللي اتصلحت بتتقال قبل الصفوف، مش بدل ما تتقال. «سيفن» كان بيروح يدوّر
      // على كريم اسمه «ايجي سيفن» ويقوله كأنه هو اللي اتقال.
      if (result.didYouMean?.to && thisHits.length) line('note', `هل تقصد ${result.didYouMean.to}؟`);
      // A near spelling of a drug name is offered as the storefront offers it: a «تقصد ده؟» card he answers, and
      // never a substitution made for him. «مش هو» drops it, and nothing is added until he says yes.
      const near = result.items.find(it => it.approximate);
      if (!thisHits.length && near && !spelling) spelling = { prompt: `ملقتش «${String(heard || '').trim()}»، تقصد «${near.name}»؟`, q: near.name, ready: localDisplay };
      // A search that found nothing keeps the rows already drawn and adds its own empty batch, which is what the
      // page's own test requires: a miss marks itself as unavailable instead of wiping what he was looking at. What
      // fixes the trace's contradiction is the payload below - the model is told the rows still on screen.
      resultBatches.push({query,items:thisHits,correction:!!spelling,error:result.error && 'مش قادرين نجيب نتيجة البحث دلوقتي. جرّب تاني.',family:liveState.family});

      if (isBatch) {
        batch.done = (batch.done || 0) + 1;
        if (batch.done === batch.count) {
          weightedOffer = liveState.hits.some(p=>p.requested_grams && offerQuantity(p)==null);
          const allSingle = batch.groups.length === batch.count && batch.groups.every(g => g.length === 1 && lastHits.has(Number(g[0].product_id)));
          if (!weightedOffer && allSingle) {
            const ids = batch.groups.map(g => Number(g[0].product_id));
            if (new Set(ids).size === ids.length) offeredGroup = ids;
          }
          offered = !weightedOffer && !offeredGroup.length && lastHits.size === 1 ? [...lastHits.keys()][0] : null;
          offeredThisTurn = !localDisplay;
          renderLive(true);
          if (!localDisplay && !spelling && (offered != null || offeredGroup.length)) announce(offerPrompt(), undefined, false);
          if (cashReply) { const reply = cashReply; cashReply = null; announce(reply); }
        } else {
          renderLive(true);
        }
      } else {
        weightedOffer = liveState.hits.some(p=>p.requested_grams && offerQuantity(p)==null) || (!liveState.hits.some(p=>p.requested_grams) && /(?:ربع|نص|نصف|تلت|نصفين|[0-9٠-٩]+(?:[.,٫][0-9٠-٩]+)?)\s*(?:كيلو|كجم|جرام)(?![\p{L}])/u.test(heard));
        const groups = Array.from({length:Math.min(6, Math.max(0,Number(result.askCount)||0))}, () => []);
        for (const p of liveState.hits) if (Number.isInteger(p.ask_index) && groups[p.ask_index]) groups[p.ask_index].push(p);
        // Two variants of one item are not two requested products. Only a complete,
        // unambiguous match across distinct asks can be confirmed in one go.
        if (!weightedOffer && groups.length > 1 && groups.length === result.askCount && groups.every(g => g.length === 1 && lastHits.has(Number(g[0].product_id)))) {
          const ids = groups.map(g => Number(g[0].product_id));
          if (new Set(ids).size === ids.length) offeredGroup = ids;
        }
        offered = !weightedOffer && lastHits.size === 1 && !(result.askCount > 1) ? [...lastHits.keys()][0] : null;
        // The weight stays live only while the choice is still open. Once an offer names the weight, the offer
        // itself carries it, and a new sentence starts from whatever he says next.
        weightAsk = askedGrams && !offered && !offeredGroup.length
          ? { grams: askedGrams, ids: new Set(liveState.hits.map(p=>Number(p.product_id))) }
          : null;
        offeredThisTurn = !localDisplay;
        renderLive(true);
        // The page still speaks its own lines - the offer question, the spelling question, the cashback answer - but the
        // decision to speak them comes from the tool that produced the result, never from matching his sentence.
        if (!localDisplay && !spelling && (offered != null || offeredGroup.length)) announce(offerPrompt(), undefined, false);
        if (!localDisplay && spelling && !spelling.ready) { spelling.ready = true; announce(spelling.prompt, undefined, false); }
        if (cashReply) { const reply = cashReply; cashReply = null; announce(reply); }
        if (localDisplay && spelling) announce(spelling.prompt, undefined, false);
        if (localDisplay && !spelling && result.qtyQuestion) announce(result.qtyQuestion, undefined, false);
        if (localDisplay && !spelling && !result.qtyQuestion && result.onRequest) announce(`موجود بس سعره عند الطلب، الصيدلي بيأكده: ${liveState.hits.map(p=>p.name).join('، ')}`, undefined, false);
        if (localDisplay && !spelling && !result.qtyQuestion && !result.onRequest) announce(offerPrompt() || (result.error ? 'مش قادر أجيب نتيجة البحث دلوقتي.' : 'مش لاقي الصنف ده عندنا.'), undefined, false);
      }
      // Only the rows he can actually act on go back to the model. A row the shelf matched approximately is a
      // suggestion, never a candidate: it is named here so the model can offer it, and the page will refuse to add it
      // until he says that is the one.
      return { ...result, items: thisHits.map(({ merchant_id, ...rest }) => rest),
        // The same rows, in the same order, as the screen is drawing them: the model was answering about a search whose
        // results were never on screen, so its «مش موجود» contradicted what he could see.
        on_screen: liveState.hits.length, screen_names: liveState.hits.slice(0, 12).map((p) => p.name),
        suggested: spelling ? String(spelling.prompt || '') : undefined };
    }
    // A read the model asks for is a fresh read, and with the invoice on screen it is also the retry he asked for.
    if (fc.name === 'read_cart') return await readCart(!!liveState.invoice, true);
    if (fc.name === 'read_cashback') {
      if (!/كاش\s*باك/u.test(normalizeVoice(heard))) return { status: 'waiting_for_customer_request' };
      if (!a.product_id && checkoutCart().length) {
        const b = await readCart();
        cashReply = b.error || b.missing?.length || b.has_price_on_request ? 'راجع الأصناف في السلة الأول عشان نعرف الكاش باك.' : `الكاش باك على أصناف السلة كلها ${b.cashback_egp.toFixed(2)} جنيه، نفس المبلغ اللي في الفاتورة.`;
        return { ...b, scope: 'cart' };
      }
      const item = liveState.hits.find(p => p.product_id === Number(a.product_id)) || (!a.product_id && liveState.hits.length === 1 ? liveState.hits[0] : null);
      if (item?.cashback) {
        const c = item.cashback;
        const rate = c.kind === 'percent' ? `${c.value / 100}٪` : `${(c.value / 100).toFixed(2)} جنيه للوحدة`;
        cashReply = `الكاش باك ${rate}، يعني ${(c.cents / 100).toFixed(2)} جنيه على سعر ${item.price_egp.toFixed(2)} جنيه لو الدفع كاش.`;
      } else cashReply = 'تقصد الكاش باك على أنهي منتج؟';
      return item?.cashback ? { product: item.name, price_egp: item.price_egp, cashback: item.cashback, percent: item.cashback.kind === 'percent' ? item.cashback.value / 100 : null, cashback_egp: item.cashback.cents / 100 } : { ask: 'تقصد الكاش باك على أنهي منتج؟' };
    }
    // Every command is the model's call now, and the tool does the work against the real cart. The page keeps one
    // guard on each: the customer's own words have to say it, so a tool call the model invents on its own can never
    // fill, empty or submit anything.
    const phraseNow = normalizeVoice(said);
    const modelExec = (what) => { if (trace) trace.modelExec = (trace.modelExec || 0) + 1; traceEvent('model.exec', [what, String(said || '').slice(0, 120)]); };
    if (fc.name === 'show_invoice') {
      if (checkout) return { status: 'checkout_in_progress', opened: false };
      if (appActedNow()) return { status: 'already_handled_by_app', opened: true };
      toolActed = true; toolActedAt = Date.now(); modelExec('show_invoice');
      const warm = window.basketQuote && window.basketQuote.peek(checkoutCart(), false);
      try { void readCart(true)?.catch?.(() => {}); } catch (e) {}
      if (warm && warm.stores) {
        const itemsCount = warm.stores.reduce((s, st) => s + ((st.lines || []).length), 0);
        return { status: 'opening', opened: true, silent: true, items_count: itemsCount,
          total_egp: (warm.cash_to_pay ?? (warm.subtotal + warm.delivery_fee)) / 100,
          cashback_egp: Number(warm.new_cashback || 0) / 100 };
      }
      return { status: 'opening', opened: true, silent: true };
    }
    if (fc.name === 'place_order') {
      // Preparing only. The page places the order, and only on his own explicit yes after the total is on screen.
      if (checkout?.committing) { traceEvent('tool.refused', ['place_order', 'submitting']); return { status: 'submitting', placed: false }; }
      if (!liveState.invoice) { traceEvent('tool.refused', ['place_order', 'invoice_was_closed']); try { void readCart(true)?.catch?.(() => {}); } catch (e) {} return { status: 'invoice_opened', placed: false, say: 'الفاتورة اتفتحت. استنى تأكيده.' }; }
      // One confirmation at a time. If one is already prepared or being prepared, the only correct answer is to wait:
      // calling place_order again must never freeze a second order or show a second confirmation.
      if (checkout) { traceEvent('tool.refused', ['place_order', checkout.armed ? 'already_armed' : 'already_preparing']); return { status: 'confirm_pending', placed: false, say: 'التأكيد ظاهر. استنى «أيوه» أو «لا». ممنوع تنادي place_order تاني، وممنوع تقول إن الطلب اتسجل.' }; }
      toolActed = true; toolActedAt = Date.now(); modelExec('place_order');
      // His sentence is the confirmation when it is a yes: «أكد الطلب» or «ابعت» or «خلاص» prepares and submits in one
      // step. The words come from the model's quote of what he said, because `heard` is cleared as the invoice arms.
      // Only his own words being a yes places an order. A second place_order is not a confirmation by itself: the model
      // can repeat a call, and money must not move on a repeat. The phrasings are wider now («تأكيد الطلب» included),
      // so a paraphrase of his yes still lands here as a yes.
      const saidNow = String(said || '').trim();
      const asked = isConfirm(saidNow);
      // The preparation is awaited, so the answer to the model is the page's own outcome and not a guess made before it
      // finished. It is one request to the shop's own endpoint, the same one the button makes.
      let prep = null;
      try { prep = await beginCheckout(saidNow); } catch (e) { prep = null; }
      if (prep && prep.blocked) return checkoutAnswer(prep, false, asked);
      if (checkout?.id) {
        if (asked && checkout.armed) { try { await handleCheckoutAnswer('ايوه اكد', checkout); } catch (e) {} }
        else {
          renderLive();
          // The invoice is armed and nothing has told him what to do: the app says it, once, in its own voice.
          announce('الفاتورة جاهزة، قول أيوه وأنا أأكد الطلب.');
        }
      }
      return checkoutAnswer(prep, !!checkout?.armed, asked);
    }
    if (fc.name === 'add_to_cart') {
      // While the invoice is open the only two answers are confirm and cancel: an add now would change the total he is
      // reading. The page's own +, − and delete buttons inside the invoice still work.
      if (liveState.invoice) return { status: 'invoice_open', added: false, say: 'الفاتورة مفتوحة. اقفلها الأول لو عايز تضيف حاجة تانية، أو أكّد الطلب.' };
      // His rule: the app verifies the state, not the text. A wrong add is visible and undoable, a wrong order is
      // not - but an add while an order is being confirmed is neither, so it waits.
      if (checkout) return { status: 'checkout_in_progress', added: false, say: 'في تأكيد شغال. استنى لما يخلص.' };
      let pid = Number(a.product_id);
      const explicit = addIntent(phraseNow);
      if (pluralAnswer.test(phraseNow) && offeredGroup.length) {
        toolActed = true; toolActedAt = Date.now(); modelExec('add_to_cart');
        const r = acceptOffer(offeredGroup.slice());
        return { status: r.added ? 'added' : 'not_added', added: r.added, qty: r.changed || 0 };
      }
      if (!explicit) return { status: 'waiting_for_customer_answer', added: false, say: 'اعرض الصنف واسأل «أضيفه؟» بس. ممنوع تقول ضفت: الصنف مش في السلة لحد ما يقول ضيف.' };
      // He asked for it out loud, so the row is resolved to something he was actually shown rather than refused: the
      // id the model sent, else the card that is on offer, else the single row he was shown. Only a request for a
      // product that is on no card at all is refused.
      const shownIds = liveState.hits.map((x) => Number(x.product_id));
      // No id at all: the card on offer is what he meant. A wrong id is refused, never swapped for another product.
      if (!Number.isFinite(pid) || !pid) {
        const fallback = (offered != null && (lastHits.has(offered) || shownIds.includes(Number(offered)))) ? Number(offered)
          : lastHits.size === 1 ? Number([...lastHits.keys()][0])
          : shownIds.length === 1 ? shownIds[0] : null;
        if (fallback == null) return { status: 'not_offered', added: false, say: 'قول اسم الصنف اللي عايزه.' };
        pid = fallback;
      }
      if (!lastHits.has(pid) && !shownIds.includes(pid)) return { status: 'not_offered', added: false, say: 'الصنف ده مش معروض دلوقتي. ابحث عنه الأول.' };
      const shown = liveState.hits.find(x => Number(x.product_id) === pid);
      if (!lastHits.has(pid) && shown && shown.merchant_id != null) lastHits.set(pid, Number(shown.merchant_id));
      // Already in the cart from this same turn is done, not a second portion.
      const mid = lastHits.get(pid), cNow = localCart();
      if (mid != null && cNow && Number(cNow.i[mid + ':' + pid] || 0) > 0) return { status: 'already_in_cart', added: false };
      toolActed = true; toolActedAt = Date.now(); modelExec('add_to_cart');
      const row = liveState.hits.find(x => Number(x.product_id) === pid);
      // The size the model heard, when the dish has sizes. A size the dish does not have is refused, never swapped
      // for one it does - the same rule as a medicine: the app does not pick for him.
      const wantVariant = Number(a.variant_id) || null;
      const sizesOf = row && Array.isArray(row.variants) ? row.variants.filter((v) => v && v.variant_id) : [];
      const picked = wantVariant ? sizesOf.find((v) => Number(v.variant_id) === wantVariant) : null;
      if (wantVariant && !picked) return { status: 'size_not_found', added: false, say: `الصنف ده مش فيه الحجم ده. الأحجام: ${sizesOf.map((v) => v.size).filter(Boolean).join('، ') || 'مفيش'}. اسأله يختار واحد منهم.` };
      if (!picked && sizesOf.length > 1) {
        // Several sizes and none named: ask, and add nothing. The card on the screen carries the same taps.
        return { status: 'size_required', added: false, sizes: sizesOf.map((v) => ({ variant_id: v.variant_id, size: v.size, price_egp: v.price_egp })), say: `فيه ${sizesOf.map((v) => `${v.size} بـ${pounds(Math.round(Number(v.price_egp) * 100))}`).join('، ')}. اسأله تحب أنهي حجم، ومتضيفش حاجة قبل ما يقول.` };
      }
      const qty = row ? offerQuantity(row) : null;
      const r = acceptOffer([pid], picked ? Number(picked.variant_id) : null, picked);
      // The small notification he asked for, in his shape: what went in, and how much of it.
      if (r.added && row) line('note', 'اتضاف: ' + productWords(row).title + (picked ? ` (${picked.size})` : '') + ' × ' + (row.requested_grams ? massLabel(row.requested_grams) : (qty === 1 ? '1' : String(qty))));
      // His rule: one confirmation. The app has already said what went in, so the model's next turn is held for a
      // moment instead of asking him again or reading the card back at him.
      return { status: r.added ? 'added' : 'not_added', added: r.added, qty: r.changed || 0, say: r.added ? 'اتضاف والتطبيق قال إيه اللي اتضاف. ممنوع تسأل تاني، وممنوع تعيد اسم الصنف أو تقرأ الكارت تاني، واقفل دورك من غير سؤال.' : undefined };
    }
    if (fc.name === 'set_quantity') {
      // «خليهم شريطين» sets the line, it does not add a second one. Same state gate as everywhere else: the row has
      // to be in the cart, and the page verifies the quantity it ended up with rather than trusting the sentence.
      if (liveState.invoice) return { status: 'invoice_open', changed: false, say: 'الفاتورة مفتوحة. عدّل بالزرار اللي جوه الفاتورة، أو اقفلها الأول.' };
      if (checkout?.committing) return { status: 'checkout_in_progress', changed: false };
      const c = localCart();
      if (!c) return { status: 'no_cart', changed: false };
      const lines = cartLines();
      let row = null;
      if (Number.isFinite(Number(a.product_id)) && Number(a.product_id)) row = lines.find((l) => Number(l.product_id) === Number(a.product_id));
      // Only a call with no id at all may fall back to the single line; a wrong id is refused, never swapped.
      if (!row && !Number(a.product_id) && lines.length === 1) row = lines[0];
      if (!row) return { status: 'not_in_cart', changed: false, say: 'قول أنهي صنف بالاسم، وفيه أكتر من صنف في السلة.' };
      // A weighed line holds kilos in the cart (0.5 = half a kilo, the same number the cart screen's +/- steps by), so a
      // spoken weight is turned into units of what the line is sold in. A counted line stays a whole number.
      const mode = a.mode === 'add' || a.mode === 'subtract' ? a.mode : 'set';
      const sale = lineSaleGrams(row);
      const gramsAsked = Number(a.grams);
      let amount;
      if (Number.isFinite(gramsAsked) && gramsAsked > 0) {
        if (!sale) return { status: 'not_weighed', changed: false, say: 'الصنف ده بيتباع بالعدد مش بالوزن. اسأله عايز كام واحد.' };
        const scaled = 1000 * gramsAsked / sale;
        if (!Number.isInteger(scaled) || scaled < 50 || scaled > 20000) return { status: 'bad_quantity', changed: false, say: 'الوزن ده مش مظبوط للصنف. جرّب ربع أو نص كيلو أو كيلو.' };
        amount = scaled / 1000;
      } else {
        amount = Number(a.qty);
        if (!Number.isFinite(amount) || amount <= 0) return { status: 'bad_quantity', changed: false, say: 'قول الكمية أو الوزن المطلوب.' };
        amount = sale ? Math.round(amount * 1000) / 1000 : Math.round(amount);
      }
      const before = Number(c.i[row.key] || 0);
      let qty = mode === 'add' ? before + amount : mode === 'subtract' ? before - amount : amount;
      qty = Math.round(qty * 1000) / 1000;
      if (mode === 'subtract' && qty < (sale ? 0.05 : 1)) return { status: 'would_empty_line', changed: false, was: before, say: 'ده هيشيل الصنف كله. اسأله لو عايز يشيله، ولو وافق استخدم remove_from_cart.' };
      if (!Number.isFinite(qty) || qty < (sale ? 0.05 : 1) || qty > 20) return { status: 'bad_quantity', changed: false, say: 'الكمية لازم تكون بين الحد الأدنى و20.' };
      c.i[row.key] = qty;
      refreshCartUi(); window.basketQuote.warm(checkoutCart(), false); renderLive();
      const saved = localCart();
      const now = Number(saved?.i?.[row.key] || 0);
      toolActed = true; toolActedAt = Date.now(); modelExec('set_quantity');
      const card = basketCards.get(row.key);
      const label = (card && productWords(card).title) || (typeof localLine === 'function' ? localLine(row.key, qty)?.name : '') || 'الصنف';
      line('note', `الكمية بقت: ${label} × ${sale ? massLabel(Math.round(qty * sale)) : qty}`);
      if (liveState.invoice) void readCart(true, false, true);
      return { status: now === qty ? 'quantity_set' : 'quantity_not_saved', qty: now, was: before, changed: now === qty, grams: sale ? Math.round(now * sale) : undefined };
    }

    if (fc.name === 'remove_from_cart') {
      if (liveState.invoice) return { status: 'invoice_open', removed: false, say: 'الفاتورة مفتوحة. امسح الصنف من جوه الفاتورة، أو اقفلها الأول.' };
      if (checkout) return { status: 'checkout_in_progress', removed: false };
      const intent = removalIntent(said);
      if (!intent) return { status: 'waiting_for_customer_words', removed: false, say: 'اسأله يشيل أنهي صنف بالاسم.' };
      if (appActedNow()) return { status: 'already_handled_by_app', removed: false };
      toolActed = true; toolActedAt = Date.now();
      const before = Object.keys(localCart()?.i || {}).length;
      modelExec('remove_from_cart');
      removeFromSpeech(intent, !!liveState.invoice, Number(a.product_id) || null);
      const removed = Object.keys(localCart()?.i || {}).length < before;
      if (removed && liveState.invoice) void readCart(true, false, true);   // the open invoice re-prices without the row
      return { status: removed ? 'removed' : 'not_in_cart', removed };
    }
    return { error: 'unknown_tool' };
  }
  window.liveRunTool = runTool;
  // Test hooks: the same functions the page runs, so a test drives the real code instead of a copy of it.
  window.testContent = onContent; window.testFrames = onFrames; window.testBegin = beginTrace; window.testTrace = () => trace;

  // ── session ──────────────────────────────────────────────────────────────────────────────────────
  let setupTimer = null, gotSetup = false, framesSeen = 0, frameTimer = null;
  function releasePrimed() {
    const p = micPromise; micPromise = null; primedMic = null;
    if (p) p.then((st) => { try { st.getTracks().forEach((t) => t.stop()); } catch (e) {} }).catch(() => {});
  }
  let micFailed = false;
  function abort(msg, err) {
    // Which abort ended the session, in the trace: without this the next diagnostic shows an input that closed
    // itself and nothing that says why.
    traceEvent('abort', String(msg || '').slice(0, 90));
    problem(msg, err); releasePrimed();
    if (ws) { const w = ws; ws = null; try { w.onclose = null; w.close(); } catch (e) {} }
    teardown('abort', true);
  }

  async function start(mic) {
    if (running || starting) return;
    starting = true;
    gotSetup = false; framesSeen = 0;
    try {
      setState('بجهز الجلسة…');
      let r;
      const tokenAsk = {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...authHeaders() },
        body: JSON.stringify({ model: MODEL }),
      };
      traceEvent('token.request');
      const askedAt = wall();
      try {
        r = await fetch(API + '/live/token', tokenAsk);
      } catch (e) {
        // A phone that drops the network for a second must not end the call before it starts. The same request is
        // tried once more, and the trace names each attempt so a real outage is still visible.
        traceEvent('token.fail', safeError(e));
        try { r = await fetch(API + '/live/token', tokenAsk); }
        catch (e2) { traceEvent('token.fail2', safeError(e2)); return abort('مش قادر أوصل للسيرفر. اتأكد من النت', e2); }
      }
      traceEvent('token.status', [r.status, Math.round(wall() - askedAt)]);
      if (r.status === 401) return abort('لازم تسجّل دخول الأول');
      if (r.status === 403) return abort('الصوت الحقيقي متاح لحساب صاحب التطبيق بس. سجّل دخول بحساب صاحب التطبيق');
      if (r.status === 429) return abort('جوجل رفض الجلسة: حصة الصوت المجانية خلصت. جرّب تاني بعد شوية أو كمّل بالكتابة');
      let tok = null;
      try { tok = await r.json(); } catch (e) {}
      if (!r.ok || !tok || !tok.token) {
        // Google's own quota, said plainly. There is no ceiling of ours on this route any more, so a refusal here
        // is the provider saying the free allowance for the day is gone.
        if (/RESOURCE_EXHAUSTED|quota|429/i.test(JSON.stringify(tok || ''))) return abort('حصة الصوت المجانية من جوجل خلصت دلوقتي. جرّب تاني بعد شوية أو كمّل بالكتابة');
        return abort('الجلسة ما جاتش (' + r.status + ')' + (tok && tok.error ? ': ' + tok.error : ''));
      }

      if (micFailed) return;            // the mic was refused while the token was coming: no session is opened for it
      const activeModel = String((tok && tok.model) || MODEL).replace(/^models\//, '') || MODEL;
      setState('بفتح الاتصال…');
      wsOpenedAt = wall();
      ws = new WebSocket(WSBASE + encodeURIComponent(tok.token));
      ws.binaryType = 'arraybuffer';
      ws.onopen = () => {
        traceEvent('socket.open', activeModel);
        ws.send(JSON.stringify({ setup: { model: 'models/' + activeModel } }));
        setState('بستنى الجلسة…');
      };
      ws.onmessage = (ev) => { onMessage(ev).catch((e) => problem('خطأ في معالجة رد السيرفر: ' + ((e && e.message) || e), e)); };
      ws.onerror = () => { traceEvent('socket.error', activeModel); setState('خطأ في الاتصال'); };
      ws.onclose = (e) => {
        const code = e && e.code, why = e && e.reason ? ' - ' + e.reason : '';
        const wasUp = gotSetup;
        traceEvent('socket.close', [code || null, String((e && e.reason) || '').slice(0, 80)]);
        teardown('socket_close', !wasUp);
        if (!wasUp && ((code === 1006 && !!(e && e.reason)) || code === 1007 || code === 1008 || code === 1011) && modelTryIdx < FALLBACK_MODELS.length) {
          MODEL = FALLBACK_MODELS[modelTryIdx++];
          traceEvent('model.fallback', MODEL);
          setState('بجرّب جلسة بديلة…');
          setTimeout(() => { if (!running && !starting) void start(primedMic || primeAudio('retry')).catch(() => {}); }, 600);
          return;
        }
        releasePrimed();
        if (code === 1011) problem('السيرفر قفل الجلسة (حصة جوجل أو شبكة) - جرّب تاني بعد شوية' + why);
        else if (code === 1008) problem('الجلسة اتقفلت: التوكن انتهى أو مرفوض - اضغط المايك تاني' + why);
        else if (code === 1007) problem('الجلسة اتقفلت: إعداد غير مدعوم - اضغط المايك تاني' + why);
        else if (code === 1006 && !wasUp) problem('الاتصال بالسيرفر ما اتفتحش (1006). غالباً التوكن مرفوض أو الشبكة بتمنع الاتصال' + why);
        else setState('الجلسة اتقفلت' + (code ? ' (' + code + ')' : '') + why);
        // One bounded retry of a session the network or the provider dropped, so a blip does not end the conversation.
        if ((code === 1006 || code === 1011) && reconnectTries < 2) {
          reconnectTries++;
          traceEvent('session.retry', reconnectTries);
          setTimeout(() => { if (!running && !starting) void start(primeAudio('retry')).catch(() => {}); }, 1500);
        }
      };
      running = true;
      document.body.classList.remove('lv-connecting');
      document.body.classList.add('lv-on');
      clearTimeout(setupTimer);
      setupTimer = setTimeout(() => { if (running && !gotSetup) abort('السيرفر مردش على بدء الجلسة خلال 10 ثواني'); }, 10000);
    } catch (e) {
      abort('خطأ غير متوقع: ' + ((e && e.message) || e), e);
    } finally {
      starting = false;
    }
  }

  async function onMessage(ev) {
    let raw;
    if (typeof ev.data === 'string') raw = ev.data;
    else if (ev.data instanceof Blob) raw = await ev.data.text();
    else raw = new TextDecoder().decode(new Uint8Array(ev.data));
    let m; try { m = JSON.parse(raw); } catch { return; }

    if (m.setupComplete) { traceEvent('socket.setup', MODEL); gotSetup = true; reconnectTries = 0; clearTimeout(setupTimer); setState('اتكلم عادي'); await startMic(primedMic); return; }
    if (m.goAway) { setState('الجلسة هتتقفل بعد شوية، اضغط المايك تاني لو وقفت'); return; }
    if (m.toolCall) {
      const fcs = m.toolCall.functionCalls || [];
      const READ_ONLY = new Set(['search_products', 'read_cart', 'read_cashback']);
      const searchCount = fcs.filter((fc) => fc && fc.name === 'search_products').length;
      const searchBatch = searchCount > 1 ? { seq: ++searchSeq, count: searchCount, done: 0, started: false, groups: [] } : null;
      const runOne = async (fc) => {
        let out;
        try { out = await runTool(fc, false, fc.name === 'search_products' ? searchBatch : null); }
        catch (e) { out = { error: 'tool_failed' }; try { console.error('[live] tool', fc.name, e); } catch (_) {} }
        // What the tool answered, so a refusal is visible in the next diagnostic instead of guessed at.
        traceEvent('tool.result', [fc.name, String((out && (out.status || out.error)) || 'ok')]);
        return { id: fc.id, name: fc.name, response: out };
      };
      const responses = new Array(fcs.length);
      let idx = 0;
      while (idx < fcs.length) {
        if (fcs[idx] && READ_ONLY.has(fcs[idx].name)) {
          const start = idx;
          while (idx < fcs.length && fcs[idx] && READ_ONLY.has(fcs[idx].name)) idx++;
          const batchRes = await Promise.all(fcs.slice(start, idx).map(runOne));
          for (let k = 0; k < batchRes.length; k++) responses[start + k] = batchRes[k];
        } else {
          responses[idx] = await runOne(fcs[idx]);
          idx++;
        }
      }
      if (searchBatch && !liveState.invoice && !checkout && searchBatch.seq === searchSeq) {
        const finalCount = (liveState.hits || []).length;
        const finalNames = (liveState.hits || []).slice(0, 12).map((p) => p.name);
        for (const r of responses) {
          if (r && r.name === 'search_products' && r.response && !r.response.error && r.response.status !== 'search_superseded') {
            r.response.on_screen = finalCount;
            r.response.screen_names = finalNames;
          }
        }
      }
      if (ws && ws.readyState === 1) ws.send(JSON.stringify({ toolResponse: { functionResponses: responses } }));
      return;
    }
    if (m.serverContent) { onContent(m.serverContent); return; }
  }

  let lastAddedKey = null, weightedOffer = false, weightAsk = null;
  // Set by a tool that actually did something this turn. The app's own matchers then stand down for that turn so the
  // model and the page can never both act on one sentence.
  let toolActed = false, toolActedAt = 0;
  const toolActedNow = () => toolActed && Date.now() - toolActedAt < 4000;
  const noteAppFallback = () => { if (trace) trace.appFallback = (trace.appFallback || 0) + 1; };
  // The other direction of the same rule: if the page already answered this sentence, a tool call that lands a moment
  // later must not do it again.
  let micGated = false, lastInputRate = null, reconnectTries = 0;
  // The provider takes 16 kHz PCM. A context at the hardware rate (48 kHz) meant the page decimated by averaging three
  // samples with no filter, folding everything above 8 kHz back into the speech band - noise the transcriber then
  // spelled as Latin words. Asked for at 16 kHz, the browser does the resampling with its own filter and the page sends
  // the frames through unchanged.
  const makeInCtx = () => {
    const AC = window.AudioContext || window.webkitAudioContext;
    try { return new AC({ sampleRate: 16000, latencyHint: 'interactive' }); } catch (e) {}
    try { return new AC({ sampleRate: 16000 }); } catch (e) {}
    return new AC();
  };
  // The gate: while the model speaks the mic carries silence, not a quiet copy of the speaker. A real voice near the
  // phone is far louder than the echo, so a level above the echo opens it again and barge-in still works.
  // echoPeak from his own trace is 0.093, so the barge threshold sits well above it: the assistant's own voice must not
  // open the gate. The frames from just before he crosses it are kept, because a word whose first syllable is dropped is
  // what came back spelled as «Ausklären» - the transcriber never heard the beginning.
  // The bar is measured, not guessed. A fixed 0.16 was set from echoPeak 0.093 and his next trace came back at 0.224,
  // where the assistant's own voice opened the gate twice and the model interrupted itself. The first 250 ms of each
  // thing the model says is its echo, not him: that is where the level is measured, and the bar for the rest of that
  // utterance comes from it. A level above 0.35 in that window is too loud to be echo and counts as a voice at once.
  // 1.4x the echo, not 1.8x: at his number (echo 0.224) the bar was 0.403, and a normal voice close to the phone is
  // 0.3-0.5, so he could not cut in at all. 1.4 puts it at 0.314 and still above the echo, held for five frames.
  // Anything that opens the gate at less than 1.6x the echo is counted in the trace as bargeEcho, so the next
  // trace says whether the assistant interrupted itself instead of leaving us to guess.
  const BARGE_FLOOR = 0.15, BARGE_ECHO_MULT = 1.4, BARGE_CEIL = 0.7, BARGE_FRAMES = 5;
  const BARGE_CALIB_FRAMES = 31, BARGE_ECHO_CAP = 0.35;
  let echoRms = 0, calibFrames = 0;
  const PREROLL_FRAMES = 30; // 30 x 128 samples at 16 kHz = 240 ms, the prefix the provider pads with anyway
  let bargeLoud = 0, bargedIn = false, preRoll = [], justBargedIn = false;
  // One voice at a time. The app's own line wins: the model's audio is cut and its remaining packets for that turn
  // are dropped, so the two voices never play over each other.
  let turnOpen = false, turnStartedAt = 0;
  // The model's own last sentence and the moment its audio last went out. A yes has to be his voice, not the assistant's
  // own words coming back through the microphone, and not a sentence from before the invoice was armed.
  let lastBotText = '', lastBotTextAt = 0, lastBotAudioAt = 0;
  let appActedAt = 0;
  const appActedNow = () => Date.now() - appActedAt < 4000;
  const noteAppActed = () => { appActedAt = Date.now(); };
  function removeFromSpeech(intent, silent = false, preferredPid = null) {
    const c = localCart();
    if (!c || !intent || checkout) return;
    const Q = window.basketQuote.peek(checkoutCart(), false);
    const identify = s => normalizeVoice(s).split(' ').map(w=>w.replace(/^ال(?=.{2})/u,'')).join(' ');
    const wanted = identify(intent.target);
    const wantedToks = wanted ? wanted.split(' ').filter(Boolean) : [];
    const candidates = cartLines().map(l => {
      const p = basketCards.get(l.key) || Q?.stores.find(st=>Number(st.id)===l.merchant_id)?.lines.find(x=>x.product_id===l.product_id && (x.variant_id||null)===l.variant_id);
      return {...l, name:p ? productWords(p).title : (typeof localLine === 'function' ? localLine(l.key,l.qty).name : '')};
    });
    let matching = candidates.filter(l => {
      if (!wanted) return l.key === lastAddedKey;
      const name=identify(l.name);
      return name===wanted || name.startsWith(wanted+' ');
    });
    if (matching.length !== 1 && preferredPid) {
      const byPid = candidates.filter(l => Number(l.product_id) === Number(preferredPid));
      if (byPid.length === 1) {
        if (!wanted) {
          if (byPid[0].key === lastAddedKey) matching = byPid;
        } else {
          const nameToks = identify(byPid[0].name).split(' ').filter(Boolean);
          if (wantedToks.length && wantedToks.every(w => nameToks.includes(w))) matching = byPid;
        }
      }
    }
    if (matching.length !== 1 && wantedToks.length) {
      const byWord = candidates.filter(l => {
        const nameToks = identify(l.name).split(' ').filter(Boolean);
        return wantedToks.every(w => nameToks.includes(w));
      });
      if (byWord.length === 1) matching = byWord;
    }
    if (matching.length !== 1) { if (!silent) announce('مفيش صنف اتشال. قول اسم الصنف بالتحديد.'); return; }
    const row=matching[0];
    delete c.i[row.key]; basketCards.delete(row.key);
    if (lastAddedKey===row.key) lastAddedKey=null;
    if (!Object.keys(c.i).length) c.m=null;
    refreshCartUi(); window.basketQuote.warm(checkoutCart(),false);
    if (silent) void readCart(true,false,true);
    else { renderLive(); announce(`شلت من السلة: ${row.name || 'الصنف'}.`); }
  }
  function offerQuantity(p) {
    if (!p.requested_grams) return p.requested_qty ?? 1;
    if (!Number.isSafeInteger(p.sale_grams) || p.sale_grams <= 0 || !Number.isSafeInteger(p.requested_grams)) return null;
    const scaled = 1000*p.requested_grams/p.sale_grams;
    return Number.isInteger(scaled) && scaled >= 50 && scaled <= 20000 ? scaled/1000 : null;
  }
  function lineSaleGrams(row) {
    const card = basketCards.get(row.key);
    if (card && Number.isSafeInteger(card.sale_grams) && card.sale_grams > 0) return card.sale_grams;
    try {
      const pr = typeof PC === 'object' && PC ? PC[row.product_id] : null;
      if (pr && typeof isW === 'function' && isW(pr.unit)) return 1000;
    } catch (e) {}
    return null;
  }
  function massLabel(grams) {
    return grams===250 ? 'ربع كيلو' : grams===500 ? 'نص كيلو' : grams===1000 ? 'كيلو' : `${grams} جرام`;
  }
  function acceptOffer(ids, variantId = null, variant = null) {
    const c = localCart();
    if (!c) return;
    weightAsk = null;
    // The offer is spent once it is answered, by a word or by the card's button: a «ضيف» after a tap must not
    // add a second portion of the same item.
    offered = null; offeredGroup = [];
    const changed = [];
    for (const pid of ids) {
      const mid = lastHits.get(pid), p = liveState.hits.find(p => Number(p.product_id) === pid && Number(p.merchant_id) === mid);
      if (!mid || !p) continue;
      // One line per size: وسط and كبير of the same pizza are two different things to buy, and the cart, the
      // signature and the invoice all key on the size as well as the dish.
      const key = mid + ':' + pid + (variantId ? ':' + variantId : ''), before = Number(c.i[key]) || 0;
      if (before >= 20) continue;
      const qty = offerQuantity(p);
      if (!Number.isFinite(qty) || qty < .05 || before+qty>20) continue;
      c.i[key] = Math.round((before + qty)*1000)/1000;
      if (!c.m) c.m = mid;
      const lineProduct = variant ? { ...p, variant_id: variant.variant_id, size: variant.size, unit: variant.size || p.unit, price_egp: variant.price_egp, variants: [] } : p;
      basketCards.set(key, lineProduct);
      const sizeLabel = variant && variant.size ? ` (${variant.size})` : '';
      changed.push({key,qty,expected:c.i[key],label:productWords(p).title + sizeLabel,mass:p.requested_grams||null});
    }
    refreshCartUi();
    let saved;
    try { saved=JSON.parse(localStorage.getItem('cart') || 'null'); } catch (_) {}
    const confirmed = changed.filter(x=>saved?.i?.[x.key]===x.expected && localCart()?.i?.[x.key]===x.expected);
    lastAddedKey=confirmed.length===1 && ids.length===1 ? confirmed[0].key : null;
    window.basketQuote.warm(checkoutCart(), false); renderLive();
    announce(confirmed.length ? `ضفت للسلة: ${confirmed.map(x=>x.mass ? `${massLabel(x.mass)} من ${x.label}` : x.qty===1 ? x.label : `${x.qty} × ${x.label}`).join('، ')}.${confirmed.length!==ids.length ? ' في أصناف ما اتضافتش.' : ''}` : changed.length ? 'مش قادر أتأكد إن الأصناف اتحفظت في السلة. راجعها قبل ما تحاول تاني.' : 'مضفتش حاجة للسلة.');
    return { added: confirmed.length, changed: changed.length };
  }
  function offerPrompt() {
    if (weightedOffer) return 'الوزن اللي طلبته محتاج مراجعة. اختار العبوة أو الكمية الأول؛ مفيش حاجة اتضافت.';
    if (offeredGroup.length) {
      const rows=offeredGroup.map(id=>liveState.hits.find(p=>Number(p.product_id)===id));
      if (rows.some(p=>p?.requested_grams)) return `أضيف للسلة: ${rows.map(p=>p.requested_grams ? `${massLabel(p.requested_grams)} من ${productWords(p).title}` : productWords(p).title).join('، ')}؟`;
      return 'أضيفهم للسلة؟';
    }
    if (offered) { const p=liveState.hits.find(p=>Number(p.product_id)===offered); return p?.requested_grams ? `أضيف ${massLabel(p.requested_grams)} من ${productWords(p).title}؟` : 'أضيفه؟'; }
    return lastHits.size ? 'أنهي واحد تقصد؟ قول اسمه الأول.' : '';
  }
  // <commands>
  // What the customer says decides what the app does - add after an offer, remove, open the basket, confirm -
  // never the model's tool call. So these have to understand how people really talk («ايوه ضيف ده للفاتورة»،
  // «لا شيله»، «اكدها») and still be exact enough that a stray word cannot place or change an order: every
  // pattern is anchored, a confirmation needs the word اكد itself, and a removal needs a verb plus a name
  // (or «it», which means the item added last).
  const normalizeVoice = (s) => {
    const fold = (x) => String(x || '').normalize('NFKC').replace(/[\u064B-\u0652\u0670\u0640]/g, '')
      .replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه');
    // A number the customer says can arrive in Arabic-Indic digits («خلي اللبن ٢»), and every rule below reads Latin
    // ones. The conversion happens here so one place normalises what a number is.
    let t = fold(s).replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/[.!؟،?,؛:]/g, ' ').replace(/\s+/g, ' ').trim();
    // A yes typed or heard in Latin letters is the same yes: his own trace came back «Ayo» and the page answered
    // «مش متأكد». A Latin word that is not a yes stays as it is (lowercased) - the catalogue carries Latin names.
    if (/^[A-Za-z\s.]+$/.test(t)) {
      const low = t.toLowerCase().replace(/[^a-z]/g, '');
      if (/^(?:ayo|aywa|ayoa|aiwa|aywah|ayoh|ayuh|yes|yeah|ok|okay)$/.test(low)) return 'ايوه';
      return low;
    }
    const name = fold((typeof AI2 === 'object' && AI2 && AI2.name) || 'ياسمين').replace(/[.*+?^${}()|[\]\\]/g, '');
    for (let i = 0; i < 3; i++) {
      const before = t;
      t = t.replace(new RegExp('(?:^| )(?:يا )?' + name + '(?= |$)'), ' ')
        .replace(/ يا (?:باشا|برنس|ريس|حبيبي|استاذ|معلم|غالي|كاش ?لوب|كاشلوب)$/, '')
        .replace(/^يا (?:كاش ?لوب|كاشلوب) (?=\S)/, '')
        .replace(/ (?:بقي|لو سمحت|من فضلك|دلوقتي|الان|كمان|الله يخليك|ياريت)$/, '')
        .replace(/^(?:ممكن|لو سمحت|من فضلك|طيب|خلاص|يلا|ها|بقي|يعني) (?=\S)/, '')
        .replace(/\s+/g, ' ').trim();
      if (t === before) break;
    }
    return t;
  };
  const basketNoun = '(?:ال)?(?:سله|فاتوره)';
  const showWords = new RegExp('^(?:(?:وريني|ورني|افتح|اعرض|عرض|هات|عايز اشوف|عاوز اشوف|اشوف|عايز افتح) (?:ال)?(?:سله|فاتوره|طلب|اوردر)(?: بتاعي| بتاعتي)?|' + basketNoun + '|(?:ايه اللي|ايه الي|فيها ايه) (?:في )?' + basketNoun + ')$', 'u');
  const confirmWords = /^(?:(?:ايوه|اه|نعم|تمام|ماشي|اوكي|طيب) )?اكد(?:ها|ه)?(?: (?:ال)?(?:طلب|اوردر|سله|فاتوره)| ده| دي)?$/u;
  // Any of the ways he says yes confirm the order: «أيوه»، «ابعت»، «خلاص»، «كده تمام»، «أكد الطلب». One of them is
  // enough, by voice, and nothing asks him for a particular wording.
  const confirmAny = /^(?:(?:ايوه|ايوه كده|اه|نعم|تمام|ماشي|طيب|اوكي|اكيد|اكد|خلاص|كفايه|كده تمام|كده كويس|ابعت|ابعتها|ابعت الطلب|يلا ابعت|اتوكل|اتوكل علي الله|اكد الطلب|اكدلي الطلب|اكد الاوردر|اكد الفاتوره|اكد السله|اكيد الطلب|اكيد الاوردر|اكيد الفاتوره|اكيد السله|ااكد الطلب|ااكد الاوردر|ااكد الفاتوره|ااكد السله|تاكيد الطلب|تاكيد الاوردر|تاكيد الفاتوره|تاكيد السله|تاكيد)(?: (?:بقي|بس|كده|الطلب|الاوردر|الفاتوره|السله|علي الله))?)$/u;
  // The transcriber does not always hear «أيوه» as Arabic: his trace came back «Ayo», and the page answered
  // «مش متأكد» on a yes he had already said. A yes is a yes in either script.
  const yesOnly = /^(?:ayo|aywa|ayoa|aiwa|aywah|ayoh|ayuh|yes|yeah|ok|okay|ايوه|ايوا|ايوة|ايوه كده|اه|نعم|تمام|ماشي|طيب|اوكي|اوك|اكيد)$/iu;
  const isConfirm = (text) => { const t = normalizeVoice(text); return confirmWords.test(t) || confirmAny.test(t) || yesOnly.test(t); };
  const offerReject = /^(?:لا|لأ|لاء|لا شكرا|لا مش (?:عايز|عاوز)(?:ه|ها)?|مش (?:عايز|عاوز)(?:ه|ها)?|مش محتاج(?:ه|ها)?)$/u;
  const offerAccept = /^(?:(?:ايوه|اه|نعم|ماشي|تمام|اوكي|اوك|طيب) )?(?:(?:ضيف|اضيف|هات|خد|عايز|عاوز)(?:ه|ها|هولي|لي)?(?: (?:ده|دي))?(?: (?:لل|(?:في|علي) ال)(?:فاتوره|سله))?|ايوه|اه|نعم|ماشي|تمام|اوكي|اوك)$/u;
  const pluralAnswer = /^(?:(?:ايوه|اه|تمام|ماشي) )?(?:ضيفهم|ضفهم|اضيفهم|اضفهم|ضيفهوم|ضفهم كلهم|ضيفهم كلهم|ضيف الاتنين|ضف الاتنين|ضيف التلاته|ضف التلاته|ضيف الثلاثه|ضف الثلاثه|ضيف الكل|ضف الكل|ضيف دول|حطهم|حطهم كلهم|حطهم في السله)(?: (?:في السله|للفاتوره|للسله))?$/u;
  const offerAnswer = { test: (x) => offerAccept.test(x) || offerReject.test(x) || pluralAnswer.test(x) };
  const isOfferAnswer = phrase => offerAnswer.test(phrase);
  // «Add» spoken by the customer. A verb that merely appears somewhere in the sentence is not enough: a negation
  // («ماتضيفش الرز»، «لا تضيف حاجة»، «مش عايز اضيف») or a question («هات سعر اللبن»، «هاتلي الكاش باك») must not fill
  // the basket. The verb opens the sentence (after a yes or an «I want to»), and a negation or a question word
  // anywhere vetoes it.
  const addVerb = /^(?:(?:ايوه|اه|نعم|ماشي|تمام|اوكي|طيب|يلا) )?(?:(?:عايز|عاوز|ممكن|تقدر|اقدر) )?ت?(?:ضيف|اضيف|ضف|اضف|هات|حط|خد|جيب|جب|ابعت|ادين|اطلب)(?:ه|ها|هم|هولي|هالي|ي|لي)?(?: .+)?$/u;
  const notAnAdd = /(?:^| )(?:لا|لأ|لاء|مش|بلاش|من غير)(?: |$)|(?:^| )(?:ما|م)ت?(?:ضيف|ضف|اضيف|اضف|حط|هات|خد|جيب|جب|ابعت|ادين|اطلب)\S*ش(?: |$)|سعر|بكام|بكم|كاش ?باك|فين|وريني|ورني|اعرض|اشوف|هل |ليه|ايه |امتي/u;
  // What the model is told after place_order, decided from what the page actually did rather than from the fact that
  // the call happened. A blocked preparation is the block's own sentence (write the address, the basket is empty), an
  // armed invoice is the prompt for his yes, and anything still preparing is told to wait - the old answer said
  // «الفاتورة والتمن ظاهرين» in all three, so the model asked for a yes on an invoice that was not there.
  const checkoutAnswer = (prep, armed, asked) => {
    if (prep && prep.blocked) return { status: prep.blocked, placed: false, prepared: false, say: prep.say || 'مش جاهز دلوقتي.' };
    if (armed) return { status: asked ? 'confirming' : 'confirm_shown', placed: false, prepared: true, say: 'الفاتورة والتمن ظاهرين. اطلب منه يقول «أيوه» أو «ابعت» بصوته. ممنوع تقول إن الطلب اتسجل.' };
    return { status: 'awaiting_customer', placed: false, prepared: false, say: 'بجهز الفاتورة، لحظة. ممنوع تقول إن الطلب اتسجل.' };
  };
  const addIntent = (phrase) => !notAnAdd.test(phrase) && (offerAccept.test(phrase) || pluralAnswer.test(phrase) || addVerb.test(phrase));
  const removeCmd = /^(?:(?:لا|ايوه|ماشي|طيب) )?(?:(?:عايز|عاوز|ممكن|اقدر) )?(?:ا|ت)?(?:شيل|امسح|احذف|الغي)(ه|ها)?(?: (?:ال)?(.+?))?(?: (?:من|في) (?:ال)?(?:فاتوره|سله|طلب))?$/u;
  // -> null when it is not a removal; otherwise {target} ('' means "the one I just added").
  function removalIntent(text) {
    const m = removeCmd.exec(normalizeVoice(text));
    if (!m || (!m[1] && !m[2])) return null;
    const target = (m[2] || '').trim();
    return { target: /^(?:ده|دي|دول)$/u.test(target) ? '' : target };
  }
  // </commands>
  function openBasketFromSpeech() {
    if (checkout || basketOpenedThisTurn) return;
    basketOpenedThisTurn = true;
    window.speechSynthesis?.cancel(); stopPlayback('invoice'); void readCart(true);
    document.getElementById('lv-structured')?.scrollIntoView?.({block:'start'});
  }
  function productDisplayRequest(phrase) {
    const raw = String(phrase || '').trim().replace(/[.!؟،?]+$/u,'');
    if (showWords.test(normalizeVoice(raw))) return '';
    const m = raw.match(/^(?:فين|ور[يى]ن[يى]|اعرض(?:لي)?|[أا]ر[يى]ن[يى]|بكام|سعر)\s+(.+)$/u);
    const target = m?.[1].replace(/\s+و?\s*ور[يى]ن[يى]\s+(?:شكل(?:ها|ه)|صورت(?:ها|ه))$/u,'').trim();
    return target && !/^(?:شكل(?:ها|ه)|صورت(?:ها|ه)|السله|الفاتوره|الطلب|الاوردر|طلبي|اوردر[يي])$/u.test(normalizeVoice(target)) ? target : '';
  }
  // The transcriber writes «<no speech>», «{pause}» and «<noise>» for sound it could not read. They are not
  // the customer's words: left in, they became rows on screen and sat in `heard`, so nothing he said next
  // could match. Only the Latin markers are dropped; an Arabic word he really said is never touched.
  const cleanMarkers = value => String(value || '')
    .replace(/(?:&lt;|<)?\s*\b(?:no[ _-]*speech|noise|silence|music|unk)\b\s*(?:&gt;|>)?/gi,' ')
    .replace(/(?:&lt;|<)?\s*\{\s*pause\s*\}\s*(?:&gt;|>)?|<\s*pause\s*>/gi,'');
  function onContent(sc) {
    // Every utterance belongs to the model. The page does not decide a single command from the words any more: add,
    // remove, show, confirm, reject and search are all the model's tool calls, checked against the real cart state.
    // The one thing the page still reads for itself is his explicit yes at the end of an armed invoice, because that
    // is the only place money moves and his rule is that the page submits it, never the model.
    const t = cleanMarkers(sc.inputTranscription?.text);
    if (t && !turnOpen) { heard = ''; turnOpen = true; turnStartedAt = Date.now(); }
    // An Arabic name comes back from the provider spelled in Latin letters ("a esclerose" for «كلوروز», "كيلر اي ار"
    // for «كلير اير»). Left in `heard` it hijacked the search and the yes, so he had to repeat every name. The model's
    // own query is the better record of what he said, so the Latin line is kept out and the trace keeps the pair.
    const latinHeard = !!t && !/[\u0621-\u064A]/.test(t) && /[A-Za-z]/.test(t);
    // A yes is the one thing a Latin line can be: «أيوه» came back as «Ayo» and was dropped here as if it were a
    // product name, so he said yes and the page heard nothing. Anything longer stays out of `heard`.
    const latinYes = latinHeard && yesOnly.test(normalizeVoice(t));
    if (latinHeard && !latinYes) { if (trace) traceEvent('heard.latin', [t.slice(0, 40), String(lastModelQuery || '').slice(0, 40)]); }
    else heard += t;
    if (sc.interrupted) { traceEvent('provider.interrupted'); stopPlayback('provider'); pendingReply = ''; displaySearchStarted = false; if (!sc.inputTranscription?.text) return; }
    if (sc.turnComplete) {
      turnOpen = false;
      // What the page heard at the end of the turn and what it made of it: without this line a Spanish transcription of
      // «أكد» left the trace empty from the block to the end of the session.
      traceEvent('turn.end', [normalizeVoice(heard).slice(0, 60), liveState.invoice ? 1 : 0, checkout?.armed ? 1 : 0, isConfirm(normalizeVoice(heard)) ? 1 : 0]);
      // Voice is how he confirms an order. While the invoice is open «أيوه» places it once (preparing and submitting in
      // the same step) and «لا» closes it. The page submits, never the model, and a second yes cannot place again.
      if (liveState.invoice && !checkout?.committing) {
        const phrase = normalizeVoice(heard);
        const yes = isConfirm(phrase);
        const no = /^(?:لا|لأ|لاء|لأه|مش عايز|بلاش|سيبه|قفله|الغيه|الغى)$/u.test(phrase);
        if (yes) {
          // Three things can look like a yes and are not his: the assistant's audio still playing, a phrase that is a
          // copy of what the assistant itself just said, and an answer that predates the invoice being armed.
          const modelTalking = (!!outCtx && ((ringPlayedUntil > 0 && ringPlayedUntil + 0.15 > outCtx.currentTime) || (playHead > 0 && playHead + 0.15 > outCtx.currentTime) || playing.length > 0))
            || (lastBotAudioAt > 0 && Date.now() - lastBotAudioAt < 400);
          const echoOfModel = !!lastBotText && lastBotText.includes(phrase) && Date.now() - lastBotTextAt < 15000;
          // The words have to have been spoken to an invoice that already existed: a turn that began before the
          // invoice was on the screen cannot confirm it, however the transcription lands - and that holds whether the
          // invoice is armed yet or not.
          // Once the invoice is armed, the clock that matters is the arming, not the moment it appeared: a turn that
          // began while the total was still being prepared answered a different screen. Same millisecond counts as
          // too early - money that moves on a coincidence is money that moved by accident.
          const invoiceSince = checkout?.armedAt || liveState.invoiceAt || 0;
          const tooEarly = !!invoiceSince && turnStartedAt > 0 && turnStartedAt <= invoiceSince;
          if (modelTalking || echoOfModel || tooEarly) {
            traceEvent('yes.ignored', modelTalking ? 'model_audio' : echoOfModel ? 'echo_of_model' : 'before_armed');
          } else {
            const answer = heard;
            if (checkout?.armed) void handleCheckoutAnswer(answer, checkout); else void confirmOneGo();
          }
        }
        else if (no) { if (checkout) void handleCheckoutAnswer('لا', checkout); else cancelInvoice(); }
      }
    }
    if (checkout && checkout.committing) {
      if (trace) trace.pcm.suppressed += (sc.modelTurn?.parts || []).filter(p => p.inlineData?.data).length;
      stopPlayback('app_control'); pendingReply = '';
      return;
    }
    pendingReply += String(sc.outputTranscription?.text || '');
    if (sc.outputTranscription?.text) { lastBotText = normalizeVoice(String(sc.outputTranscription.text).slice(-120)); lastBotTextAt = Date.now(); }
    for (const p of sc.modelTurn?.parts || []) {
      if (!sc.outputTranscription?.text && p.text) pendingReply += p.text;
      if (p.inlineData?.data && /^audio\/pcm(?:;|$)/i.test(p.inlineData.mimeType || '')) {
        lastBotAudioAt = Date.now();
        try { playPcm(p.inlineData.data, p.inlineData.mimeType); }
        catch (e) { if (trace) { trace.pcm.invalid++; traceEvent('pcm.error',safeError(e)); } console.warn('[live] PCM chunk skipped', e); }
      } else if (p.inlineData?.data && trace) trace.pcm.nonPcm++;
    }
    if (!sc.turnComplete) return;
    if (trace) trace.lastPacketInTurn=false;
    const caption = cleanMarkers(pendingReply).trim();
    if (caption && !/(?:ضفت|اضفت|اتضاف|اتشال|شلت).{0,100}(?:سله|سلة|فاتوره|فاتورة)|(?:تم|اتم) (?:الاضافه|الإضافة|الحذف)/u.test(normalizeVoice(caption))) line('bot', caption);
    pendingReply = '';
    setState('اتكلم عادي');
  }

  // ── mic in ──────────────────────────────────────────────────────────────────────────────────────
  const WORKLET = "class Cap extends AudioWorkletProcessor{process(i){const c=i[0]&&i[0][0];if(c)this.port.postMessage(c.slice(0));return true}}registerProcessor('cap',Cap);";

  async function startMic(mic) {
    // The index is warmed when he opens the mic, not when the page loads: the page opening costs requests he may never
    // use, and the moment that must never wait is the first thing he says.
    warmNames();
    if (micStream) return;
    try {
      micStream = await (mic || primeAudio());
      if (!inCtx || inCtx.state === 'closed') inCtx = makeInCtx();
      lastInputRate = inCtx.sampleRate || lastInputRate;
      if (inCtx.state === 'suspended') await resumeAudio(inCtx, 'in');
    } catch (e) {
      const n = (e && e.name) || '';
      return abort(n === 'NotAllowedError' ? 'المتصفح رفض المايك. افتح الإذن من إعدادات المتصفح' : 'المايك مش متاح', e);
    }
    try {
      srcNode = inCtx.createMediaStreamSource(micStream);
      // The worklet is the better capture, but its module load can fail on iOS (a blob URL the page is not allowed to
      // start, a context that is not really running). That failure used to abort the whole session and close the input
      // a couple of seconds after the track appeared, which is his 2.3-second session. The script processor is the
      // same capture: if the worklet does not load, it takes over instead of ending the call.
      let worklet = false;
      if (inCtx.audioWorklet && typeof AudioWorkletNode === 'function') {
        try {
          const url = URL.createObjectURL(new Blob([WORKLET], { type: 'application/javascript' }));
          await inCtx.audioWorklet.addModule(url);
          micNode = new AudioWorkletNode(inCtx, 'cap');
          micNode.port.onmessage = (e) => onFrames(e.data);
          worklet = true;
        } catch (e) { micNode = null; traceEvent('mic.worklet_fail', safeError(e)); }
      }
      if (!worklet) {
        // Older phones have no AudioWorklet; the script processor is the same capture, just older.
        micNode = inCtx.createScriptProcessor(4096, 1, 1);
        micNode.onaudioprocess = (e) => onFrames(new Float32Array(e.inputBuffer.getChannelData(0)));
      }
      traceEvent('mic.capture', worklet ? 'worklet' : 'script');
      zeroGain = inCtx.createGain(); zeroGain.gain.value = 0;
      srcNode.connect(micNode); micNode.connect(zeroGain); zeroGain.connect(inCtx.destination);
    } catch (e) {
      return abort('مش قادر أشغّل التقاط الصوت: ' + ((e && e.message) || e), e);
    }
    clearTimeout(frameTimer);
    frameTimer = setTimeout(() => {
      if (running && framesSeen === 0) problem('المايك فتح بس مفيش صوت داخل. اتأكد إن مفيش تطبيق تاني ماسك المايك، وإن الصوت مش مكتوم');
    }, 4000);
  }

  function onFrames(f32) {
    framesSeen++; if (framesSeen === 1) traceEvent('mic.first_frame', f32.length);
    if (!inCtx || !ws || ws.readyState !== 1 || (checkout && checkout.committing)) { acc = []; return; }
    // Do not cut the speakers based on the raw microphone level. Speaker echo/noise can
    // cross it in one frame. The provider's interrupted event handles conversational barge-in.
    // But on this phone the speaker's own voice does reach the microphone and the provider interrupted the model
    // one second after it started talking: it was interrupting itself. While its audio is actually playing the
    // capture is attenuated hard, so the echo falls under the provider's voice threshold while a real, near-field
    // voice still crosses it. Full mute would take barge-in away altogether.
    // Three clocks now say "the model is talking": the BufferSource queue, the app's own voice, and the ring, whose end
    // time the page tracks itself because nothing else in the page can see it.
    // A zero play head means nothing has been scheduled yet, not that a chunk is playing: read as "playing", it muted
    // the microphone for the first third of a second of every session.
    const speakingNow = playing.length > 0
      || (outCtx && ((playHead > 0 && playHead + 0.15 > outCtx.currentTime) || (ringPlayedUntil > 0 && ringPlayedUntil + 0.15 > outCtx.currentTime)))
      || !!window.speechSynthesis?.speaking;
    if (!speakingNow) { bargedIn = false; bargeLoud = 0; preRoll = []; }
    // While the model speaks, the capture carries silence instead of a copy of the speaker at 0.4: the transcriber was
    // hearing the assistant, and its own voice is what came back spelled in Latin letters. The level of the raw frame is
    // what decides whether a real voice has arrived; echoPeak records it so the threshold is set from the phone, not a
    // guess.
    const gate = speakingNow && !bargedIn;
    if (gate !== micGated) { micGated = gate; if (gate) { echoRms = 0; calibFrames = 0; } traceEvent('mic.gated', gate); }
    if (gate) {
      let sum = 0;
      for (let i = 0; i < f32.length; i++) sum += f32[i] * f32[i];
      const rms = Math.sqrt(sum / (f32.length || 1));
      const calibrating = calibFrames < BARGE_CALIB_FRAMES;
      if (calibrating && rms <= BARGE_ECHO_CAP) { calibFrames++; if (rms > echoRms) echoRms = rms; }
      else if (calibrating) calibFrames++;
      const bargeAt = Math.min(BARGE_CEIL, Math.max(BARGE_FLOOR, echoRms * BARGE_ECHO_MULT));
      if (trace) {
        trace.echoFrames++;
        if (rms > (trace.pcm.echoPeak || 0)) trace.pcm.echoPeak = Math.round(rms * 1000) / 1000;
        trace.pcm.echoRms = Math.round(echoRms * 1000) / 1000;
        trace.pcm.bargeAt = Math.round(bargeAt * 1000) / 1000;
      }
      // A frame loud enough to be a voice, in the calibration window or after it, is a barge candidate; the echo below
      // the cap is measured, never counted.
      const counts = calibrating ? rms > BARGE_ECHO_CAP : rms >= bargeAt;
      bargeLoud = counts ? bargeLoud + 1 : 0;
      if (bargeLoud >= BARGE_FRAMES) {
        bargedIn = true; justBargedIn = true; micGated = false;
        if (trace) {
          trace.pcm.bargein = (trace.pcm.bargein || 0) + 1;
          trace.pcm.bargeAt = Math.round(bargeAt * 1000) / 1000;
          // A crossing this close to the echo is what a self-interruption looks like: counted, named, and left in the
          // trace so the threshold is set from what the phone did, not from what we hoped.
          if (rms < echoRms * 1.6) trace.pcm.bargeEcho = (trace.pcm.bargeEcho || 0) + 1;
        }
        traceEvent('mic.bargein', Math.round(rms * 1000) / 1000);
      }
    }
    // Nothing goes out while the model speaks, and the last 240 ms stay in hand: when he talks over it, the gate opens
    // and those frames are sent first, so the provider gets the whole word instead of its second half.
    if (speakingNow && !bargedIn) {
      preRoll.push(Float32Array.from(f32));
      if (preRoll.length > PREROLL_FRAMES) preRoll.shift();
      return;
    }
    if (justBargedIn) { justBargedIn = false; for (const frame of preRoll) for (let i = 0; i < frame.length; i++) acc.push(frame[i]); preRoll = []; }
    for (let i = 0; i < f32.length; i++) acc.push(f32[i]);
    const ratio = inCtx.sampleRate / 16000;
    const need = Math.round(1600 * ratio);
    while (acc.length >= need) {
      const chunk = acc.splice(0, need);
      const out = new Int16Array(1600);
      for (let i = 0; i < 1600; i++) {
        let s = 0;
        const a = Math.floor(i * ratio), b = Math.min(chunk.length, Math.floor((i + 1) * ratio));
        for (let j = a; j < b; j++) s += chunk[j];
        s = b > a ? s / (b - a) : 0;
        out[i] = Math.max(-1, Math.min(1, s)) * 32767;
      }
      ws.send(JSON.stringify({ realtimeInput: { audio: { data: b64(out), mimeType: 'audio/pcm;rate=16000' } } }));
    }
  }

  function b64(i16) {
    const u8 = new Uint8Array(i16.buffer, i16.byteOffset, i16.byteLength);
    let s = '';
    for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
    return btoa(s);
  }

  // ── audio out ───────────────────────────────────────────────────────────────────────────────────
  function playPcm(data, mime) {
    if (!outCtx) { try { outCtx = makeOutCtx(); } catch (e) { return; } }
    if (outCtx.state === 'suspended' || outCtx.state === 'interrupted') void resumeAudio(outCtx, 'out')?.catch(() => {});
    const rate = Number((/rate=(\d+)/.exec(mime || '') || [])[1] || 24000);
    const t = trace, now = t ? wall() : 0;
    // iOS stops the output context for a call, a lock or an audio-session change. Scheduling into a frozen clock piles
    // the whole reply up and plays it back as one burst when it resumes, which is the screech he hears. So nothing is
    // scheduled until the context reports 'running'; until then chunks wait in pcmWait (below).
    // A reply's first chunks often land while resume() is still settling. Dropping them cut the start of the sentence, so a
    // short queue (about 3 s) waits for 'running' and is scheduled only then, never into a frozen clock.
    if (outCtx.state !== 'running') {
      if (pcmWait.length >= 60) { if (t) t.pcm.dropped = (t.pcm.dropped || 0) + 1; return; }
      pcmWait.push([data, mime]);
      if (!pcmWaitBusy) {
        pcmWaitBusy = true;
        const ctx = outCtx;
        Promise.resolve(ctx.resume()).catch(() => {}).then(() => {
          pcmWaitBusy = false;
          const q = pcmWait; pcmWait = [];
          if (ctx !== outCtx || ctx.state !== 'running') { if (t) t.pcm.dropped = (t.pcm.dropped || 0) + q.length; return; }
          for (const [d, m] of q) { try { playPcm(d, m); } catch (e) {} }
        });
      }
      return;
    }
    if (t) {
      const p=t.pcm;
      if (++p.received === 1) { traceEvent('pcm.first', [outCtx.state, rate, /rate=/.test(mime || ''), outCtx.sampleRate]); armSinkCheck(); }
      if (t.lastPcm) {
        const gap = Math.round(now - t.lastPcm);
        p.maxGapMs = Math.max(p.maxGapMs, gap);
        // **الفراغ بيتنسب لسببه (٢٤ ديسمبر).** فراغ > ٢ ثانية بيتسجّل ومعاه: أداة شغالة وقتها؟ وكام
        // حزمة كانت لسه بتتشغل؟ من غير الرقمين دول الفراغ ٩.٩ ثانية مكانش يتفسّر.
        if (gap > 2000) traceEvent('pcm.gap', [gap, toolInFlight, playing.length, ringDepth]);
      }
      if (!t.lastPcm || now - t.lastPcm > 400) clearThink();
      // فراغ كبير بين حِزم = رد جديد، فالفحص بيتعاد من أول وجديد (العنصر ممكن يكون مات بين الردين).
      if (t.lastPcm && (now - t.lastPcm) > 2000) armSinkCheck(true);
      t.lastPcm=now;
    }
    if (t && t.pcm.received === 1) traceEvent('pcm.shape', [typeof data, (data || '').length, rate, String(mime || '').slice(0, 24)]);
    const bin = atob(data);
    if (bin.length < 2 || bin.length % 2 || rate < 8000 || rate > 96000) { if (t) t.pcm.invalid++; return; }
    const u8 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    const i16 = new Int16Array(u8.buffer, 0, Math.floor(u8.byteLength / 2));
    const f32 = new Float32Array(i16.length);
    for (let i = 0; i < i16.length; i++) f32[i] = i16[i] / 32768;
    // The ring is the clock whenever it is ready and nothing from the old path is still in flight, so the two paths
    // never play at the same time.
    if (ringNode && !playing.length && Math.abs(rate - ringRate) < 1 && ringWrite(f32)) {
      if (t) {
        const p = t.pcm;
        if (p.scheduled === 0) traceEvent('pcm.schedule', [f32.length, ms(f32.length / rate), ringDepth, ms(outCtx.currentTime), 'ring:' + route, rate]);
        t.lastPacketInTurn = true; p.scheduled++; p.scheduledMs += ms(f32.length / rate);
        // نفس المحاسبة اللي على مسار الـAudioBuffer: الحمولة بتتقرا هنا كمان، وكان العدّاد ناقص
        // فالـtrace بيقول bytes 0 وrates {} وكأن مفيش بايت وصل — وده اللي ضلّل التشخيص.
        p.bytes += bin.length;
        // ringWrittenMs بيتحسب في ringWrite() جوّه المسار ده؛ لو زوّدناه هنا كمان يبقى الضعف.
        const format = /rate=/.test(mime || '') ? String(rate) : rate + 'd';
        const rateKey = format in p.rates || Object.keys(p.rates).length < 5 ? format : 'other';
        p.rates[rateKey] = (p.rates[rateKey] || 0) + 1;
      }
      return true;
    }
    const buf = outCtx.createBuffer(1, f32.length, rate);
    buf.copyToChannel(f32, 0);
    const src = outCtx.createBufferSource();
    src.buffer = buf; src.connect(outputNode() || outCtx.destination);
    // The scheduling base comes from the context's own clock at the moment of scheduling, never from a stored value or a
    // performance.now() reading. His trace showed a first-chunk "lead" of -34923 ms because the base was still 0 when it
    // was measured; both numbers are logged now so the arithmetic is visible.
    if (playHead <= outCtx.currentTime) playHead = outCtx.currentTime + 0.22; // cushion for network jitter: a late chunk under 0.2 s no longer leaves a hole
    if (t) {
      const p=t.pcm, lead=ms(playHead-outCtx.currentTime);
      p.minLeadMs=p.minLeadMs===null ? lead : Math.min(p.minLeadMs,lead);
      p.maxLeadMs=Math.max(p.maxLeadMs,lead);
      if (lead<=0 && t.lastPacketInTurn) { p.underruns++; p.maxLateMs=Math.max(p.maxLateMs,-lead); }
      const format = /rate=/.test(mime || '') ? String(rate) : rate+'d';
      const rateKey = format in p.rates || Object.keys(p.rates).length < 5 ? format : 'other';
      p.rates[rateKey]=(p.rates[rateKey]||0)+1; p.bytes+=bin.length;
      // samples, chunk ms, lead ms, ctx clock ms, play head ms, chunk rate: the six numbers that settle any scheduling
      // question without a guess.
      if (p.scheduled===0) traceEvent('pcm.schedule', [f32.length,ms(buf.duration),lead,ms(outCtx.currentTime),ms(playHead),rate]);
      t.lastPacketInTurn=true; p.scheduled++; p.scheduledMs+=ms(buf.duration); p.maxSources=Math.max(p.maxSources,playing.length+1);
    }
    // A reply streams faster than it plays, so a deep queue is normal and it must be played in order, not cut. The only
    // queue that is not a reply is one that keeps growing with the clock barely moving: 45 s of unplayed audio is a
    // runaway, and only then is the backlog dropped. Cutting at 1.5 s cancelled 27 of his 42 chunks and chopped the
    // speech he was hearing.
    if (playHead - outCtx.currentTime > 45) {
      if (t) { t.pcm.snaps = (t.pcm.snaps || 0) + 1; traceEvent('pcm.runaway', [ms(playHead - outCtx.currentTime), playing.length]); }
      stopPlayback('runaway');
      playHead = outCtx.currentTime + 0.10;
    }
    src.start(playHead);
    playHead += buf.duration;
    playing.push(src);
    src.onended = () => { if (t) t.pcm[cancelledSources.has(src) ? 'endedAfterCancel' : 'naturalEnds']++; playing = playing.filter((s) => s !== src); };
  }

  const cancelledSources = new WeakSet();
  function stopPlayback(reason) {
    if (trace) trace.lastPacketInTurn=false;
    if (trace && playing.length) {
      trace.cuts[reason]=(trace.cuts[reason]||0)+playing.length;
      traceEvent('pcm.cut', [reason,playing.length,ms(playHead-outCtx.currentTime)]);
    }
    for (const s of playing) { if (trace) cancelledSources.add(s); try { s.stop(); } catch (e) {} }
    playing = []; playHead = 0; pcmWait = [];
    // A provider interrupt is usually the phone's own speaker reaching the microphone, and clearing the ring there
    // deleted the rest of a sentence he never heard. Only the app's own voice and a cancel empty the ring now; an
    // interrupt keeps what is queued, so the sentence finishes instead of vanishing mid-word.
    if (reason === 'provider') { if (trace) traceEvent('pcm.keep', ringDepth); }
    else { ringClear(); ringPlayedUntil = 0; }
  }

  // keepInput: the capture is torn down but the input AudioContext is left open. iOS only lets a context start inside
  // his tap, so a failed session start must not throw away the one we already have: the next attempt (or the retry)
  // reuses it instead of needing a new gesture, which is the difference between a hiccup and a dead call.
  function teardown(reason, keepInput = false) {
    // Which of the four callers tore the call down: without this line the trace showed the input context closing and
    // no way to say why.
    traceEvent('teardown', reason);
    stopPlayback(reason);
    if (micNode) { try { micNode.port.onmessage = null; micNode.disconnect(); } catch (e) {} micNode = null; }
    if (srcNode) { try { srcNode.disconnect(); } catch (e) {} srcNode = null; }
    if (micStream) { micStream.getTracks().forEach((t) => t.stop()); micStream = null; }
    if (inCtx && !keepInput) { try { inCtx.close(); } catch (e) {} inCtx = null; }
    clearTimeout(setupTimer); clearTimeout(frameTimer);
    restoreCaptureSession();
    acc = []; running = false; starting = false; startedByTap = false; pendingReply = ''; heard = ''; saidBlocks.clear(); offered = null; offeredGroup = []; offeredThisTurn = false; spelling = null; basketOpenedThisTurn = false; if (!checkout?.committing) checkout = null;
    document.body.classList.remove('lv-on', 'lv-connecting');
  }

  // iOS Safari (and Chrome on Android) only allow the microphone and an AudioContext to start inside the
  // tap that asked for them. A prompt opened from a WebSocket message is not a tap, and the mic is refused
  // with no visible reason. So the tap itself opens both, and the session picks them up when it is ready.
  let micPromise = null, primedMic = null, previousAudioSession = null;
  function hintCaptureSession() {
    try {
      const audio = navigator.audioSession;
      if (!audio || typeof audio.type !== 'string') return;
      const previous = audio.type;
      audio.type = 'play-and-record';
      previousAudioSession = previous;
    } catch (_) { /* Optional platform hint; normal capture still works. */ }
  }
  function restoreCaptureSession() {
    if (previousAudioSession == null) return;
    try {
      const audio = navigator.audioSession;
      if (audio?.type === 'play-and-record') audio.type = previousAudioSession;
    } catch (_) {}
    previousAudioSession = null;
  }
  function primeAudio(reason = 'tap') {
    try {
      if (!outCtx) outCtx = makeOutCtx();
      traceContext(outCtx, 'out');
      void ensureRing();
      if (outCtx.state === 'suspended' || outCtx.state === 'interrupted') void resumeAudio(outCtx, 'out')?.catch(() => {});
      if (!inCtx) inCtx = makeInCtx();
      traceContext(inCtx, 'in');
      if (inCtx.state === 'suspended') resumeAudio(inCtx, 'in');
    } catch (e) {}
    if (!micPromise) {
      hintCaptureSession();
      micPromise = navigator.mediaDevices && navigator.mediaDevices.getUserMedia
        ? navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } })
        : Promise.reject(new Error('no getUserMedia'));
      traceEvent('mic.request', reason);
      micPromise.then(traceMic, e => traceEvent('mic.fail',safeError(e)));
      micPromise.catch(() => {});
    }
    return micPromise;
  }

  window.liveVoiceToggle = function () {
    const nowWall = wall();
    if (starting) {
      if (nowWall - tapStartedAt < 400) { traceEvent('tap.debounce', Math.round(nowWall - tapStartedAt)); return; }
      releasePrimed();
      teardown('user_stop'); setState('اتقفل');
      return;
    }
    if (running && startedByTap) {
      if (ws) { ws.onclose = null; try { ws.close(1000); } catch (e) {} ws = null; }
      releasePrimed();
      modelTryIdx = 0; MODEL = DEFAULT_MODEL;
      teardown('user_stop'); setState('اتقفل');
      return;
    }
    tapStartedAt = nowWall;
    modelTryIdx = 0; MODEL = DEFAULT_MODEL;
    beginTrace();
    if (typeof ai2WarmVoice === 'function') ai2WarmVoice();
    document.body.classList.add('lv-connecting');
    // سطر تشخيص بيتكتب في الـtrace بس — العميل ميشوفش كلام تقني في الشاشة.
    traceEvent('audio.route.start', route);
    setState('بجهز المايك…');
    micFailed = false;
    startedByTap = true;
    const mic = primeAudio('tap');
    primedMic = mic;
    mic.then(() => { if (starting && !running) setState('المايك جاهز، بجهز الجلسة…'); }).catch((e) => {
      const n = (e && e.name) || '';
      micFailed = true;
      if (n === 'NotAllowedError' || n === 'SecurityError') abort('المتصفح رفض المايك. افتح إذن المايك للتطبيق من إعدادات المتصفح وجرّب تاني', e);
      else if (n === 'NotFoundError') abort('مفيش مايك في الجهاز', e);
      else abort('المايك مش متاح (' + (n || 'خطأ') + ')', e);
    });
    start(mic);
  };
})();

// The button sits beside the recogniser's mic and says what the session is doing.
(function () {
  const css = `.v-mic-live{background:#1f6feb;color:#fff;border:none;border-radius:50%;width:52px;height:52px;display:inline-flex;align-items:center;justify-content:center;margin-inline-start:8px;transition:background .15s}
.lv-connecting .v-mic-live{background:#d97706;animation:lvpulse 1.2s infinite}
.lv-on .v-mic-live{background:#e53935;animation:lvpulse 1.6s infinite}
/* Two microphones side by side on one screen is a question he should not have to ask: while the live session is connecting or open,
   the storefront's own recogniser button steps aside at millisecond zero so the live button never jumps under his finger. */
.lv-connecting .v-mic,.lv-connecting .v-mic2,.lv-on .v-mic,.lv-on .v-mic2{display:none!important}
.lv-photo-emoji{display:flex;align-items:center;justify-content:center;width:100%;height:100%;font-size:34px;background:#f7eef0}
.lv-sizes{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin:8px 0 4px}
.lv-sizes-label{font-size:12px;color:#6a5a5f}
.lv-family-hd{display:flex;align-items:baseline;justify-content:space-between;gap:8px;padding:2px 4px 8px}
.lv-family-name{font-size:15px;color:#5e0d1c}
.lv-family-sub{font-size:12px;color:#6a5a5f}
.lv-family-strip{display:flex;gap:10px;overflow-x:auto;padding:2px 4px 4px;scroll-snap-type:x mandatory;-webkit-overflow-scrolling:touch}
.lv-family-strip::-webkit-scrollbar{height:0}
.lv-family-item{flex:0 0 auto;width:74px;display:flex;flex-direction:column;align-items:center;gap:4px;scroll-snap-align:start}
.lv-family-ph{width:58px;height:58px;border-radius:12px;background:#f7f1f2;border:1px solid #efe3e6;display:flex;align-items:center;justify-content:center;overflow:hidden;font-size:30px}
.lv-family-ph img{max-width:100%;max-height:100%;object-fit:contain}
.lv-family-cap{font-size:11px;color:#5b4a4f;text-align:center;line-height:1.35;min-height:30px;display:flex;align-items:center}
.lv-family-price{font-size:12.5px;font-weight:700;color:#391020}
.lv-family-plus{width:26px;height:26px;border-radius:999px;border:0;background:#5e0d1c;color:#fff;font:700 17px/1 inherit;cursor:pointer}
.lv-family-plus.lv-added{background:#2f7a3f}
.lv-size-row{display:flex;flex-wrap:wrap;gap:6px}
.lv-size{padding:7px 16px;border:1.5px solid #d9c6cc;border-radius:999px;background:#fff;font:inherit;font-size:13px;color:#391020;cursor:pointer}
.lv-size.on{border-color:#7a1229;background:#7a1229;color:#fff}
.lv-size:disabled{opacity:.45;cursor:default}
.lv-addr-bar{position:fixed;z-index:26;left:0;right:0;bottom:var(--voice-dock-height,calc(178px + env(safe-area-inset-bottom,0px)));max-width:520px;margin:auto;padding:8px 12px 10px;background:#fffdfd;border-top:2px solid #e53935;box-shadow:0 -6px 24px #3910201f}
.lv-addr-bar b{display:block;font-size:13px;color:#b3261e;margin-bottom:5px}
.lv-addr-bar .lv-addr-input{width:100%;box-sizing:border-box;padding:11px 12px;border:1.5px solid #e53935;border-radius:10px;font:inherit;background:#fff}
.lv-addr-bar.need{border-top-color:#b3261e}
.lv-addr-box{margin:8px 0;padding:8px 10px;border:1px solid #e3e7ee;border-radius:10px}
.lv-addr-box b{display:block;font-size:13px;margin-bottom:4px}
.lv-addr-input{width:100%;box-sizing:border-box;padding:10px;border:1px solid #cfd6e2;border-radius:8px;font:inherit}
.lv-addr-known{font-size:14px}
@keyframes lvpulse{0%{box-shadow:0 0 0 0 rgba(229,57,53,.45)}70%{box-shadow:0 0 0 16px rgba(229,57,53,0)}100%{box-shadow:0 0 0 0 rgba(229,57,53,0)}}
.lv-state{font-size:13px;color:#5b6577;margin-top:6px;text-align:center;min-height:18px}
.v-line{margin:6px 0;padding:8px 10px;border-radius:10px;font-size:14px;line-height:1.5}
.lv-bot{background:#f2f4f8;color:#14181f}
.lv-user{background:#1f6feb;color:#fff;align-self:flex-end}`;
  const st = document.createElement('style');
  st.textContent = css;
  document.head.appendChild(st);
})();
