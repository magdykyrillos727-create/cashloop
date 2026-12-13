// A sentence with several things: every part must be answered from ITS OWN words (the first version ranked all
// parts together and cut at 300 ids, so the last items starved).
import { makeEnv, mod } from './lib/setup.mjs';
import { suite } from './lib/check.mjs';
import * as G from './lib/gen.mjs';
const S = suite('t8_multi_item');
const LIMIT = +(process.env.LIMIT || 12); // the customer path (respondCore) asks for 12; the model tool asks for 6
const { env, prods } = await makeEnv({ mode: 'nobudget' });
const A = await mod('assistant.js');
const pool = prods.filter((p) => p.hidden === '0' && p.in_stock === '1' && p.price_on_request === '0' && p.merchant_id === '1' && (G.words(p.name_ar)[0] || '').length >= 3);
const sample = G.sample(pool, 900, 17);
const trip = []; const used = new Set();
for (let i = 0; i + 2 < sample.length && trip.length < +(process.env.N || 200); i += 3) {
  const t = sample.slice(i, i + 3); const firsts = t.map((p) => G.words(p.name_ar)[0]);
  if (new Set(firsts).size < 3 || firsts.some((f) => used.has(f))) continue; firsts.forEach((f) => used.add(f)); trip.push(t);
}
let parts = 0, ok = 0; const bad = [];
for (const t of trip) {
  const need = t.map((p) => G.words(p.name_ar).slice(0, 2).join(' '));
  const r = await A.searchProducts(env, `عايز ${need.join(' و ')}`, LIMIT);
  need.forEach((n, i) => { parts++; const cw = n.split(' '); if (r.some((x) => cw.every((w) => G.fold(x.name_ar + ' ' + (x.name_en || '')).includes(G.stripAl(w))))) ok++; else if (bad.length < 5) bad.push(`part ${i + 1} «${n}» of «${need.join(' و ')}»`); });
}
S.rate(`each of the 3 things in a ${trip.length}-sentence set is answered`, ok, parts, 0.9, bad.slice(0, 3).join(' | '));
// two things from two shops: the pharmacy item must not be starved by the grocery item
const rx = G.sample(prods.filter((p) => p.hidden === '0' && p.in_stock === '1' && p.price_on_request === '0' && p.merchant_id === '3' && /^[\u0621-\u064A]{5,}$/.test(G.words(p.name_ar)[0] || '')), 120, 4);
const gr = G.sample(pool, 120, 6); let both = 0, tried = 0;
for (let i = 0; i < 120; i++) {
  const a = G.words(gr[i].name_ar).slice(0, 2).join(' '), b = G.words(rx[i].name_ar)[0]; tried++;
  const r = await A.searchProducts(env, `${a} و ${b}`, LIMIT);
  if (r.some((x) => G.fold(x.name_ar).includes(G.fold(b))) && r.some((x) => G.fold(x.name_ar + ' ' + (x.name_en || '')).includes(G.stripAl(a.split(' ')[0])))) both++;
}
S.rate('grocery item + medicine in one sentence: both found', both, tried, 0.85);
process.exit(S.finish() ? 1 : 0);
