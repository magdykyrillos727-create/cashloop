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
  const MODEL = 'gemini-3.8-live';

  let ws = null, inCtx = null, outCtx = null, micNode = null, micStream = null, srcNode = null, zeroGain = null;
  let playHead = 0, playing = [], acc = [], running = false, starting = false;

  const session = () => localStorage.getItem('cl_token') || localStorage.getItem('token') || '';
  const authHeaders = () => (session() ? { authorization: 'Bearer ' + session() } : {});

  function ui() { return document.getElementById('lv-state'); }
  function setState(s) { const el = ui(); if (el) el.textContent = s; }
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
  const unplacedReply = 'الطلب لسه مش متسجل. راجع الفاتورة واضغط تأكيد من السلة.';
  // Buffer the whole turn: with streaming playback a later transcript could arrive too late to stop it.
  const emptyReply = () => ({ transcript: '', text: '', audio: [], bytes: 0, overflow: false });
  let pendingReply = emptyReply();
  function claimsOrder(text) {
    const s = String(text || '').normalize('NFKC').replace(/[\u064B-\u065F\u0670\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/[^\p{L}\p{N}]+/gu, ' ');
    return /(?:تم|اتم) (?:تاكيد|تسجيل|ارسال|استلام|دفع|تنفيذ|وضع) (?:الطلب|طلبك|الاوردر|اوردر|الاوردر بتاعك)|(?:الطلب|طلبك|الاوردر|اوردر|طلبكم) (?:اتسجل|اتأكد|اتاكد|اتدفع|اتعمل|اتحط|اترسل|متأكد|متاكد|مؤكد|في الطريق|في السكه|هيوصلك)|(?:اكدتلك|سجلتلك) (?:الطلب|طلبك|الاوردر)|order (?:has been |is )?(?:placed|confirmed|paid|on (?:its|the) way)/iu.test(s);
  }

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
  }
  function cartLines() {
    const c = localCart();
    if (!c) return [];
    return Object.entries(c.i).map(([k, qty]) => {
      const [m, pid, vid] = String(k).split(':');
      return { merchant_id: +m, product_id: +pid, variant_id: vid ? +vid : null, qty: Number(qty) || 1, key: k };
    });
  }
  async function readCart() {
    const lines = cartLines();
    if (!lines.length) return { items: [], total_egp: 0, empty: true };
    const r = await fetch(API + '/quote', {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...authHeaders() },
      body: JSON.stringify({ items: lines.map((l) => ({ product_id: l.product_id, variant_id: l.variant_id, qty: l.qty })) }),
    });
    const q = await r.json().catch(() => ({}));
    if (!r.ok) return { error: 'quote_failed', status: r.status };
    const items = [];
    for (const st of (q.stores || [])) for (const l of (st.lines || [])) {
      items.push({ name: l.name, qty: l.qty, price_egp: l.price / 100, line_egp: l.line / 100, shop: st.name, price_on_request: !!l.price_on_request });
    }
    return {
      items,
      subtotal_egp: (q.subtotal || 0) / 100,
      delivery_egp: (q.delivery_fee || 0) / 100,
      total_egp: ((q.subtotal || 0) + (q.delivery_fee || 0)) / 100,
      has_price_on_request: !!q.has_price_on_request,
    };
  }

  async function runTool(fc) {
    const a = fc.args || {};
    if (fc.name === 'search_products') {
      const r = await fetch(API + '/live/search?q=' + encodeURIComponent(a.q || ''), { headers: authHeaders() });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) return { error: 'search_failed', status: r.status };
      for (const it of (j.items || [])) if (it.merchant_id != null) lastHits.set(Number(it.product_id), Number(it.merchant_id));
      // The merchant id stays on this side: the model only needs the product id to talk about a row.
      return { items: (j.items || []).map(({ merchant_id, ...rest }) => rest) };
    }
    if (fc.name === 'read_cart') return await readCart();
    if (fc.name === 'add_to_cart') {
      const pid = Number(a.product_id);
      const mid = lastHits.get(pid);
      if (!pid || !mid) return { error: 'search_first' };   // an id the search never returned is not added
      const c = localCart();
      if (!c) return { error: 'cart_unavailable' };
      const qty = Math.max(1, Math.min(99, Math.round(Number(a.qty) || 1)));
      const k = mid + ':' + pid;
      c.i[k] = Math.min(99, (Number(c.i[k]) || 0) + qty);
      if (!c.m) c.m = mid;
      refreshCartUi();
      return { ok: true, added: qty, cart: await readCart() };
    }
    if (fc.name === 'remove_from_cart') {
      const c = localCart();
      const pid = Number(a.product_id);
      const keys = c ? Object.keys(c.i).filter((k) => Number(String(k).split(':')[1]) === pid) : [];
      if (!keys.length) return { error: 'not_in_cart' };
      for (const k of keys) delete c.i[k];
      if (!Object.keys(c.i).length) { c.m = null; }
      refreshCartUi();
      return { ok: true, cart: await readCart() };
    }
    return { error: 'unknown_tool' };
  }
  window.liveRunTool = runTool;

  // ── session ──────────────────────────────────────────────────────────────────────────────────────
  let setupTimer = null, gotSetup = false, framesSeen = 0, frameTimer = null;
  function releasePrimed() {
    const p = micPromise; micPromise = null; primedMic = null;
    if (p) p.then((st) => { try { st.getTracks().forEach((t) => t.stop()); } catch (e) {} }).catch(() => {});
  }
  let micFailed = false;
  function abort(msg, err) {
    problem(msg, err); releasePrimed();
    if (ws) { const w = ws; ws = null; try { w.onclose = null; w.close(); } catch (e) {} }
    teardown();
  }

  async function start(mic) {
    if (running || starting) return;
    starting = true;
    gotSetup = false; framesSeen = 0;
    try {
      setState('بجهز الجلسة…');
      let r;
      try {
        r = await fetch(API + '/live/token', {
          method: 'POST',
          headers: { 'content-type': 'application/json', ...authHeaders() },
          body: JSON.stringify({ model: MODEL }),
        });
      } catch (e) { return abort('مش قادر أوصل للسيرفر. اتأكد من النت', e); }
      if (r.status === 401) return abort('لازم تسجّل دخول الأول');
      if (r.status === 403) return abort('الصوت الحقيقي متاح لحساب صاحب التطبيق بس. سجّل دخول بحساب صاحب التطبيق');
      if (r.status === 429) return abort('خلص عدد جلسات الصوت المسموح النهاردة، جرّب بكره');
      let tok = null;
      try { tok = await r.json(); } catch (e) {}
      if (!r.ok || !tok || !tok.token) return abort('الجلسة ما جاتش (' + r.status + ')' + (tok && tok.error ? ': ' + tok.error : ''));

      if (micFailed) return;            // the mic was refused while the token was coming: no session is opened for it
      setState('بفتح الاتصال…');
      ws = new WebSocket(WSBASE + encodeURIComponent(tok.token));
      ws.onopen = () => { ws.send(JSON.stringify({ setup: { model: 'models/' + MODEL } })); setState('بستنى الجلسة…'); };
      ws.onmessage = (ev) => { onMessage(ev).catch((e) => problem('خطأ في معالجة رد السيرفر: ' + ((e && e.message) || e), e)); };
      ws.onerror = () => setState('خطأ في الاتصال');
      ws.onclose = (e) => {
        const code = e && e.code, why = e && e.reason ? ' - ' + e.reason : '';
        const wasUp = gotSetup;
        teardown();
        releasePrimed();
        if (code === 1011) problem('السيرفر قفل الجلسة (كوتا أو شبكة) - جرّب تاني بعد شوية' + why);
        else if (code === 1008) problem('الجلسة اتقفلت: التوكن انتهى أو مرفوض - اضغط المايك تاني' + why);
        else if (code === 1007) problem('الجلسة اتقفلت: إعداد غير مدعوم - اضغط المايك تاني' + why);
        else if (code === 1006 && !wasUp) problem('الاتصال بالسيرفر ما اتفتحش (1006). غالباً التوكن مرفوض أو الشبكة بتمنع الاتصال' + why);
        else setState('الجلسة اتقفلت' + (code ? ' (' + code + ')' : '') + why);
      };
      running = true;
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

    if (m.setupComplete) { gotSetup = true; clearTimeout(setupTimer); setState('اتكلم عادي'); await startMic(primedMic); return; }
    if (m.goAway) { setState('الجلسة هتتقفل بعد شوية، اضغط المايك تاني لو وقفت'); return; }
    if (m.toolCall) {
      const responses = [];
      for (const fc of (m.toolCall.functionCalls || [])) {
        let out;
        try { out = await runTool(fc); } catch (e) { out = { error: 'tool_failed' }; try { console.error('[live] tool', fc.name, e); } catch (_) {} }
        responses.push({ id: fc.id, name: fc.name, response: out });
      }
      if (ws && ws.readyState === 1) ws.send(JSON.stringify({ toolResponse: { functionResponses: responses } }));
      return;
    }
    if (m.serverContent) { onContent(m.serverContent); return; }
  }

  function onContent(sc) {
    if (sc.interrupted) { stopPlayback(); pendingReply = emptyReply(); return; }
    const turn = pendingReply;
    turn.transcript += String(sc.outputTranscription?.text || '');
    for (const p of sc.modelTurn?.parts || []) {
      if (p.text) turn.text += p.text;
      const audio = p.inlineData;
      if (audio?.data && !turn.overflow) {
        turn.bytes += audio.data.length;
        if (turn.bytes > 2_000_000) { turn.overflow = true; turn.audio = []; }
        else turn.audio.push(audio);
      }
    }
    if (!sc.turnComplete) return;
    pendingReply = emptyReply();
    const text = turn.transcript || turn.text;
    if (claimsOrder(turn.transcript) || claimsOrder(turn.text) || (turn.audio.length && !turn.transcript.trim()) || turn.overflow) {
      line('bot', unplacedReply);
      if (typeof ai2Speak === 'function') ai2Speak(unplacedReply);
    } else {
      if (text) line('bot', text);
      for (const p of turn.audio) playPcm(p.data, p.mimeType);
    }
    setState('اتكلم عادي');
  }

  // ── mic in ──────────────────────────────────────────────────────────────────────────────────────
  const WORKLET = "class Cap extends AudioWorkletProcessor{process(i){const c=i[0]&&i[0][0];if(c)this.port.postMessage(c.slice(0));return true}}registerProcessor('cap',Cap);";

  async function startMic(mic) {
    if (micStream) return;
    try {
      micStream = await (mic || primeAudio());
      if (!inCtx) inCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (inCtx.state === 'suspended') await inCtx.resume();
    } catch (e) {
      const n = (e && e.name) || '';
      return abort(n === 'NotAllowedError' ? 'المتصفح رفض المايك. افتح الإذن من إعدادات المتصفح' : 'المايك مش متاح', e);
    }
    try {
      srcNode = inCtx.createMediaStreamSource(micStream);
      if (inCtx.audioWorklet && typeof AudioWorkletNode === 'function') {
        const url = URL.createObjectURL(new Blob([WORKLET], { type: 'application/javascript' }));
        await inCtx.audioWorklet.addModule(url);
        micNode = new AudioWorkletNode(inCtx, 'cap');
        micNode.port.onmessage = (e) => onFrames(e.data);
      } else {
        // Older phones have no AudioWorklet; the script processor is the same capture, just older.
        micNode = inCtx.createScriptProcessor(4096, 1, 1);
        micNode.onaudioprocess = (e) => onFrames(new Float32Array(e.inputBuffer.getChannelData(0)));
      }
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
    framesSeen++;
    if (!inCtx || !ws || ws.readyState !== 1) return;
    if (playing.length) {
      let sum = 0;
      for (let i = 0; i < f32.length; i++) sum += f32[i] * f32[i];
      if (Math.sqrt(sum / f32.length) > 0.035) stopPlayback();   // barge-in, immediately
    }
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
    if (!outCtx) outCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (outCtx.state === 'suspended') outCtx.resume();
    const rate = Number((/rate=(\d+)/.exec(mime || '') || [])[1] || 24000);
    const bin = atob(data);
    const u8 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    const i16 = new Int16Array(u8.buffer, 0, Math.floor(u8.byteLength / 2));
    const f32 = new Float32Array(i16.length);
    for (let i = 0; i < i16.length; i++) f32[i] = i16[i] / 32768;
    const buf = outCtx.createBuffer(1, f32.length, rate);
    buf.copyToChannel(f32, 0);
    const src = outCtx.createBufferSource();
    src.buffer = buf; src.connect(outCtx.destination);
    if (playHead < outCtx.currentTime + 0.02) playHead = outCtx.currentTime + 0.08;
    src.start(playHead);
    playHead += buf.duration;
    playing.push(src);
    src.onended = () => { playing = playing.filter((s) => s !== src); };
  }

  function stopPlayback() {
    for (const s of playing) { try { s.stop(); } catch (e) {} }
    playing = []; playHead = 0;
  }

  function teardown() {
    stopPlayback();
    if (micNode) { try { micNode.port.onmessage = null; micNode.disconnect(); } catch (e) {} micNode = null; }
    if (srcNode) { try { srcNode.disconnect(); } catch (e) {} srcNode = null; }
    if (micStream) { micStream.getTracks().forEach((t) => t.stop()); micStream = null; }
    if (inCtx) { try { inCtx.close(); } catch (e) {} inCtx = null; }
    clearTimeout(setupTimer); clearTimeout(frameTimer);
    acc = []; running = false; starting = false; pendingReply = emptyReply();
    document.body.classList.remove('lv-on');
  }

  // iOS Safari (and Chrome on Android) only allow the microphone and an AudioContext to start inside the
  // tap that asked for them. A prompt opened from a WebSocket message is not a tap, and the mic is refused
  // with no visible reason. So the tap itself opens both, and the session picks them up when it is ready.
  let micPromise = null, primedMic = null;
  function primeAudio() {
    try {
      if (!outCtx) outCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (outCtx.state === 'suspended') outCtx.resume();
      if (!inCtx) inCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (inCtx.state === 'suspended') inCtx.resume();
    } catch (e) {}
    if (!micPromise) {
      micPromise = navigator.mediaDevices && navigator.mediaDevices.getUserMedia
        ? navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } })
        : Promise.reject(new Error('no getUserMedia'));
      micPromise.catch(() => {});
    }
    return micPromise;
  }

  window.liveVoiceToggle = function () {
    if (running) {
      if (ws) { try { ws.close(1000); } catch (e) {} ws = null; }
      teardown(); setState('اتقفل');
      return;
    }
    setState('بجهز المايك…');
    micFailed = false;
    const mic = primeAudio();
    primedMic = mic;
    mic.then(() => setState('المايك جاهز، بجهز الجلسة…')).catch((e) => {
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
  const css = `.v-mic-live{background:#1f6feb;color:#fff;border:none;border-radius:50%;width:52px;height:52px;display:inline-flex;align-items:center;justify-content:center;margin-inline-start:8px}
.lv-on .v-mic-live{background:#e53935;animation:lvpulse 1.6s infinite}
@keyframes lvpulse{0%{box-shadow:0 0 0 0 rgba(229,57,53,.45)}70%{box-shadow:0 0 0 16px rgba(229,57,53,0)}100%{box-shadow:0 0 0 0 rgba(229,57,53,0)}}
.lv-state{font-size:13px;color:#5b6577;margin-top:6px;text-align:center;min-height:18px}
.v-line{margin:6px 0;padding:8px 10px;border-radius:10px;font-size:14px;line-height:1.5}
.lv-bot{background:#f2f4f8;color:#14181f}
.lv-user{background:#1f6feb;color:#fff;align-self:flex-end}`;
  const st = document.createElement('style');
  st.textContent = css;
  document.head.appendChild(st);
})();
