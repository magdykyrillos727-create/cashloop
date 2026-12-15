// The live voice's cart tools, against the basket the app actually shows.
//
// The storefront keeps the basket in this browser (localStorage.cart = {m, i:{"merchant:product": qty}}) and
// the order is placed from those lines. The voice tools used to call the server's /cart rows instead, so a
// line the voice added never reached the cart bar, and a line the voice removed stayed on screen. This test
// drives the tools exactly as the page does and checks the basket, the persistence and where prices come from.
//
//   node cloudflare/test_live_cart.mjs
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import Database from 'better-sqlite3';
import worker from './src/index.js';

const here = dirname(fileURLToPath(import.meta.url));
const out = [];
let failed = 0;
const check = (name, ok, extra = '') => { if (!ok) failed++; out.push(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ' - ' + extra : ''}`); return ok; };

// ── a page, small enough to hold ────────────────────────────────────────────────────────────────────────
let scrollLog = [];
function makePage({ quoteFails = false, ordered = true, liveFetch } = {}) {
  scrollLog = [];
  const store = new Map();
  const calls = [];
  const sandbox = {};
  sandbox.window = sandbox;
  sandbox.console = console;
  Object.assign(sandbox,{setTimeout,clearTimeout,AbortController});
  sandbox.localStorage = {
    getItem: (k) => k === 'cl_token' && liveFetch ? 'local-live-token' : store.get(k) || null,
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  };
  const spoken = []; sandbox.ai2SpeakDevice = (text, done) => { spoken.push(text); done?.(); return true; };
  sandbox.localStorage.addr = 'عنوان الاختبار';
  const el = () => ({ parentNode:null, setAttribute(key,value){this[key]=value;}, getAttribute(key) { return this[key] || null; }, children: [], replaceChildren(){ this.children=[]; }, textContent: '', innerHTML: '', className: '', style: {setProperty(){}}, scrollTop: 0, scrollHeight: 0,
    appendChild(n) { if(n) { this.children.push(n); n.parentNode=this; } },
    insertBefore(n,b){this.children.splice(this.children.indexOf(b),0,n);n.parentNode=this;}, append() {},
    remove() { if(this.parentNode) this.parentNode.children=this.parentNode.children.filter(n=>n!==this); },
    scrollIntoView(opts){ this.__scrolled = opts || true; scrollLog.push(String(this.textContent || '')); }, getBoundingClientRect(){return {top:0};},
    classList: { add() {}, remove() {}, toggle() {} }, querySelector: () => null,
    querySelectorAll(sel){return this.children.filter(n=>n.className.split(/\s+/).includes(sel.slice(1)));} });
  sandbox.innerHeight=844;
  sandbox.__scrolls = scrollLog;
  const host = el(), chat = el();
  sandbox.document = {
    getElementById: (id) => id === 'lv-structured' ? host : id === 'ai2' ? chat : null,
    createElement: () => el(),
    head: { appendChild() {} },
    body: { appendChild() {} },
    querySelector: () => null,
  };
  sandbox.location = { hash: '' };
  sandbox.WebSocket = function () {};
  // The page's own basket, as index.html declares it, plus the three functions the tools call.
  sandbox.cart = JSON.parse(store.get('cart') || '{"m":null,"i":{}}');
  sandbox.saveCart = () => { store.set('cart', JSON.stringify(sandbox.cart)); sandbox.localStorage.setItem('cart', JSON.stringify(sandbox.cart)); };
  sandbox.cartBar = () => { sandbox.__barCalls = (sandbox.__barCalls || 0) + 1; };
  sandbox.cartRedraw = async () => { sandbox.__redrawCalls = (sandbox.__redrawCalls || 0) + 1; };

  sandbox.__host = host; sandbox.__chat = chat; sandbox.__spoken = spoken;
  sandbox.fetch = async (url, opts = {}) => {
    calls.push({ url, opts });
    if (liveFetch) return liveFetch(url, opts);
    if (String(url).includes('/live/search')) {
      return { ok: true, status: 200, json: async () => ({ items: [
        { product_id: 5, merchant_id: 3, name: 'لبن جهينة 1 لتر', price_egp: 34, unit: 'علبة', shop: 'صيدلية الشفاء', in_stock: true },
      ] }) };
    }
    if (String(url).includes('/orders/confirm')) return { ok: ordered, status: ordered ? 200 : 409, json: async () => ordered ? { order: {id: 42, status:'placed', public_id:'CL-LOCAL42'} } : {error:'السعر اتغير', rule:'price_changed'} };
    if (String(url).includes('/quote') || String(url).includes('/live/prepare-order')) {
      if (quoteFails) return { ok: false, status: 503, json: async () => ({ error: 'الخدمة مش متاحة دلوقتي' }) };
      const body = JSON.parse(opts.body || '{}');
      const lines = (body.items || []).map((i) => ({
        product_id: i.product_id,
        name: i.product_id === 5 ? 'لبن جهينة 1 لتر' : 'بيض',
        price: i.product_id === 5 ? 3400 : 9000,
        qty: i.qty,
        line: (i.product_id === 5 ? 3400 : 9000) * i.qty,
      }));
      const subtotal = lines.reduce((a, l) => a + l.line, 0);
      const quote = { subtotal, delivery_fee: lines.length ? 2000 : 0, delivery_due: 2000, cash_to_pay: subtotal+2000, new_cashback: 170,
        stores: lines.length ? [{ id: 3, name: 'صيدلية الشفاء', lines }] : [] };
      return { ok: true, status: 200, json: async () => String(url).includes('/prepare-order') ? {intent_id:'oi-local', quote} : quote };
    }
    return { ok: false, status: 404, json: async () => ({}) };
  };
  sandbox.__calls = calls;
  sandbox.__store = store;

  const src = readFileSync(join(here, 'site', 'live.js'), 'utf8').replace('  window.liveRunTool = runTool;', '  window.liveRunTool = runTool; window.testContent = onContent; window.testCloseInvoice = closeInvoice;');
  vm.createContext(sandbox);
  vm.runInContext(readFileSync(join(here,'site','quote.js'),'utf8'), sandbox);
  vm.runInContext(src, sandbox, { filename: 'live.js' });
  return sandbox;
}

// Drive actual completed customer transcriptions without a provider session.
// The app's own lines are written on the screen and never spoken, so "what the app said" is the chat.
const said = (p) => (p.__chat && p.__chat.children ? p.__chat.children.map((n) => String(n.textContent || '')) : []);
const simulated = (p, text) => vm.runInContext(`testContent({ inputTranscription: { text: ${JSON.stringify(text)} }, turnComplete: true })`, p);
const wait = () => new Promise(r => setTimeout(r, 0));
const p = makePage();
const tool = (name, args) => p.liveRunTool({ name, args });
const search = await tool('search_products', { q: 'لبن' });
check('structured search returns the catalogue row without adding', search.items.length === 1 && Object.keys(p.cart.i).length === 0);
check('the model cannot add without a customer turn', (await tool('add_to_cart', { product_id: 5, qty: 2 })).added === false);
simulated(p, 'لبن'); simulated(p, 'لأ'); await wait();
check('customer no leaves cart empty', Object.keys(p.cart.i).length === 0);
await tool('search_products', { q: 'لبن' }); simulated(p, 'لبن'); simulated(p, 'ضيف'); await p.liveRunTool({name:'add_to_cart',args:{heard:'ضيف'}}); await wait();
check('customer adds the offered item, not the model quantity', p.cart.i['3:5'] === 1 && JSON.parse(p.__store.get('cart')).i['3:5'] === 1);
const quote = await tool('read_cart', {});
check('Live uses server quote', quote.total_egp === 54 && quote.items[0].price_egp === 34);
check('no removal without customer request', (await tool('remove_from_cart', { product_id: 5 })).removed === false);
simulated(p, 'ممكن تشيل اللبن'); await p.liveRunTool({name:'remove_from_cart',args:{heard:'ممكن تشيل اللبن'}}); await wait();
check('named removal updates the cart', Object.keys(p.cart.i).length === 0 && p.cart.m === null);
const q = makePage({ quoteFails: true }); q.cart.i['3:5'] = 1;
const bad = await q.liveRunTool({ name: 'read_cart' });
check('a failed quote is not guessed', bad.error === 'quote_failed' && bad.status === 503);
const textOf = n => n.hidden ? '' : [n.textContent, ...n.children.map(textOf)].flat().join(' ');
{
 const first={product_id:5,merchant_id:1,name:'لبن',price_egp:34,in_stock:true,ask_index:0};
 const second={product_id:6,merchant_id:1,name:'بيض',price_egp:20,in_stock:true,ask_index:1};
 const k=makePage(); const base=k.fetch;
 k.fetch=(u,o)=>u.includes('/live/search') ? Promise.resolve(Response.json({items:[first,second],ask_count:2})) : base(u,o);
 await k.liveRunTool({name:'search_products',args:{q:'لبن، بيض'}});
 simulated(k,'عايز لبن وبيض'); await wait();
 check('two distinct asks get one spoken offer and no cart change', said(k).at(-1)==='أضيفهم للسلة؟' && !Object.keys(k.cart.i).length);
 simulated(k,'ضفهم'); await k.liveRunTool({name:'add_to_cart',args:{heard:'ضفهم'}}); await wait();
 check('plural customer answer adds exactly the two grouped rows and says what changed', k.cart.i['1:5']===1 && k.cart.i['1:6']===1 && /ضفت للسلة: لبن، بيض/.test(textOf(k.__chat)) && /لبن، بيض/.test(said(k).at(-1)));
 simulated(k,'لا شيله'); await k.liveRunTool({name:'remove_from_cart',args:{heard:'لا شيله'}}); await wait();
 check('it following a group does not arbitrarily delete anything', Object.keys(k.cart.i).length===2);
 const saidCount=said(k).length;
 vm.runInContext(`testContent({inputTranscription:{text:'وريني السلة',finished:true}})`,k); await k.liveRunTool({name:'show_invoice',args:{heard:'وريني السلة'}}); await wait();
 check('finished customer transcription opens basket before model turnComplete, without speech', /الفاتورة/.test(textOf(k.__host)) && said(k).length===saidCount);
 vm.runInContext(`testContent({interrupted:true}); testContent({turnComplete:true})`,k);
 await wait();
 check('server interruption does not undo an opened basket', /الفاتورة/.test(textOf(k.__host)) && said(k).length===saidCount);
 // While the invoice is open the only two answers are confirm and cancel: a removal by voice is refused and the
 // invoice stays where it is. The delete button inside the invoice is the way to change a line there.
 const removal = await k.liveRunTool({name:'remove_from_cart',args:{heard:'عايز اشيل البيض'}}); await wait();
 check('a removal by voice while the invoice is open is refused and changes nothing', removal?.status==='invoice_open' && k.cart.i['1:6']===1 && k.cart.i['1:5']===1 && said(k).length===saidCount);
 k.testCloseInvoice(); await wait();
 simulated(k,'عايز اشيل البيض'); await k.liveRunTool({name:'remove_from_cart',args:{heard:'عايز اشيل البيض'}}); await wait();
 check('named removal after the invoice is closed updates the cart and says what changed', !k.cart.i['1:6'] && k.cart.i['1:5']===1 && said(k).length>saidCount);
 const alt=makePage(); alt.fetch=()=>Promise.resolve(Response.json({items:[first,{...second,ask_index:0}],ask_count:1}));
 await alt.liveRunTool({name:'search_products',args:{q:'لبن'}}); simulated(alt,'لبن'); simulated(alt,'ضفهم');
 check('plural cannot add two alternatives for one ask', Object.keys(alt.cart.i).length===0);
}
{
 const k=makePage(); await k.liveRunTool({name:'search_products',args:{q:'لبن'}}); simulated(k,'لبن');
 k.saveCart=()=>{throw new Error('fixture storage failed');}; simulated(k,'ماشي ضيفه'); await k.liveRunTool({name:'add_to_cart',args:{heard:'ماشي ضيفه'}}); await wait();
 check('a failed save does not speak a success', !/ضفت للسلة/.test(said(k).at(-1)) && /مش قادر أتأكد/.test(said(k).at(-1)));
 const quiet=makePage(); vm.runInContext(`testContent({outputTranscription:{text:'no speech>{pause}>'},turnComplete:true})`,quiet);
 check('no speech metadata cannot appear as chat', !/no speech|pause/.test(textOf(quiet.__chat)));
 const weighted=makePage(); weighted.fetch=()=>Promise.resolve(Response.json({ask_count:1,items:[{product_id:15557,merchant_id:1,name:'أرز مصري ميزة -1ك',price_egp:25.95,in_stock:true,requested_grams:250}]}));
 await weighted.liveRunTool({name:'search_products',args:{q:'ربع كيلو رز ميزة'}}); simulated(weighted,'ربع كيلو رز ميزة');simulated(weighted,'اضفه');
 check('requested quarter kilo cannot add one 1 kg packaged rice', !Object.keys(weighted.cart.i).length);
}
for (const ordered of [true,false]) {
 const k = makePage({ordered}); k.cart.i['3:5'] = 1;
 const count = (suffix) => k.__calls.filter(c=>c.url.endsWith(suffix)).length;
 const byText = (cls, text) => { const walk = (n) => [n, ...((n.children||[]).flatMap(walk))].filter(x => x && typeof x.className === 'string' && x.className.split(/\s+/).includes(cls)); return walk(k.__host).find(b => b.textContent === text); };
 simulated(k, 'أكد الطلب'); await k.liveRunTool({name:'place_order',args:{heard:'وريني السلة'}}); await wait();
 check('confirm outside the invoice sends no placement', !count('/live/prepare-order') && !count('/orders/confirm'));
 simulated(k, 'ورينى السلة'); await k.liveRunTool({name:'show_invoice',args:{heard:'ورينى السلة'}}); await wait();
 check('the invoice carries the fallback confirm button before anything is prepared', !!byText('lv-confirm','أيوه، أكّد الطلب') && !!byText('lv-cancel','لا، سيبه'));
 // A fallback he cannot see is not a fallback: the invoice scrolls its own buttons into the visible area.
 await new Promise(r=>setTimeout(r,150));
 check('the fallback button is brought into view when the invoice opens', k.__scrolls.includes('أيوه، أكّد الطلب'));
 check('invoice opens by request, with the quoted cashback amount in one row', /الفاتورة/.test(textOf(k.__host)) && textOf(k.__host).includes('1.70 ج') && !said(k).length);
 simulated(k, 'صوت عابر'); await wait();
 check('stray sound leaves the invoice open and silent', /الفاتورة/.test(textOf(k.__host)) && !said(k).length);
 simulated(k, 'مش دلوقتي'); await wait();
 check('an unclear answer places nothing and leaves the invoice open', !count('/orders/confirm') && /الفاتورة/.test(textOf(k.__host)));
 // His rule: the voice confirms the order, once. «أكد الطلب» with the invoice open prepares and submits in the same
 // step, and nothing else can confirm it again.
 simulated(k, 'أكد الطلب'); await wait();
 check('one yes prepares and submits in the same step', count('/live/prepare-order') === 1 && count('/orders/confirm') === 1);
 if (ordered) {
  simulated(k, 'أيوه'); await wait();
  check('a second yes cannot place a second order', count('/orders/confirm') === 1);
  check('only verified row number is spoken', said(k).join(' ').includes('CL-LOCAL42') && !Object.keys(k.cart.i).length);
 } else {
  check('a refused placement says no success and keeps the cart', !said(k).some((t) => /تم الطلب|اتسجل/.test(t)) && k.cart.i['3:5'] === 1 && /السعر اتغير/.test(textOf(k.__chat)));
 }
}
// Drawer controls edit the exact shared row and disarm its old frozen intent.
{
 const k = makePage(); k.cart.i['3:5']=1;
 simulated(k,'وريني السلة'); await k.liveRunTool({name:'show_invoice',args:{heard:'وريني السلة'}}); await wait();
 const find = (node, label) => node['aria-label']?.startsWith(label) ? node : node.children.map(child=>find(child,label)).find(Boolean);
 // A confirmation the model prepares without a yes from him leaves the invoice armed and unplaced. His sentence here
 // is not a yes, so nothing may be placed on its own.
 await k.liveRunTool({name:'place_order',args:{heard:'وريني السلة'}}); await wait();
 check('a prepared confirmation does not place by itself', !k.__calls.some(c=>c.url.endsWith('/orders/confirm')));
 find(k.__host,'زوّد الكمية').onclick();
 check('invoice plus edits the same saved cart, drops the prepared prompt and hides the old total', k.cart.i['3:5']===2 && JSON.parse(k.__store.get('cart')).i['3:5']===2 && !/أيوه أكد|54.00/.test(textOf(k.__host)));
 simulated(k,'أيوه'); await wait();
 check('affirming after an edit cannot place the old frozen intent', !k.__calls.some(c=>c.url.endsWith('/orders/confirm')));
 find(k.__host,'قلّل الكمية').onclick();
 await new Promise(r=>setTimeout(r,180));
 check('minus updates the same line and the matching server total is shown again', k.cart.i['3:5']===1 && /54.00/.test(textOf(k.__host)));
 find(k.__host,'احذف الصنف').onclick();
 check('delete clears the shared cart without leaving a total or checkout prompt', !Object.keys(k.cart.i).length && k.cart.m===null && !/54.00|قول أكد/.test(textOf(k.__host)));
}
// A stalled quote cannot stall the visible invoice or unlock checkout. A retry replaces the quiet error.
{
 const k = makePage();
 await k.liveRunTool({name:'search_products',args:{q:'لبن'}});
 simulated(k,'لبن'); simulated(k,'ضيف'); await k.liveRunTool({name:'add_to_cart',args:{heard:'ضيف'}});
 const fetch = k.fetch;
 let answer;
 k.fetch = (url,opts) => url.endsWith('/quote') ? new Promise(resolve=>{ answer=resolve; }) : fetch(url,opts);
 simulated(k,'وريني السلة'); await k.liveRunTool({name:'show_invoice',args:{heard:'وريني السلة'}});
 check('cold invoice draws the card lines immediately, not a fallback total', /لبن جهينة/.test(textOf(k.__host)) && /34.00/.test(textOf(k.__host)) && /بنجيب/.test(textOf(k.__host)) && !/تقدير|الإجمالي:/.test(textOf(k.__host)));
 simulated(k,'أكد الطلب'); await k.liveRunTool({name:'place_order',args:{heard:'وريني السلة'}}); await wait();
 check('still loading cannot prepare or place', !k.__calls.some(c=>/prepare-order|orders\/confirm/.test(c.url)));
 answer(Response.json({}, {status:503})); await wait();
 check('failure shows a real retry, not a total or confirmation', /جرّب تاني/.test(textOf(k.__host)) && !/الإجمالي:|قول أكد/.test(textOf(k.__host)));
 k.fetch=fetch; simulated(k,'جرب تاني'); await k.liveRunTool({name:'read_cart'}); await wait();
 check('retry reads the Worker quote and permits the first confirmation step', /54.00/.test(textOf(k.__host)) && /قول أيوه/.test(textOf(k.__host)));
}
// One uninterrupted customer flow using the real Worker and database, with a simulated socket/phone.
{
 const db = new Database(':memory:');
 for (const f of readdirSync(join(here, 'migrations')).filter(f=>f.endsWith('.sql')).sort()) db.exec(readFileSync(join(here,'migrations',f),'utf8'));
 const DB = { prepare(sql) { const stmt=db.prepare(sql); let args=[]; return { bind(...a){args=a;return this;}, async first(){return stmt.get(...args)??null;}, async all(){return {results:stmt.all(...args)};}, exec(){return {success:true,meta:stmt.run(...args)};}, async run(){return this.exec();} }; }, async batch(list){return db.transaction(()=>list.map(s=>s.exec()))();} };
 const now=new Date().toISOString();
 db.prepare("INSERT INTO users(id,phone,name,created_at,active,token,token_issued_at) VALUES('local-voice-buyer','01000009921','fixture',?,1,'local-live-token',?)").run(now,now);
 db.prepare("INSERT INTO merchants(id,name,sector,sector_ar,cashback_bp,show_cashback) VALUES(3,'صيدلية الشفاء','pharmacy','صيدلية',500,1)").run();
 db.prepare("INSERT INTO merchants(id,name,sector,sector_ar,cashback_bp,show_cashback) VALUES(1,'هايبر بني مزار','hyper','هايبر',300,1)").run();
 db.prepare("INSERT INTO products(id,merchant_id,sku,name_ar,price_cents,in_stock,unit) VALUES(8,1,'cheese-test','جبنة رومي',9500,1,'ربع كيلو')").run();
 db.prepare("INSERT INTO products(id,merchant_id,sku,name_ar,price_cents,in_stock,image_url,category) VALUES(16811,3,'flix-test','فليكس بخاخ أنفي',7600,1,'https://external.invalid/flix.png','أدوية')").run();
 const observed = [];
 const k = makePage({liveFetch: async (url, opts) => {
   // The app's own lines go to the real voice first; this fixture has no audio, so they fall back to the device
   // voice the test records. The call itself is not a search and is not kept in `observed`.
   if (String(url).endsWith('/tts')) return { ok: true, status: 200, json: async () => ({}) };
   if (url === '/api/p/3/16811') return Response.json({product:{id:16811,merchant_id:3,image_url:'/img/products/ext/16811.webp?v=2'}});
   const res = await worker.fetch(new Request(url,opts),{DB, LIVE_TEST:'1'});
   observed.push({url,status:res.status,body:await res.clone().json()});
   return res;
 }});
 const rowCount = () => db.prepare('SELECT COUNT(*) n FROM orders').get().n;
 const collectImages = n => [n.src,...n.children.flatMap(collectImages)].filter(Boolean);
 await k.liveRunTool({name:'search_products',args:{q:'فليكس'}});
 simulated(k,'فليكس'); await wait();
 check('16811 resolves the exact storefront image; external original and pharmacy chip never appear', collectImages(k.__host).includes('/img/products/ext/16811.webp?v=2') && !collectImages(k.__host).some(src=>src.startsWith('https://')) && !textOf(k.__host).includes('كاش باك'));
 check('one surfaced card asks before changing the empty basket', said(k).at(-1)==='أضيفه؟' && Object.keys(k.cart.i).length===0 && rowCount()===0);
 simulated(k,'ضيف'); await k.liveRunTool({name:'add_to_cart',args:{heard:'ضيف'}}); await wait();
 check('customer add keeps basket collapsed and creates no order', k.cart.i['3:16811']===1 && !/الفاتورة/.test(textOf(k.__host)) && rowCount()===0);
 await new Promise(r=>setTimeout(r,180));
 const prefetchCount=observed.filter(r=>r.url.endsWith('/quote')).length;
 const speechBefore=said(k).length;
 simulated(k,'وريني السلة'); await k.liveRunTool({name:'show_invoice',args:{heard:'وريني السلة'}}); await wait();
 check('warm quote was fetched once after the add and adds no request on open', prefetchCount===1 && observed.filter(r=>r.url.endsWith('/quote')).length===1);
 check('opens silently on request with exact real quote', said(k).length===speechBefore && /الفاتورة/.test(textOf(k.__host)) && /96.00/.test(textOf(k.__host)) && /3.80/.test(textOf(k.__host)));
 // His rule: the voice confirms the order, once. «أكد الطلب» with the invoice open prepares and submits in the same
 // step, and the readback is the order's real public id.
 simulated(k,'أكد الطلب'); await k.liveRunTool({name:'place_order',args:{heard:'وريني السلة'}}); await wait();
 const o=db.prepare('SELECT id, public_id, total_cents FROM orders').get();
 const item=db.prepare('SELECT product_id,qty FROM order_items WHERE order_id=?').get(o?.id||0);
 check('one spoken yes creates exactly one order and speaks that exact readback', rowCount()===1 && o?.total_cents===9600 && item?.product_id===16811 && item.qty===1 && said(k).at(-1)?.includes(o.public_id));
 simulated(k,'أيوه'); await wait();
 check('a repeated yes outside the finished invoice does not place again', rowCount()===1);
 const cardsBefore = k.__host.children.find(n=>n.className==='lv-result-history').children[0];
 simulated(k,'وريني السلة'); await k.liveRunTool({name:'show_invoice',args:{heard:'وريني السلة'}}); await wait();
 simulated(k,'صوت عابر'); await wait();
 check('a sound does not leave the open invoice', /الفاتورة/.test(textOf(k.__host)));
 // The invoice is the last screen before money: while it is open a search is refused outright and the invoice stays
 // where it is. It used to close the invoice and search, which dropped him out of the step he was standing on.
 simulated(k,'فين الجبنة الرومي وريني شكلها');
 const refusedSearch = await k.liveRunTool({name:'search_products',args:{q:'الجبنة الرومي'}}); await wait();
 check('a search while the invoice is open is refused, and the invoice stays open', refusedSearch?.status==='invoice_open' && /الفاتورة/.test(textOf(k.__host)) && !observed.some(r=>String(r.url).includes('/live/search') && r.body.q==='الجبنة الرومي'), JSON.stringify(refusedSearch||{}).slice(0,80));
 k.testCloseInvoice(); await wait();
 await k.liveRunTool({name:'search_products',args:{q:'الجبنة الرومي'}}); await wait();
 const history = k.__host.children.find(n=>n.className==='lv-result-history');
 check('exact spoken cheese request after the invoice is closed returns row 8, not a substitute', observed.some(r=>r.url.includes('/live/search') && r.body.q==='الجبنة الرومي' && r.body.items.length===1 && r.body.items[0].product_id===8));
 check('second search adds cheese below the same existing card nodes', history.children[0]===cardsBefore && /فليكس/.test(textOf(history.children[0])) && /جبنة رومي/.test(textOf(history.children[1])) && !/الفاتورة/.test(textOf(k.__host)));
 await k.liveRunTool({name:'search_products',args:{q:'فين منتج غير موجودفوريفيكسا وريني شكلها'}});
 check('a miss adds an unavailable state without removing earlier results', history.children[0]===cardsBefore && /مش لاقي الصنف/.test(textOf(history)));
 await k.liveRunTool({name:'search_products',args:{q:'فيلكس بخاخ'}});
 const lastSearch = observed.filter(r=>String(r.url).includes('/live/search')).at(-1);
 // His rule, 13 Dec: a misspelling or a form word of the same product is not a substitution. The card is shown
 // straight away with the corrected name, and the page says what it understood instead of asking first.
 check('a misspelling of the same product shows its card, with no «تقصد» question first', lastSearch.body.items.length===1 && lastSearch.body.items[0].product_id===16811 && !/تقصد فليكس/.test(textOf(k.__host)) && Object.keys(k.cart.i).length===0 && rowCount()===1);
 check('the page says what it understood', /فهمتها فليكس/.test(textOf(k.__chat)));
 db.prepare("INSERT INTO products(id,merchant_id,sku,name_ar,price_cents,in_stock) VALUES(15557,1,'6224002536112','أرز مصري ميزة -1ك',2595,1)").run();
 await k.liveRunTool({name:'search_products',args:{q:'ربع كيلو أرز مصري ميزة'}});
 simulated(k,'عايز ربع كيلو أرز مصري ميزة'); await wait();
 const rice=observed.filter(r=>String(r.url).includes('/live/search')).at(-1).body.items.find(p=>p.product_id===15557);
 check('Worker reads 250g from the ask and 1kg from the grocery SKU', rice?.requested_grams===250 && rice?.sale_grams===1000);
 check('Worker prices the asked weight, not the pack', rice?.requested_pack_qty===0.25 && rice?.requested_total_egp===6.49);
 const cardPrice = (host) => { const walk = (n) => [n, ...n.children.flatMap(walk)]; return walk(host).filter(x => x && typeof x.className === 'string' && x.className.split(/\s+/).includes('lv-price')).at(-1)?.textContent; };
 check('the card\'s main price is the quarter kilo price and the pack price is the small line', cardPrice(k.__host)==='6.49 ج' && /من عبوة 25.95 ج/.test(textOf(k.__host)));
 check('offer shows the fraction and line price before adding', /0.25/.test(textOf(k.__host)) && /6.49/.test(textOf(k.__host)) && !Object.keys(k.cart.i).length);
 simulated(k,'أيوه ضيفه'); await k.liveRunTool({name:'add_to_cart',args:{heard:'أيوه ضيفه'}}); await wait();
 check('quarter kilo persists as one quarter of the confirmed SKU and is written', k.cart.i['1:15557']===0.25 && said(k).some((t) => /ربع كيلو من أرز مصري ميزة/.test(t)));
 simulated(k,'وريني السلة'); await k.liveRunTool({name:'show_invoice',args:{heard:'وريني السلة'}});await wait();
 const rq=observed.findLast(r=>r.url.endsWith('/quote'))?.body;
 check('invoice prices 0.25 × EGP 25.95 as EGP 6.49', rq?.stores[0].lines[0].qty===0.25 && rq?.subtotal===649 && /6.49/.test(textOf(k.__host)));
 simulated(k,'أكد الطلب'); await k.liveRunTool({name:'place_order',args:{heard:'وريني السلة'}});await wait();simulated(k,'أيوه');await wait();
 const orderedRice=db.prepare('SELECT qty,line_total_cents FROM order_items WHERE product_id=15557').get();
 check('same fraction and amount survive a frozen intent and local confirmed order', rowCount()===2 && orderedRice?.qty===0.25 && orderedRice?.line_total_cents===649);
 db.prepare("INSERT INTO products(id,merchant_id,sku,name_ar,price_cents,in_stock) VALUES(15558,1,'6224002536113','أرز مصري الضحى -1ك',3100,1)").run();
 await k.liveRunTool({name:'search_products',args:{q:'ربع كيلو أرز'}});
 simulated(k,'عايز ربع كيلو أرز'); await wait();
 check('a weighted ask that matches two packs asks which one and adds nothing', /أنهي واحد/.test(textOf(k.__host)) && !Object.keys(k.cart.i).length);
 await k.liveRunTool({name:'search_products',args:{q:'أرز الضحى'}}); await wait();
 check('naming the brand keeps the quarter kilo instead of offering a whole pack', /أضيف ربع كيلو من أرز مصري الضحى/.test(textOf(k.__host)) && !Object.keys(k.cart.i).length);
 simulated(k,'أرز الضحى'); await wait();
 simulated(k,'أيوه ضيفه'); await k.liveRunTool({name:'add_to_cart',args:{heard:'أيوه ضيفه'}}); await wait();
 check('the carried weight adds a quarter of the pack he chose', k.cart.i['1:15558']===0.25 && /ربع كيلو/.test(said(k).at(-1)));
 // The card's own add button is the same add as saying «ضيف»: his tap is the yes, and it has to carry the
 // same quarter kilo the voice would, not a whole pack.
 const nodesWith = (n, cls) => [n, ...n.children.flatMap(c => nodesWith(c, cls))].filter(x => x && typeof x.className === 'string' && x.className.split(/\s+/).includes(cls));
 await k.liveRunTool({name:'search_products',args:{q:'ربع كيلو أرز مصري ميزة'}}); await wait();
 const riceBtn = nodesWith(k.__host,'lv-add').at(-1);
 check('the card carries its own add button, labelled with the weight', !!riceBtn && riceBtn.textContent === 'أضف ربع كيلو' && typeof riceBtn.onclick === 'function');
 riceBtn.onclick(); await wait();
 check('tapping the button adds the same quarter kilo and says what it added', k.cart.i['1:15557']===0.25 && /ربع كيلو من أرز مصري ميزة/.test(said(k).at(-1)));
 const afterTap = JSON.stringify(k.cart.i);
 simulated(k,'ضيف'); await k.liveRunTool({name:'add_to_cart',args:{heard:'ضيف'}}); await wait();
 check('a tap spends the offer, so a later «ضيف» cannot add a second portion', JSON.stringify(k.cart.i) === afterTap);
 db.prepare("INSERT INTO products(id,merchant_id,sku,name_ar,price_cents,in_stock) VALUES(15559,1,'6224002536114','أرز مصري فاخر',4200,1)").run();
 await k.liveRunTool({name:'search_products',args:{q:'ربع كيلو أرز مصري فاخر'}}); await wait();
 const blockedBtn = nodesWith(k.__host,'lv-add').at(-1);
 check('a weight with no readable pack size shows a dead button, not a whole pack', blockedBtn?.disabled === true && blockedBtn.textContent === 'الوزن محتاج مراجعة' && typeof blockedBtn.onclick !== 'function' && !k.cart.i['1:15559']);
 const noisy = makePage();
 vm.runInContext("testContent({inputTranscription:{text:'<noise>'},turnComplete:true})", noisy);
 vm.runInContext("testContent({inputTranscription:{text:'silence'},turnComplete:true})", noisy);
 check('noise and silence markers never become the customer words', !/noise|silence|no speech|pause/.test(textOf(noisy.__chat)));
 {
  const k = makePage();
  await k.liveRunTool({name:'search_products',args:{q:'لبن'}}); simulated(k,'لبن'); await wait();
  const alone = await k.liveRunTool({name:'add_to_cart',args:{product_id:5}}); await wait();
  check('a tool call the model makes on its own cannot fill the cart', alone?.added === false && !Object.keys(k.cart.i).length);
  simulated(k,'ضيفه'); await k.liveRunTool({name:'add_to_cart',args:{heard:'ضيفه'}}); await wait();
  const once = JSON.stringify(k.cart.i);
  const res = await k.liveRunTool({name:'add_to_cart',args:{product_id:5}}); await wait();
  check('his words and the model tool leave exactly one portion, never two', k.cart.i['3:5'] === 1 && JSON.stringify(k.cart.i) === once && res?.added === false);
  simulated(k,'شيل اللبن'); await k.liveRunTool({name:'remove_from_cart',args:{heard:'شيل اللبن'}}); await wait();
  const rm = await k.liveRunTool({name:'remove_from_cart',args:{product_id:5}}); await wait();
  check('his words and the model remove tool take the row out once', !k.cart.i['3:5'] && rm?.removed === false);
 }
 {
  const k = makePage({ordered:true}); k.cart.i['3:5'] = 1;
  const count = (suffix) => k.__calls.filter(c=>c.url.endsWith(suffix)).length;
  const po = await k.liveRunTool({name:'place_order',args:{}}); await wait();
  check('the model place_order prepares the invoice and never places an order', po?.placed === false && !count('/orders/confirm'));
 }
 // His three rejection cases: the app verifies the state, not the text.
 {
  const k = makePage();
  await k.liveRunTool({name:'search_products',args:{q:'لبن'}}); simulated(k,'لبن'); await wait();
  const stray = await k.liveRunTool({name:'add_to_cart',args:{product_id:9999, heard:'ضيفه'}}); await wait();
  check('an item that was never in his search results is not added', stray?.added === false && !Object.keys(k.cart.i).length);
  const gone = await k.liveRunTool({name:'remove_from_cart',args:{product_id:9999, heard:'شيل اللبن'}}); await wait();
  check('removing something that is not in the cart removes nothing', gone?.removed === false && !Object.keys(k.cart.i).length);
 }
 {
  const k = makePage({ordered:true}); k.cart.i['3:5'] = 1;
  const byText = (cls, text) => { const walk = (n) => [n, ...((n.children||[]).flatMap(walk))].filter(x => x && typeof x.className === 'string' && x.className.split(/\s+/).includes(cls)); return walk(k.__host).find(b => b.textContent === text); };
  await k.liveRunTool({name:'search_products',args:{q:'لبن'}}); simulated(k,'لبن'); await wait();
  simulated(k,'ورينى السلة'); await k.liveRunTool({name:'show_invoice',args:{heard:'ورينى السلة'}}); await wait();
  // A confirmation the model prepares without his yes: the invoice is armed and unplaced.
  await k.liveRunTool({name:'place_order',args:{heard:'وريني السلة'}}); await wait();
  await new Promise(r=>setTimeout(r,150));
  const preparedYes = byText('lv-confirm','أيوه، أكّد الطلب');
  check('the prepared confirmation is scrolled into view with its two buttons', k.__scrolls.includes('أيوه، أكّد الطلب') && !!byText('lv-cancel','لا، سيبه'));
  const during = await k.liveRunTool({name:'add_to_cart',args:{product_id:5, heard:'ضيفه'}}); await wait();
  check('nothing is added while the invoice is open with a confirmation prepared', during?.added === false && during?.status === 'invoice_open' && k.cart.i['3:5'] === 1);
 }
 // The transcriber sometimes hands back a Latin spelling of an Arabic name. A Latin-only query that matches nothing is
 // refused, not answered with a card that says the item does not exist.
{
 const k = makePage();
 const base = k.fetch;
 k.fetch = (u,o) => String(u).includes('/live/search') ? Promise.resolve(Response.json({items:[],ask_count:1})) : base(u,o);
 const latin = await k.liveRunTool({name:'search_products',args:{q:'accelerar'}}); await wait();
 check('a Latin-only query that matches nothing is refused instead of answered as not available', latin?.status==='latin_query_rejected' && !/مش لاقي/.test(textOf(k.__chat)), JSON.stringify(latin||{}).slice(0,80));
 const arabic = await k.liveRunTool({name:'search_products',args:{q:'كلير اير'}}); await wait();
 check('an Arabic miss is still answered as not available', arabic?.status!=='latin_query_rejected' && /مش لاقي/.test(textOf(k.__host)), JSON.stringify(arabic||{}).slice(0,60));
}
 // The words he actually uses all confirm: one of them is enough, by voice, with no second step and no set phrasing.
for (const yes of ['أيوه', 'ابعت', 'خلاص', 'كده تمام', 'أكد الطلب', 'ايوه اكد الطلب']) {
 const k = makePage({ordered:true}); k.cart.i['3:5'] = 1;
 const placed = () => k.__calls.filter(c=>c.url.endsWith('/orders/confirm')).length;
 simulated(k,'وريني السلة'); await k.liveRunTool({name:'show_invoice',args:{heard:'وريني السلة'}}); await wait();
 await k.liveRunTool({name:'place_order',args:{heard:yes}}); await wait();
 check(`«${yes}» confirms the order in one step`, placed() === 1, `confirm calls ${placed()}`);
}
// One confirmation at a time: a second place_order while one is open neither prepares nor shows again.
 {
  const k = makePage({ordered:true}); k.cart.i['3:5'] = 1;
  const count = (suffix) => k.__calls.filter(c=>c.url.endsWith(suffix)).length;
  await k.liveRunTool({name:'search_products',args:{q:'لبن'}}); simulated(k,'لبن'); await wait();
  simulated(k,'ورينى السلة'); await k.liveRunTool({name:'show_invoice',args:{heard:'ورينى السلة'}}); await wait();
  const first = await k.liveRunTool({name:'place_order',args:{heard:'وريني السلة'}}); await wait();
  const prep = count('/live/prepare-order');
  const second = await k.liveRunTool({name:'place_order',args:{heard:'Ayo.'}}); await wait();
  check('a second place_order while a confirmation is open is refused as pending', first?.status === 'confirm_shown' && second?.status === 'confirm_pending' && count('/live/prepare-order') === prep && !count('/orders/confirm'));
  simulated(k,'عندك ايه تاني'); await wait();
  check('other speech while a confirmation is pending neither places nor cancels', !count('/orders/confirm') && /أيوه أكد الطلب/.test(textOf(k.__host)));
  simulated(k,'ايوه'); await wait();
  check('his yes confirms the pending order once', count('/orders/confirm') === 1);
  simulated(k,'لا'); await wait();
  check('a no after the order was placed changes nothing', count('/orders/confirm') === 1);
 }
 // «خليهم شريطين» sets the line, it does not add a second one.
 {
  const k = makePage(); k.cart.i['1:15570'] = 1;
  const one = JSON.stringify(k.cart.i);
  simulated(k,'خليهم شريطين');
  const set = await k.liveRunTool({name:'set_quantity',args:{product_id:15570, qty:2, heard:'خليهم شريطين'}}); await wait();
  check('setting the quantity changes the existing line to two and adds no second row', set?.changed === true && set?.qty === 2 && k.cart.i['1:15570'] === 2 && Object.keys(k.cart.i).length === 1 && one !== JSON.stringify(k.cart.i));
  const gone = await k.liveRunTool({name:'set_quantity',args:{product_id:9999, qty:3, heard:'خليهم تلاتة'}}); await wait();
  check('setting a quantity for a product that is not in the cart changes nothing', gone?.changed === false && k.cart.i['1:15570'] === 2 && Object.keys(k.cart.i).length === 1);
  // «زوّد واحد» and «قلل واحد» are the same tool with a mode, and a subtract that would empty the line asks first.
  const up = await k.liveRunTool({name:'set_quantity',args:{product_id:15570, qty:1, mode:'add', heard:'زود واحد'}}); await wait();
  check('«زوّد واحد» adds one to the line', up?.changed === true && k.cart.i['1:15570'] === 3, `${up?.status} ${k.cart.i['1:15570']}`);
  const down = await k.liveRunTool({name:'set_quantity',args:{product_id:15570, qty:1, mode:'subtract', heard:'قلل واحد'}}); await wait();
  check('«قلل واحد» takes one off the line', down?.changed === true && k.cart.i['1:15570'] === 2, `${down?.status} ${k.cart.i['1:15570']}`);
  const empty = await k.liveRunTool({name:'set_quantity',args:{product_id:15570, qty:5, mode:'subtract', heard:'قلل خمسة'}}); await wait();
  check('a subtract that would empty the line asks before removing it', empty?.status === 'would_empty_line' && k.cart.i['1:15570'] === 2 && /هيشيل الصنف كله/u.test(empty?.say || ''), `${empty?.status} ${k.cart.i['1:15570']}`);
 }
 db.close();
}
console.log(out.join('\n'));
process.exit(failed ? 1 : 0);
