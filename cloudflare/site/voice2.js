// Hands-free voice ordering. Wake word first ("كاشلوب" or "يا كاشلوب", or whatever name the customer set),
// then continuous conversation: the assistant keeps listening, speaks, and can be interrupted mid-sentence.
// Platform limits handled honestly: the mic only works while the app is open and in the foreground, and
// some browsers end recognition after a pause, so the recognizer is restarted while the assistant is armed.
const AI2 = { opts: [], micError: null, micHint: null, oneshot: false, heard: false, handsFree: false, sug: [], seen: new Set(), newIds: [], rec: null, armed: false, awake: false, name: 'كاشلوب', token: null, busy: false, log: [], lastInvoice: null, speaking: false, history: [], consult: null, draft: '', sayBuf: '', sayTimer: null, askChoices: [], droppedAsk: [], multi: [] };

// The orb is the assistant's face: idle, listening, thinking, speaking. One state for the whole app,
// so the home entry point and the assistant page always show the same thing.
const ORB = { state: 'idle' };
function orbLabel(s) {
  return { idle: t('جاهز لما تقولي', 'Ready when you speak'), listening: t('بسمعك', 'Listening'),
    thinking: t('بفكر', 'Thinking'), speaking: t('برد عليك', 'Speaking') }[s] || '';
}
function orbSet(state) {
  ORB.state = state;
  document.querySelectorAll('.orb').forEach(o => { o.dataset.state = state; });
  if (window.setChar) window.setChar(state);
  const l = document.getElementById('aiorbstate'); if (l) l.textContent = orbLabel(state);
}

