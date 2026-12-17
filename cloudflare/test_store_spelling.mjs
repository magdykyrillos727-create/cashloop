// «تقصد ده؟» in the shop's own search: a name written with one letter out is a question, never a substitution.
//
// The owner asked for this on 2026-12-13: typing «فيلكس» or «فيليكس» in the store search must not end at an
// empty screen or «مش لاقي», and must not quietly answer a different product either. The store search runs on
// the browser's own index files, so this test builds a small site of that shape and loads the file the Pages
// build ships (site/static-api.js) against it - no Worker, no D1, no network.
//
//   node cloudflare/test_store_spelling.mjs
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const here = dirname(fileURLToPath(import.meta.url));
let pass = 0, fail = 0;
const check = (name, ok, detail = '') => { if (ok) { pass++; console.log('ok   ' + name); } else { fail++; console.log('FAIL ' + name + (detail ? '  -> ' + detail : '')); } };

// --- the smallest site the storefront's search needs: a manifest, one index file per shop and first letter,
//     and the product buckets the rows are read from. The index is written exactly the way site/build.py
//     writes it: name words first, then the words a row only carries from its category.
const norm = (s) => String(s || '').toLowerCase()
  .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, '')
  .replace(/[\u0623\u0625\u0622\u0671]/g, '\u0627')
  .replace(/\u0649/g, '\u064A').replace(/\u0629/g, '\u0647')
  .replace(/\u0624/g, '\u0648').replace(/\u0626/g, '\u064A')
  .replace(/[^\w\u0621-\u064A0-9]+/g, ' ').trim();

const SHOPS = [
  { id: 1, name: 'هايبر بني مزار', sector: 'hyper', sector_ar: 'هايبر', emoji: '🛒' },
  { id: 3, name: 'صيدلية الشفاء', sector: 'pharmacy', sector_ar: 'صيدلية', emoji: '💊' },
];
const ROWS = [
  { id: 101, merchant_id: 3, name_ar: 'فليكس بخاخ أنفي 50 مكجم/بخة 16 جم', name_en: 'FLIX NASAL SPRAY 50MCG 16GM', category: 'أدوية', unit: 'بخاخ', price: 7600, in_stock: 1, image_url: '/img/flix.webp' },
  { id: 102, merchant_id: 3, name_ar: 'فليكس فري مساج كريم 100جم', name_en: 'FLEXFREE MASSAGE CREAM 100 GM', category: 'أدوية', price: 15000, in_stock: 1, image_url: '/img/flixfree.webp' },
  { id: 103, merchant_id: 3, name_ar: 'فلكس جرين كريم 50 جم', name_en: 'FLEX GREEN CREAM 50 GM', category: 'أدوية', price: 3500, in_stock: 1, image_url: '/img/flexgreen.webp' },
  { id: 104, merchant_id: 3, name_ar: 'فليكسونيز مائي بخاخ للانف 50مكجم/جرعة سبراي', name_en: 'FLIXONASE 50 MCG NASAL SPRAY', category: 'أدوية', price: 13300, in_stock: 1, image_url: '/img/flixonase.webp' },
  { id: 106, merchant_id: 3, name_ar: 'بيوريفامين أقراص 30 قرص', category:'أدوية', price:6300, in_stock:1, image_url:'/img/bioreva.webp' },
  { id: 107, merchant_id: 3, name_ar: 'بيوريفامين أقراص 10 أقراص', category:'أدوية', price:2500, in_stock:1, image_url:'/img/bioreva10.webp' },
  { id: 105, merchant_id: 3, name_ar: 'بخاخ كابيكسي 250 مل', name_en: 'CAPEXY SPRAY 250 ML', category: 'أدوية', price: 9000, in_stock: 1, image_url: '/img/capexy.webp' },
  { id: 201, merchant_id: 1, name_ar: 'شيبسي غني بالكالسيوم 12 قطعة', name_en: 'CHIPS', category: 'وجبات خفيفة', price: 13800, in_stock: 1, image_url: '/img/chips.webp' },
  { id: 202, merchant_id: 1, name_ar: 'تيميز كورن فليكس 500 جم', name_en: 'TEMMYS CORN FLAKES', category: 'بقالة', price: 4445, in_stock: 1, image_url: '/img/flakes.webp' },
];
const NB = 4;
const ROOT = '/tmp/cashloop-store-spelling';
rmSync(ROOT, { recursive: true, force: true });
const put = (rel, obj) => { const f = join(ROOT, rel); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, JSON.stringify(obj)); };
for (const shop of SHOPS) {
  const idx = {};
  for (const p of ROWS.filter((r) => r.merchant_id === shop.id)) {
    const name = new Set(), other = new Set();
    for (const f of ['name_ar', 'name_en']) for (const t of norm(p[f] || '').split(' ')) if (t.length >= 2) name.add(t);
    for (const f of ['category', 'subcategory']) for (const t of norm(p[f] || '').split(' ')) if (t.length >= 2 && !name.has(t)) other.add(t);
    for (const t of name) (idx[t[0]] = idx[t[0]] || {})[t] = [...(idx[t[0]][t] || []), p.id];
    for (const t of other) (idx[t[0]] = idx[t[0]] || {})[t] = [...(idx[t[0]][t] || []), p.id];
  }
  for (const [ch, words] of Object.entries(idx)) put(`/data/idx/${shop.id}/${ch.codePointAt(0).toString(16)}.json`, words);
  put(`/data/m/${shop.id}/0.json`, ROWS.filter((r) => r.merchant_id === shop.id));
}
const buckets = {};
for (const p of ROWS) (buckets[p.id % NB] = buckets[p.id % NB] || {})[String(p.id)] = p;
for (const [b, rows] of Object.entries(buckets)) put(`/data/p/${b}.json`, rows);
// The key index the shop ships (data/pk.json): every word of every name, folded the way the file folds it, so a
// word that is not on the shelf can be told apart from one that is. Without it the correction path never runs.
const pkFold = (w) => String(w || '')
  .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, '')
  .replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/[ىئ]/g, 'ي').replace(/ؤ/g, 'و')
  .replace(/[چگ]/g, 'ج').replace(/ق/g, 'ك').replace(/ط/g, 'ت').replace(/ث/g, 'س').replace(/[ذظض]/g, 'ز');
