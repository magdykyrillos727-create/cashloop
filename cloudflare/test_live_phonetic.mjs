// A name the transcriber spelled by ear still finds its product - as a question, never as an answer - and in the
// pharmacy it is not offered at all.
//
// «كيلر اي ار» is what «كلير اير» looked like in his trace, and «نيزابكس» is how he says a shampoo. On the other
// shelves the consonants are compared and the rows that come back are marked approximate: the page offers
// «تقصد ...؟» and the cart tools refuse them. The pharmacy is exact only - a consonant match offered «يونديرماكان»
// for «تويسونايد» and «ايجي فيرون» for «جاافيرونا», and a wrong drug offered to someone is worse than «مش لاقي».
//
//   node test_live_phonetic.mjs
import { readdirSync, readFileSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
import worker from './src/index.js';
import { skeletonRows, notMedicine } from './scripts/build_skeleton.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const FILE = '/tmp/cashloop-live-phonetic.db';
rmSync(FILE, { force: true });
const db = new Database(FILE);
for (const f of readdirSync(join(here, 'migrations')).filter((x) => x.endsWith('.sql')).sort()) db.exec(readFileSync(join(here, 'migrations', f), 'utf8'));
const stmt = (sql) => {
  let a = [];
  const st = { bind(...x) { a = x; return st; }, async first() { return db.prepare(sql).get(...a) ?? null; }, async all() { return { results: db.prepare(sql).all(...a) }; }, async run() { return { success: true, meta: db.prepare(sql).run(...a) }; } };
  return st;
};
const DB = { prepare: stmt, async batch(l) { return Promise.all(l.map((x) => x.all())); } };

const now = new Date().toISOString();
db.prepare('INSERT INTO users(id,phone,name,created_at,active,token,token_issued_at) VALUES(?,?,?,?,1,?,?)').run('u-owner', '01000000001', 'owner', now, 'tok-owner', now);
db.prepare("INSERT INTO merchants(id,name,sector,sector_ar,cashback_bp,show_cashback,emoji) VALUES(3,'صيدلية الشفاء','pharmacy','صيدلية',200,1,'💊')").run();
db.prepare("INSERT INTO merchants(id,name,sector,sector_ar,cashback_bp,show_cashback,emoji) VALUES(7,'سوبر ماركت النور','grocery','سوبر ماركت',100,1,'🛒')").run();
const row = (id, mid, name, en = '', cat = 'أدوية') => db.prepare("INSERT INTO products(id,merchant_id,sku,name_ar,name_en,category,price_cents,in_stock,hidden) VALUES(?,?,?,?,?,?,5000,1,0)").run(id, mid, 'S' + id, name, en, cat);
// The pharmacy: answered by its exact name, or not at all.
row(15539, 3, 'كلير اير 10 مجم 7 أقراص (شريط)', 'Clear Air 10 mg');
row(16177, 3, 'كلير اير 4 مجم 14 قرص', 'Clear Air 4 mg');
row(3548, 3, 'كلير ميكس 10 مجم 20 قرص');
row(2201, 3, 'كليراديرم كريم 30 جم');
row(16701, 3, 'بنادول اكسترا اوبتيزورب 24 قرص', 'Panadol Extra');
row(16702, 3, 'دلتارينو بخاخ للأنف 15مل', 'Deltarhino Nasal Spray 15ml');
// The two holes the 280-name measurement found, kept as rows so they cannot come back.
row(5001, 3, 'اي وان صابونة 100 جم', 'E1 soap');
row(5002, 3, 'اي ال بي مالتيفيت 30 قرص', 'LB multivit');
row(5003, 3, 'اي كيو بلس 30 كيس', 'IQ plus');
row(5010, 3, 'جلوكوز 5% المتحدون محلول وريدي 500 مل', 'Glucose 5%');
row(5011, 3, 'جلوكوز 40% المتحدون محلول وريدي 500 مل', 'Glucose 40%');
row(5012, 3, 'صوديوم كلوريد 0.9% وجلوكوز 5% المتحدون محلول وريدي 500 مل', 'NaCl 0.9 + Glucose 5%');
// The other shelves: the brand is not the first word of the name, and his ear is what the index is for.
row(16700, 7, 'شامبو نيزابكس للقشرة والفطريات 80 ملي', 'nizapex shampoo 80ml', 'شامبو');
row(9001, 7, 'كلوروكس مزيل البقع 90', 'Clorox', 'منظفات');

// The consonant index the Worker reads, built with the same folding it uses for the query.
const ins = db.prepare('INSERT OR REPLACE INTO product_skel(skel, product_id, word_no, ok) VALUES (?,?,?,?)');
for (const r of db.prepare('SELECT p.id, p.name_ar, p.name_en, p.category, m.sector FROM products p JOIN merchants m ON m.id=p.merchant_id').all()) {
  for (const name of [r.name_ar, r.name_en]) for (const [sk, i] of skeletonRows(name)) ins.run(sk, r.id, i, notMedicine(r));
}
const env = { DB, LIVE_TEST: '1', GEMINI_API_KEY: 'test-key' };
const ask = async (q) => {
  const r = await worker.fetch(new Request('https://cashloop.test/api/live/search?q=' + encodeURIComponent(q), { headers: { authorization: 'Bearer tok-owner' } }), env);
  return { s: r.status, b: await r.json().catch(() => ({})) };
};
const out = [];
let failed = 0;
const check = (name, ok, extra = '') => { if (!ok) failed++; out.push(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ' - ' + extra : ''}`); return ok; };
const ids = (r) => (r.b.items || []).map((i) => i.product_id);

// 1. the other shelves: a name spelled by ear reaches its product, as a question
{
  // A letter the transcriber swapped, so no folding rule reaches it: the consonant index does, and the row comes
  // back marked approximate so the page asks and the cart tools refuse it.
  const r = await ask('كلروكص');
  check('a bleach name spelled by ear still finds it', r.s === 200 && ids(r).includes(9001), `${r.b.count} rows: ${ids(r).join(',')}`);
  check('and every row it finds is marked approximate', (r.b.items || []).every((i) => !!i.approximate), (r.b.items || []).map((i) => i.approximate).join(',') || 'nothing');
  const sp = await ask('شمبو نزبكس');
  check('a shampoo said without its vowels is offered, not answered', ids(sp).includes(16700) && (sp.b.items || []).every((i) => !!i.approximate), (sp.b.items || []).map((i) => i.product_id + (i.approximate ? ' [approx]' : '')).join(','));
}
// 2. every way he says it, and the strength he did say narrows it
for (const said of ['نيزابكس', 'نيزا بكس', 'نزابكس']) {
  const r = await ask(said);
  check(`«${said}» reaches شامبو نيزابكس`, ids(r).includes(16700), ids(r).join(',') || 'none');
  check(`«${said}» never reaches a medicine`, !ids(r).includes(15539) && !ids(r).includes(16701) && !ids(r).includes(16702), ids(r).join(','));
}
// 3. the pharmacy: the exact name answers, a near one does not
{
  const r = await ask('كلير اير');
  check('the name as the shelf writes it is an exact answer', ids(r).includes(15539) && (r.b.items || []).every((i) => !i.approximate), `${ids(r).join(',')} approx: ${(r.b.items || []).map((i) => i.approximate).join(',')}`);
  const ear = await ask('كيلر اي ار');
  check('a medicine name spelled by ear is not guessed at', (ear.b.items || []).length === 0, (ear.b.items || []).map((i) => i.name).join(' | ') || 'nothing');
  check('and it never reaches another medicine', !ids(ear).includes(3548) && !ids(ear).includes(2201), ids(ear).join(',') || 'none');
  // A spelling that is on the owner's own typo list is his word for the product, not a guess: it is answered, and
  // not as a suggestion.
  const del = await ask('ديلتارينو');
  check('a spelling from his own typo list is answered, not guessed at', ids(del).includes(16702) && (del.b.items || []).every((i) => !i.approximate), ids(del).join(',') || 'nothing');
  for (const said of ['كلوروز', 'تويسونايد 0 05 كريم موضعي 20جم', 'جاافيرونا 300مجم 30 كبسولة']) {
    const m = await ask(said);
    check(`«${said}» is answered with nothing in the pharmacy`, (m.b.items || []).length === 0, (m.b.items || []).map((i) => i.name).join(' | ') || 'nothing');
  }
  const pan = await ask('بنادول');
  check('«بنادول» finds the panadol row', ids(pan).includes(16701), ids(pan).join(','));
}
// 3b. the two holes measured on 280 drug names: a split conjunction and a dropped strength
{
  const soap = await ask('اي وان صابونة 100 جم');
  check('a soap is not answered with a multivitamin', !ids(soap).includes(5002) && !ids(soap).includes(5003), (soap.b.items || []).map((i) => i.name).join(' | ') || 'nothing');
  const gluc = await ask('صوديوم كلوريد 0.9% وجلوكوز 5% المتحدون محلول وريدي 500 مل');
  check('a 5% bag is not answered with a 40% bag', !ids(gluc).includes(5011), (gluc.b.items || []).map((i) => i.name).join(' | ') || 'nothing');
  check('and it finds the bag he named', ids(gluc).includes(5012), ids(gluc).join(',') || 'nothing');
}
// 4. the cleaning shelf keeps its suggestion, and a wrong shelf is never crossed
{
  const cl = await ask('كلوروكس');
  check('«كلوروكس» finds the bleach', ids(cl).includes(9001), ids(cl).join(','));
  const r = await ask('زغزغزغ');
  check('a word with no consonant match returns nothing', r.b.count === 0, `${r.b.count} rows`);
}

console.log(out.join('\n'));
console.log(`\n${out.length - failed}/${out.length} checks passed`);
process.exit(failed ? 1 : 0);