const ai2Norm = s => String(s || '').replace(/[\u064B-\u065F\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').trim();

// The phone's voices load asynchronously on some browsers (iOS and Chrome both), so the list is kept
// and refreshed when it arrives, instead of reading an empty array once and going silent forever.
let AI2VOICES = [];
function ai2LoadVoices() { try { AI2VOICES = window.speechSynthesis.getVoices() || []; } catch (e) { AI2VOICES = []; } }
if (window.speechSynthesis) {
  ai2LoadVoices();
  try { window.speechSynthesis.addEventListener('voiceschanged', ai2LoadVoices); } catch (e) {}
}
function ai2Voice() {
  const synth = window.speechSynthesis; if (!synth) return null;
  if (!AI2VOICES.length) ai2LoadVoices();
  const vs = AI2VOICES;
  return vs.find(v => /ar[-_]EG/i.test(v.lang)) || vs.find(v => /^ar/i.test(v.lang)) || null;
}
// A voice assistant has to be heard, and the phone's own voice is what speaks: it starts on the same
// frame the words appear and costs nothing. iOS only lets the first utterance out of a real tap, so the
// mic tap unlocks it (ai2WarmVoice). No Arabic voice on the device means no speaking at all - reading
// Egyptian Arabic through an English voice is worse than silence, and every word is already on screen.
function ai2Muted() { try { return localStorage.voiceMuted === '1'; } catch (e) { return false; } }
function ai2ToggleMute() {
  const m = !ai2Muted();
  try { localStorage.voiceMuted = m ? '1' : '0'; } catch (e) {}
  if (m) { try { window.speechSynthesis.cancel(); } catch (e) {} }
  ai2Render();
}
function ai2WarmVoice() {
  try {
    const synth = window.speechSynthesis; if (!synth) return;
    ai2LoadVoices();
    const u = new SpeechSynthesisUtterance(' ');
    u.volume = 0; u.lang = 'ar-EG';
    const v = ai2Voice(); if (v) u.voice = v;
    synth.speak(u);              // inside the tap: this is what unlocks iOS
  } catch (e) {}
}
// Charon is the voice he picked, and the server voice is the default now: a sentence comes back in about two
// seconds, so the phone's own voice is the fallback and not the other way round. The toggle stays for the case
// where the day's spoken allowance is spent or the network is too slow to wait for it.
const AI2_VOICE = 'Achird';
function ai2VoiceEngine() { try { return localStorage.voiceEngine === 'device' ? 'device' : 'gemini'; } catch (e) { return 'gemini'; } }
function ai2SpeakDevice(text, finish) {
  if (!window.speechSynthesis) return false;
  if (ai2Muted()) return false;
  ai2LoadVoices();
  const v = ai2Voice();
  // The device has voices and none of them is Arabic: stay quiet rather than read Arabic in English.
  if (!v && AI2VOICES.length) return false;
  try {
    window.speechSynthesis.cancel();
    orbSet('speaking');
    AI2.voiceSource = 'phone';
    const u = new SpeechSynthesisUtterance(text);
    u.lang = v ? v.lang : 'ar-EG'; u.rate = 0.98; if (v) u.voice = v;
    u.onend = finish; u.onerror = finish;
    setTimeout(finish, Math.max(3200, text.length * 88 + 2600));
    window.speechSynthesis.speak(u);
    return true;
  } catch (e) { return false; }
}
async function ai2SpeakGemini(text, finish, onProgress) {
  const r = await api('/tts', { method: 'POST', body: { text, voice: AI2_VOICE } });
  if (!r || !r.audio) return false;
  const bytes = Uint8Array.from(atob(r.audio), c => c.charCodeAt(0));
  const url = URL.createObjectURL(new Blob([bytes], { type: r.mime || 'audio/wav' }));
  const a = new Audio(url); AI2.audio = a; AI2.voiceSource = 'gemini';
  // The words land at the pace of the voice: the reply starts empty and fills while it is being said, so the
  // eye never reads ahead of the ear. The clock is the audio's own currentTime, and a character-count estimate
  // covers the first moment before the browser knows the duration.
  let raf = 0;
  const pace = () => (isFinite(a.duration) && a.duration > 0 ? a.duration : Math.max(1.2, text.length * 0.085));
  const tick = () => {
    if (AI2.audio !== a) return;
    onProgress && onProgress(Math.min(1, (a.currentTime || 0) / pace()));
    raf = requestAnimationFrame(tick);
  };
  a.addEventListener('playing', () => { orbSet('speaking'); onProgress && onProgress(0); raf = requestAnimationFrame(tick); }, { once: true });
  const done = () => { try { cancelAnimationFrame(raf); } catch (e) {} onProgress && onProgress(1); URL.revokeObjectURL(url); AI2.audio = null; finish(); };
  a.onended = done; a.onerror = done;
  await a.play().catch(done);
  return true;
}
// The reply is the last thing in the conversation, and it is the only line that fills as it is spoken.
// The order screen draws her bubbles as .v-ai; the older panel drew .cl-msg.bot, so both are looked for.
function ai2BotNode() {
  const n = document.querySelectorAll('#ai2 .v-ai');
  if (n.length) return n[n.length - 1];
  const m = document.querySelectorAll('#ai2 .cl-msg.bot');
  return m.length ? m[m.length - 1] : null;
}
function ai2RevealAt(full, spoken, f) {
  const el = ai2BotNode(); if (!el) return;
  const rest = String(full || spoken || ''); const said = String(spoken || rest);
  el.textContent = f >= 1 ? rest : said.slice(0, Math.max(1, Math.round(said.length * Math.max(0, f))));
}
// A short spoken filler while the tools run. A silent screen for ten seconds reads as a broken line, so she
// says she is on it once, and the real answer stops the filler the moment it is ready. Same voice, same
// engine: a filler in a different voice would sound like two people.
let ai2FillerAudio = null;
function ai2StopFiller() { if (ai2FillerAudio) { try { ai2FillerAudio.pause(); } catch (e) {} ai2FillerAudio = null; } }
async function ai2SayFiller(text) {
  if (ai2Muted() || ai2VoiceEngine() !== 'gemini') return;
  try {
    const r = await api('/tts', { method: 'POST', body: { text: text || 'ثانية واحدة أشوف السعر', voice: AI2_VOICE } });
    if (!r || !r.audio || !AI2.busy) return;
    const bytes = Uint8Array.from(atob(r.audio), c => c.charCodeAt(0));
    const a = new Audio(URL.createObjectURL(new Blob([bytes], { type: r.mime || 'audio/wav' })));
    ai2FillerAudio = a;
    a.play().catch(() => {});
  } catch (e) {}
}
async function ai2Speak(text, onend) {
  ai2StopFiller();
  if (!text || ai2Muted()) { onend && onend(); return; }
  AI2.speaking = true;
  let ended = false;
  const finish = () => { if (ended) return; ended = true; AI2.speaking = false; orbSet(AI2.armed ? 'listening' : 'idle'); onend && onend(); };
  // The server voice: Achird, generated on the Worker (the key never reaches the phone).
  if (ai2VoiceEngine() === 'gemini') {
    const node = ai2BotNode();
    const full = node ? node.textContent : text;   // the whole line, kept before it is cleared for the reveal
    orbSet('speaking');
    // Three dots while the voice is being made: an empty bubble for two or three seconds reads as a dropped
    // answer, and the words are about to arrive.
    if (node) node.textContent = '…';
    try {
      const ok = await ai2SpeakGemini(text, () => { ai2RevealAt(full, text, 1); finish(); }, f => ai2RevealAt(full, text, f));
      if (ok) return;
    } catch (e) {}
    // No audio (the day's allowance is spent, or the network refused): the words go up whole, at once, and the
    // phone's own voice does not step in. A second voice reading the same sentence is not a fallback, it is a
    // different person - the text is the fallback.
    ai2RevealAt(full, text, 1);
    AI2.speaking = false; orbSet(AI2.armed ? 'listening' : 'idle'); onend && onend();
    return;
  }
  // The phone speaks, or - when it has no Arabic voice - stays quiet and lets the text do the talking.
  if (ai2SpeakDevice(text, finish)) return;
  finish();
}
function ai2ToggleVoice() {
  try { localStorage.voiceEngine = ai2VoiceEngine() === 'gemini' ? 'device' : 'gemini'; } catch (e) {}
  toast(ai2VoiceEngine() === 'gemini' ? 'الصوت: أكيرد' : 'الصوت: الموبايل');
  ai2Render();
}
function ai2BargeIn() { if (AI2.speaking) { try { AI2.audio && AI2.audio.pause(); } catch (e) {} try { window.speechSynthesis.cancel(); } catch (e) {} AI2.speaking = false; orbSet(AI2.armed ? 'listening' : 'idle'); } }

// Every line goes up with its own store, so the assistant sees the same basket the screens show, even
// when it holds items from more than one store.
function ai2CartPayload() {
  const items = Object.entries(cart.i).map(([k, qty]) => { const p = parseKey(k); return { merchant_id: p.merchant_id, product_id: p.product_id, variant_id: p.variant_id, qty }; });
  // المتجر بيتحدد من محتوى السلة وقت الإرسال، مش من آخر رد صوتي: سلة فيها أكتر من متجر
  // بتبقى فاتورة واحدة وتوصيل واحد (قاعدة كيرلس)، فتتبعت بـnull ومفيش تقصيص.
  const mids = new Set(items.map((i) => Number(i.merchant_id) || 0));
  const one = mids.size === 1 ? Number([...mids][0]) || null : null;
  if (one !== (cart.m || null)) { cart.m = one; saveCart(); }
  return { merchant_id: one, items };
}
function ai2SetCart(c) {
  if (!c) return;
  cart = { m: c.merchant_id || null, i: {} };
  // the whole app keys a cart line as merchant:product[:variant]; the voice cart has to use the
  // same key or the next turn reads it back as an empty line and the basket looks reset
  for (const it of (c.items || [])) cart.i[`${it.merchant_id || c.merchant_id || 0}:${it.product_id}${it.variant_id ? ':' + it.variant_id : ''}`] = it.qty;
  cart.m = (c.items && c.items.length && (c.items[0].merchant_id || c.merchant_id)) || c.merchant_id || null;
  saveCart();
  if (typeof cartBar === 'function') cartBar();   // the cart bar must follow the voice cart too
}

// The wake word is a name, and a recogniser writes a name the way it hears it: كاشلوب comes back قشوب,
// كشلوب, كلشوب. None of them is a product, so all of them are taken off the sentence before it is matched,
// together with the يا in front. Only the hands-free mode ever waits for the name; a tap does not.
const AI2_WAKE = ['كاشلوب', 'قشوب', 'كشلوب', 'كلشوب', 'كلوب', 'قلوب', 'كاش لوب', 'قشلوب'];
function ai2StripWake(said, name) {
  let out = String(said || '');
  const names = [...new Set([ai2Norm(name || ''), ...AI2_WAKE.map(ai2Norm)])].filter(x => x && x.length >= 3);
  for (const n of names) {
    out = out.replace(new RegExp(`(^|[\\s،,.!؟]+)(يا\\s+)?${n}(?=[\\s،,.!؟]|$)`, 'g'), '$1');
    out = out.replace(new RegExp(`يا${n}`, 'g'), ' ');
  }
  return out.replace(/\s+/g, ' ').trim();
}
async function ai2Say(text, pick, typed, audio) {
  if (AI2.busy) return;
  // A recording goes to the Worker as it is: it hears it once and the transcript comes back with the answer.
  const said = audio ? '…' : ai2Norm(text); if (!said) return;
  const name = ai2Norm(AI2.name);
  const clean = audio ? '…' : ai2StripWake(said, AI2.name);
  // جملة العميل زي ما اتكتبت أو اتقالت. الحاجز الطبي في live.js بيقراها في raw، لأن اللي بيتبعت
  // للبحث هو نص الموديل المستخرج (بيسقط «عندي»)، وبقاعدة «كلمة عرض لوحدها = بحث عادي» الحالة بتفلت.
  try { window.__ai2Said = audio ? '' : clean; } catch (e) {}
  const woke = clean !== said;
  // Only the hands-free mode waits for her name, and that mode is off unless someone turns it on.
  if (AI2.handsFree && !AI2.awake && !woke && !typed) return;
  AI2.awake = true;
  if (!clean) { ai2Speak(`أيوه يا فندم، معاك ${AI2.name}.`); ai2Render(); ai2KeepAwake(); return; }
  // "تراجع" puts the basket back the way it was before the last change
  if (/^(تراجع|ارجع|رجوع|الغي اللي فات|الغى اللي فات|رجّع)/.test(clean) && AI2.history.length) {
    cart = JSON.parse(AI2.history.pop()); saveCart(); if (typeof cartBar === 'function') cartBar();
    AI2.log.push({ me: true, t: clean }, { me: false, t: 'رجعت اللي قبله.' }); ai2Render();
    ai2Speak('رجعت اللي قبله يا فندم.'); return;
  }
  // نفس الجملة مرتين ورا بعض (زرار + تلقائي) = نداء واحد. النداء التاني كان بيرجع من غير اقتراحات
  // ويمسح كروت الرد الأول.
  const _sig = String(clean || '').trim() + '|' + JSON.stringify(cart);
  if (AI2._inflight === _sig) return;
  AI2._inflight = _sig;
  const before = JSON.stringify(cart);
  AI2.busy = true; AI2.opts = []; orbSet('thinking');
  // say she is working the moment he sends: a 12 second wait with a frozen screen reads as broken
  const thinkingAt = AI2.log.length;
  AI2.log.push({ me: true, t: clean }, { me: false, t: 'بفكر...', thinking: true }); ai2Render();
  // She says she is on it if the tools take longer than a moment; the answer replaces the filler when it lands.
  const fillerAt = setTimeout(() => { if (AI2.busy) ai2SayFiller(); }, 900);
  try {
    const r = await api('/assistant/voice', { method: 'POST', body: { ...(audio ? { audio: audio.data, mime: audio.mime } : { text: clean }), cart: ai2CartPayload(), confirm_token: AI2.token, address: addr, use_wallet: useWallet, ...(!audio && /كاش\s*باك/u.test(clean) && (AI2.sug || []).length === 1 && /(?:الصنف|المنتج|ده|دي)/u.test(clean) ? { cashback_product: { product_id: Number(AI2.sug[0].product_id), variant_id: AI2.sug[0].variant_id || null } } : {}), pending: window.__aiPending || undefined, ...(pick || {}) } });
    // The Worker's assistant answers with the shelf itself - answer, items, total, cashback - while the
    // older Node assistant answered with a spoken line, a drawn list and its own cart. The Worker's shape
    // is mapped onto those same fields here, so the screen renders whichever one replied.
    // The assistant may answer a sentence with a question ("رجالي ولا نسائي؟"): the waiting part goes back
    // with the next thing the customer says, so a one-word answer finishes the request.
    clearTimeout(fillerAt);
    window.__aiPending = r.pending || null;
    // A question the assistant asked comes back with its options. They are taps on this screen, the same
    // way the home ask shows them: one tap answers what she asked instead of the customer having to speak it.
    // The options ride without a pending half the time ("تقصد ده ولا ده؟" carries no waiting part), so the
    // taps follow the options, not the pending.
    AI2.opts = Array.isArray(r.options) ? r.options.slice(0, 4) : [];
    // Lines the assistant would not invoice: a name it could not match or a quantity it could not read. They
    // are shown for him to confirm or drop - a line that just disappears is a drop, not a review.
    AI2.held = Array.isArray(r.held) ? r.held.slice(0, 6) : [];
    // الأسئلة اللي المساعد رجّعها باختياراتها، والبنود اللي اتسأل عليها، وتقطيع الجملة المتعددة.
    // كانت بترجع من المحرك ومالهاش مكان على الشاشة: العميل بيسمع السؤال ومش شايف اختياراته.
    AI2.askChoices = Array.isArray(r.ask_choices) ? r.ask_choices.slice(0, 4) : [];
    AI2.droppedAsk = Array.isArray(r.dropped_ask) ? r.dropped_ask.slice(0, 4) : [];
    AI2.multi = Array.isArray(r.multi) ? r.multi.slice(0, 8) : [];
    // What the assistant offered beyond the basket. It never sees a pharmacy row, so nothing here is a drug.
    AI2.recs = Array.isArray(r.recommendations) ? r.recommendations.slice(0, 2) : [];
    const wItems = Array.isArray(r.items) ? r.items : [];
    if (!r.spoken && r.answer) r.spoken = r.answer;
    if (!r.invoice && wItems.length) {
      r.invoice = {
        lines: wItems.map(i => ({ name: i.name, qty: i.qty || 1, unit: i.unit || '', image_url: i.image_url,
          line: i.line_total != null ? i.line_total : (i.price || 0) * (i.qty || 1), cb: 0, price_on_request: i.price_on_request })),
        total: Number(r.total) || 0, cashback: Number(r.cashback) || 0,
        counts: wItems.map(i => ({ name: i.name, qty: i.qty || 1, unit: i.unit || '' })),
        // the Worker never places an order from a sentence: the basket is confirmed on the cart screen,
        // so the invoice says that instead of offering a spoken "send it" that would do nothing
        note: r.suggested ? 'ده أقرب حاجة على الرف. لو مش هو، امسحه من السلة أو قوللي الاسم الصح.' : 'راجع السلة وأكد عشان تطلب',
      };
    }
    // Nothing the assistant answers with goes into the basket on its own. The lines it names are offered on the
    // screen (r.items / r.proposed); the cart is written only by the customer's own tap, so a sentence he said to
    // ask about something can never leave a line in the basket he then confirms without noticing.
    AI2.name = r.assistant_name || AI2.name;
    // An emptied basket comes back as mode "cart" with no cart in it (the last line removed, or "فضي السلة").
    // ai2SetCart ignores a null cart on purpose - an answer with no cart is not a change - so the empty basket is
    // applied here. Without this the assistant said "شلت اللبن" and the app kept showing it, and the customer
    // confirmed an order that still held what he had just removed by voice.
    if (!r.cart && r.mode === 'cart') { cart = { m: null, i: {} }; saveCart(); if (typeof cartBar === 'function') cartBar(); } else ai2SetCart(r.cart);
    // سلة فيها أكتر من متجر = فاتورة واحدة وتوصيل واحد (قاعدة كيرلس). تثبيت cart.m على أول متجر
    // كان بيخلي الطلب يتبعت بـmerchant_id واحد، وorders.js بتقصّ سطور المتجر التاني في الحالة دي.
    if (r.mode === 'multi') {
      const mids = new Set(Object.keys(cart.i || {}).map((k) => parseKey(k).merchant_id));
      if (mids.size > 1) { cart.m = null; saveCart(); if (typeof cartBar === 'function') cartBar(); }
    }
    AI2.token = r.confirm_token; AI2.lastInvoice = r.invoice || null; AI2.consult = r.consult || null;
    // The order the assistant prepared: a read-back with a token, not an order. It stays on screen until the
    // customer taps confirm or goes back, and any change to the basket on the server expires it.
    AI2.intent = r.intent || null; AI2.intentNote = null;
    // A brand the spelling list resolved comes back as one offered row, not as a basket line: it is drawn in the
    // panel marked «مقترح» and the basket stays exactly as it was until he says yes.
    AI2.suggested = Array.isArray(r.suggested) ? r.suggested.slice(0, 2) : [];
    // كل منتج المساعد بيسميه بيرجع كارت من صف قاعدة البيانات اللي اتلاقى فيه.
    // الكروت مربوطة بالرد بتاعها: رد مالوش اقتراحات بيمسح كروت الرد اللي قبله.
    // كان فيه حاجز بيمنع المسح (عشان نداء تاني لنفس الجملة ما يمسحش الصف)، بس ده خلّى العميل
    // يشوف «مش لاقي الصنف ده» وتحتها ٦ أدوية من سؤال قديم. الرد بيملك كروته.
    const _sug = (r.suggestions || r.results || []);
    AI2.sug = Array.isArray(_sug) ? _sug.slice(0, 12) : [];
    // only the cards he has not seen yet animate in: re-rendering the panel must not replay the row
    AI2.newIds = AI2.sug.map(p => p.product_id).filter(id => !AI2.seen.has(id));
    AI2.sug.forEach(p => AI2.seen.add(p.product_id));
    if (before !== JSON.stringify(cart)) { AI2.history.push(before); if (AI2.history.length > 12) AI2.history.shift(); }
    AI2.log = AI2.log.slice(0, thinkingAt);
    AI2.log.push({ me: true, t: (audio && r.transcript) || clean }, { me: false, t: r.spoken, ui: r.ui || null });
    AI2.lastVoice = r.voice || r.spoken;   // the ear gets the sentence form, the eye gets the lines
    if (AI2.log.length > 14) AI2.log = AI2.log.slice(-14);
    if (r.placed) { cart = { m: null, i: {} }; saveCart(); AI2.token = null; AI2.lastInvoice = null; }
    // the assistant set a delivery address by voice: the phone keeps it too, so checkout shows it
    if (r.address) { addr = r.address; localStorage.addr = r.address; }
    AI2._inflight = null;
    ai2Render(); ai2Speak(ai2SpeakLine(AI2.lastVoice || r.spoken));
    // the assistant can open the screen its answer is about (wallet, orders, the pass)
    if (r.route) setTimeout(() => { try { location.hash = r.route; } catch (e) {} }, 1500);   // the reply stays on screen long enough to read before the screen changes
  } catch (e) {
    clearTimeout(fillerAt);
    // The model could not hear the recording. That is not a network problem and not the customer's fault:
    // hand the ear back to the phone's recogniser, and if this device has none, say so and put the keyboard
    // in front of him. The basket and the conversation are untouched.
    if (e && e.code === 'stt_unavailable') {
      AI2.log = AI2.log.slice(0, thinkingAt);
      if (window.SpeechRecognition || window.webkitSpeechRecognition) {
        AI2.log.push({ me: false, t: 'معلش، هسمعك بمايك الموبايل.' });
        ai2Render();
        ai2StartRecogniser(AI2.handsFree);
        return;
      }
      AI2.log.push({ me: true, t: clean }, { me: false, t: VOICE_TRY_TYPE });
      ai2Render();
      ai2Speak(VOICE_TRY_TYPE);
      setTimeout(() => { try { const q = document.getElementById('a2q'); if (q) { q.scrollIntoView({ block: 'center' }); q.focus(); } } catch (err) {} }, 60);
      return;
    }
    // A server that answered with a 5xx is not a network problem: he reads what happened at our end, in the
    // Worker's own words («الخدمة مشغولة دلوقتي، جرّب تاني بعد شوية» when the D1 allowance is spent), and is
    // never told to check a connection that is fine.
    const msg = e && e.status === 401 ? 'سجّل دخول عشان نكمل، أو اكتب طلبك في الخانة تحت.'
      : (e && e.down ? (e.message || 'الخدمة مشغولة دلوقتي، جرّب بعد شوية.')
      : (e && e.status ? (e.message || 'حصلت مشكلة عندنا، جرّب بعد شوية.')
      : (e && e.timeout ? 'الشبكة بطيئة يا فندم، قولي تاني كمان شوية.' : 'حصلت مشكلة في الشبكة، قولي تاني.')));
    AI2.log = AI2.log.slice(0, thinkingAt);
    AI2.log.push({ me: true, t: clean }, { me: false, t: msg }); ai2Render(); ai2Speak(msg);
  } finally {
    AI2.busy = false;
    // One tap answers one sentence. The mic stays open, but from here the sentence has to be called for
    // by name: that is the hands-free mode, and it is the only place the wake word is needed.
    // One tap answers one sentence and the mic stays open for the next one: the request is whatever he
    // says, with no name in front of it. Only the hands-free mode goes back to waiting for the name.
    if (AI2.oneshot) { AI2.oneshot = false; if (AI2.handsFree) AI2.awake = false; ai2Render(); }
    ai2KeepAwake();
  }
}
// The sentence she says out loud: the answer's first sentence, not the whole invoice read as a list. The
// eye gets the lines and the prices; the ear gets one sentence he can act on.
function ai2SpeakLine(text) {
  const line = String(text || '').replace(/\s+/g, ' ').trim();
  if (!line) return '';
  // A full stop inside a price (13.50) is not the end of the sentence: only punctuation that is not
  // followed by a digit ends the sentence she says out loud.
  const m = line.match(/^[\s\S]*?[.!؟!](?!\d)/);
  const first = (m ? m[0] : line).trim();
  return first.length > 190 ? first.slice(0, 187) + '…' : first;
}
function ai2KeepAwake() { clearTimeout(AI2.quiet); AI2.quiet = setTimeout(() => { if (AI2.handsFree) { AI2.awake = false; ai2Render(); } }, 30000); }

// The microphone, honestly.
//
// Tapping the mic listens to the next sentence and answers it - no wake word. The wake word belongs to
// the hands-free case only, where the mic stays open on its own after that first answer. A customer who
// taps the mic and says "عايز لبن" must get milk, not silence.
//
// Safari on an iPhone is the case to be careful with: the recogniser can be missing, refuse to start,
// or end the moment it starts. When that happens the screen says so in plain Arabic and puts the text
// box in front of him. A listening screen that never answers is the worst thing this page can show.
const MIC_DOWN = 'الميك مش شغال في المتصفح ده، اكتب طلبك';
// Safari on an iPhone is the case: the recogniser there does not do ar-EG, and the model ear is a quota.
// Saying so and putting the keyboard in front of him beats a listening screen that answers nothing.
const VOICE_UNAVAILABLE = 'الصوت مش متاح على الجهاز ده. اكتب طلبك تحت وأنا أنفذه.';
const VOICE_TRY_TYPE = 'الصوت مش متاح دلوقتي. اكتب طلبك تحت وأنا أنفذه.';
// A mic left open in an empty room closes itself after this long, with a plain sentence.
const AI2_SILENT_LIMIT = 15000;
const QUIET_CLOSE = 'قفلت المايك. اضغط المايك لما تحب تتكلم، أو اكتب طلبك تحت.';
// What the ear does when one listening session ends. Pure, so the rule can be proved without a microphone:
//   ignore  - the mic was switched off while it was listening
//   fail    - this browser will not listen at all (three sessions that ended in a blink, nothing heard)
//   quiet   - nothing heard and the mic has been open a long while: close it with a plain sentence
//   restart - a silence ended the session; the screen is still open, so the next session starts by itself
function ai2EarDecision({ armed, heard, sessionMs, quickEnds, sinceHeardMs, limit }) {
  if (!armed) return 'ignore';
  if (!heard && quickEnds >= 3) return 'fail';
  if (!heard && sessionMs != null && sessionMs >= 250 && sinceHeardMs > (limit || AI2_SILENT_LIMIT)) return 'quiet';
  return 'restart';
}
function ai2QuietClose() {
  AI2.armed = false;
  AI2.awake = false;
  AI2.oneshot = false;
  clearTimeout(AI2.relaunch);
  try { AI2.rec && AI2.rec.stop && AI2.rec.stop(); } catch (e) {}
  AI2.rec = null;
  orbSet('idle');
  AI2.log.push({ me: false, t: QUIET_CLOSE });
  if (AI2.log.length > 14) AI2.log = AI2.log.slice(-14);
  ai2Render();
  ai2Speak(QUIET_CLOSE);
}
const MIC_HINT = 'ولو الميك متقفل، اسمح بيه من إعدادات المتصفح.';
function ai2MicFail(message, hint) {
  AI2.micError = message;
  AI2.micHint = hint || null;
  AI2.armed = false;
  AI2.awake = false;
  AI2.oneshot = false;
  try { AI2.rec && AI2.rec.abort && AI2.rec.abort(); } catch (e) {}
  AI2.rec = null;
  orbSet('idle');
  ai2Render();
  setTimeout(() => { try { const q = document.getElementById('a2q'); if (q) { q.scrollIntoView({ block: 'center' }); q.focus(); } } catch (e) {} }, 60);
}
// The ear is chosen here, once: the recording through the model first, the phone's own recogniser (ar-EG in
// Chrome) as the fallback. Both end at the same assistant; the difference is who hears the sentence.
//
// **جيمناي هو اللي يسمع (قرار كيرلس):** التسجيل اللي بيروح لـ/assistant/voice هو المسار الأساسي، لأنه بيسمع
// الجملة كاملة مرة واحدة وبيرجّع الكمية معاها. محرك المتصفح بديل: بيتنادى لو مفيش MediaRecorder، أو لو التسجيل
// نفسه فشل. والاتنين مالهمش علاقة بالتجميع — التجميع بيخص المسار البديل (المتصفح بيقفل الجملة عند أول سكتة).
function ai2Start(handsFree) {
  AI2.micError = null;
  AI2.micHint = null;
  AI2.armed = true;
  AI2.awake = true;
  AI2.handsFree = !!handsFree;
  AI2.oneshot = !handsFree;
  AI2.heard = false;
  AI2.audioTried = false;   // one tap gets one try of the second ear, never a loop
  AI2.heardAt = 0;
  ai2WarmVoice();
  // جيمناي الأول: الصوت بيتبعت كامل لـ/assistant/voice. محرك المتصفح بديل لما مفيش تسجيل متاح.
  if (ai2CanRecord()) { ai2StartRecorder(); return; }
  if (window.SpeechRecognition || window.webkitSpeechRecognition) { ai2StartRecogniser(handsFree); return; }
  ai2MicFail(VOICE_UNAVAILABLE);
}
// A browser can record: that is the first ear, because it sends the whole sentence once instead of one piece
// per pause. It still costs model quota, so it is never used as a retry after the recogniser already worked.
function ai2CanRecord() {
  return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder);
}

// Record, listen for the end of the sentence, send the audio, and answer what it says.
function ai2StartRecorder() {
  orbSet('listening');
  ai2Render();
  navigator.mediaDevices.getUserMedia({ audio: true }).then((stream) => {
    if (!AI2.armed) { stream.getTracks().forEach((t) => t.stop()); return; }
    const mime = (window.MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported('audio/webm;codecs=opus')) ? 'audio/webm;codecs=opus' : '';
    let rec;
    try { rec = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream); }
    catch (e) { stream.getTracks().forEach((t) => t.stop()); ai2StartRecogniser(AI2.handsFree); return; }
    const chunks = [];
    rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
    rec.onstop = () => {
      try { stream.getTracks().forEach((t) => t.stop()); } catch (e) {}
      clearInterval(AI2.vad); clearTimeout(AI2.cap);
      const blob = new Blob(chunks, { type: rec.mimeType || 'audio/webm' });
      if (!AI2.armed) return;
      if (blob.size < 1200) { ai2AfterNoSpeech(); return; }
      ai2Transcribe(blob);
    };
    // A sentence ends when the sound stops: 1.2 s of quiet after speech, and never more than 15 s of it.
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const src = ctx.createMediaStreamSource(stream);
    const an = ctx.createAnalyser(); an.fftSize = 1024; src.connect(an);
    const buf = new Uint8Array(an.fftSize);
    let spokeAt = 0, quietSince = 0;
    AI2.vad = setInterval(() => {
      an.getByteTimeDomainData(buf);
      let peak = 0;
      for (let i = 0; i < buf.length; i++) peak = Math.max(peak, Math.abs(buf[i] - 128));
      const now = Date.now();
      if (peak > 12) { spokeAt = now; quietSince = 0; }
      else if (spokeAt && !quietSince) quietSince = now;
      if (spokeAt && quietSince && now - quietSince > 1200) { try { rec.stop(); } catch (e) {} }
    }, 100);
    AI2.cap = setTimeout(() => { try { rec.stop(); } catch (e) {} }, 15000);
    AI2.recorder = rec;
    AI2.audioCtx = ctx;
    try { rec.start(); } catch (e) { try { rec.stop(); } catch (e2) {} ai2StartRecogniser(AI2.handsFree); }
  }).catch(() => {
    // The microphone was refused: the phone's own recogniser may still have permission of its own.
    ai2StartRecogniser(AI2.handsFree);
  });
}

