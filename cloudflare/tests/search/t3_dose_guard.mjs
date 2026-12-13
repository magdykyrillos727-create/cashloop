// The dose guard: a medicine's strength is part of what it is. 50 is not 150, 0.5% is not 5%, 7.5 is not 5.
import { makeEnv, mod, loadProducts } from './lib/setup.mjs';
import { suite } from './lib/check.mjs';
import * as G from './lib/gen.mjs';
const S = suite('t3_dose_guard');
await makeEnv({ mode: 'nobudget' });
const A = await mod('assistant.js');
const row = (n, e = '') => ({ name_ar: n, name_en: e });
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const reads = [
  ['فيزرت 100 مجم', { value: 100, unit: 'مجم' }], ['فيزرت ١٠٠ مجم', { value: 100, unit: 'مجم' }], ['ادويستادين 7.5مجم 30 قرص', { value: 7.5, unit: 'مجم' }],
  ['شراب 120 مل', { value: 120, unit: 'مل' }], ['كريم 30 جم', { value: 30, unit: 'جم' }], ['داكساس 500 mg', { value: 500, unit: 'مجم' }],
  ['موكسي ديجرين 0.5%', { value: 0.5, unit: '%' }], ['فيتامين 1000 ميكروجرام', { value: 1000, unit: 'مكجم' }], ['بنادول اكسترا', null], ['لبن 1 لتر', null],
];
for (const [t, want] of reads) S.check(`strengthIn("${t}")`, eq(A.strengthIn(t), want), JSON.stringify(A.strengthIn(t)));

const cases = [
  // [asked, row name, expected strengthOk]
  ['فيزرت 100 مجم', 'فيزرت 100 مجم 30 قرص', true], ['فيزرت 100 مجم', 'فيزرت 50 مجم 30 قرص', false], ['فيزرت 100 مجم', 'فيزرت 150 مجم', false],
  ['فيزرت 50 مجم', 'فيزرت 150 مجم', false], ['فيزرت 100 مجم', 'فيزرت', true],
  ['كيتوفان 100 مجم', 'كيتوفان حقن 100مجم/2مل 3 امبولات', true], ['كيتوفان 2 مل', 'كيتوفان حقن 100مجم/2مل 3 امبولات', true],
  ['شراب 100 مجم', 'شراب 5 مل 100 مجم', true],
  ['ادويستادين 5 مجم', 'ادويستادين 7.5مجم 30 قرص', false], ['ادويستادين 7.5 مجم', 'ادويستادين 7.5مجم 30 قرص', true],
  ['قطرة 0.5%', 'قطرة 5% 10 مل', false], ['قطرة 0.5%', 'قطرة 0.5% 10 مل', true], ['قطرة 5%', 'قطرة 0.5% 10 مل', false],
  ['كبسول 30 مجم', 'كبسول ٣٠ مجم', true], ['كبسول 40 مجم', 'كبسول ٣٠ مجم', false],
  ['داكساس 500 مجم', 'DAXAS 500 MG 10 TABS', true], ['داكساس 250 مجم', 'DAXAS 500 MG 10 TABS', false],
];
for (const [asked, name, expect] of cases) {
  const want = A.strengthAsk(asked, [row(name)]);
  const got = want ? A.strengthOk(want, row(name)) : true;
  S.check(`ask «${asked}» vs row «${name}» -> ${expect ? 'keep' : 'drop'}`, got === expect, `want=${JSON.stringify(want)} got=${got}`);
}
const multi = [['مانيتول 20% محلول 500 مل', 'مانيتول 20% محلول وريدي 250 مل', false], ['مانيتول 20% محلول 500 مل', 'مانيتول 20% محلول وريدي 500 مل', true],
  ['جلوكوز 10% 250 مل', 'جلوكوز 10% زجاجة 50 مل', false], ['جلوكوز 10% 250 مل', 'جلوكوز 10% زجاجة 250 مل', true], ['جلوكوز 10% 250 مل', 'جلوكوز 10%', true]];
for (const [asked, name, expect] of multi) {
  const want = A.strengthAsk(asked, [row(name)]);
  const extra = A.extraStrengthsOk ? A.extraStrengthsOk(asked, row(name)) : true;
  S.check(`multi-strength ask «${asked}» vs «${name}» -> ${expect ? 'keep' : 'drop'}`, (want ? A.strengthOk(want, row(name)) : true) && extra === expect || (!expect && ((want && !A.strengthOk(want, row(name))) || !extra)), `extra=${extra}`);
}
// Data driven: every strength a name states must be accepted when it is the one asked for.
const prods = loadProducts().filter((p) => p.hidden === '0');
let n = 0, ok = 0; const bad = [];
for (const p of prods) {
  const ds = [...G.doses(p.name_ar)];
  for (const d of ds) {
    const unit = d.endsWith('mcg') ? 'مكجم' : d.endsWith('mg') ? 'مجم' : d.endsWith('ml') ? 'مل' : 'جم';
    const value = Number(d.replace(/(mcg|mg|ml|g)$/, ''));
    n++;
    if (A.strengthOk({ value, unit }, row(p.name_ar, p.name_en || ''))) ok++; else if (bad.length < 4) bad.push(`${p.id}:${p.name_ar.slice(0, 40)} asked ${d}`);
  }
}
S.rate('every strength stated in a catalogue name is accepted when asked', ok, n, 0.999, bad.join(' | '));
// and a strength the name does NOT state is refused (value off by one step)
let m = 0, refused = 0;
for (const p of prods.filter((x) => x.merchant_id === '3').slice(0, 4000)) {
  const ds = [...G.doses(p.name_ar)].filter((d) => /mg$/.test(d));
  if (ds.length !== 1) continue;
  const v = Number(ds[0].replace('mg', '')); const wrong = v * 3 + 1;
  if (G.doses(p.name_ar + ' ' + (p.name_en || '')).has(`${wrong}mg`)) continue;
  m++; if (!A.strengthOk({ value: wrong, unit: 'مجم' }, row(p.name_ar, p.name_en || ''))) refused++;
}
S.rate('a strength the name does not state is refused', refused, m, 0.99);
process.exit(S.finish() ? 1 : 0);
