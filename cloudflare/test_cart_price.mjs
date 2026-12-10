// The numbers on the drawer must be the numbers the server will charge. Before an order is placed, the basket
// is priced again: if anything moved the drawer shows the new numbers and asks for a second press, and if the
// server cannot answer at all nothing is ordered. This runs the real pre-charge code from the page.
import { readFileSync } from 'node:fs';
let fail = 0;
const ok = (cond, msg) => { if (!cond) { fail++; console.log('FAIL ' + msg); } else console.log('ok   ' + msg); };

const html = readFileSync(new URL('./site/index.html', import.meta.url), 'utf8');
const MARK = 'window.place=async from=>{';
const start = html.indexOf(MARK);
const stopMark = 'VOICE.placing=true; window.__placing=true;';
const end = html.indexOf(stopMark, start);
ok(start > 0 && end > start, 'the pre-charge part of place() is in the page');
const head = html.slice(start + MARK.length, end);
const sigStart = html.indexOf('const quoteSig=');
const sigEnd = html.indexOf('let PRICE_MOVED=false;') + 'let PRICE_MOVED=false;'.length;
const helpers = html.slice(sigStart, sigEnd);

const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
const run = (stubs, from) => new AsyncFunction('stubs', 'from', `
  const {VOICE,cartCount,CART_POR,LAB_NEEDED,PICKUP,addr,QT,cart,parseKey,api,openCart,toast,t,window,useWallet} = stubs;
  ${helpers}
  ${head}
`)(stubs, from);

const base = () => {
  const calls = { toast: [], openCart: 0 };
  const stubs = {
    VOICE: { placing: false }, cartCount: () => 1, CART_POR: false, LAB_NEEDED: false, PICKUP: false,
    addr: 'شارع 1', useWallet: false, cart: { i: { '3:59:6356': 2 } },
    parseKey: (k) => { const [merchant_id, product_id, variant_id] = k.split(':').map(Number); return { merchant_id, product_id, variant_id }; },
    api: null, openCart: async () => { calls.openCart++; },
    toast: (m) => { calls.toast.push(m); }, t: (ar) => ar, window: {},
  };
  return { stubs, calls };
};
const shown = (cash) => ({ subtotal: 14900, delivery_fee: 2000, cash_to_pay: cash, wallet_used: 0,
  stores: [{ lines: [{ product_id: 59, variant_id: 6356, qty: 2, line: 14900 }] }] });

// 1. The server cannot answer: nothing is ordered, and he is told why.
{
  const { stubs, calls } = base();
  stubs.QT = shown(16900);
  stubs.api = async () => { throw new Error('7500'); };
  await run(stubs, 'button');
  ok(calls.toast.length === 1 && /nothing was ordered|مفيش طلب/.test(calls.toast[0]), 'a quote that fails stops the order and says so');
  ok(calls.openCart === 0, 'a failed quote does not redraw the basket as if the numbers were fine');
  ok(stubs.window.__placing === undefined, 'nothing was marked as being placed');
}

// 2. The price moved: the drawer shows the new numbers and the order waits for a second press.
{
  const { stubs, calls } = base();
  stubs.QT = shown(16900);
  stubs.api = async () => shown(17900);
  await run(stubs, 'button');
  ok(calls.openCart === 1, 'a moved price redraws the basket with the new numbers');
  ok(calls.toast.some((m) => /اتغيرت/.test(m)), 'and says the numbers changed');
  ok(stubs.window.__placing === undefined, 'the order is not placed on the first press');
}

// 3. Nothing moved: the charge goes ahead.
{
  const { stubs, calls } = base();
  stubs.QT = shown(16900);
  stubs.api = async () => shown(16900);
  await run(stubs, 'button');
  ok(calls.openCart === 0 && calls.toast.length === 0, 'the same numbers go straight through to the charge');
}

// 4. A moved line price is a moved basket even when the cash total happens to match.
{
  const { stubs, calls } = base();
  const a = shown(16900);
  const b = shown(16900);
  b.stores[0].lines[0].line = 13900; b.subtotal = 13900; b.delivery_fee = 3000;
  stubs.QT = a; stubs.api = async () => b;
  await run(stubs, 'button');
  ok(calls.openCart === 1, 'a line price that moved is caught even when the cash total is unchanged');
}

// 5. The signature ignores the order the stores and lines come back in.
{
  const s = new Function(`${helpers}; return quoteMoved;`)();
  const a = shown(16900);
  const b = shown(16900);
  b.stores = [{ lines: [...a.stores[0].lines] }];
  ok(s(a, b) === false, 'the same basket in a different order is not a price change');
  ok(s(a, null) === true, 'a missing quote counts as a change');
}

console.log(fail ? `\n${fail} FAILED` : '\nALL PASS');
process.exit(fail ? 1 : 0);