// The audio goes to the Worker, which sends it to Gemini and returns the sentence as it was said.
async function ai2Transcribe(blob) {
  AI2.busy = true; orbSet('thinking'); ai2Render();
  try {
    const audio = await new Promise((res, rej) => {
      const fr = new FileReader();
      fr.onload = () => res(String(fr.result).split(',')[1] || '');
      fr.onerror = rej;
      fr.readAsDataURL(blob);
    });
    // One request: the recording goes straight to the assistant, which hears it and answers. No /stt step.
    AI2.busy = false;
    await ai2Say('', null, true, { data: audio, mime: blob.type || 'audio/webm' });
  } catch (e) {
    AI2.busy = false;
    AI2.audioTried = true;
    // The recording could not be sent: the phone's recogniser is the next ear, the keyboard after it.
    if (window.SpeechRecognition || window.webkitSpeechRecognition) { ai2StartRecogniser(AI2.handsFree); return; }
    ai2MicFail(VOICE_UNAVAILABLE);
  }
}

// Nothing was said, or what was said could not be read: keep the mic open and ask, rather than sit silent.
function ai2AfterNoSpeech() {
  AI2.busy = false;
  AI2.armed = true;
  orbSet('listening');
  ai2Render();
  AI2.log.push({ me: false, t: 'مسمعتش حاجة. اضغط المايك وقول طلبك تاني، أو اكتبه تحت.' });
  if (AI2.log.length > 14) AI2.log = AI2.log.slice(-14);
  ai2Render();
}

