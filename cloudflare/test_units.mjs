// Two defects found on production on 2026-12-10, kept as tests so they cannot come back:
//   1. "20 قرص" inside a drug's name was read as a quantity, so one strip of 63 was invoiced at 1,260.
//   2. "ارموويك 50 مجم" was answered with the 150 mg row, which is a different medicine strength.
//   node cloudflare/test_units.mjs
import { readSpokenLine, strengthIn, strengthOk, strengthAsk, invoiceFromOrder } from './src/assistant.js';

const out = [];
const check = (name, ok, extra = '') => { out.push(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ' - ' + extra : ''}`); return ok; };

const row = { name_ar: 'بيوريفامين 200مجم 20 قرص شريط', name_en: 'BIOREFAMIN 200 MG 20 F.C.TABS' };

// 1. the pack count is part of the name
{
  const sp = readSpokenLine(row, 'عايز بيوريفامين 200مجم 20 قرص شريط');
  check('a pack count next to the name is not a quantity', sp.spokenQty !== 20, String(sp.spokenQty));
  check('and the name itself is still recognised', sp.nameScore >= 0.55, String(sp.nameScore));
}
{
  const sp = readSpokenLine(row, 'عايز 2 بيوريفامين');
  check('a number before the name is still a quantity', sp.spokenQty === 2, String(sp.spokenQty));
}
{
  const sp = readSpokenLine(row, 'عايز 2 علبة بيوريفامين');
  check('a number before a container word is a quantity', sp.spokenQty === 2, String(sp.spokenQty));
}
{
  const sp = readSpokenLine(row, 'عايز 200 مجم بيوريفامين');
  check('a strength in front of the name is not a quantity', sp.spokenQty !== 200, String(sp.spokenQty));
}

// 2. a strength is part of the medicine's identity
{
  const want = strengthIn('فيه ارموويك 50 مجم؟');
  check('the strength in the sentence is read', want && want.value === 50 && want.unit === 'مجم', JSON.stringify(want));
  check('the 150 mg row is not a substitute for the 50', strengthOk(want, { name_ar: 'ارموويك 150مجم 20 قرص' }) === false);
  check('the 50 mg row is kept', strengthOk(want, { name_ar: 'ارموويك 50مجم 20 قرص' }) === true);
  check('a row that states no strength is not contradicted', strengthOk(want, { name_ar: 'ارموويك 20 قرص' }) === true);
  check('no strength asked means no row is removed', strengthOk(null, { name_ar: 'ارموويك 150مجم 20 قرص' }) === true);
}
{
  const want = strengthIn('عايز 500 مل شراب');
  check('a volume strength is read the same way', want && want.value === 500 && want.unit === 'مل', JSON.stringify(want));
}

// A strength said without its unit is still the strength. Found on production: «وكمان ارموويك 50» invoiced
// fifty boxes of ارموويك 150مجم at 1,600 instead of one at 32.
{
  const rows = [{ id: 59, name_ar: 'ارموويك 50مجم 20 قرص', merchant_id: 3, price_cents: 4300,
    unit: 'شريط · 10', in_stock: 1, merchant_name: 'صيدلية الشفاء', category: 'أدوية' }];
  const inv = invoiceFromOrder(rows, { items: [{ product_id: 59, qty: 50 }] }, { text: 'وكمان ارموويك 50', preIds: [] });
  const line = (inv.items || [])[0];
  // Either the line is held for review or it is one pack: what must never happen is fifty.
  check('a strength said without its unit is never a quantity of fifty', !line || line.qty === 1,
    line ? String(line.qty) : 'held for review: ' + ((inv.held || [])[0] || {}).reason);
}


// ── The four cases the customer's review named, as permanent tests. Each has a name, so a report can point
// at it and a failure says which case came back. The rule they hold down: a number in a drug's name is a
// specification (strength, pack size), never a quantity; a strength is the medicine's identity, never a
// substitute; the unit price is the row's own price for the unit sold; the quantity is the word he said.
const strip = { id: 317, name_ar: 'بيوريفامين 200مجم 20 قرص', merchant_id: 3, price_cents: 6300,
  unit: 'شريط · 10', in_stock: 1, merchant_name: 'صيدلية الشفاء', category: 'أدوية' };
const box = { ...strip, price_cents: 12600, unit: 'علبة · 20' };
const noWallet = { wallet_cents: 0, pass: false, delivery_fee: 0, cashback_bp: 0, preIds: [] };

// CASE 1: «بيوريفامين 200 مجم 20 قرص شريط» is one strip at 63, not twenty.
{
  const inv = invoiceFromOrder([strip], { items: [{ product_id: 317, qty: 20 }] }, { ...noWallet, text: 'بيوريفامين 200 مجم 20 قرص شريط' });
  const line = (inv.items || [])[0];
  check('CASE 1 a pack count in the name is one unit, at the strip price 63', !!line && line.qty === 1 && line.line_total === 6300,
    line ? `qty ${line.qty} line ${line.line_total}` : 'no line');
  check('CASE 1 and never twenty strips (1,260)', !line || line.line_total !== 126000, line ? String(line.line_total) : 'no line');
}

// CASE 2: a strip and a box of the same drug are two prices, 63 and 126, and one is never charged for the other.
{
  const s = invoiceFromOrder([strip], { items: [{ product_id: 317, qty: 1 }] }, noWallet);
  const b = invoiceFromOrder([box], { items: [{ product_id: 317, qty: 1 }] }, noWallet);
  const sp = (s.items[0] || {}).line_total, bp = (b.items[0] || {}).line_total;
  check('CASE 2 a strip is 63 and a box is 126', sp === 6300 && bp === 12600, `strip ${sp} box ${bp}`);
  check('CASE 2 the two units are not priced alike', sp !== bp, `${sp} vs ${bp}`);
}

// CASE 3: «ارموويك 50» is the 50 mg row, the 150 mg row is refused, and it is one pack.
{
  const both = [{ name_ar: 'ارموويك 50مجم 20 قرص' }, { name_ar: 'ارموويك 150مجم 20 قرص' }];
  const want = strengthAsk('ارموويك 50', both);
  check('CASE 3 «ارموويك 50» reads as 50 mg', !!want && want.value === 50, JSON.stringify(want));
  check('CASE 3 and it only lets the 50 mg row through', strengthOk(want, both[0]) === true && strengthOk(want, both[1]) === false);
  check('CASE 3 a bare number no row carries as a strength is not one', strengthAsk('بنطلون جينز 32', [{ name_ar: 'بنطلون جينز' }]) === null);
  check('CASE 3 the 150 mg row is refused for a 50 mg ask', strengthOk(want, { name_ar: 'ارموويك 150مجم 20 قرص' }) === false);
  check('CASE 3 the 50 mg row is the one kept', strengthOk(want, { name_ar: 'ارموويك 50مجم 20 قرص' }) === true);
  const row = { id: 59, name_ar: 'ارموويك 50مجم 20 قرص', merchant_id: 3, price_cents: 4300, unit: 'شريط · 10', in_stock: 1 };
  const inv = invoiceFromOrder([row], { items: [{ product_id: 59, qty: 50 }] }, { ...noWallet, text: 'وكمان ارموويك 50' });
  const line = (inv.items || [])[0];
  check('CASE 3 and it is never fifty packs', !line || line.qty === 1, line ? String(line.qty) : 'held for review');
}

// CASE 4: «2 شريط» is a quantity of two.
{
  const sp = readSpokenLine(strip, 'عايز 2 شريط بيوريفامين');
  check('CASE 4 «2 شريط» reads as two', sp.spokenQty === 2, String(sp.spokenQty));
  const inv = invoiceFromOrder([strip], { items: [{ product_id: 317, qty: 2 }] }, { ...noWallet, text: 'عايز 2 شريط بيوريفامين' });
  const line = (inv.items || [])[0];
  check('CASE 4 and two strips is 126', !!line && line.qty === 2 && line.line_total === 12600,
    line ? `qty ${line.qty} line ${line.line_total}` : 'no line');
}

console.log(out.join('\n'));
const failed = out.filter((l) => l.startsWith('FAIL'));
console.log(`\n${out.length - failed.length}/${out.length} passed`);
process.exit(failed.length ? 1 : 0);

