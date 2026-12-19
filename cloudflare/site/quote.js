// One fresh server quote for the current basket, shared by the drawer and Live.
(function () {
  const maxAge = 30_000, debounce = 60, timeout = 5_000;
  const identity = () => [localStorage.getItem('cl_token') || localStorage.getItem('token') || '', window.__DEVICE || ''];
  const keyFor = (items, wallet) => JSON.stringify([identity(), !!wallet, items.map(l => [l.merchant_id, l.product_id, l.variant_id || 0, Number(l.qty)].join(':')).sort()]);
  const entries = new Map(), listeners = new Set();
  const notify = () => { for (const fn of listeners) fn(); };
  let current = null, timer = null;
  const invalidate = () => { clearTimeout(timer); entries.clear(); current = null; notify(); };
  function select(items, wallet) {
    const key = keyFor(items, wallet);
    if (current?.key === key) return current;
    if (entries.size >= 10 && !entries.has(key)) entries.delete(entries.keys().next().value);
    current = entries.get(key) || { key, items, wallet, quote: null, at: 0, pending: null };
    entries.set(key, current);
    return current;
  }
  const fresh = e => e?.quote && Date.now() - e.at < maxAge ? e.quote : null;
  function store(e, quote) { e.quote = quote; e.at = Date.now(); notify(); return quote; }
  function fetchQuote(e) {
    if (e.pending) return e.pending;
    const [token, device] = identity();
    const ctl = new AbortController(), guard = setTimeout(() => ctl.abort(), timeout);
    const headers = { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}), ...(device ? { 'x-device-id': device } : {}) };
    e.pending = (async () => {
      try {
        const r = await fetch((window.__API_BASE || 'https://cashloop-api.cashloop.workers.dev') + '/api/quote', {
          method: 'POST', headers, signal: ctl.signal, body: JSON.stringify({ items: e.items, use_wallet: !!e.wallet }),
        });
        const q = await r.json().catch(() => ({}));
        if (!r.ok || !Array.isArray(q.stores) || q._local || !Number.isSafeInteger(q.cash_to_pay)) {
          throw Object.assign(new Error('مش قادرين نجيب أسعار السلة دلوقتي.'), { status: r.status });
        }
        if (entries.get(e.key) === e && keyFor(e.items, e.wallet) === e.key) store(e, q);
        return q;
      } catch (error) { e.quote = null; notify(); throw error; }
      finally { clearTimeout(guard); e.pending = null; }
    })();
    return e.pending;
  }
  window.basketQuote = {
    key: keyFor,
    invalidate,
    onUpdate(fn) { listeners.add(fn); },
    remaining(items, wallet) { const e=entries.get(keyFor(items,wallet)); return fresh(e) ? Math.max(1,maxAge-(Date.now()-e.at)) : 0; },
    peek(items, wallet) { const key = keyFor(items, wallet); return fresh(entries.get(key)); },
    get(items, wallet, force = false) {
      clearTimeout(timer);
      if (!items.length) return Promise.resolve(null);
      const e = select(items, wallet);
      if (force) e.quote = null;
      return (!force && fresh(e)) || fetchQuote(e);
    },
    warm(items, wallet) {
      clearTimeout(timer);
      const e = select(items, wallet);
      if (!items.length) { invalidate(); return; }
      if (e.pending || fresh(e)) return;
      // The entry is what was warmed, not "the last thing selected": opening the invoice selects the same entry
      // again, and comparing against `current` meant a warm fired and then threw its request away - the drawer
      // opened with no price at all. The entry is still the same object unless the cache was invalidated.
      timer = setTimeout(() => { if (entries.get(e.key) === e) void fetchQuote(e).catch(() => {}); }, debounce);
    },
  };
})();