// ── تجميع المقاطع ───────────────────────────────────────────────────────────────
// المتعرّف بيقفل الجملة عند أول سكتة: «هات لبن» و«وسكر» كانوا بيرجعوا مقطعين، والطلب بيتقسم على نداءين
// والكمية بتضيع في التاني. العرض بيتحدّث مع كل مقطع، والإرسال بيستنى سكوت ١٣٠٠ مللي — نفس الجملة، نداء واحد.
// العرض مفصول عن الإرسال: ai2Draft بترسم بس، وai2Say هي اللي بتبعت.
const AI2_JOIN_MS = 1300;
function ai2Draft(text) {
  const line = String(text || '').replace(/\s+/g, ' ').trim();
  AI2.draft = line;
  const last = AI2.log[AI2.log.length - 1];
  if (last && last.draft) last.t = line || '…';
  else AI2.log.push({ me: true, t: line || '…', draft: true });
  ai2Render();
}
function ai2DraftClear() {
  AI2.draft = '';
  if (AI2.log.length && AI2.log[AI2.log.length - 1].draft) AI2.log.pop();
  ai2Render();
}
function ai2Queue(text) {
  const add = String(text || '').replace(/\s+/g, ' ').trim();
  if (!add) return;
  AI2.sayBuf = [AI2.sayBuf, add].filter(Boolean).join(' ');
  ai2Draft(AI2.sayBuf);
  clearTimeout(AI2.sayTimer);
  AI2.sayTimer = setTimeout(() => ai2Flush(0), AI2_JOIN_MS);
}
function ai2Flush(tries) {
  const text = String(AI2.sayBuf || '').trim();
  if (!text) { ai2DraftClear(); return; }
  // الرد اللي قبله لسه شغال: الجملة بتستنى دورها، مش بتضيع
  if (AI2.busy && tries < 6) { AI2.sayTimer = setTimeout(() => ai2Flush(tries + 1), 400); return; }
  AI2.sayBuf = '';
  ai2DraftClear();
  ai2Say(text);
}

