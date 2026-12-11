// A price that cannot be true. The owner found «مياه ايفيان 500 مل» at 2,500 EGP where a bottle of water is
// about 25, and the basket charged 2,595. A shelf-wide median cannot see that: the same shelf holds a six-pack
// and a dishwasher, and a pharmacy's median is 90 EGP while a course of niraparib really costs 160,000.
//
// So the detector compares like with like - single-serve drinks, and staple packs - and this test holds three
// things: the detector flags the water, it does not flag real prices (an espresso machine, a bulk pack, an
// oncology drug), and the catalogue that is about to be published has nothing flagged.
//
//   node cloudflare/test_prices.mjs
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const out = [];
const check = (name, ok, extra = '') => { out.push(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ' - ' + extra : ''}`); return ok; };

// 1. the detector, on rows written by hand
const rows = [
  // single-serve drinks: a normal bottle of water, a normal juice, a normal milk
  ...[1, 2, 3, 4, 5, 6, 7, 8].map((i) => ({ id: 100 + i, merchant_id: 1, name_ar: `مياه معدنية ${i}`, unit: '500 مل', price_cents: 1500 + i * 100, hidden: 0, price_on_request: 0 })),
  { id: 200, merchant_id: 1, name_ar: 'مياه ايفيان الطبيعية 500 مل', unit: '500 مل', price_cents: 250000, hidden: 0, price_on_request: 0 },
  { id: 201, merchant_id: 1, name_ar: 'مياه ايفيان الطبيعية 500 مل', unit: '500 مل', price_cents: 2500, hidden: 0, price_on_request: 0 },
  // real prices that must never be flagged
  { id: 300, merchant_id: 1, name_ar: 'ماكينة قهوة ديلونجي اسبريسو', unit: 'عبوة', price_cents: 4088800, hidden: 0, price_on_request: 0 },
  { id: 301, merchant_id: 1, name_ar: 'زيت زيتون سيناء 10 لتر', unit: '10 لتر', price_cents: 720000, hidden: 0, price_on_request: 0 },
  { id: 302, merchant_id: 1, name_ar: 'زيت معطر بالشاي الأبيض', unit: '800 مل', price_cents: 397000, hidden: 0, price_on_request: 0 },
  { id: 303, merchant_id: 3, name_ar: 'زيجولا 100 مجم 56 قرص', unit: 'أقراص', price_cents: 16000000, hidden: 0, price_on_request: 0 },
  { id: 304, merchant_id: 1, name_ar: 'ارز مصري 1 كجم', unit: 'كجم', price_cents: 3850, hidden: 0, price_on_request: 0 },
  ...[1, 2, 3, 4, 5, 6, 7, 8].map((i) => ({ id: 400 + i, merchant_id: 1, name_ar: `ارز ${i} كجم`, unit: 'كجم', price_cents: 3000 + i * 100, hidden: 0, price_on_request: 0 })),
];
const flagged = (list) => JSON.parse(execFileSync('python3', ['-c', `
import json, sys
sys.path.insert(0, 'scripts')
from price_sanity import flags
rows = json.loads(sys.stdin.read())
print(json.dumps(flags(rows)))
`], { cwd: here, input: JSON.stringify(list), encoding: 'utf8' }));
{
  const f = flagged(rows);
  check('the 2,500 EGP bottle of water is flagged', f.some((x) => x.id === 200), JSON.stringify(f.map((x) => x.id)));
  check('the 25 EGP bottle of water is not', !f.some((x) => x.id === 201), 'clean');
  check('an espresso machine is not a drink', !f.some((x) => x.id === 300), 'clean');
  check('a 10 litre tin of olive oil is not a single pack', !f.some((x) => x.id === 301), 'clean');
  check('a scented oil that mentions tea is not a drink', !f.some((x) => x.id === 302), 'clean');
  check('an oncology drug is priced by the course, not the kilo', !f.some((x) => x.id === 303), 'clean');
  check('rice is compared with rice and stays quiet', !f.some((x) => x.id >= 400), 'clean');
}

// 2. the catalogue that is about to be published: nothing flagged
const built = [join(here, 'site', 'out', 'data', 'm'), join(here, 'site', 'data', 'm')].filter((p) => existsSync(p));
if (!built.length) {
  check('no built catalogue to scan (skipped)', true, 'run site/build.py first to include it');
} else {
  const rowsOut = [];
  for (const root of built) {
    for (const m of readdirSync(root)) {
      const dir = join(root, m);
      if (!statSync(dir).isDirectory()) continue;
      for (const f of readdirSync(dir).filter((x) => x.endsWith('.json'))) {
        let list;
        try { list = JSON.parse(readFileSync(join(dir, f), 'utf8')); } catch { continue; }
        if (!Array.isArray(list)) continue;
        for (const p of list) rowsOut.push({ id: p.id, merchant_id: Number(m) || p.merchant_id, name_ar: p.name_ar || p.name,
          unit: p.unit, price_cents: p.price, hidden: p.hidden, price_on_request: p.price_on_request });
      }
    }
  }
  const f = flagged(rowsOut);
  check('the built catalogue has no impossible-looking price', f.length === 0,
    f.length ? `${f.length}, first: ${f[0].name} at ${f[0].price} (${f[0].times}x)` : `${rowsOut.length} prices checked`);
}

console.log(out.join('\n'));
const failed = out.filter((l) => l.startsWith('FAIL'));
console.log(`\n${out.length - failed.length}/${out.length} passed`);
process.exit(failed.length ? 1 : 0);
