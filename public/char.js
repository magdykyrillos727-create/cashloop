/* Cash Loop assistant character. Two approved stills: v2 (idle/listening/thinking/speaking)
   and v3 (cashback, coin in her hands).
   - no mouth animation: the stills are photographs, and a warped jaw reads as a broken face. Speech
     is carried by the text and the voice; she stays calm, blinks, breathes and leans
   - the head leans toward whatever card is being read (the stills are photographs, so the pupils
     cannot move - the lean is what shows attention)
   - she nods each time an invoice line lands
   - while the invoice is on screen she shrinks into the corner so the invoice is what you watch
   The assistant re-renders its page, so the character re-mounts itself and keeps its state. */
(function () {
  // The character is the owner's own clip, served by this app so it cannot 404 elsewhere. The name is the
  // only thing that changes when a new clip arrives: /img/char/cl-<name>.mp4 with cl-<name>.jpg as its
  // still. The still is also the fallback, so a phone that refuses the video still shows her, not a mark.
  var CLIP = window.CHAR_CLIP || 'idle';
  var HTML = '<span class="glow"></span>'
    + '<span class="art"><span class="artin">'
    + '<video id="v2" class="clip" src="/img/char/cl-' + CLIP + '.mp4" poster="/img/char/cl-' + CLIP + '.jpg" autoplay muted loop playsinline preload="auto"></video>'
    + '<img id="v3" class="still" src="/img/char/cl-' + CLIP + '.jpg" alt="" hidden>'
    + '</span></span>'
    + '<span class="ph" aria-hidden="true"><svg viewBox="0 0 120 120" fill="none">'
    + '<circle cx="60" cy="60" r="31" fill="#ffffff" fill-opacity="0.13" stroke="#ffffff" stroke-opacity="0.5" stroke-width="2.4"/>'
    + '<circle cx="50" cy="55" r="3.8" fill="#ffffff" fill-opacity="0.92"/><circle cx="70" cy="55" r="3.8" fill="#ffffff" fill-opacity="0.92"/>'
    + '<path d="M50 69c3.4 3.8 6.5 5.4 10 5.4s6.6-1.6 10-5.4" stroke="#ffffff" stroke-opacity="0.9" stroke-width="2.6" stroke-linecap="round"/>'
    + '</svg></span>'
    + '<span class="lid l"></span><span class="lid r"></span><span class="coin"></span>';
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
      if (!el.dataset.mounted) {
        el.innerHTML = HTML; el.dataset.mounted = '1'; el.classList.add('blink');
        // the stills are big image files: when they are missing the panel must show the mark, never a broken-image box
        // A clip that will not play falls back to the still of the same character, never to a placeholder.
        var vid = el.querySelector('video');
        var still = el.querySelector('img.still');
        if (vid) {
          var noClip = function () { vid.hidden = true; if (still) still.hidden = false; };
          vid.addEventListener('error', noClip);
          if (vid.readyState === 0) setTimeout(function () { if (vid.readyState === 0 && vid.error) noClip(); }, 2500);
        }
        el.querySelectorAll('img').forEach(function (im) {
          var miss = function () { el.classList.add('noart'); };
          im.addEventListener('error', miss);
          if (im.complete && im.naturalWidth === 0) miss();
        });
      }
      paint(el);
    });
  }

  // no mouth animation: the stills are photographs and a warped jaw reads as a broken face.
  // speech is carried by the text and the voice; she stays calm, blinks and leans.
  window.charMouth = function () {};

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
  // the character gets its own strip instead of floating over the page: the invoice must never be
  // covered by her, on any screen height
  window.charDock = function (host) {
    var el = document.querySelector('.char:not(.mini)');
    if (!el) return;
    var home = el.parentElement;
    if (host) { if (el.parentElement !== host) host.appendChild(el); el.classList.add('docked'); }
    else {
      el.classList.remove('docked');
      var wrap = document.querySelector('.orbwrap');
      if (wrap && el.parentElement !== wrap) wrap.insertBefore(el, wrap.firstChild);
    }
  };
  window.cashback = function (on) {
    clearTimeout(cashTimer); cashOn = !!on; mount(); paintAll();
    if (cashOn) cashTimer = setTimeout(function () { cashOn = false; paintAll(); }, 4200);
  };

  var obs = new MutationObserver(function () { mount(); });
  function boot() { mount(); obs.observe(document.body, { childList: true, subtree: true }); }
  if (document.readyState !== 'loading') boot(); else document.addEventListener('DOMContentLoaded', boot);
})();
