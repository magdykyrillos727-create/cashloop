// What the index path costs: subrequests per search on a COLD isolate (no bucket cached yet) and full-catalogue
// scans. A Worker on the free plan has 50 subrequests per request, and the same request also calls the model.
import { makeEnv, mod } from './lib/setup.mjs';
import { suite } from './lib/check.mjs';
import * as G from './lib/gen.mjs';
const S = suite('t9_cost');
const { env, prods } = await makeEnv({ mode: 'nobudget' });
const A = await mod('assistant.js');
const sellable = prods.filter((p) => p.hidden === '0' && p.in_stock === '1');
const counts = []; const kinds = { grocery: [], pharmacy: [] };
for (const p of G.sample(sellable, +(process.env.N || 150), 12)) {
  const q = G.withVerb(G.words(p.name_ar).slice(0, 3).join(' '));
  delete env.__siteIndexCache; globalThis.__idxFetches = 0;
  await A.searchProducts(env, q, 6);
  counts.push(globalThis.__idxFetches); (p.merchant_id === '3' ? kinds.pharmacy : kinds.grocery).push(globalThis.__idxFetches);
}
counts.sort((a, b) => a - b);
const mean = counts.reduce((a, b) => a + b, 0) / counts.length, p95 = counts[Math.floor(counts.length * 0.95)], max = counts[counts.length - 1];
S.metric('cold_fetches_mean', +mean.toFixed(1)); S.metric('cold_fetches_p95', p95); S.metric('cold_fetches_max', max);
S.check('cold-isolate p95 stays within 30 subrequests (limit is 50 on the free plan, shared with the model call)', p95 <= 30, `mean ${mean.toFixed(1)} p95 ${p95} max ${max}`);
S.check('cold-isolate max stays under 45', max < 45, `max ${max}`);
// warm: nothing is fetched twice
globalThis.__idxFetches = 0; const q = 'عايز بنادول'; await A.searchProducts(env, q, 6); const first = globalThis.__idxFetches; globalThis.__idxFetches = 0; await A.searchProducts(env, q, 6);
S.check('a repeated search fetches nothing (cache works)', globalThis.__idxFetches === 0, `first ${first}, repeat ${globalThis.__idxFetches}`);
process.exit(S.finish() ? 1 : 0);
