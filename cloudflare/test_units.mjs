// Two defects found on production on 2026-12-10, kept as tests so they cannot come back:
//   1. "20 قرص" inside a drug's name was read as a quantity, so one strip of 63 was invoiced at 1,260.
//   2. "ارموويك 50 مجم" was answered with the 150 mg row, which is a different medicine strength.
//   node cloudflare/test_units.mjs
import { readSpokenLine, strengthIn, strengthOk, invoiceFromOrder } from './src/assistant.js';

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

console.log(out.join('\n'));
const failed = out.filter((l) => l.startsWith('FAIL'));
console.log(`\n${out.length - failed.length}/${out.length} passed`);
process.exit(failed.length ? 1 : 0);