function ai2StartRecogniser(handsFree) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) { if (ai2CanRecord()) { ai2StartRecorder(); return; } ai2MicFail(VOICE_UNAVAILABLE); return; }
  ai2WarmVoice();               // a tap is the only moment iOS lets the first utterance out
  AI2.micError = null;
  AI2.micHint = null;
  AI2.armed = true;
  // awake here is what removes the wake word: the next sentence is taken as it comes
  AI2.awake = true;
  AI2.handsFree = !!handsFree;
  AI2.oneshot = !handsFree;
  AI2.heard = false;
  let startedAt = 0;
  const rec = new SR(); rec.lang = 'ar-EG'; rec.continuous = !!(handsFree); rec.interimResults = true;
  // The recogniser in Chrome is not continuous: it ends on its own after a couple of seconds of quiet, with
  // `no-speech`, and a customer who taps the mic and takes a breath before speaking got a closed mic. While
  // the screen is open and the mic is on, the ear keeps listening: silence ends one session and starts the
  // next, quietly, with nothing said about it. Only a real refusal (no permission, no Arabic, no microphone)
  // is a message, and a long silence closes the mic with a plain sentence, not an error.
  const startedAll = Date.now();
  let quickEnds = 0;
  const restart = (delay) => {
    if (!AI2.armed) return;
    clearTimeout(AI2.relaunch);
    AI2.relaunch = setTimeout(() => {
      if (!AI2.armed) return;
      try { rec.start(); } catch (e) { AI2.relaunch = setTimeout(() => { try { if (AI2.armed) rec.start(); } catch (e2) { ai2MicFail(MIC_DOWN); } }, 500); }
    }, delay == null ? 250 : delay);
  };
  rec.onresult = ev => {
    ai2BargeIn();
    let fin = '', mid = '';
    for (let i = ev.resultIndex; i < ev.results.length; i++) {
      const alt = ev.results[i] && ev.results[i][0];
      if (!alt) continue;
      if (ev.results[i].isFinal) fin += alt.transcript + ' ';
      else mid += alt.transcript + ' ';
    }
    if (fin.trim()) { AI2.heard = true; AI2.heardAt = Date.now(); ai2Queue(fin); return; }
    // نص لسه بيتقال: بيتكتب على الشاشة بس، ومش بيتبعت
    if (mid.trim()) ai2Draft([AI2.sayBuf, mid.replace(/\s+/g, ' ').trim()].filter(Boolean).join(' '));
  };
  rec.onstart = () => { startedAt = Date.now(); orbSet('listening'); };
  rec.onerror = ev => {
    const e = (ev && ev.error) || '';
    // Silence is not an error: the session ends and the next one starts by itself.
    if (e === 'no-speech' || e === 'aborted') return;
    // This browser will not listen in Arabic: the recording through the model is the second ear, once.
    if (e === 'language-not-supported' || e === 'not-allowed' || e === 'service-not-allowed') {
      if (ai2CanRecord() && !AI2.audioTried) { AI2.audioTried = true; ai2StartRecorder(); return; }
      ai2MicFail(VOICE_UNAVAILABLE);
      return;
    }
    if (e === 'audio-capture') ai2MicFail(MIC_DOWN);
    else if (e === 'network') ai2MicFail(MIC_DOWN);
  };
  rec.onend = () => {
    if (!AI2.armed) return;
    const sessionMs = startedAt ? Date.now() - startedAt : null;
    // A session that ends in a blink, over and over, is a browser that will not listen at all (Safari on an
    // iPhone is the case). That is not silence, and it is the only thing here that earns a message.
    if (sessionMs != null && sessionMs < 250 && !AI2.heard) quickEnds += 1; else quickEnds = 0;
    const next = ai2EarDecision({
      armed: AI2.armed, heard: AI2.heard, sessionMs, quickEnds,
      sinceHeardMs: Date.now() - (AI2.heardAt || startedAll),
    });
    if (next === 'ignore') return;
    if (next === 'fail') { ai2MicFail(VOICE_UNAVAILABLE); return; }
    if (next === 'quiet') { ai2QuietClose(); return; }
    restart(250);
  };
  try { rec.start(); AI2.rec = rec; orbSet('listening'); ai2Render(); } catch (e) { ai2MicFail(MIC_DOWN); }
}
function ai2Stop() { AI2.armed = false; AI2.awake = false; AI2.oneshot = false; clearTimeout(AI2.relaunch); try { AI2.rec && AI2.rec.stop(); } catch (e) {} AI2.rec = null;
  clearInterval(AI2.vad); clearTimeout(AI2.cap);
  try { AI2.recorder && AI2.recorder.state === 'recording' && AI2.recorder.stop(); } catch (e) {}
  AI2.recorder = null;
  try { AI2.audioCtx && AI2.audioCtx.close(); } catch (e) {} AI2.audioCtx = null; try { window.speechSynthesis.cancel(); } catch (e) {} orbSet('idle'); ai2Render(); }

