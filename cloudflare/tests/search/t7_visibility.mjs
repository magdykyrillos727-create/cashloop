// Hidden and out-of-stock rows must never be offered, price-on-request rows are never quoted, and none of that
// depends on the static index being as fresh as the database (it is 6 days older in the corpus).
import { makeEnv, mod } from './lib/setup.mjs';
import { suite } from './lib/check.mjs';
import * as G from './lib/gen.mjs';
const S = suite('t7_visibility');
const { env, prods } = await makeEnv({ mode: 'nobudget' });
const A = await mod('assistant.js');
const flag = new Map(prods.map((p) => [+p.id, p]));
const bad = prods.filter((p) => p.hidden === '1' || p.in_stock === '0');
let leaked = 0; const lk = [];
for (const p of bad) { const r = await A.searchProducts(env, p.name_ar, 6); for (const x of r) if (flag.get(+x.id).hidden === '1' || flag.get(+x.id).in_stock === '0') { leaked++; lk.push(x.id); } }
S.check(`${bad.length} hidden / out-of-stock rows asked by exact name: none returned`, leaked === 0, lk.slice(0, 5).join(','));
let leaked2 = 0, por = 0, n = 0;
for (const p of G.sample(prods.filter((x) => x.hidden === '0' && x.in_stock === '1'), 400, 2)) {
  const r = await A.searchProducts(env, G.words(p.name_ar).slice(0, 2).join(' '), 6); n++;
  for (const x of r) { const f = flag.get(+x.id); if (f.hidden === '1' || f.in_stock === '0') leaked2++; if (f.price_on_request === '1') por++; }
}
S.check(`${n} random searches: no hidden / out-of-stock row`, leaked2 === 0, `${leaked2} leaked`);
S.check('no price-on-request row is returned (the assistant never quotes a price it does not have)', por === 0, `${por} returned`);
// the price-on-request rows themselves: not on the shelf for search, but findable so the answer can say so
if (A.priceOnRequestMatches) {
  const pr = prods.filter((p) => p.price_on_request === '1' && p.hidden === '0' && p.in_stock === '1');
  let ok = 0;
  for (const p of pr) { const r = await A.priceOnRequestMatches(env, p.name_ar, 5); if (r.some((x) => +x.id === +p.id)) ok++; }
  S.rate(`price-on-request rows (${pr.length}) are findable by their own name`, ok, pr.length, 0.99);
} else {
  const pr = prods.filter((p) => p.price_on_request === '1' && p.hidden === '0' && p.in_stock === '1');
  let said = 0;
  for (const p of pr.slice(0, 120)) { const r = await A.searchProducts(env, p.name_ar, 6); if (r.length) said++; }
  S.check('GAP: a price-on-request product asked by its own name is reported as «مفيش» (no way to say it exists)', false, `${pr.length} such products; ${120 - said}/120 sampled came back empty`);
}
process.exit(S.finish() ? 1 : 0);
