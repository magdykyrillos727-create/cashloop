// The basket when the server cannot price it: the page shows the numbers it already knows, says they are an
// estimate, and keeps the confirm off. The row it draws may come from the store list, from a shelf card or
// from the product page the customer is standing on - all three count, because all three drew a price.
import { readFileSync } from 'node:fs';
let fail = 0;
const ok = (cond, msg) => { if (!cond) { fail++; console.log('FAIL ' + msg); } else console.log('ok   ' + msg); };

const html = readFileSync(new URL('./site/index.html', import.meta.url), 'utf8');
const start = html.indexOf('function localLine(');
const end = html.indexOf('window.cartRetry=()=>openCart();');
ok(start > 0 && end > start, 'localLine and drawerLocal are in the page');
const code = html.slice(start, end);

const parseKey = (k) => {
  const [m, a, b] = String(k).split(':');
  return { merchant_id: +m, product_id: +a, variant_id: b ? +b : null };
};

function build(cart, storeRows, pageRows, pageVariants) {
  const box = { innerHTML: '' };
  const f = new Function('cart', 'MS', 'PC', 'PCV', 'parseKey', 't', 'esc', 'fmt', 'AR', 'splitName', '$', 'window',
    `${code}; return {localLine, localLines, drawerLocal};`);
  const api = f(cart, storeRows, pageRows, pageVariants, parseKey,
    (ar) => ar, (s) => String(s ?? ''), (c) => (c / 100).toFixed(2), (n) => String(n),
    (n) => ({ ar: String(n || '') }), () => box, {});
  api.box = box;
  return api;
}

const CART = { m: null, i: { '4:10918': 1 } };
const pageRow = { id: 10918, name_ar: 'تيشيرت رجالي قطن سادة - أزرق', price: 29369, unit: 'قطعة' };

// The row the customer is looking at on its own page, with the store list never opened in this session.
const t1 = build(CART, [], { 10918: pageRow }, {});
const line = t1.localLine('4:10918', 1);
ok(line.known === true, 'a row drawn by the product page is priced without the store list');
ok(line.price === 29369, 'and the price is the one the page drew: ' + line.price);
ok(line.line === 29369, 'and the line total follows the quantity');

// The same row, but the store list has it: unchanged behaviour.
const t2 = build(CART, [{ id: 4, products: [pageRow] }], {}, {});
ok(t2.localLine('4:10918', 1).price === 29369, 'the store list still prices the row it carries');

// A unit the customer picked on the card prices at the unit's own price, not the row's.
const t3 = build({ m: null, i: { '3:317:9001': 2 } }, [],
  { 317: { id: 317, name_ar: 'بيوريفامين', price: 6300 } },
  { 317: [{ id: 6386, price: 6300 }, { id: 9001, price: 4200 }] });
ok(t3.localLine('3:317:9001', 2).line === 8400, 'the chosen unit prices the line, times the quantity');

// The drawer says out loud that the numbers are an estimate and keeps the confirm off.
t1.drawerLocal('السيرفر مش بيرد');
const shown = t1.box.innerHTML;
ok(/تقدير/.test(shown), 'the estimate is labelled تقدير when the server cannot price the basket');
ok(/293\.69/.test(shown), 'and the number on the drawer is the page price');
ok(/disabled/.test(shown), 'and the confirm is disabled');
ok(/id="cartretry"/.test(shown), 'and there is the slot openCart puts the retry button in');

// A row the page has never drawn still refuses to invent a number.
const t4 = build(CART, [], {}, {});
t4.drawerLocal('السيرفر مش بيرد');
const unknown = t4.box.innerHTML;
ok(/…/.test(unknown), 'a row the page does not know shows no number at all');
ok(!/0\.00/.test(unknown), 'and never a zero that reads like a price');

console.log(fail ? `\n${fail} FAILED` : '\nALL PASS');
process.exit(fail ? 1 : 0);
