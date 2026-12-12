// Where the cashback chip is drawn, and where it is not.
//
// His rule: the pharmacy (الشفاء) does not show cashback next to the item; every other sector does. The invoice
// total keeps one cashback line and sums every line's cashback, the pharmacy's included. The chip rule is read out
// of the page's own code, so a change to it fails here rather than on his phone.
//
//   node cloudflare/test_cashback_chip.mjs
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('./site/voice2.js', import.meta.url), 'utf8');
const start = src.indexOf('let MERCHANT_RATES');
const end = src.indexOf('function ai2Render()');
if (start < 0 || end < 0) { console.log('FAIL the chip helpers are not in voice2.js'); process.exit(1); }
const block = src.slice(start, end);

let pass = 0, fail = 0;
const ok = (cond, msg) => { if (cond) { pass++; console.log('ok   ' + msg); } else { fail++; console.log('FAIL ' + msg); } };

// The manifest the page loads. الشفاء keeps show_cashback 1 here on purpose, so this proves the sector is what
// hides the chip, not the flag.
const RATES = {
  1: { id: 1, sector: 'hyper', cashback_bp: 300, show_cashback: 1 },
  3: { id: 3, sector: 'pharmacy', cashback_bp: 800, show_cashback: 1 },
  4: { id: 4, sector: 'clothes', cashback_bp: 1000, show_cashback: 1 },
};
const body = block.replace('let MERCHANT_RATES = null;', 'var MERCHANT_RATES = RATES_ARG;');
const make = new Function('RATES_ARG', 'fetch', `${body}; return { cashbackChip, cbRateOf };`);
const api = make(RATES, () => ({ then: () => ({ catch: () => {} }) }));
const chip = api.cashbackChip;

const hyper = chip({ merchant_id: 1 }, 3850);
ok(hyper === 115, `a هايبر line of 38.50 shows a 1.15 chip (${hyper})`);
const clothes = chip({ merchant_id: 4 }, 21200);
ok(clothes === 2120, `a محل الأناقة line of 212.00 shows a 21.20 chip (${clothes})`);
const pharm = chip({ merchant_id: 3 }, 7600);
ok(pharm === 0, `a الشفاء line of 76.00 shows no chip, even though the shop earns 800 bp (${pharm})`);
ok(chip({ merchant_id: 3, sector: 'pharmacy' }, 7600) === 0, 'and the sector on the row is enough when the shop is not in the manifest yet');
ok(chip({ merchant_id: 99 }, 5000) === 0, 'a shop with no rate shows nothing rather than a guess');
ok(chip({ merchant_id: 4, show_cashback: 1, cashback_bp: 500, sector: 'clothes' }, 10000) === 500, 'a product with its own 5% setting uses it');

console.log(`\n${pass}/${pass + fail} checks passed`);
process.exit(fail ? 1 : 0);
