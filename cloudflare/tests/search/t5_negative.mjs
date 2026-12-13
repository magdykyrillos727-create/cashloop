// What must NOT happen: a different drug for a mistyped or missing one, rows that share no word with the ask,
// and answers for things the shelf does not carry.
import { makeEnv, mod } from './lib/setup.mjs';
import { suite } from './lib/check.mjs';
import * as G from './lib/gen.mjs';
const S = suite('t5_negative');
const { env, prods } = await makeEnv({ mode: 'nobudget' });
const A = await mod('assistant.js');
const sellable = prods.filter((p) => p.hidden === '0' && p.in_stock === '1');
const names = sellable.map((p) => G.fold(p.name_ar + ' ' + (p.name_en || '')));
const onShelf = (w) => names.some((n) => n.includes(G.stripAl(G.fold(w))));
const shares = (q, r) => { const cw = G.contentWords(q).map(G.stripAl).filter((w) => w.length >= 3); if (!cw.length) return true; const n = G.fold(r.name_ar + ' ' + (r.name_en || '')); return cw.some((w) => n.includes(w) || n.includes(w.slice(0, -1))); };

// 1. not on the shelf at all -> nothing
const junk = ['سيارة', 'لابتوب', 'ايفون', 'تلفزيون', 'ثلاجة', 'غسالة', 'كاميرا', 'سماعة بلوتوث', 'xyzzy', 'qwerty', 'زلزال', 'طيارة', 'مروحية', 'ذهب عيار 21', 'عملة بيتكوين', 'ديناصور', 'قهوجي', 'سبيكر', 'بلايستيشن', 'دراجة نارية'];
let junkClean = 0, junkTried = 0; const junkBad = [];
for (const w of junk.filter((x) => !onShelf(x))) { junkTried++; const r = await A.searchProducts(env, `عايز ${w}`, 6); if (!r.length) junkClean++; else junkBad.push(`${w}->${r[0].name_ar.slice(0, 25)}`); }
S.soft('POLICY: things not on the shelf answer nothing (the near-word fix turns «ايفون» into the drug «ايفو ستارك»)', junkClean / junkTried >= 0.9, `${junkClean}/${junkTried} clean. ${junkBad.slice(0, 4).join(' | ')}`);

// 2. a drug that is not in the catalogue must never be answered with another drug
const rxBrands = [...new Set(sellable.filter((p) => p.merchant_id === '3').map((p) => G.words(p.name_ar)[0]).filter((w) => w && /^[\u0621-\u064A]+$/.test(w) && w.length >= 6))];
const missing = ['فالتريكس', 'ريفوتريل', 'كونكور', 'فولتارين', 'ليريكا', 'اوركسيل', 'تيجريتول', 'زيتروماكس', 'كلاريتين', 'سوبراكس', 'ديناكيتولين', 'ترامادول', 'بيراسيتامول', 'ايموديوم', 'سيفلاكسين'].filter((w) => !onShelf(w));
let diffDrug = 0; const dd = [];
for (const w of missing) { const r = await A.searchProducts(env, `عايز ${w}`, 6); const wrong = r.filter((x) => (x.merchant_sector === 'pharmacy' || x.category === 'أدوية') && !G.fold(x.name_ar + ' ' + (x.name_en || '')).includes(G.stripAl(G.fold(w)))); if (wrong.length) { diffDrug++; dd.push(`${w}->${wrong[0].name_ar.slice(0, 26)}`); } }
S.soft('POLICY: a drug not on the shelf is never answered with a different drug (some hits are the same drug spelled differently by the catalogue)', diffDrug === 0, `${diffDrug}/${missing.length}: ${dd.slice(0, 4).join(' | ')}`);

// 3. a one-letter slip in a drug name: the answer is the same drug or nothing, never another
const sample = G.sample(rxBrands, +(process.env.N || 250), 9);
let slips = 0, otherDrug = 0, sameOrNone = 0; const od = [];
for (const b of sample) {
  const i = 3; const variants = [b.slice(0, i) + b.slice(i + 1), b.slice(0, i) + b[i + 1] + b[i] + b.slice(i + 2)];
  for (const v of variants) {
    if (v === b || onShelf(v)) continue;
    slips++;
    const r = await A.searchProducts(env, v, 6);
    const drugs = r.filter((x) => x.merchant_sector === 'pharmacy' || x.category === 'أدوية');
    const other = drugs.filter((x) => G.words(x.name_ar)[0] !== b && !G.fold(x.name_ar).includes(G.fold(v)));
    if (other.length) { otherDrug++; if (od.length < 6) od.push(`${v}(${b})->${other[0].name_ar.slice(0, 22)}`); } else sameOrNone++;
  }
}
S.soft('POLICY: mistyped drug name -> same drug or nothing (the owner rule says letters need not match; migration 0012 says never guess a medicine)', sameOrNone / slips >= 0.97, `${sameOrNone}/${slips}. ${od.join(' | ')}`);

// 4. precision: every returned row shares a content word with the ask
let rows = 0, rel = 0; const irr = [];
for (const p of G.sample(sellable, +(process.env.N || 250), 3)) {
  const q = G.withVerb(G.words(p.name_ar).slice(0, 2).join(' '));
  const r = await A.searchProducts(env, q, 6);
  for (const x of r) { rows++; if (shares(q, x)) rel++; else if (irr.length < 5) irr.push(`${q} -> ${x.name_ar.slice(0, 28)}`); }
}
// Known cause of most misses: a word that STARTS with و after another word («ايجي وان», «صابون وايت») is split as if
// the و were «and», so «وان» is searched as «ان». Fixing the per-ask cut made those stray asks visible instead of
// cutting them off; the split itself (asksOf) is not changed here.
S.rate('every returned row shares a word with the ask', rel, rows, 0.93, irr.join(' | '));
process.exit(S.finish() ? 1 : 0);
