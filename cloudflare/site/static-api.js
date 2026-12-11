/* Cashloop static preview API: serves the catalogue, shelves and instant search from static files.
   The app's own screens run unchanged; only its /api calls are answered here. */
(function(){
const IMG_BASE = window.__IMG_BASE || '';   // '' = images served from this site, or an absolute origin
const origFetch = window.fetch.bind(window);
const cache = new Map();
// A file that fails once must not stay failed for the rest of the session: the failure is dropped from the
// cache so the next ask goes back to the network, and `fresh` asks for a copy no cache has seen.
const j = async (u, fresh) => {
  const key = fresh ? u + (u.includes('?') ? '&' : '?') + 'cb=' + Date.now() : u;
  if(cache.has(key)) return cache.get(key);
  const p = origFetch(key).then(r => { if(!r.ok) throw new Error(u+' '+r.status); return r.json(); });
  cache.set(key, p);
  p.catch(() => cache.delete(key));
  return p;
};
const manifestP = j('/data/manifest.json');
// The spellings we wrote down ourselves, one per product. Only this list may produce a "did you mean".
const aliasesP = j('/data/aliases.json').catch(() => []);
const norm = s => String(s||'').toLowerCase()
  .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g,'')
  .replace(/[\u0623\u0625\u0622\u0671]/g,'\u0627')
  .replace(/\u0649/g,'\u064A').replace(/\u0629/g,'\u0647')
  .replace(/\u0624/g,'\u0648').replace(/\u0626/g,'\u064A')
  .replace(/[^\w\u0621-\u064A0-9]+/g,' ').trim();
// Letters do not have to match exactly. The owner's rule: «طبق القاعدة على الكتالوج كله في كل الأقسام».
// The same folding the Worker uses, so the shelf and the assistant agree: a leading ال is grammar, the long
// vowels ي و move, and the look-alike letters س ش ص and ض ت ط are folded together. It only proposes rows;
// nothing here decides that one product is another.
const loose = s => norm(s).split(' ')
  .map(w=>(w.length>3 && w.indexOf('ال')===0)?w.slice(2):w).join(' ')
  .replace(/[\u064A\u0648]/g,'')
  .replace(/[\u0634\u0635]/g,'\u0633')
  .replace(/[\u0636\u062A]/g,'\u0637');

const resp = (body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store'}});
const img = u => { if(!u) return u; return (IMG_BASE && u.startsWith('/img/')) ? IMG_BASE+u : u; };
// Photos are served with a version tag. A phone that loaded a photo while the asset store was still answering
// 500 for it keeps that answer for the address it asked for; a different address is a different cache entry,
// so the tag is what makes a phone that was already open pick the working copy up.
const IMG_V = '?v=2';
const bust = u => (u && String(u).indexOf('/img/') === 0) ? u + IMG_V : u;
const fix = p => { const q=Object.assign({},p); q.image_url=bust(img(p.image_url)); q.image_fallback=bust(img(p.image_fallback)); return q; };

async function idxChar(mid, ch, fresh){
  const hex = ch.codePointAt(0).toString(16);
  try { return await j(`/data/idx/${mid}/${hex}.json`, fresh); } catch(e){ return null; }
}
async function searchIds(tokens, fresh){
  const man = await manifestP;
  const chars = [...new Set(tokens.map(t=>t[0]))];
  let acc = null;
  for(const tok of tokens){
    // a whole word that is the query beats a word that merely starts with it:
    // searching "لبن" must find milk before "خبز لبناني".
    const exact = new Set(), pref = new Set();
    for(const m of man.merchants){
      const mp = await idxChar(m.id, tok[0]);
      if(!mp) continue;
      for(const k in mp){
        if(k===tok){ for(const id of mp[k]) exact.add(id); }
        else if(k.startsWith(tok)){ for(const id of mp[k]) pref.add(id); }
      }
    }
    const set = new Set([...exact, ...[...pref].filter(x=>!exact.has(x))]);
    acc = acc===null ? set : new Set([...acc].filter(x=>set.has(x)));
    if(!acc.size) break;
  }
  return acc ? [...acc] : [];
}
async function loadProds(ids, limit, fresh){
  const man = await manifestP; const NB = man.buckets;
  const take = ids.slice(0, limit);
  const buckets = [...new Set(take.map(i=>i%NB))];
  const maps = await Promise.all(buckets.map(b=>j(`/data/p/${b}.json`, fresh)));
  const all = Object.assign({}, ...maps);
  return take.map(i=>all[String(i)]).filter(Boolean);
}
// A whole word equal to the query ranks first, then a word starting with it, then a
// match inside a word. Within a tier, the earlier the word the better, then the shorter name.
function rankFn(nq){
  const sc = s => {
    const w = s.split(' ');
    const i = w.findIndex(x=>x===nq); if(i>=0) return [0,i,s.length];
    const j = w.findIndex(x=>x.startsWith(nq)); if(j>=0) return [1,j,s.length];
    return [2,s.indexOf(nq),s.length];
  };
  return (a,b)=>{
    const A=sc(norm(a.name_ar||a.name)), B=sc(norm(b.name_ar||b.name));
    return A[0]-B[0] || A[1]-B[1] || A[2]-B[2];
  };
}
async function doSearch(q){
  // Search answers or it says nothing was found - it never hands the screen an error. A shard that will not
  // load is asked for once more past every cache, and if it still will not come, the answer is an empty list
  // rather than a failure the customer has to read.
  try { return await searchOnce(q, false); }
  catch(e) {
    try { return await searchOnce(q, true); } catch(_) { return { products: [], stores: [], soft: true }; }
  }
}
async function searchOnce(q, fresh){
  const man = await manifestP;
  const tokens = norm(q).split(' ').filter(t=>t.length>=1);
  const stores = man.merchants.filter(m=>norm(m.name).includes(norm(q)) || norm(m.sector_ar||'').includes(norm(q)));
  if(!tokens.length) return {products:[],stores};
  const ids = await searchIds(tokens, fresh);
  // The results page shows a hundred and twenty at most. When the index holds more than that, say so
  // rather than printing a total we never counted: the number under the list must be a number we have.
  const CAP = 120;
  let prods = await loadProds(ids, CAP, fresh);
  const nq = norm(q);
  prods.sort(rankFn(nq));
  // Nothing exact: look once more with the loose letters, then keep only rows whose own loose name carries
  // the word. The index is a first-letter lookup, so the candidates are read from it and filtered here.
  let wasLoose = false;
  if (!prods.length) {
    const lt = loose(q).split(' ').filter((t) => t.length >= 3);
    if (lt.length) {
      const lids = await searchIds(lt, fresh);
      const cand = await loadProds(lids, 60, fresh);
      const keep = cand.filter((p) => {
        const ln = loose(p.name_ar || p.name || '');
        return lt.some((t) => ln.indexOf(t) >= 0);
      });
      keep.sort(rankFn(lt[0]));
      prods = keep.slice(0, CAP);
      wasLoose = prods.length > 0;
    }
  }
  const byId = {}; man.merchants.forEach(m=>byId[m.id]=m);
  const out = {products: prods.map(p=>{ const c=fix(p); c.merchant_name=(byId[p.merchant_id]||{}).name||''; return c; }), stores,
    found: ids.length, capped: ids.length > CAP, loose: wasLoose};
  // Nothing found is not the end of the sentence. If a spelling we wrote down is one letter away, offer it
  // as a question. The list is ours and each entry belongs to one product, so the offer can only ever name
  // a medicine we chose - the search itself still never guesses.
  if(!out.products.length && !out.stores.length){
    const sug = await suggestFor(q);
    if(sug) out.suggest = sug;
  }
  return out;
}
// One edit per four letters, at most two: enough for a doubled letter or a swapped one, never enough to
// turn one drug name into another.
function editDist(a,b){
  if(a===b) return 0;
  if(Math.abs(a.length-b.length)>3) return 99;
  let prev=[]; for(let j=0;j<=b.length;j++) prev[j]=j;
  for(let i=1;i<=a.length;i++){
    const cur=[i];
    for(let j=1;j<=b.length;j++){
      cur[j]=Math.min(prev[j]+1, cur[j-1]+1, prev[j-1]+(a[i-1]===b[j-1]?0:1));
    }
    prev=cur;
  }
  return prev[b.length];
}
async function suggestFor(q){
  try{
    const list = await aliasesP;
    const nq = norm(q);
    if(!list || !list.length || nq.length < 4) return null;
    let best = null;
    for(const it of list){
      const na = norm(it.a);
      if(!na || na === nq) continue;
      const d = editDist(nq, na);
      const allow = na.length >= 7 ? 2 : 1;
      if(d <= allow && (!best || d < best.d)) best = {d, q: it.a, name: it.n || '', p: it.p};
    }
    return best ? {q: best.q, name: best.name, p: best.p} : null;
  }catch(e){ return null; }
}
// The in-shop search box asks for a filtered shelf on every keystroke. It used to call this with a `fresh`
// that the function never took, so the whole filtered branch threw before it drew anything and the box sat
// on "بيدور…" for every word he typed. It takes the flag now, and a shelf that still cannot load answers
// with an empty shelf instead of an error the screen cannot show.
async function doShelf(mid, q, cat, grid, limit, offset){
  try { return await shelf(mid, q, cat, grid, limit, offset, false); }
  catch(e) {
    try { return await shelf(mid, q, cat, grid, limit, offset, true); }
    catch(_) {
      const man = await manifestP.catch(()=>({merchants:[]}));
      const m = (man.merchants||[]).find(x=>x.id===mid) || {};
      const out = { ...m, products:[], total:0, shown:0, offset, limit, has_more:false, soft:true };
      delete out.idxChars; delete out.chunks; delete out.chunkSize;
      return out;
    }
  }
}
async function shelf(mid, q, cat, grid, limit, offset, fresh){
  const man = await manifestP;
  const m = man.merchants.find(x=>x.id===mid);
  if(!m) throw new Error('no merchant');
  const out = { ...m, products:[] };
  delete out.idxChars;
  if(out.grid) out.grid = out.grid.map(g=>Object.assign({}, g, {image: img(g.image)}));
  if(q || cat || grid){
    // filtered shelf: walk this merchant's own index (q) or its chunks (category / tile)
    let rows = [];
    if(q){
      const toks = norm(q).split(' ').filter(Boolean);
      let acc=null;
      for(const tok of toks){
        const set=new Set(); const mp=await idxChar(mid, tok[0], fresh);
        if(mp) for(const k in mp) if(k.startsWith(tok)) for(const id of mp[k]) set.add(id);
        acc = acc===null?set:new Set([...acc].filter(x=>set.has(x)));
      }
      rows = await loadProds([...(acc||[])], 2000, fresh);
      rows.sort(rankFn(norm(q)));
    } else {
      for(let i=0;i<m.chunks;i++){
        const arr = await j(`/data/m/${mid}/${i}.json`);
        rows = rows.concat(arr);
      }
    }
    if(cat) rows = rows.filter(p=>p.category===cat);
    if(grid) rows = rows.filter(p=> (p.grid||'')===grid);
    out.total = rows.length;
    out.products = rows.slice(offset, offset+limit).map(fix);
    out.has_more = offset+limit < rows.length;
    out.shown = out.products.length; out.offset=offset; out.limit=limit;
    return out;
  }
  const first = Math.floor(offset/m.chunkSize), last = Math.floor((offset+limit-1)/m.chunkSize);
  let rows=[];
  for(let c=first;c<=last && c<m.chunks;c++){ rows = rows.concat(await j(`/data/m/${mid}/${c}.json`)); }
  const start = offset - first*m.chunkSize;
  const page = rows.slice(start, start+limit).map(fix);
  out.products=page; out.shown=page.length; out.offset=offset; out.limit=limit;
  // The total is what the shop really has. An older snapshot without it would otherwise answer
  // has_more=false on the first page and the shelf would stop at the first batch forever, which is
  // exactly what the storefront did: 40 cards and no way past them. A full page means there may be
  // more; a short page is the end.
  out.total = (typeof m.total === 'number') ? m.total : (offset + page.length + (page.length >= limit ? 1 : 0));
  out.has_more = offset + page.length < out.total;
  return out;
}
const EMPTY_ME = {id:0,name:'',wallet:0,remaining_deliveries:0,assistant_name:null,phone:''};

// The backend. Only what must be real goes there: placing the order, the customer's orders, the
// wallet. Browsing, the basket and the invoice stay in this file.
const API_BASE = 'https://cashloop-api.cashloop.workers.dev';
window.__API_BASE = API_BASE;
const DEVICE = (function(){
  let v = null;
  try { v = localStorage.getItem('cl_dev'); } catch(e){}
  if(!v){ v = 'web-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2,10); try { localStorage.setItem('cl_dev', v); } catch(e){} }
  return v;
})();
window.__DEVICE = DEVICE;
// The session lives in this browser and travels as a bearer token, which is the only thing the Worker
// trusts to name a customer. The device id goes along on every call so the basket built before signing
// in is adopted by the account on sign-in, instead of being left behind.
let TOKEN = '';
// The shell keeps its session in localStorage.token and sends it as x-token; read both names so a
// signed-in customer's calls to the live API carry their session instead of going out as a guest.
try { TOKEN = localStorage.getItem('cl_token') || localStorage.getItem('token') || ''; } catch(e){ TOKEN = ''; }
function setToken(t){
  TOKEN = t || '';
  try { if (TOKEN) { localStorage.setItem('cl_token', TOKEN); localStorage.setItem('token', TOKEN); } else { localStorage.removeItem('cl_token'); localStorage.removeItem('token'); } } catch(e){}
}
// Until when the quote should not bother the live API (set when it fails or times out).
let QUOTE_API_DOWN_UNTIL = 0;
async function worker(path, method, body){
  const headers = {'content-type':'application/json', 'x-device-id': DEVICE};
  if (TOKEN) headers.authorization = 'Bearer ' + TOKEN;
  const r = await origFetch(API_BASE + path, {
    method: method || 'GET',
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const d = await r.json().catch(()=>({}));
  if(!r.ok){ const e = new Error(d.error || ('خطأ ' + r.status)); e.status = r.status; throw e; }
  return d;
}
const STATUS_AR = {placed:'placed', confirmed:'preparing', packed:'preparing', out_for_delivery:'ready', delivered:'delivered', cancelled:'cancelled', returned:'delivered'};
const orderOut = o => ({
  id: o.id, code: o.public_id, status: STATUS_AR[o.status] || o.status,
  emoji: o.emoji || '🛒', merchant_name: o.merchant_name || '',
  items: (o.items || []).map(i => ({name: i.name_snapshot, qty: i.qty, unit_price: i.unit_price_cents, line: i.line_total_cents})),
  gross: o.subtotal_cents, total: o.total_cents, subtotal: o.subtotal_cents,
  delivery_fee: o.delivery_fee_cents, cash_due: o.subtotal_cents,
  cashback: o.cashback_cents, wallet_used: 0, pass_used: false,
  placed_at: o.placed_at, merchant_count: o.merchant_count,
  returned: null, fulfilment: null, booking_at: null,
});

// The invoice is computed here, from the same catalogue the shelf is drawn from, so opening the
// basket never waits on the backend. The rules match the Worker's order path exactly: one delivery
// charge for the whole basket, cashback per store at that store's own rate, nothing for a basket
// that is all collection-only.
// One line's cashback: the product's setting (rate in bp, or amount in piasters per unit), else the shop's rate.
function lineCashback(l, merchantBp){
  const qty = Math.max(1, Number(l.qty)||1);
  const gross = Number(l.line)||0;
  if(l.cbk === 'percent' && l.cbv > 0) return Math.floor((gross * Math.min(l.cbv,10000)) / 10000);
  if(l.cbk === 'amount' && l.cbv > 0) return Math.min(Math.round(l.cbv) * qty, gross);
  return Math.floor((gross * (Number(merchantBp)||0)) / 10000);
}
async function priceIndex(items){
  const want = new Map();
  for(const it of items){
    const id = Number(it.product_id), mid = Number(it.merchant_id);
    if(!id || !mid) continue;
    want.set(mid + '/' + Math.floor(id/200), {mid, shard: Math.floor(id/200)});
  }
  const byId = new Map();
  for(const w of want.values()){
    let mp = null;
    try { mp = await j(`/data/pp/${w.mid}/${w.shard}.json`); } catch(e){ mp = null; }
    if(!mp) continue;
    for(const id in mp){
      const e = {merchant_id: w.mid, price: mp[id].p, name: mp[id].n, unit: mp[id].u, price_on_request: !!mp[id].r};
      if(mp[id].v) e.units = mp[id].v;
      if(mp[id].k){ e.cbk = mp[id].k; e.cbv = mp[id].c || 0; }
      byId.set(Number(id), e);
    }
  }
  return byId;
}
async function balanceNow(){
  try { const w = await worker('/api/wallet'); return w.balance_cents || 0; } catch(e){ return 0; }
}
async function doQuote(items, useWallet){
  const man = await manifestP;
  const byM = new Map(man.merchants.map(m=>[m.id,m]));
  // Prices come from a small per-store shard (200 products, about 14 KB) instead of the whole
  // search bucket (320 KB), so opening a basket of two items is a few KB, not a download.
  const byId = await priceIndex(items);
  const missing = items.map(i=>Number(i.product_id)).filter(id=>id && !byId.has(id));
  if (missing.length) {
    for (const p of await loadProds(missing, missing.length)) {
      const units = {};
      for (const v of (p.variants || [])) if (v.kind !== 'size' && v.price > 0) units[String(v.id)] = {p: v.price, l: v.unit_label || ''};
      byId.set(p.id, {merchant_id: p.merchant_id, price: p.price, name: p.name_ar||p.name, unit: p.unit,
        price_on_request: !!p.price_on_request, units: Object.keys(units).length ? units : null,
        cbk: p.cashback_kind || null, cbv: p.cashback_value == null ? null : p.cashback_value});
    }
  }
  const groups = new Map();
  let por = false;
  for(const it of items){
    const p = byId.get(Number(it.product_id)); if(!p) continue;
    const qty = Math.max(1, Number(it.qty)||1);
    const g = groups.get(p.merchant_id) || {id:p.merchant_id, name:(byM.get(p.merchant_id)||{}).name||'',
      emoji:(byM.get(p.merchant_id)||{}).emoji||'🛒', sector:(byM.get(p.merchant_id)||{}).sector||'', lines:[], gross:0};

    // The chips on the card are a promise: the line is the chosen unit's own price, so the total and the
    // cashback that is a percentage of it move with the chip.
    const vid = it.variant_id ? String(it.variant_id) : null;
    const u = vid && p.units ? p.units[vid] : null;
    const unitPrice = u && u.p > 0 ? u.p : p.price;
    const line = Math.round((unitPrice * Math.round(qty * 1000)) / 1000);

    if(p.price_on_request) por = true;
    g.gross += line;
    g.lines.push({product_id:Number(it.product_id), variant_id: vid ? Number(vid) : null,
      name: (u && u.l) ? `${p.name} ${u.l}` : p.name,
      price:unitPrice, qty, line, unit:(u && u.l) || p.unit, price_on_request:!!p.price_on_request,
      cbk: p.cbk || null, cbv: p.cbv == null ? null : p.cbv});
    groups.set(p.merchant_id, g);
  }
  const stores = [...groups.values()].map(g=>{
    const m = byM.get(g.id) || {};
    return Object.assign(g, {
      // The same rule the Worker prices an order with: a line with its own setting is priced on its
      // own, the rest at the shop's rate, and the shop's share is floored once.
      cashback: Math.floor((g.lines.filter(l=>!l.cbk).reduce((a,l)=>a+l.line,0) * (m.cashback_bp||0)) / 10000)
        + g.lines.filter(l=>l.cbk).reduce((a,l)=>a+lineCashback(l, m.cashback_bp), 0),
      cash: g.gross,
    });
  });
  const subtotal = stores.reduce((a,s)=>a+s.gross, 0);
  const allCollectOnly = stores.length>0 && stores.every(s=>s.sector==='lab' || s.pickup===1);
  const fee = (man.settings||{}).fallback_delivery_fee || 2000;
  // The delivery pass decides the delivery line before he confirms, not after: how many deliveries are
  // left is the customer's own count, read from the live API, and a pass delivery is free here too.
  // The pass and the saved balance are the two things a basket needs from the live API, and they are asked
  // together rather than one after the other: two round trips in a row is what made a tap feel slow. While
  // the API is known to be down they are not asked at all, and the basket prices without a pass and without
  // a balance, which is the only honest answer when the balance cannot be read.
  let passLeft = 0, balance = 0;
  if(Date.now() >= QUOTE_API_DOWN_UNTIL){
    const [ps, bal] = await Promise.all([
      worker('/api/pass').catch(()=>null),
      balanceNow().catch(()=>0),
    ]);
    passLeft = (ps && ps.deliveries_left) || 0;
    balance = bal || 0;
  }
  const passActive = !allCollectOnly && passLeft > 0;
  const delivery = allCollectOnly ? 0 : (passActive ? 0 : fee);
  const cashback = stores.reduce((a,s)=>a+s.cashback, 0);
  const total = subtotal + delivery;
  // The wallet pays a whole order or nothing: a part-payment would need a second settlement rule,
  // and a customer should never read two numbers for where the money comes from.
  const walletAllowed = balance >= total && total > 0 ? 1 : 0;
  const walletUsed = (useWallet && walletAllowed) ? total : 0;
  return {
    stores, subtotal,
    delivery_fee: allCollectOnly ? 0 : fee, pass_active: passActive, remaining_deliveries: passLeft,
    wallet_allowed: walletAllowed, wallet_balance: balance, wallet_used: walletUsed,
    cash_to_pay: total - walletUsed,
    new_cashback: cashback, delivery_saving: passActive ? fee : 0,
    has_price_on_request: por,
  };
}
window.fetch = async function(u, o){
  const url = typeof u==='string' ? u : (u && u.url) || '';
  const method = ((o && o.method) || 'GET').toUpperCase();
  try { const h=(o&&o.headers)||{}; const t=h['x-token']||h['X-Token']||h.Authorization||h.authorization; if(t){ TOKEN=String(t).replace(/^Bearer\s+/i,''); } } catch(e){}
  const body = o && typeof o.body === 'string' ? JSON.parse(o.body) : (o && o.body) || null;
  if(!url.startsWith('/api/')) return origFetch(u,o);
  const [path, qs] = url.slice(5).split('?');
  const params = new URLSearchParams(qs||'');
  const man = await manifestP;
  try{
    if(path==='merchants') return resp(man.merchants.map(m=>{const c=Object.assign({},m); delete c.chunks; delete c.chunkSize; delete c.idxChars; return c;}));
    if(path==='settings') return resp(man.settings);
    // Sign-up and sign-in go to the Worker; the token it returns is what makes the rest of the app
    // belong to that customer. A signed-in "me" is the real account, a guest "me" is the empty one the
    // storefront has always answered with.
    if(path==='auth/register' && method==='POST'){
      const r = await worker('/api/auth/register','POST', body || {});
      if (r && r.token) setToken(r.token);
      // the screen stores this token itself: handing back only the user left localStorage.token
      // empty, so the session lived in memory and a reload signed the customer straight back out.
      return resp({user: r.user, token: r.token});
    }
    if(path==='auth/login' && method==='POST'){
      const r = await worker('/api/auth/login','POST', body || {});
      if (r && r.token) setToken(r.token);
      return resp({user: r.user, token: r.token});
    }
    if(path==='auth/logout' && method==='POST'){
      try { await worker('/api/auth/logout','POST',{}); } catch(e){}
      setToken('');
      return resp({ok:true});
    }
    if(path==='me'){
      if (TOKEN) {
        try {
          const who = await worker('/api/auth/me');
          const w = await worker('/api/wallet').catch(()=>({balance_cents:0}));
          return resp(Object.assign({}, EMPTY_ME, who.user, {wallet: w.balance_cents||0, signed_in:true}));
        } catch(e) { if (e && e.status === 401) setToken(''); }
      }
      try { const w = await worker('/api/wallet'); return resp(Object.assign({}, EMPTY_ME, {wallet: w.balance_cents||0, signed_in:false})); }
      catch(e){ return resp(Object.assign({}, EMPTY_ME, {signed_in:false})); }
    }
    if(path==='wallet'){
      try {
        const w = await worker('/api/wallet');
        // The ledger rows carry what the API actually knows. The screen used to receive only an
        // amount and a note, so every row fell back to "balance used", printed a minus on a credit,
        // and its running balance was NaN because balance_after was never sent at all.
        const entries=(w.entries||[]).map(e=>({
          type:e.type||null, order_id:e.order_id||null, amount:e.amount_cents,
          balance_after:(typeof e.balance_after==='number'&&isFinite(e.balance_after))?e.balance_after:null,
          note:e.note||null, at:e.created_at||null,
        }));
        // Savings are the cashback the customer actually earned, not a hardcoded zero next to a
        // balance that is not zero. Delivery savings need order data this layer does not read.
        const now=new Date(), ym=now.toISOString().slice(0,7), y=ym.slice(0,4);
        const earned=entries.filter(e=>e.type==='EARN');
        const sum=a=>a.reduce((n,e)=>n+Math.abs(Number(e.amount)||0),0);
        const inRange=f=>sum(earned.filter(f));
        const cashback=sum(earned);
        return resp({available: w.balance_cents||0, held:0,
          savings:{total:cashback,cashback,delivery:0,
            this_month:inRange(e=>String(e.at||'').slice(0,7)===ym),
            this_year:inRange(e=>String(e.at||'').slice(0,4)===y)},
          entries});
      } catch(e){ return resp({available:0,held:0,savings:{total:0,cashback:0,delivery:0,this_month:0,this_year:0},entries:[]}); }
    }
    if(/^orders\/[A-Za-z0-9-]+\/cancel$/.test(path) && method==='POST'){
      return resp(await worker('/api/' + path, 'POST', body));
    }
    // The order button: the cart lives in this browser, so the lines it is showing go to the
    // Worker's direct endpoint, which puts them in the customer's one open basket and places
    // the order in the same request. The idempotency key travels with it, so a double tap is
    // one order.
    if(path==='orders/direct' && method==='POST'){
      const b = body || {};
      const items = (b.items||[]).map(it=>({ product_id: it.product_id, merchant_id: it.merchant_id, qty: it.qty, variant_id: it.variant_id || null }));
      return resp(await worker('/api/orders/direct','POST',{
        items, address: b.address || null, payment: b.payment || 'cash',
        idem_key: b.idem_key || b.idemKey || null,
      }));
    }
    if(path==='orders' && method==='GET'){
      try { return resp((await worker('/api/orders')).map(orderOut)); } catch(e){ return resp([]); }
    }
    if(path==='pack') return resp({purchases:[],summary:{bought:0,remaining:0,used:0,last_used_at:null}});
    // the delivery pass belongs to the signed-in customer, so it is always the live API that answers
    if(path==='pass' && method==='GET') return resp(await worker('/api/pass'));
    if(path==='offers'||path==='orders'||path==='prescriptions') return resp([]);
    if(path==='consult/specialties') return resp([]);
    if(path==='search') return resp(await doSearch(params.get('q')||''));
    if(path==='quote' && method==='POST'){
      // The live API owns the prices, including the unit picked on the card: a meal sold سنجل and دابل is
      // two prices on one card, and the basket has to charge the one on the chip. The local quote below is
      // the answer only when the API cannot be reached, so a basket still opens with the API down.
      // The API is asked first, but never for long: a Worker that cannot answer leaves the request hanging,
      // and the basket used to sit there waiting before it drew anything. 1.2s and the local quote answers.
      // A failed attempt is remembered for half a minute so every + or - does not pay that wait again.
      if(Date.now() >= QUOTE_API_DOWN_UNTIL){
        const ctl = new AbortController();
        const timer = setTimeout(()=>ctl.abort(), 2500);
        try {
          const r = await origFetch(API_BASE + '/api/quote', {
            method: method || 'POST',
            headers: Object.assign({'content-type':'application/json','x-device-id':DEVICE}, TOKEN?{authorization:'Bearer '+TOKEN}:{}),
            body: body ? JSON.stringify(body) : undefined,
            signal: ctl.signal,
          });
          const d = await r.json().catch(()=>({}));
          if(!r.ok) throw new Error(d.error || ('خطأ ' + r.status));
          return resp(d);
        } catch(e) {
          // A timeout is not proof the API is down, it may only be slow: only a refusal or a network error
          // stands the API down for half a minute. The ceiling is generous for the same reason - a slow
          // but working API must still be the one that prices the basket.
          if(!(e && e.name === 'AbortError')) QUOTE_API_DOWN_UNTIL = Date.now() + 30000;
        }
        finally { clearTimeout(timer); }
      }
      const items=(body&&body.items)||[];
      const q=await doQuote(items, !!(body&&body.use_wallet));
      // The page says so out loud: these numbers come from the catalogue in the page, not from the server.
      q._local = true;
      // A basket built from an assistant reply can name products this snapshot has not got: the reply
      // comes from the live catalogue. Rather than quietly pricing a shorter basket, hand the whole
      // quote to the live API, which knows every row the assistant recommended.
      const priced=new Set((q.stores||[]).flatMap(st=>(st.lines||[]).map(l=>l.product_id)));
      if(items.some(i=>!priced.has(i.product_id))) return resp(await worker('/api/quote', method, body));
      return resp(q);
    }
    const clean = v => { v = String(v||'').trim(); return (v==='undefined'||v==='null'||v==='all'||v==='false') ? '' : v; };
    const mm = path.match(/^merchants\/(\d+)$/);
    if(mm) return resp(await doShelf(+mm[1], clean(params.get('q')), clean(params.get('category')), clean(params.get('grid')),
        Math.min(+(params.get('limit')||24)||24, 120), Math.max(+(params.get('offset')||0)||0, 0)));
    // A product page is answered from the same bucket data the shelf is drawn from: the row, its photo and its price.
    // Only a row this snapshot does not carry goes on to the live API.
    const pm = path.match(/^p\/(\d+)\/(\d+)$/);
    if(pm){
      const rows = await loadProds([+pm[2]], 1);
      if(rows.length && String(rows[0].merchant_id) === pm[1]){
        // The page draws the shop it belongs to and decides from the shop whether to advertise cashback,
        // so the answer carries the merchant too. Without it the route read an undefined shop, threw, and
        // the page came up empty - no photo, no name, no add button. The units the row sells come with it.
        const man = await manifestP;
        const mc = Object.assign({}, (man.merchants||[]).find(x => String(x.id) === pm[1]) || {});
        delete mc.chunks; delete mc.chunkSize; delete mc.idxChars;
        return resp({ product: fix(rows[0]), merchant: mc, variants: rows[0].variants || [] });
      }
    }
    // Anything the static layer does not answer itself - the assistant, a product page, the savings
    // meter - goes to the live API, so the preview answers with the real catalogue and the real reply.
    // tts is the spoken reply: the phone asks for the answer's audio here, and it comes from the Worker
    // with the key that never reaches the browser.
    if(/^(assistant|tts|p\/|customer\/|me\/|consult)/.test(path)) return resp(await worker('/api/'+path+(qs?'?'+qs:''), method, body));
    return resp({error:'النسخة التجريبية الثابتة: الخدمة دي مش متاحة هنا'}, 503);
  }catch(e){
    // Keep the live API's own status: a 401 is 'sign in', not a broken network, and the page says so.
    return resp({error: e.message || 'تعذر تحميل البيانات'}, (e && e.status) || 500);
  }
};
window.__PREVIEW = true;
// The storefront's screens call these directly: sign in, sign up, sign out, and read who is signed in.
window.__auth = {
  signIn: (identifier, password) => window.fetch('/api/auth/login', {method:'POST', body: JSON.stringify({identifier, password})}).then(r=>r.json()),
  signUp: (phone, name, password) => window.fetch('/api/auth/register', {method:'POST', body: JSON.stringify({phone, name, password})}).then(r=>r.json()),
  signOut: () => window.fetch('/api/auth/logout', {method:'POST', body: '{}'}).then(r=>r.json()),
  whoami: () => window.fetch('/api/me').then(r=>r.json()),
  token: () => TOKEN,
};
})();