// One line of the invoice is a product card in the conversation: the photo, the name, what it costs,
// and what comes back on it. Same numbers the invoice totals are built from, never a separate guess.
function v2Line(l) {
  const por = !!l.price_on_request;
  const price = por ? t('السعر عند الطلب', 'Price on request') : fmt(l.line);
  const cbc = por ? 0 : (l.cb > 0 ? l.cb : cashbackChip(l, l.line));
  const cb = cbc > 0 ? `<span class="v2cb">${fmt(cbc)} ${t('كاش باك', 'cashback')}</span>` : '';
  // The deploy carries no /img/grocery.jpg, and Pages answers a missing file with the app shell and a
  // 200, so that fallback painted a broken photo box on every line. The placeholder that ships is used.
  const photo = esc(l.image_url || fbFor(l.merchant_id || l.merchant));
  // the unit only when the name does not already carry it: "لبن كامل الدسم · لتر", never "1 كيلو · 1 كيلو"
  const nm = cleanNm(l.name || '');
  const unitWord = (!por && l.unit && !nm.includes(String(l.unit).trim())) ? l.unit : null;
  const unit = [l.variant, unitWord].filter(Boolean).join(' · ');
  return `<div class="v2line">
    <div class="v2photo"><img src="${photo}" alt="" loading="lazy" onerror="imgFail(this,'${esc(String(l.merchant_id || l.merchant || ''))}')"></div>
    <div class="v2grow">
      <div class="v2name"><span class="bcheck">✓</span>${esc(l.name)}${l.variant ? ' · ' + esc(l.variant) : ''}</div>
      ${unit || l.qty ? `<div class="v2sub">${esc(unit)}${unit ? ' · ' : ''}${AR(l.qty)} ${t('قطعة', 'pcs')}</div>` : ''}
      <div class="v2price"><b>${price}</b>${cb}</div>
    </div></div>`;
}

