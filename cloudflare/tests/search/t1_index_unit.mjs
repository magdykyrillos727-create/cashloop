// Unit tests for the static-index candidate lookup (siteindex.js). Each one is a way the first version lost the
// right product before the scorer ever saw it.
import { makeEnv, mod, loadProducts } from './lib/setup.mjs';
import { suite } from './lib/check.mjs';
const S = suite('t1_index_unit');
const { env } = await makeEnv({ mode: 'nobudget' });
const si = await mod('siteindex.js');
const A = await mod('assistant.js');
const prods = loadProducts(); const by = new Map(prods.map((p) => [+p.id, p]));
const ids = async (toks, cap) => (await si.siteIndexIds(env, toks, cap)) || [];
const find = (name) => prods.find((p) => p.name_ar === name && p.hidden === '0');

// 1. article cut by the length that matched (the slice(3) bug: للشعر -> عر)
// The first version did not export foldToken; this is its code, copied, so the same check can be run against it.
const ORIGINAL_FOLD = (t) => {
  let x = String(t || '').replace(/[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, '');
  for (const [a, b] of [['أ', 'ا'], ['إ', 'ا'], ['آ', 'ا'], ['ٱ', 'ا'], ['ى', 'ي'], ['ة', 'ه'], ['ؤ', 'و'], ['ئ', 'ي'], ['ـ', '']]) x = x.split(a).join(b);
  if (/^(وال|بال|كال|فال|لل)/.test(x) && x.length > 3) x = x.slice(3);
  else if (/^ال/.test(x) && x.length > 3) x = x.slice(2);
  return x;
};
const foldToken = si.foldToken || ORIGINAL_FOLD;
for (const [w, want] of [['للشعر', 'شعر'], ['للاطفال', 'اطفال'], ['الشمس', 'شمس'], ['بالعسل', 'عسل'], ['والبيض', 'بيض'], ['للتر', null]]) {
  const got = foldToken(w);
  S.check(`foldToken(${w})`, want === null ? got.length >= 2 : got === want, `got '${got}'`);
}
// 2. the index keeps the article on stored words: a bare word must still reach them
const sun = find('زيت عباد الشمس') || prods.find((p) => p.merchant_id === '1' && /عباد الشمس/.test(p.name_ar) && p.hidden === '0' && p.in_stock === '1');
S.check('bare «شمس» reaches a name that stores «الشمس»', (await ids(['شمس'])).includes(+sun.id), sun.name_ar);
S.check('«الشمس» with its article reaches it too', (await ids(['الشمس'])).includes(+sun.id));
const hairs = prods.filter((p) => p.merchant_id === '1' && /للشعر/.test(p.name_ar) && p.hidden === '0' && p.in_stock === '1').slice(0, 20);
const hr = new Set(await ids(['شعر']));
S.rate('bare «شعر» reaches names that store «للشعر»', hairs.filter((p) => hr.has(+p.id)).length, hairs.length, 0.9);
// 3. the pharmacy is not starved by the hypermarket (merchant 1 is listed first)
const cases = [['فنتولين', 'شراب', '125', 'مل'], ['بينالكس', '120', 'مل', 'شراب'], ['ديفينيو', 'جل', '30', 'جم'], ['كيتوفان', 'حقن', '100مجم', '2مل', 'امبولات']];
for (const toks of cases) {
  const p = prods.find((x) => x.merchant_id === '3' && x.hidden === '0' && toks.filter((t) => !/\d/.test(t)).every((t) => x.name_ar.includes(t)));
  if (!p) continue;
  S.check(`pharmacy row found for [${toks.join(' ')}]`, (await ids(toks)).includes(+p.id), p.name_ar);
}
// 4. digits in either script
const ar = prods.find((p) => p.merchant_id === '3' && /[٠-٩]/.test(p.name_ar) && p.hidden === '0');
if (ar) {
  const word = ar.name_ar.split(/\s+/)[0];
  const num = (ar.name_ar.match(/[٠-٩]+/) || [''])[0];
  const western = num.replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
  S.check('a Western number reaches a name that stores Arabic-Indic digits', (await ids([word, western])).includes(+ar.id), ar.name_ar);
}
// 5. glued strength written spaced on the shelf and the other way round
const spaced = prods.find((p) => p.merchant_id === '3' && /\d+ مجم/.test(p.name_ar) && p.hidden === '0' && p.in_stock === '1');
const brand = spaced.name_ar.split(/\s+/)[0]; const dose = (spaced.name_ar.match(/(\d+) مجم/) || [])[1];
S.check('«20مجم» asked glued finds «20 مجم» on the shelf', (await ids([brand, `${dose}مجم`])).includes(+spaced.id), spaced.name_ar);
// 6. as-said alternative (a drug that begins with كال)
S.check('[stem, as-said] alternatives find «كالسيديب»', (await ids([['سيديب', 'كالسيديب']])).includes(2960));
// 7. contract: cap respected, ranked, null when nothing to ask
S.check('cap is respected', (await ids(['كريم'], 50)).length <= 50);
S.check('no usable word -> null (caller falls back to D1)', (await si.siteIndexIds(env, [])) === null && (await si.siteIndexIds(env, ['ا'])) === null);
S.check('unknown word -> null', (await si.siteIndexIds(env, ['ززززكسكس'])) === null);
// 8. ranking: the row that carries MORE of the asked words is first, whatever the merchant order
const long = prods.find((p) => p.merchant_id === '3' && p.hidden === '0' && p.in_stock === '1' && p.name_ar.split(/\s+/).length >= 4 && !/[٠-٩]/.test(p.name_ar));
const toks = long.name_ar.split(/\s+/).map((w) => A.bare(w.replace(/[^\p{L}\p{N}]/gu, ''))).filter((w) => w.length >= 2);
const rank = (await ids(toks)).indexOf(+long.id);
S.check('row carrying every asked word ranks in the first 10', rank >= 0 && rank < 10, `rank ${rank} for ${long.name_ar}`);
process.exit(S.finish() ? 1 : 0);
