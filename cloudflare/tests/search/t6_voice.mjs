// Egyptian voice phrasing over everyday shelf words: the same word said ten ways must give the same kind of row.
import { makeEnv, mod } from './lib/setup.mjs';
import { suite } from './lib/check.mjs';
import * as G from './lib/gen.mjs';
const S = suite('t6_voice');
const { env, prods } = await makeEnv({ mode: 'nobudget' });
const A = await mod('assistant.js');
const sellable = prods.filter((p) => p.hidden === '0' && p.in_stock === '1' && p.price_on_request === '0');
const hay = sellable.map((p) => G.fold(p.name_ar + ' ' + (p.name_en || '')));
// spoken word -> the stems a correct row may carry
const SYN = { رز: ['ارز'], ميه: ['ميه', 'مياه'], مياه: ['ميه', 'مياه'], فراخ: ['فراخ', 'دجاج'], دجاج: ['فراخ', 'دجاج'], لحمه: ['لحم'], لحمة: ['لحم'], جبنة: ['جبن'], جبنه: ['جبن'], حليب: ['حليب', 'لبن'], لبن: ['لبن', 'حليب'], عيش: ['عيش', 'خبز'], كوكاكولا: ['كوكاكولا', 'كولا'], شوكولاته: ['شوكولات', 'شيكولات'], مكرونه: ['مكرون', 'معكرون'], حفاضات: ['حفاض', 'حفاظ'], تيشيرت: ['تيشيرت', 'تيشرت'], حذاء: ['حذاء', 'جزمه', 'كوتشي'], جزمة: ['حذاء', 'جزمه', 'كوتشي'] };
const WORDS = ['ارز', 'رز', 'سكر', 'زيت', 'لبن', 'حليب', 'جبنه', 'جبنة', 'بيض', 'مكرونه', 'شاي', 'قهوه', 'بيبسي', 'كوكاكولا', 'شيبسي', 'عصير', 'ميه', 'مياه', 'فراخ', 'دجاج', 'لحمه', 'سمك', 'بسكويت', 'شوكولاته', 'شامبو', 'صابون', 'معجون', 'منظف', 'مناديل', 'حفاضات', 'بنادول', 'بروفين', 'فيتامين', 'كريم', 'مرهم', 'قطره', 'شراب', 'كبسولات', 'برجر', 'بيتزا', 'كشري', 'شاورما', 'تيشيرت', 'بنطلون', 'جاكيت', 'قميص', 'حذاء', 'جزمة', 'شبشب', 'فستان', 'عسل', 'تمر', 'زبادي', 'ملح', 'دقيق', 'صلصه', 'تونه', 'مربى', 'نسكافيه', 'باراسيتامول', 'كالسيوم'];
const TEMPLATES = ['{w}', 'عايز {w}', 'عاوز {w} لو سمحت', 'هات {w}', 'عندك {w}؟', 'ممكن {w} من فضلك', 'محتاج {w} بسرعة', '{w} النهارده', 'اتنين {w}', 'ابعتلي {w} يا فندم'];
let total = 0, nonEmpty = 0, relevant = 0, usedWords = 0; const bad = []; const perWord = {};
for (const w of WORDS) {
  const stems = (SYN[w] || [G.stripAl(G.fold(w))]).map(G.fold);
  if (!hay.some((h) => stems.some((s) => h.includes(s)))) continue;
  usedWords++;
  for (const t of TEMPLATES) {
    const q = t.replace('{w}', w); total++;
    const r = await A.searchProducts(env, q, 6);
    if (r.length) nonEmpty++;
    const top = r.slice(0, 3);
    const ok = top.length > 0 && top.every((x) => { const n = G.fold(x.name_ar + ' ' + (x.name_en || '')); return stems.some((s) => n.includes(s)); });
    if (ok) relevant++; else { (perWord[w] ||= []).push(q); if (bad.length < 8) bad.push(`${q} -> ${top.map((x) => x.name_ar.slice(0, 18)).join('/') || 'none'}`); }
  }
}
S.metric('words_on_shelf', usedWords);
S.rate('spoken request returns something', nonEmpty, total, 0.97);
S.rate('top-3 rows all carry the asked word', relevant, total, 0.9, bad.slice(0, 4).join(' | '));
// the same word said ten ways must agree: every phrasing returns the same first row as the bare word
let agree = 0, cmp = 0;
for (const w of WORDS) {
  const stems = (SYN[w] || [G.stripAl(G.fold(w))]).map(G.fold);
  if (!hay.some((h) => stems.some((s) => h.includes(s)))) continue;
  const base = (await A.searchProducts(env, w, 6)).map((x) => x.id)[0];
  if (base == null) continue;
  for (const t of TEMPLATES.slice(1, 6)) { cmp++; const r = await A.searchProducts(env, t.replace('{w}', w), 6); if (r.length && r[0].id === base) agree++; }
}
S.rate('«عايز X» / «هات X» / «عندك X؟» give the same first row as «X»', agree, cmp, 0.85);
process.exit(S.finish() ? 1 : 0);