// Tapping a card says the product's own name, so the assistant answers exactly as if he had spoken it:
// the weight question, the size choice, the alternatives all still happen through one path.
// **تصحيح بلمسة (٢٤ ديسمبر).** النص اللي المساعد سمعه بيتعرض زي ما اتسمع في فقاعة العميل (نص التسجيل
// نفسه، مش اللي اتخمّن). الزرار بيرجّعه للخانة زي ما هو، فالعميل يصلّح كلمة واحدة ويبعتها — بدل ما يعيد
// الجملة كلها من الأول. مابيبعتش حاجة لوحده: التعديل بيحصل قدامه.
if (typeof window !== 'undefined') {
  window.ai2FixHeard = () => {
    const last = [...(AI2.log || [])].reverse().find((m) => m.me && !m.draft);
    const heard = String((last && last.t) || '').trim();
    const q = document.getElementById('a2q');
    if (!q || !heard || heard === '…') return;
    q.value = heard;
    try { q.setSelectionRange(heard.length, heard.length); } catch (e) {}
    try { q.scrollIntoView({ block: 'center' }); q.focus(); } catch (e) {}
  };
}
window.ai2Pick = (i, btn) => {
  const p = (AI2.sug || [])[i]; if (!p) return;
  const name = splitName(p.name_ar || p.name).ar || p.name;
  // the tap answers immediately: the card says it went in, then the assistant's own reply takes over
  const card = btn && btn.closest ? btn.closest('.sugcard') : null;
  if (card) {
    card.classList.add('adding');
    if (btn) { btn.textContent = t('اتضاف ✓', 'Added ✓'); btn.disabled = true; }
    setTimeout(() => { if (card) card.classList.add('added'); }, 90);
  }
  AI2.awake = true;              // a tap is him talking: no wake word needed after it
  ai2Say(name, { product_id: p.product_id, merchant_id: p.merchant_id });
};
// An answer drawn as a list: the first line says what this is, each product is one row with its price on
// the left and its cashback in green, and the question stands alone at the end.
function v2Answer(u) {
  const rows = (u.items || []).map(i => `<div class="cl-item">
    <span class="cl-iname">${esc(i.name)}${i.qty ? `<i class="cl-iqty">${esc(i.qty)}</i>` : ''}</span>
    <span class="cl-iside">${i.price ? `<b>${esc(i.price)}</b>` : ''}${(i.cb || cashbackChip(i, i.price_cents) > 0) ? `<span class="cl-icb">${esc(i.cb || fmt(cashbackChip(i, i.price_cents)))}</span>` : ''}</span></div>`).join('');
  return `${u.lead ? `<div class="cl-lead">${esc(u.lead)}</div>` : ''}
    ${rows ? `<div class="cl-items">${rows}</div>` : ''}
    ${u.note ? `<div class="cl-note">${esc(u.note)}</div>` : ''}
    ${u.ask ? `<div class="cl-ask">${esc(u.ask)}</div>` : ''}`;
}
// The shop's cashback rate lives in the manifest, not on the product row: the shelf ships no cashback field at all,
// so a chip that only reads p.cashback_bp can never render. The rate is read from the shop the card belongs to, and
// the page re-renders once the manifest lands so a card already on screen gets its chip too.
let MERCHANT_RATES = null;
try {
  fetch('/data/manifest.json').then(r => r.json()).then(m => {
    MERCHANT_RATES = {};
    for (const x of (m.merchants || [])) MERCHANT_RATES[x.id] = x;
    if (typeof ai2Render === 'function' && window.AI2 && (AI2.sug || []).length) ai2Render();
  }).catch(() => {});
} catch (e) {}
function cbRateOf(p) {
  if (p.show_cashback != null && p.cashback_bp != null) return p;
  return (MERCHANT_RATES && MERCHANT_RATES[Number(p.merchant_id)]) || null;
}
// His rule: the pharmacy (الشفاء) is the one sector that does not show cashback next to the item. Everywhere else
// the chip is drawn, on the invoice line card, on an answer row and on the suggestion card. The rate always comes
// from the shop, because the shelf rows carry no cashback field at all; the sector decides whether it is shown.
function cashbackChip(p, price) {
  const m = cbRateOf(p);
  if (!m || !m.show_cashback || !m.cashback_bp) return 0;
  if (String(m.sector || p.sector || '') === 'pharmacy') return 0;
  return Math.floor((Number(price) || 0) * Number(m.cashback_bp) / 10000);
}
// ── أسئلة المساعد على الشاشة ─────────────────────────────────────────────────────
// ask_choices: سؤال + اختياراته أزرار، والضغط بيقول الاسم فيروح نفس المسار.
// dropped_ask: بند اتسأل عليه ومش لاقي له صنف — بيتعرض بنصه، ومش بيتكرر لو الرد قاله بالفعل.
// multi: تقطيع الجملة المتعددة — كل بند بكميته، وعلامة على اللي مالوش صنف.
function ai2AskBlock() {
  const ac = Array.isArray(AI2.askChoices) ? AI2.askChoices : [];
  const said = (AI2.log || []).filter((m) => !m.me && !m.draft).map((m) => String(m.t || '')).join(' ');
  const dr = (Array.isArray(AI2.droppedAsk) ? AI2.droppedAsk : [])
    .map((d) => String(d || '').trim()).filter((d) => d && !said.includes(d));
  const mu = (Array.isArray(AI2.multi) ? AI2.multi : []).filter((m) => m && (m.q || m.qty));
  if (!ac.length && !dr.length && mu.length < 2) return '';
  const qrows = ac.map((a, ai) => {
    const ch = (a.choices || []).slice(0, 6).map((o, oi) => {
      const nm = o.name_ar || o.name || '';
      const pr = o.price_cents != null ? fmt(Number(o.price_cents)) : (o.price != null ? fmt(Math.round(Number(o.price) * 100)) : '');
      return `<button class="btn sm" type="button" onclick="ai2Choose(${ai},${oi})">${esc(nm)}${pr ? ' · ' + pr : ''}</button>`;
    }).join('');
    const near = (a.nearest || []).slice(0, 4).map((o) => esc(o.name_ar || o.name || '')).filter(Boolean).join(' · ');
    return `<div class="v-rev">
      <div class="v-rev-h"><b>${esc(a.q || '')}</b></div>
      ${ch ? `<div class="row" style="gap:8px;flex-wrap:wrap;margin:6px 0">${ch}</div>` : ''}
      ${near ? `<div class="v-rev-l">${t('أقرب حاجة عندنا','Closest we have')}: <b>${near}</b></div>` : ''}
    </div>`;
  }).join('');
  const drows = dr.map((d) => `<div class="v-rev-l">${esc(d)}</div>`).join('');
  const murows = mu.length >= 2 ? `<div class="v-rev-l">${mu.map((m) => `${esc(m.q || '')}${m.qty ? ' · ' + AR(m.qty) : ''}${m.match ? ' ✓' : ' ؟'}`).join(' · ')}</div>` : '';
  return `<div class="v-cartcard v-review">
    <div class="v-c-head"><span class="v-c-title">${t('محتاج أتأكد من دول','These need your check')}</span></div>
    ${qrows}${drows}${murows}</div>`;
}
// ضغطة على اختيار = الجملة نفسها: الاسم بيتقال للمساعد بنفس مسار الكلام، والمنتج بيتبعت معاه لو معروف.
// في المتصفح بالحرف زي ما هو، وفي Node (اختبارات بتقرا الملف) مابيتنفذش بدل ما يرمي ReferenceError.
if (typeof window !== 'undefined') {
  window.ai2Choose = (ai, oi) => {
    const a = (AI2.askChoices || [])[ai]; if (!a) return;
    const o = (a.choices || [])[oi]; if (!o) return;
    const nm = o.name_ar || o.name || ''; if (!nm) return;
    AI2.awake = true;
    ai2Say(nm, o.product_id ? { product_id: o.product_id, merchant_id: o.merchant_id } : null);
  };
}
function ai2Render() {
  // renderer واحد بس: على #/voice اللي بيرسم الفقاعات هو window.ai2Render في index.html، والدالة دي
  // كانت بترسم .v2-log في نفس العنصر فالكروت بتتولد في مسار والفوم بيظهر من مسار تاني. لو التاني موجود بنسلّمه.
  if (window.ai2Render && window.ai2Render !== ai2Render) { try { window.ai2Render(); return; } catch (e) {} }
  const el = document.getElementById('ai2'); if (!el) return;
  const inv = AI2.lastInvoice;
  el.innerHTML = `
   <div class="v2-state ${AI2.armed ? 'on' : ''}">${AI2.armed ? 'بسمعك، قول طلبك' : 'المساعد جاهز'}<button class="v2-voice" onclick="ai2ToggleMute()" title="${ai2Muted() ? 'الصوت مقفول' : 'الصوت شغال'}">${ai2Muted() ? '🔇' : '🔊'}</button><button class="v2-voice" onclick="ai2ToggleVoice()" title="${ai2VoiceEngine() === 'gemini' ? 'صوت جيميني' : 'صوت الموبايل'}">${ai2VoiceEngine() === 'gemini' ? '🎙️ جيميني' : '📱 الموبايل'}</button></div>
   <div class="v2-log">${AI2.log.map(m => m.ui ? `<div class="cl-msg bot">${v2Answer(m.ui)}</div>` : `<div class="cl-msg ${m.me ? 'me' : 'bot'}">${esc(m.t)}</div>`).join('') || `<div class="cl-msg bot">أهلاً يا فندم. اضغط المايك وقول طلبك، وأنا أجهزه وأقرألك الفاتورة.</div>`}
   ${AI2.opts && AI2.opts.length ? `<div class="row" style="gap:8px;margin:8px 0 2px">${AI2.opts.map(o => `<button class="btn sm" onclick="ai2Say('${esc(o)}',null,true)">${esc(o)}</button>`).join('')}</div>` : ''}
   ${ai2AskBlock()}
   ${AI2.sug && AI2.sug.length ? `<div class="sugrow">${AI2.sug.map((p, i) => {
     const cb = cashbackChip(p, p.price);
     const img = p.image_url || p.image_fallback || '';
     // a card that is new to him rises in, one after the other; a card already on screen just is there
     const fresh = (AI2.newIds || []).includes(p.product_id);
     return `<div class="sugcard${fresh ? ' in' : ''}"${fresh ? ` style="animation-delay:${Math.min(i, 6) * 45}ms"` : ''}>
       <div class="sugimg"><img src="${esc(img || fbFor(p.merchant_id))}" alt="" onerror="imgFail(this,${+p.merchant_id||0})"></div>
       <div class="sugname">${esc(cleanNm(splitName(p.name_ar || p.name).ar || p.name))}</div>
       <div class="sugfoot"><b>${fmt(p.price)}</b>${cb ? `<span class="cb amount">${fmt(cb)}</span>` : ''}</div>
       <button class="sugadd" onclick="ai2Pick(${i},this)">${t('أضف','Add')}</button>
     </div>`; }).join('')}</div>` : ''}</div>
   ${inv && inv.lines && inv.lines.length ? (() => {
     const step = 160, base = 120;
     const open = !!AI2.invOpen;
     const cards = inv.lines.map((l, i) => `<div class="buildcard" style="animation-delay:${base + i * step}ms">${v2Line(l)}</div>`).join('');
     const after = base + inv.lines.length * step + 120;
     if (open && inv.cashback > 0 && window.cashback) setTimeout(() => window.cashback(true), after + 300);
     // the count reads in the unit the shelf uses, one line per product: a kilo of rice and a kilo of sugar
     // are two lines, never one "2 كجم"
     const cs = inv.counts && inv.counts.length ? inv.counts : inv.lines.map(l => ({ name: l.name, qty: l.qty || 1, unit: l.unit || '' }));
     const cnt = cs.length === 1 ? `${AR(cs[0].qty)} ${esc(cs[0].unit || t('قطعة','items'))}`
       : cs.map(c => `<span class="ivl">${esc(c.name)} ${AR(c.qty)} ${esc(c.unit || t('قطعة','items'))}</span>`).join('');
     // The invoice is docked, not floating: a one-line summary that never sits under the cart bar,
     // and the full rows one tap away in their own scroll box.
     return `<div class="card invcard" id="ai2inv">
       <button class="invsum" onclick="ai2InvToggle()">
         <span class="ivt">${t('الفاتورة','Your invoice')}</span><span class="ivn">${cnt}</span>
         <span class="ivtot">${fmt(inv.total)}</span><span class="ivchev">${open ? '▲' : '▼'}</span>
       </button>
       <div class="invbody" ${open ? '' : 'hidden'}>${cards}
     <div class="binv" style="animation-delay:${after}ms">
       <div class="tot b brow"><span>${t('الإجمالي','Total')}</span><span>${fmt(inv.total)}</span>
         <span class="bcoin" style="animation-delay:${after + 140}ms"></span>
         <span class="bcoin" style="animation-delay:${after + 250}ms;inset-inline-end:46px"></span></div>
       ${inv.cashback > 0 ? `<div class="tot cbrow brow" style="animation-delay:${after + 320}ms"><span>${t('كاش باك','Cashback')}</span><span class="ok">${fmt(inv.cashback)}</span>
         <span class="bcoin" style="animation-delay:${after + 440}ms"></span>
         <span class="bcoin" style="animation-delay:${after + 550}ms;inset-inline-end:46px"></span></div>` : ''}
       <div class="sub">${inv.note ? esc(inv.note) : t('قول "تمام ابعت" وأنا أرسلها، أو "شيل التاني" أو "خليه اتنين"','Say "ok send it" and I send it, or "remove the second one" or "make it two"')}</div>
     </div></div></div>`;
   })() : ''}
   ${AI2.consult && AI2.consult.available ? `<a class="btn alt" href="#/consult" style="display:block;text-align:center;text-decoration:none">${t('احجز استشارة دكتور', 'Book a doctor consultation')}${AI2.consult.from ? ' · ' + t('من ', 'from ') + fmt(AI2.consult.from) : ''}</a>` : ''}
   <button id="ai2mic" class="btn ${AI2.armed ? 'alt' : ''}" onclick="${AI2.armed ? 'ai2Stop()' : 'ai2Start()'}">${AI2.armed ? 'اقفل المايك' : '🎙️ افتح المايك'}</button>
   ${AI2.micError
     ? `<div class="sub v2-note" id="ai2micerr" style="color:#b3261e;font-weight:700">${esc(AI2.micError)}</div>${AI2.micHint ? `<div class="sub v2-note">${esc(AI2.micHint)}</div>` : ''}`
     : `<div class="sub v2-note">المايك شغال والتطبيق مفتوح قدامك بس. لو قفلت التطبيق أو خرجت منه، الاستماع بيقف.</div>`}`;
  // the newest reply is the one being read: the panel scrolls itself to the bottom on every render
  const lg = el.querySelector('.v2-log');
  // the newest reply is the one being read: the log goes to the bottom now, and again once the card
  // photos have taken their space, or the cards would land half outside the visible area
  const toBottom = () => { if (lg) lg.scrollTop = lg.scrollHeight; };
  toBottom();
  requestAnimationFrame(toBottom);
  if (lg) lg.querySelectorAll('img').forEach(im => { if (!im.complete) im.addEventListener('load', toBottom, { once: true }); });
  // the card row opens at its first card: in RTL that is the right edge, offset zero
  const row = el.querySelector('.sugrow');
  if (row) { row.scrollLeft = 0; row.scrollTo({ left: 0, behavior: 'auto' }); }
  // nothing may hide behind the cart bar and the nav: the last block on screen is what we keep clear
  const tail = document.getElementById('ai2mic') || document.getElementById('ai2inv') || lg;
  if (tail) { const r = tail.getBoundingClientRect(), room = window.innerHeight - 168; if (r.bottom > room) window.scrollBy(0, r.bottom - room); }
  // the invoice is the thing to watch: she steps into the corner, leans toward each card as it
  // lands, nods when it is confirmed, and comes back to full size when she speaks again
  if (inv && inv.lines && inv.lines.length) {
    if (window.charCompact) window.charCompact(true);

    requestAnimationFrame(() => {
      const ch = document.querySelector('.char:not(.mini)');
      el.querySelectorAll('.buildcard').forEach((c, i) => setTimeout(() => {
        if (ch) {
          const cb = c.getBoundingClientRect(), hb = ch.getBoundingClientRect();
          const dx = Math.max(-1, Math.min(1, (cb.left + cb.width / 2 - (hb.left + hb.width / 2)) / 220));
          const dy = Math.max(-1, Math.min(1, (cb.top + cb.height / 2 - (hb.top + hb.height / 2)) / 260));
          if (window.charLook) window.charLook(dx, dy);
        }
        if (window.charNod) window.charNod();
      }, 120 + i * 160));
    });
  } else {
    if (window.charCompact) window.charCompact(false);
    if (window.charLook) window.charLook(0, 0);
  }
}

