/* Cash Loop assistant character. Two approved stills: v2 (idle/listening/thinking/speaking)
   and v3 (cashback, coin in her hands).
   - the mouth is driven by the speech itself (word-boundary events from the voice engine), so it
     opens while she is making sound and closes in the gaps; silence leaves it closed
   - the head leans toward whatever card is being read (the stills are photographs, so the pupils
     cannot move - the lean is what shows attention)
   - she nods each time an invoice line lands
   - while the invoice is on screen she shrinks into the corner so the invoice is what you watch
   The assistant re-renders its page, so the character re-mounts itself and keeps its state. */
(function () {
  var HTML = '<span class="glow"></span>'
    + '<span class="art"><span class="artin">'
    + '<img id="v2" src="/img/char/v2.png" alt="">'
    + '<img id="v3" src="/img/char/v3.png" alt="">'
    + '</span></span>'
    + '<span class="lid l"></span><span class="lid r"></span><span class="mouth"></span><span class="coin"></span>';
  var cur = 'idle', cashOn = false, cashTimer = null, compact = false;

  function all() { return Array.prototype.slice.call(document.querySelectorAll('.char:not(.mini)')); }
  function paint(el) {
    el.classList.remove('listen', 'speak', 'think', 'cash');
    if (cur === 'listening') el.classList.add('listen');
    else if (cur === 'speaking') el.classList.add('speak');
    else if (cur === 'thinking') el.classList.add('think');
    if (cashOn) el.classList.add('cash');
    el.classList.toggle('compact', compact);
  }
  function paintAll() { all().forEach(paint); }
  function mount() {
    all().forEach(function (el) {
      if (!el.dataset.mounted) { el.innerHTML = HTML; el.dataset.mounted = '1'; el.classList.add('blink'); }
      paint(el);
    });
  }

  /* mouth: a level that decays, fed by the voice engine's word events */
  var m = 0, rafOn = false, lastT = 0;
  function tick(ts) {
    var dt = Math.min(90, ts - (lastT || ts)); lastT = ts;
    m = Math.max(0, m - dt / 120);
    all().forEach(function (el) { el.style.setProperty('--m', m.toFixed(3)); });
    if (m > 0.004) requestAnimationFrame(tick);
    else { rafOn = false; lastT = 0; all().forEach(function (el) { el.style.setProperty('--m', '0'); }); }
  }
  window.charMouth = function (v) {
    v = +v || 0;
    if (v <= 0) { m = 0; return; }
    m = Math.max(m, v);
    if (!rafOn) { rafOn = true; lastT = 0; requestAnimationFrame(tick); }
  };

  window.setChar = function (state) { cur = state || 'idle'; mount(); };
  window.charLook = function (x, y) {
    all().forEach(function (el) { el.style.setProperty('--lx', (+x || 0).toFixed(2)); el.style.setProperty('--ly', (+y || 0).toFixed(2)); });
  };
  window.charNod = function () {
    all().forEach(function (el) {
      el.classList.remove('nod'); void el.offsetWidth; el.classList.add('nod');
      setTimeout(function () { el.classList.remove('nod'); }, 700);
    });
  };
  window.charCompact = function (on) { compact = !!on; paintAll(); };
  window.cashback = function (on) {
    clearTimeout(cashTimer); cashOn = !!on; mount(); paintAll();
    if (cashOn) cashTimer = setTimeout(function () { cashOn = false; paintAll(); }, 4200);
  };

  var obs = new MutationObserver(function () { mount(); });
  function boot() { mount(); obs.observe(document.body, { childList: true, subtree: true }); }
  if (document.readyState !== 'loading') boot(); else document.addEventListener('DOMContentLoaded', boot);
})();
