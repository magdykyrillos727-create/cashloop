// A dose is not a name. On 2026-12-11 the owner spoke «فيزرت 100 مجم» and the app answered with
// «سيلوميباتال 100 مجم» - a different medicine that happened to be 100 mg. At a pharmacy that is the worst
// mistake the assistant can make, so the rule is a test now:
//
//   * a row answers only when it shares a name word (brand or molecule) with what was said;
//   * a strength said in the sentence must not contradict the strength on the row;
//   * when nothing shares a name, the answer is "not available" and the basket stays empty - never a
//     substitute, never another company's product, never another drug.
//
//   node cloudflare/test_drug_match.mjs
import { readdirSync, readFileSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
import { searchProducts, decideMatch, runVoiceFlow, invoiceFromOrder, withoutForm } from './src/assistant.js';

const here = dirname(fileURLToPath(import.meta.url));
const FILE = '/tmp/cashloop-drug-match.db';
rmSync(FILE, { force: true });
const db = new Database(FILE);
for (const f of readdirSync(join(here, 'migrations')).filter((x) => x.endsWith('.sql')).sort()) {
  db.exec(readFileSync(join(here, 'migrations', f), 'utf8'));
}
const stmt = (sql) => {
  let a = [];
  const st = {
    bind(...x) { a = x; return st; },
    async first() { return db.prepare(sql).get(...a) ?? null; },
    async all() { return { results: db.prepare(sql).all(...a) }; },
    async run() { return { success: true, meta: db.prepare(sql).run(...a) }; },
  };
  return st;
};
const env = { DB: { prepare: stmt } };

db.prepare("INSERT INTO merchants(id,name,sector,sector_ar,cashback_bp,show_cashback,emoji) VALUES(3,'صيدلية الشفاء','pharmacy','صيدلية',200,1,'💊')").run();
db.prepare("INSERT INTO merchants(id,name,sector,sector_ar,cashback_bp,show_cashback,emoji) VALUES(1,'هايبر بني مزار','hyper','هايبر',300,1,'🛒')").run();
const products = [
  // the pharmacy shelf: a different drug at the same dose, and the real one at another dose
  [15390, 3, 'سيلوميباتال 100 مجم', 'أدوية', 12000, 'شريط'],
  [15391, 3, 'فيزرت 50 مجم', 'أدوية', 9000, 'شريط'],
  [15392, 3, 'ارموويك 50مجم 20 قرص', 'أدوية', 4300, 'شريط'],
  [15393, 3, 'ارموويك 150مجم 20 قرص', 'أدوية', 16000, 'شريط'],
  [15394, 3, 'بنادول اكسترا 500 مجم', 'أدوية', 4500, 'شريط'],
  // the grocery shelf, for the asks that must keep working
  [9001, 1, 'مياه معدنية نستله ١.٥ لتر', 'مشروبات', 700, 'لتر'],
  [9002, 1, 'عصير مانجو بيتي ١ لتر', 'مشروبات', 3500, 'لتر'],
  [9003, 1, 'شيبسي بالملح', 'وجبات خفيفة', 1000, 'كيس'],
];
for (const [id, mid, name, cat, price, unit] of products) {
  db.prepare('INSERT INTO products(id,merchant_id,sku,name_ar,category,price_cents,unit,in_stock) VALUES(?,?,?,?,?,?,?,1)')
    .run(id, mid, 'SKU-' + id, name, cat, price, unit);
}

const out = [];
const check = (name, ok, extra = '') => { out.push(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ' - ' + extra : ''}`); return ok; };
const names = (rows) => (rows || []).map((r) => r.name_ar).join(' | ');

// 1. the case that started it: a dose with no name match answers nothing at all
{
  const res = await searchProducts(env, 'فيزرت 100 مجم', 8);
  check('«فيزرت 100 مجم» does not answer another drug at the same dose', res.length === 0, names(res) || 'nothing');
  const d = decideMatch('فيزرت 100 مجم', 1, res);
  check('and the decision is "not available", not a substitute', d.status === 'review' && d.reason === 'not_available', `${d.status}/${d.reason}`);
  check('and no row is offered as the closest match', !d.row, d.row ? d.row.name_ar : 'no row');
}

// 2. the same name with the right dose still answers
{
  const res = await searchProducts(env, 'فيزرت 50 مجم', 8);
  check('«فيزرت 50 مجم» finds the 50 mg pack', res.some((r) => /فيزرت/.test(r.name_ar)), names(res));
  const d = decideMatch('فيزرت 50 مجم', 1, res);
  check('and it is confirmed', d.status === 'confirmed' && /فيزرت 50/.test(d.row.name_ar), `${d.status} ${d.row && d.row.name_ar}`);
}

// 3. a strength the row contradicts is held, never confirmed
{
  const res = await searchProducts(env, 'فيزرت 100', 8);
  const d = decideMatch('فيزرت 100', 1, res);
  check('«فيزرت 100» is not confirmed as the 50 mg pack', d.status === 'review' && d.reason === 'strength', `${d.status}/${d.reason}`);
}

// 4. the same medicine at two strengths: the number he said picks the row
{
  const res = await searchProducts(env, 'ارموويك 50', 8);
  check('«ارموويك 50» answers the 50 mg row', res.some((r) => /50/.test(r.name_ar)) && !res.some((r) => /150/.test(r.name_ar)), names(res));
  const d = decideMatch('ارموويك 50', 1, res);
  check('and it is confirmed as the 50, not the 150', d.status === 'confirmed' && !/150/.test(d.row.name_ar), `${d.status} ${d.row && d.row.name_ar}`);
}

// 5. asks that name no product keep working: a shelf, a complaint, and a spelling
{
  const shelf = await searchProducts(env, 'عايز حاجة ساقعة', 8);
  check('a shelf ask still answers from the shelf', shelf.length > 0, names(shelf) || 'nothing');
  const plain = await searchProducts(env, 'بنادول', 8);
  check('a product ask with no dose in it still answers', plain.some((r) => /بنادول/.test(r.name_ar)), names(plain) || 'nothing');
  const spell = await searchProducts(env, 'ميه', 8);
  check('«ميه» still finds the water', spell.some((r) => /مياه/.test(r.name_ar)), names(spell) || 'nothing');
}

// 6. the whole voice flow: a strength-only match never reaches the invoice
{
  const rowsFor = async (n) => searchProducts(env, n, 8);
  const ex = { transcript: 'عايز فيزرت 100 مجم', store_hint: 'pharmacy', items: [{ spoken_name: 'فيزرت 100 مجم', qty: 1 }] };
  const rowsBy = {};
  for (const it of ex.items) rowsBy[it.spoken_name] = await rowsFor(it.spoken_name);
  const f = runVoiceFlow(ex, (n) => rowsBy[n] || [], { wallet_cents: 0, pass: false, delivery_fee: 0, cashback_bp: 0, preIds: [] });
  check('the voice flow puts nothing on the invoice', (f.invoice.items || []).length === 0, JSON.stringify((f.invoice.items || []).map((i) => i.name)));
  // runVoiceFlow reports it in review; voiceOrder is what turns that into the app's `missing` list, so the
  // property to hold here is that the item left the flow as "not available" and never as a basket line.
  check('and the item comes back held for review as "not available"',
    f.review.some((r) => r.reason === 'not_available' && /فيزرت/.test(r.spoken_name)), JSON.stringify(f.review.map((r) => [r.spoken_name, r.reason])));
  check('and the other drug is in no line, no held option and no recommendation',
    !JSON.stringify(f).includes('سيلوميباتال'), 'clean');
}

// 7. a two-drug sentence where one is real and one is not: only the real one is invoiced
{
  const rowsBy = {
    'فيزرت 100 مجم': await searchProducts(env, 'فيزرت 100 مجم', 8),
    'بنادول اكسترا 500 مجم': await searchProducts(env, 'بنادول اكسترا 500 مجم', 8),
  };
  const ex = { transcript: 'عايز فيزرت 100 مجم وبنادول اكسترا 500 مجم', store_hint: 'pharmacy',
    items: [{ spoken_name: 'فيزرت 100 مجم', qty: 1 }, { spoken_name: 'بنادول اكسترا 500 مجم', qty: 1 }] };
  const f = runVoiceFlow(ex, (n) => rowsBy[n] || [], { wallet_cents: 0, pass: false, delivery_fee: 0, cashback_bp: 0, preIds: [] });
  const byName = Object.fromEntries(f.decisions.map((d) => [d.spoken_name, d.status]));
  check('the real drug is decided as a match', byName['بنادول اكسترا 500 مجم'] === 'confirmed', JSON.stringify(byName));
  check('the other drug is not a match', byName['فيزرت 100 مجم'] !== 'confirmed', JSON.stringify(byName));
  check('and the other drug is nowhere in the flow', !JSON.stringify(f).includes('سيلوميباتال'), 'clean');
}

console.log(out.join('\n'));
const failed = out.filter((l) => l.startsWith('FAIL'));
console.log(`\n${out.length - failed.length}/${out.length} passed`);
process.exit(failed.length ? 1 : 0);

// ── the Arabic size is the pack, not the name ──────────────────────────────────────────────────────────
{
  // «قطرة هاي فريش» finds the row; «قطرة هاي فريش 10 مل» found nothing because the number and the unit are tokens the
  // index has no key for. The retry drops the pack, and only the pack: «قطرة» is what he asked for.
  const ok = (name, got, want) => console.log(`${got === want ? 'PASS' : 'FAIL'} ${name} - got ${JSON.stringify(got)} want ${JSON.stringify(want)}`);
  ok('a size drops with its number', withoutForm('قطرة هاي فريش 10 مل'), 'قطرة هاي فريش');
  ok('a size with no space still drops', withoutForm('قطرة هاي فريش 10مل'), 'قطرة هاي فريش');
  ok('a pack counter drops', withoutForm('شيبسي عبوة 12 كيس'), 'شيبسي');
  ok('nothing to drop leaves the ask alone', withoutForm('قطرة هاي فريش'), '');
  ok('a dosage form is not a size', withoutForm('فولتارين جل'), '');
  ok('and a bare number is not a size', withoutForm('لبن 2'), '');
}