const PKB = {};
for (const p of ROWS) for (const t of norm(`${p.name_ar || ''} ${p.name_en || ''}`).split(' ')) {
  if (t.length < 2) continue;
  const k = pkFold(t); (PKB[k] = PKB[k] || []); if (!PKB[k].includes(p.id)) PKB[k].push(p.id);
}
put('/data/pk.json', PKB);
put('/data/aliases.json', []);
put('/data/manifest.json', { merchants: SHOPS.map((s) => ({ ...s, chunks: 1, chunkSize: 40, total: ROWS.filter((r) => r.merchant_id === s.id).length })), settings: {}, total: ROWS.length, buckets: NB });

// --- the storefront file itself, in a browser-shaped sandbox whose network is the folder above
const store = new Map();
const localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
let served = [];
const fakeFetch = async (u) => {
  const path = String(u).split('?')[0];
  served.push(path);
  try { return new Response(readFileSync(join(ROOT, path), 'utf8'), { status: 200, headers: { 'content-type': 'application/json' } }); }
  catch (e) { return new Response('not found', { status: 404 }); }
};
const sandbox = { localStorage, console, setTimeout, clearTimeout, URLSearchParams, Map, Set, Promise, JSON, Object, Array, String, Number, Error, Date, Math, RegExp, isFinite, encodeURIComponent, decodeURIComponent, Response, Request, Headers, AbortController };
sandbox.window = sandbox; sandbox.globalThis = sandbox; sandbox.fetch = fakeFetch;
sandbox.location = { href: 'https://cashloop.pages.dev/', hash: '', origin: 'https://cashloop.pages.dev' };
sandbox.document = { querySelector: () => null, querySelectorAll: () => [], addEventListener: () => {}, createElement: () => ({ style: {}, appendChild() {} }), body: { appendChild() {} }, head: { appendChild() {} } };
sandbox.navigator = { userAgent: 'node-test' };
sandbox.addEventListener = () => {};
const context = vm.createContext(sandbox);
vm.runInContext(readFileSync(join(here, 'site', 'static-api.js'), 'utf8'), context, { filename: 'static-api.js' });

async function search(q, mid) {
  served = [];
  const r = await sandbox.fetch('/api/search?q=' + encodeURIComponent(q) + (mid ? '&m=' + mid : ''));
  return { body: await r.json(), served };
}
const names = (body) => (body.products || []).map((p) => p.name_ar || p.name);