// Capture helper: drives the same renderer with a sample invoice, so the animation can be filmed
// without a microphone. The real flow fills AI2.lastInvoice from /assistant/voice and renders identically.
window.ai2Demo = inv => { AI2.lastInvoice = inv; ai2Render(); };
// The confirm the customer actually taps. It posts the prepared order's token - never a spoken word - and the
// reason stays on screen when the server stops it: the price moved, the shelf ran out, the token expired.
window.ai2ConfirmIntent = async (btn) => {
  const it = AI2.intent; if (!it || !it.id) return;
  const label = btn && btn.textContent;
  if (btn) { btn.disabled = true; btn.textContent = t('بأكد…','Confirming…'); }
  try {
    const r = await api('/orders/confirm', { method: 'POST', body: { intent_id: it.id, items: ai2CartPayload().items,
      address: (typeof addr === 'string' && addr.trim()) ? addr.trim() : undefined } });
    const order = r && r.order;
    const number = order && typeof order.public_id === 'string' ? order.public_id.trim() : '';
    if (!r || r.error || r.ok === false || !order || !Number.isSafeInteger(order.id) || order.id < 1 || !number ||
        !['placed', 'confirmed', 'packed', 'out_for_delivery', 'delivered'].includes(order.status)) {
      throw new Error(t('مقدرناش نتأكد إن الطلب اتسجل. راجع طلباتك قبل ما تحاول تاني.', 'We could not verify the order. Check your orders before trying again.'));
    }
    AI2.intent = null; AI2.intentNote = null;
    cart = { m: null, i: {} }; saveCart(); if (typeof cartBar === 'function') cartBar();
    AI2.log.push({ me: false, t: `${t('تم الطلب','Order placed')} ✅ ${number}` });
    if (AI2.log.length > 14) AI2.log = AI2.log.slice(-14);
    ai2Render();
    if (typeof ai2Speak === 'function') ai2Speak(t('تم الطلب، رقم ','Order placed, number ') + number);
  } catch (e) {
    const why = String((e && e.message) || '').trim() || t('مش عارف أأكد دلوقتي','Could not confirm right now');
    AI2.intentNote = why;
    // A stopped confirm is dead on the server too: it has to be read back and confirmed again.
    if (e && ['price_changed', 'cart_changed', 'stock', 'gone', 'expired', 'cancelled', 'not_yours'].includes(e.rule)) AI2.intent = null;
    if (btn) { btn.disabled = false; btn.textContent = label || t('أكد الطلب','Confirm the order'); }
    ai2Render();
  }
};
// Going back or closing: the token dies with the screen, so a later stray tap cannot place an order nobody sees.
window.ai2DropIntent = async () => {
  const it = AI2.intent;
  AI2.intent = null; AI2.intentNote = null; ai2Render();
  if (it && it.id) { try { await api('/orders/intent/cancel', { method: 'POST', body: { intent_id: it.id } }); } catch (e) {} }
};
// the invoice summary opens and closes the full rows; the choice survives renders
window.ai2InvToggle = () => { AI2.invOpen = !AI2.invOpen; ai2Render(); };
// The mic buttons on the voice screen call this. A tap starts listening; a tap while listening cancels it.
window.ai2Toggle = () => { if (AI2.armed) ai2Stop(); else ai2Start(false); };
