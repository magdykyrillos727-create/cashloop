// The big one: every sampled product asked five ways. Success = the product (or an identical-named twin) is in the
// top 6. Price-on-request rows are reported separately: the search hides them on purpose.
import { makeEnv, mod } from './lib/setup.mjs';
import { suite } from './lib/check.mjs';
import * as G from './lib/gen.mjs';
import fs from 'node:fs';
const S = suite('t2_forms');
const { env, prods } = await makeEnv({ mode: process.env.MODE || 'nobudget' });
const A = await mod('assistant.js');
const sellable = prods.filter((p) => p.hidden === '0' && p.in_stock === '1');
const twins = new Map();
for (const p of sellable) { const k = p.merchant_id + '|' + G.words(p.name_ar).join(' '); (twins.get(k) || twins.set(k, []).get(k)).push(+p.id); }
const N = +(process.env.N || 1200);
const FORMS = {
  full: (p) => p.name_ar,
  voice: (p) => G.withVerb(G.words(p.name_ar).slice(0, 3).join(' ')),
  lazy: (p) => G.lazy(p.name_ar),
  digits: (p) => (/[0-9]/.test(p.name_ar) ? G.toArabicDigits(p.name_ar) : null),
  en: (p) => (p.name_en && /[a-z]{3}/i.test(p.name_en) ? p.name_en : null),
};
const agg = {}; const t0 = Date.now(); let wrongDose = 0, errors = 0;
const fails = [], wrongEx = [];
for (const p of G.sample(sellable, N, +(process.env.SEED || 21))) {
  const por = p.price_on_request === '1';
  for (const [f, mk] of Object.entries(FORMS)) {
    const q = mk(p); if (!q) continue;
    const a = (agg[f] ||= { n: 0, top1: 0, top6: 0, empty: 0, por: 0, porHit: 0 });
    let r = [];
    try { r = await A.searchProducts(env, q, 6); } catch (e) { errors++; }
    const eq = new Set(twins.get(p.merchant_id + '|' + G.words(p.name_ar).join(' ')) || [+p.id]);
    const ids = r.map((x) => +x.id); const idx = ids.findIndex((i) => eq.has(i));
    let hit = idx >= 0;
    if (f === 'voice' && !hit) { const cw = G.contentWords(q).map(G.stripAl).filter((w) => w.length >= 3); hit = cw.length > 0 && r.some((x) => cw.every((w) => G.fold(x.name_ar + ' ' + (x.name_en || '')).includes(w))); }
    if (por) { a.por++; if (hit) a.porHit++; continue; }          // judged separately
    a.n++; if (idx === 0 || (f === 'voice' && hit)) a.top1++; if (hit) a.top6++; if (!r.length) a.empty++;
    if (!hit && fails.length < 400) fails.push({ f, id: +p.id, q, got: ids.slice(0, 3) });
    const top = r[0]; const want = G.doses(q), got = top ? G.doses(top.name_ar + ' ' + (top.name_en || '')) : new Set();
    if (f !== 'voice' && top && want.size && got.size && ![...want].every((d) => got.has(d)) && !eq.has(+top.id)) { wrongDose++; wrongEx.push(`${f}: «${q.slice(0, 50)}» -> ${top.name_ar.slice(0, 40)}`); }
  }
}
const need = { full: 0.97, lazy: 0.97, digits: 0.96, en: 0.95, voice: 0.93 };
for (const [f, a] of Object.entries(agg)) { S.rate(`${f}: product found in top 6 (price-on-request rows excluded)`, a.top6, a.n, need[f], `top1 ${(100 * a.top1 / a.n).toFixed(1)}%, empty ${a.empty}, n=${a.n}`); S.metric(`${f}_top1`, +(100 * a.top1 / a.n).toFixed(1)); S.metric(`${f}_por_n`, a.por); }
S.check('no search threw', errors === 0, `${errors} errors`);
S.check('a different dose is never the top answer to a query that names a dose', wrongDose === 0, `${wrongDose} cases. ${wrongEx.slice(0, 3).join(' | ')}`);
fs.writeFileSync(new URL(`./out/t2_wrongdose.${process.env.TAG || 'run'}.json`, import.meta.url), JSON.stringify(wrongEx));
S.metric('seconds', +((Date.now() - t0) / 1000).toFixed(0));
fs.writeFileSync(new URL(`./out/t2_fails.${process.env.TAG || 'run'}.json`, import.meta.url), JSON.stringify(fails));
process.exit(S.finish() ? 1 : 0);