// 1. a spelling that is on the shelf is answered as it is, and asks nothing
for (const q of ['فليكس', 'فليكسونيز']) {
  const { body } = await search(q);
  check(`«${q}» is answered from the shelf`, names(body).length > 0 && !body.near, JSON.stringify(names(body)));
}
const exact = await search('فليكسونيز');
check('and فليكسونيز is never answered with فليكس', names(exact.body).every((n) => n.includes('فليكسونيز')), JSON.stringify(names(exact.body)));

// 2. one letter out is a question, never a substitution: the rows that come back are all the brand the
//    spelling points at, the card names that brand, and the rows stay «قريب من» until the customer says yes.
//    The rule the owner set on 2026-12-13, in the shape the shop actually answers with: seven sprays are a
//    better answer than an empty page, but a different brand is never an answer at all.
const correctedRows = (body) => (body.products || []);
const namesOf = (body) => correctedRows(body).map((p) => `${p.name_ar || ''} ${p.name_en || ''}`);
const isFlix = (s) => /فليكس|flix/i.test(s);
for (const q of ['فيلكس', 'فيليكس', 'فيلكس بخاخ', 'بخاخ فيلكس', 'فيلكس بخاخة']) {
  const { body } = await search(q);
  const corrected = (body.correction && body.correction.corrected) || (body.near && body.near.corrected) || '';
  const label = (body.correction && body.correction.label) || (body.near && body.near.label) || '';
  check(`«${q}» names the brand it answered for`, isFlix(corrected), JSON.stringify(corrected));
  check(`«${q}» carries the correction card`, isFlix(label), JSON.stringify(label));
  check(`«${q}» answers only فليكس rows`, namesOf(body).length > 0 && namesOf(body).every(isFlix), JSON.stringify(namesOf(body).slice(0, 4)));
  check(`«${q}» marks those rows «قريب من»`, correctedRows(body).every((p) => p.tier === 'near'), JSON.stringify(correctedRows(body).map((p) => p.tier)));
}
const wrongLetter = await search('بيوريفاميم');
check('one wrong letter answers the right drug, not the fold', namesOf(wrongLetter.body).length > 0 && namesOf(wrongLetter.body).every((n) => n.includes('بيوريفامين')), JSON.stringify(namesOf(wrongLetter.body).slice(0, 3)));
check('and it asks before it settles', !!(wrongLetter.body.correction || (wrongLetter.body.near || {}).corrected), JSON.stringify(wrongLetter.body.correction || wrongLetter.body.near));
const typo = await search('فيلكس');
check('«فيلكس» never answers «فلكس جرين» as a result', !namesOf(typo.body).some((n) => n.includes('فلكس جرين')), JSON.stringify(namesOf(typo.body).slice(0, 5)));
// A spelling that is right is answered as it is: no card, and nothing marked «قريب من».
const right = await search('فليكس بخاخ');
check('a correct spelling answers without a card', namesOf(right.body).length > 0 && !right.body.correction && !(right.body.near || {}).corrected, JSON.stringify(right.body.near || null));
check('and no correction is offered for it', !right.body.correction && !(right.body.near || {}).corrected, JSON.stringify(right.body.near || null));

// 3. a form word on its own still lists the shelf, and asks nothing: «بخاخ» is not a medicine name
const generic = await search('بخاخ');
check('«بخاخ» lists the shelf instead of asking a question', names(generic.body).length > 0 && !generic.body.near, JSON.stringify(names(generic.body)));

// 4. nothing close at all is still «مش لاقي», and the page is not asked to guess
const nothing = await search('حاجة مش موجودة خالص');
check('a word with nothing near it asks nothing', !nothing.body.near && names(nothing.body).length === 0, JSON.stringify(nothing.body));

// 5. the in-shop box only ever offers rows from the shop it is in
const inShop = await search('فيلكس', 3);
check('in the pharmacy, the card comes from the pharmacy', ((inShop.body.near || {}).items || []).every((i) => i.merchant_id === 3), JSON.stringify(((inShop.body.near || {}).items || []).map((i) => i.merchant_id)));
const otherShop = await search('فيلكس', 1);
check('in the hypermarket, no pharmacy row is offered', !(((otherShop.body.near || {}).items || []).some((i) => i.merchant_id === 3)), JSON.stringify(((otherShop.body.near || {}).items || []).map((i) => i.name_ar)));

// 6. the whole thing is the browser's index: no call leaves the static files for a search
const paths = (await search('فيلكس')).served;
check('a typo search reads only the static data files', paths.every((p) => p.startsWith('/data/')), JSON.stringify(paths.slice(0, 5)));

console.log(`\n${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);
