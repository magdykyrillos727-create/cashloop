// The confirm path: the screen is the reference until the tap, the server is the reference at the tap.
// This runs the real place() from the page against a stubbed server and checks the three cases the owner
// named: numbers that match, a price that moved, and a server that does not answer.
import { readFileSync } from 'node:fs';
let fail = 0;
const ok = (cond, msg) => { if (!cond) { fail++; console.log('FAIL ' + msg); } else console.log('ok   ' + msg); };

const html = readFileSync(new URL('./site/index.html', import.meta.url), 'utf8');
const MARK = 'window.place=async from=>{';
const start = html.indexOf(MARK);
const endMark = '}finally{VOICE.placing=false;window.__placing=false}};';
const end = html.indexOf(endMark, start);
ok(start > 0 && end > start, 'place() is in the page');
const body = html.slice(start, end + endMark.length);   // the whole statement: window.place=async from=>{...};

const sigStart = html.indexOf('const quoteSig=');
const sigEnd = html.indexOf('let PRICE_MOVED=false;') + 'let PRICE_MOVED=false;'.length;
const helpers = html.slice(sigStart, sigEnd);

const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;

function harness(serverAnswer) {
  const seen = { toast: [], openCart: 0, requests: [], hash: null, closed: 0 };
  const btn = { disabled: false, innerHTML: 'تأكيد الطلب' };
  const QT = { subtotal: 14900, delivery_fee: 2000, cash_to_pay: 16900, wallet_used: 0,
    stores: [{ lines: [{ product_id: 59, variant_id: 6356, qty: 2, price: 4300, line: 8600 },
                       { product_id: 317, variant_id: 6386, qty: 1, price: 6300, line: 6300 }] }] };
  const stubs = {
    VOICE: { placing: false }, cartCount: () => 3, CART_POR: false, LAB_NEEDED: false, PICKUP: false,
    addr: 'شارع 1', useWallet: false, tel: '01012345678',
    cart: { i: { '3:59:6356': 2, '3:317:6386': 1 } },
    QT,
    parseKey: (k) => { const [merchant_id, product_id, variant_id] = k.split(':').map(Number); return { merchant_id, product_id, variant_id }; },
    api: async () => { throw new Error('unused'); },
    openCart: async () => { seen.openCart++; },
    toast: (m) => { seen.toast.push(String(m)); }, t: (ar) => ar, AR: (n) => String(n),
    rxPhotos: {}, labSlot: null, saveCart: () => {}, closeCart: () => { seen.closed++; },
    document: { getElementById: () => btn },
    localStorage: {},
    location: { set hash(v) { seen.hash = v; }, get hash() { return seen.hash; } },
    window: { basketQuote:{key:()=> 'test-key',peek:()=>QT}, __API_BASE: 'https://api.test', __DEVICE: 'dev1', __placing: false },
    fetch: async (url, opts) => { seen.requests.push({ url, body: JSON.parse(opts.body) }); return serverAnswer(); },
    // qbankLog بيسجّل سؤال العميل في سجل البحث بعد نجاح الطلب — دالة موجودة في الصفحة الحقيقية، والهارنس
    // بيكمّلها فاضية عشان يعدّي على نفس المسار بدل ما يقع على ReferenceError ويبلع الطلب.
    qbankLog: () => {},
  };
  const run = new AsyncFunction('S', 'from', `
    const {VOICE,cartCount,CART_POR,LAB_NEEDED,PICKUP,addr,useWallet,tel,QT,parseKey,api,openCart,toast,t,AR,labSlot,saveCart,closeCart,document,localStorage,location,window,fetch,qbankLog}=S;
    const shownQuoteKey='test-key', drawerItems=()=>[];
    let cart=S.cart, rxPhotos=S.rxPhotos;   // the page reassigns both when the order lands
    ${helpers}
    ${body}
    return window.place(from);
  `);
  return { run: () => run(stubs, 'button'), seen, stubs, btn };
}

// 1. The numbers match: the order is placed, and the lines carry what the drawer showed.
{
  const h = harness(() => ({ status: 200, ok: true, json: async () => ({ order: { id: 7, public_id: 'CL-7' } }) }));
  await h.run();
  const req = h.seen.requests[0];
  ok(!!req, 'the confirm sends one request');
  const lines = (req && req.body.items) || [];
  ok(lines.length === 2, 'every line of the basket goes over');
  ok(lines.every((l) => l.variant_id), 'each line carries the unit the customer picked');
  ok(lines[0].unit_price_cents === 4300 && lines[1].unit_price_cents === 6300, 'each line carries the price the drawer showed');
  ok(h.seen.hash === '#/orders', 'a matching confirm places the order');
  ok(h.seen.closed === 1, 'the drawer closes on the order it placed');
}

// 2. The price moved: nothing is placed, the drawer is redrawn and the customer decides again.
{
  const h = harness(() => ({ status: 409, ok: false, json: async () => ({ error: 'الأرقام اتغيرت', rule: 'price_changed', lines: [{ product_id: 59, shown: 4300, now: 4700 }] }) }));
  await h.run();
  ok(h.seen.hash !== '#/orders', 'a moved price places nothing');
  ok(h.seen.openCart === 1, 'and the drawer is redrawn with the new numbers');
  ok(h.seen.toast.some((m) => /اتغيرت/.test(m)), 'and he is told the numbers changed');
}

// 3. The server does not answer: nothing is placed, and the button comes back.
{
  const h = harness(() => { const e = new Error('The operation was aborted'); e.name = 'AbortError'; throw e; });
  await h.run();
  ok(h.seen.hash !== '#/orders', 'a server that does not answer places nothing');
  ok(h.seen.toast.length > 0, 'and he is told');
  ok(h.btn.disabled === false, 'the button comes back so he can try again');
  ok(h.stubs.window.__placing === false, 'the page is not left thinking an order is in flight');
}

// 4. An estimate is not a price to charge: numbers that came from the page catalogue because the server did
// not answer keep the confirm off, even if a stale screen still has the button in reach.
{
  const h = harness(() => ({ status: 200, ok: true, json: async () => ({ order: { id: 8, public_id: 'CL-8' } }) }));
  h.stubs.QT._local = true;
  await h.run();
  ok(h.seen.requests.length === 0, 'local-only prices send nothing to the server');
  ok(h.seen.hash !== '#/orders', 'and places no order');
  ok(h.seen.toast.some((m) => /هات إجمالي/.test(m)), 'and he is told to fetch the invoice total');
}

// 5. The signature still ignores the order lines come back in.
{
  const s = new Function(`${helpers}; return quoteMoved;`)();
  const a = { subtotal: 100, delivery_fee: 20, cash_to_pay: 120, wallet_used: 0, stores: [{ lines: [{ product_id: 1, variant_id: 2, qty: 1, line: 100 }] }] };
  const b = JSON.parse(JSON.stringify(a));
  ok(s(a, b) === false, 'the same basket in a different order is not a price change');
  b.stores[0].lines[0].line = 90;
  ok(s(a, b) === true, 'a moved line is a price change');
}

console.log(fail ? `\n${fail} FAILED` : '\nALL PASS');
process.exit(fail ? 1 : 0);
