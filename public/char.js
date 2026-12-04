/* Cash Loop assistant character. Two approved stills: v2 (idle/listening/thinking/speaking)
   and v3 (cashback, coin in her hands). setChar() drives it from the assistant's ORB state.
   The assistant re-renders its page, so the character re-mounts itself and keeps its state. */
(function () {
  var HTML = '<span class="glow"></span>'
    + '<img id="v2" src="/img/char/v2.png" alt="">'
    + '<img id="v3" src="/img/char/v3.png" alt="">'
    + '<span class="lid l"></span><span class="lid r"></span><span class="mouth"></span><span class="coin"></span>';
  var cur = 'idle', cashOn = false, cashTimer = null;

  function paint(el) {
    el.classList.remove('listen', 'speak', 'think', 'cash');
    if (cur === 'listening') el.classList.add('listen');
    else if (cur === 'speaking') el.classList.add('speak');
    else if (cur === 'thinking') el.classList.add('think');
    if (cashOn) el.classList.add('cash');
  }
  function paintAll() { document.querySelectorAll('.char:not(.mini)').forEach(paint); }
  function mount() {
    document.querySelectorAll('.char:not(.mini)').forEach(function (el) {
      if (!el.dataset.mounted) { el.innerHTML = HTML; el.dataset.mounted = '1'; el.classList.add('blink'); }
      paint(el);
    });
  }
  window.setChar = function (state) { cur = state || 'idle'; mount(); };
  window.cashback = function (on) {
    clearTimeout(cashTimer);
    cashOn = !!on;
    mount(); paintAll();
    if (cashOn) cashTimer = setTimeout(function () { cashOn = false; paintAll(); }, 4200);
  };

  var obs = new MutationObserver(function () { mount(); });
  function boot() { mount(); obs.observe(document.body, { childList: true, subtree: true }); }
  if (document.readyState !== 'loading') boot(); else document.addEventListener('DOMContentLoaded', boot);
})();
