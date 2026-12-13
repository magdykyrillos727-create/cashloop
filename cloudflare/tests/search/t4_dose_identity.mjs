// Catalogue-driven dose identity, through the real search: asking for a strength that does not exist for a brand
// must never be answered with another strength of that brand, and asking for one that exists must give it.
import { makeEnv, mod } from './lib/setup.mjs';
import { suite } from './lib/check.mjs';
import * as G from './lib/gen.mjs';
const S = suite('t4_dose_identity');
const { env, prods } = await makeEnv({ mode: 'nobudget' });
const A = await mod('assistant.js');
const sellable = prods.filter((p) => p.hidden === '0' && p.in_stock === '1' && p.price_on_request === '0' && p.merchant_id === '3');
const brandOf = (p) => ((G.words(p.name_ar)[0] || '').match(/^[^\d.]+/) || [''])[0];
const dosesByBrand = new Map();
for (const p of prods.filter((x) => x.merchant_id === '3' && x.hidden === '0')) {
  const set = dosesByBrand.get(brandOf(p)) || dosesByBrand.set(brandOf(p), new Set()).get(brandOf(p));
  for (const d of G.doses(p.name_ar + ' ' + (p.name_en || ''))) set.add(d);
}
const cands = sellable.filter((p) => { const b = brandOf(p); return b && b.length >= 4 && /mg$/.test([...G.doses(p.name_ar)].join(',')); });
const pick = G.sample(cands, +(process.env.N || 350), 5);
let exist = 0, existTop = 0, absent = 0, absentViolations = 0, bare = 0, bareTop = 0; const bad = [];
for (const p of pick) {
  const brand = brandOf(p); const mine = [...G.doses(p.name_ar)].find((d) => d.endsWith('mg'));
  const v = mine.replace('mg', '');
  // 1) the dose that exists
  let r = await A.searchProducts(env, `${brand} ${v} مجم`, 6); exist++;
  if (r[0] && G.doses(r[0].name_ar + ' ' + (r[0].name_en || '')).has(mine)) existTop++; else if (bad.length < 5) bad.push(`exists ${brand} ${v}: top=${r[0] ? r[0].name_ar.slice(0, 30) : 'none'}`);
  // 2) a dose that does not exist for this brand
  const have = dosesByBrand.get(brand) || new Set();
  const wrong = [25, 75, 125, 175, 225, 625, 777, 333].find((x) => !have.has(`${x}mg`));
  r = await A.searchProducts(env, `${brand} ${wrong} مجم`, 6); absent++;
  const viol = r.filter((x) => G.words(x.name_ar)[0] === brand && [...G.doses(x.name_ar)].some((d) => d.endsWith('mg') && d !== `${wrong}mg`));
  if (viol.length) { absentViolations++; if (bad.length < 8) bad.push(`ABSENT ${brand} ${wrong}: returned ${viol[0].name_ar.slice(0, 40)}`); }
  // 3) the dose said without a unit. The Worker reads only 21..1000 as a dose (a small number is a quantity:
  //    «باريتافا 4» may be four boxes), so only those are asked here.
  if (!(Number(v) > 20 && Number(v) <= 1000 && Number.isInteger(Number(v)))) continue;
  r = await A.searchProducts(env, `${brand} ${v}`, 6); bare++;
  if (r.some((x) => G.doses(x.name_ar + ' ' + (x.name_en || '')).has(mine)) && !r.some((x) => [...G.doses(x.name_ar)].some((d) => d.endsWith('mg') && d !== mine) && !G.doses(x.name_ar).has(mine))) bareTop++;
}
S.rate('asked dose exists -> top result carries it', existTop, exist, 0.93, bad.slice(0, 3).join(' | '));
S.check('asked dose absent -> a different dose of the same brand is NEVER returned', absentViolations === 0, `${absentViolations}/${absent} violations. ${bad.filter((b) => b.startsWith('ABSENT')).slice(0, 3).join(' | ')}`);
S.rate('bare number («فيزرت 100») -> only rows with that dose', bareTop, bare, 0.9);
process.exit(S.finish() ? 1 : 0);
