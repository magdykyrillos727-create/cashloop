// A medicine is not a shopping decision: the rule the owner set, held in the tool and in the basket.
//   node cloudflare/test_medicine_rule.mjs
//
// What is proven here:
//   - a different strength of the same name is a different medicine, never an option and never a substitute;
//   - a different form (a syrup for tablets) is a different medicine too;
//   - when he names no strength and the shelf has more than one, the answer asks which one, and nothing is chosen;
//   - when the strength he named is not on the shelf, the answer is "not available", with no alternative drug;
//   - a recommendation never hands an id to the basket, so a medicine cannot be added silently; the normal
//     search-and-add path still works when he names the medicine and the quantity himself;
//   - the invoice refuses a line whose strength or form is not the one he said, and holds it for review.
import { readdirSync, readFileSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
import { toolDispatcher } from './src/assistant.js';

const here = dirname(fileURLToPath(import.meta.url));
const FILE = '/tmp/cashloop-medicine-rule.db';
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
const DB = { prepare: stmt, async batch(l) { for (const s of l) await s.run(); return []; } };
const env = { DB };

db.prepare("INSERT INTO merchants(id,name,sector,sector_ar,cashback_bp,show_cashback) VALUES(1,'هايبر بني مزار','hyper','هايبر',300,1)").run();
db.prepare("INSERT INTO merchants(id,name,sector,sector_ar,cashback_bp,show_cashback) VALUES(2,'صيدلية النور','pharmacy','صيدلية',200,1)").run();
// id, merchant, name, price, unit, category
const shelf = [
  [9401, 2, 'بنادول 500 مجم 24 قرص', 6000, 'علبة', 'أدوية'],
  [9402, 2, 'بنادول 500 مجم 48 قرص', 10800, 'علبة', 'أدوية'],
  [9403, 2, 'بنادول 250 مجم 24 قرص', 4000, 'علبة', 'أدوية'],
  [9404, 2, 'بنادول شراب 100 مل', 3500, 'زجاجة', 'أدوية'],
  [9405, 2, 'سيتال 500 مجم 20 قرص', 1500, 'علبة', 'أدوية'],
  [9406, 2, 'بنادول اكسترا 48 قرص', 10800, 'علبة', 'أدوية'],
  [9101, 1, 'مياه نستله 600 مل', 500, 'زجاجة', 'مشروبات'],
  [9102, 1, 'مياه بركة 1.5 لتر', 700, 'زجاجة', 'مشروبات'],
];
for (const [id, mid, name, price, unit, category] of shelf) {
  db.prepare('INSERT INTO products(id,merchant_id,sku,name_ar,category,price_cents,unit,in_stock) VALUES(?,?,?,?,?,?,?,1)')
    .run(id, mid, 'SKU-' + id, name, category, price, unit);
}
const rowsOf = () => db.prepare('SELECT id,name_ar,price_cents,unit,category,merchant_id,in_stock FROM products').all()
  .map((r) => ({ ...r, merchant_name: r.merchant_id === 2 ? 'صيدلية النور' : 'هايبر بني مزار', merchant_sector: r.merchant_id === 2 ? 'pharmacy' : 'hyper' }));

const out = [];
const check = (name, ok, extra = '') => { out.push(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ' - ' + extra : ''}`); return ok; };
const rec = async (query, basis = 'cheapest', limit = 4) => {
  const d = toolDispatcher(env, rowsOf(), {});
  return d.dispatch('recommendation', { query, basis, limit });
};
const names = (r) => (r.items || []).map((i) => i.name).join(' | ');

// 1. No strength named, two on the shelf: ask, do not choose.
{
  const r = await rec('بنادول');
  check('no strength named asks which strength', r.needs_strength === true && r.count === 0, JSON.stringify(r).slice(0, 160));
  check('the ask names the strengths on the shelf', (r.strengths || []).includes('500 مجم') && (r.strengths || []).includes('250 مجم'), JSON.stringify(r.strengths));
  check('the spoken line is a question about the strength', /تركيز/.test(r.say || ''), r.say);
  check('nothing is picked while the strength is open', r.no_pick === true);
}

// 2. A named strength keeps only that strength, and never the cheaper neighbour.
{
  const r = await rec('بنادول 500 مجم');
  const got = (r.items || []).map((i) => i.product_id).sort();
  check('the named strength keeps only its own rows', JSON.stringify(got) === JSON.stringify([9401, 9402]), names(r));
  check('the other strength is not offered', !got.includes(9403));
  check('the syrup is not offered for tablets', !got.includes(9404));
  check('another drug at the same strength is not offered', !got.includes(9405));
  check('the spoken line names the exact pack', /500/.test(r.say || ''), r.say);
  check('a medicine is never picked for him', r.no_pick === true);
}

// 3. A bare number is the strength, and only the row that carries it comes back.
{
  const r = await rec('بنادول 250');
  const got = (r.items || []).map((i) => i.product_id);
  check('a bare strength picks the row that carries it', JSON.stringify(got) === JSON.stringify([9403]), names(r));
}

// 4. The form is part of the medicine.
{
  const r = await rec('بنادول شراب');
  const got = (r.items || []).map((i) => i.product_id);
  check('a syrup is answered with the syrup only', JSON.stringify(got) === JSON.stringify([9404]), names(r));
}

// 5. A strength nobody stocks says so, with no alternative drug.
{
  const r = await rec('بنادول 750 مجم');
  check('an unstocked strength is not available', r.unavailable === true && r.count === 0, JSON.stringify(r).slice(0, 160));
  check('the spoken line says not available and no substitute', /مفيش/.test(r.say || '') && /بديل/.test(r.say || ''), r.say);
}

// 6. A recommendation never opens the basket: the id it showed cannot be added.
{
  const d = toolDispatcher(env, rowsOf(), {});
  const r = await d.dispatch('recommendation', { query: 'بنادول 500 مجم', basis: 'cheapest' });
  const id = r.items[0].product_id;
  const add = await d.dispatch('add_to_cart', { product_id: id, qty: 1 });
  check('a medicine from a recommendation cannot be added silently', !!add.error, add.error);
  // The guarded path still works: he names it, the search finds it, the add goes through.
  const s = await d.dispatch('search_products', { query: 'بنادول 500 مجم 24 قرص' });
  const found = (s.results || []).find((x) => x.product_id === 9401);
  const okAdd = await d.dispatch('add_to_cart', { product_id: 9401, qty: 1 });
  check('the medicine he named himself can still be added', !!found && okAdd && !okAdd.error, JSON.stringify(okAdd).slice(0, 120));
}

// 7. Non-medicine recommendations are untouched: still ranked, still addable.
{
  const d = toolDispatcher(env, rowsOf(), {});
  const r = await d.dispatch('recommendation', { query: 'مياه', basis: 'cheapest', limit: 2 });
  check('a grocery recommendation still ranks by price', r.items[0].product_id === 9101 && !r.no_pick, names(r));
  const add = await d.dispatch('add_to_cart', { product_id: 9101, qty: 1 });
  check('a grocery recommendation can be added', add && !add.error, JSON.stringify(add).slice(0, 100));
}

// 8. The basket: a line whose strength he did not say is held, not invoiced.
{
  const d = toolDispatcher(env, rowsOf(), {
    user_id: 'guest:phone-1', delivery_fee: 2000, cashback_bp: 200, wallet_cents: 0, pass: false,
    cartLines: [{ product_id: '9403', qty: 1 }], cartRows: rowsOf(), text: 'عايز بنادول 500 مجم',
  });
  const r = await d.dispatch('place_order', {});
  check('a line at another strength is held for review', r.ok === false && r.needs_review === true, JSON.stringify(r).slice(0, 200));
  check('the hold says it was the strength', (r.held || [])[0] && r.held[0].reason === 'strength', JSON.stringify(r.held));
}

// 9. The basket: a line in another form is held too.
{
  const d = toolDispatcher(env, rowsOf(), {
    user_id: 'guest:phone-1', delivery_fee: 2000, cashback_bp: 200, wallet_cents: 0, pass: false,
    cartLines: [{ product_id: '9401', qty: 1 }], cartRows: rowsOf(), text: 'عايز بنادول شراب',
  });
  const r = await d.dispatch('place_order', {});
  check('a line in another form is held for review', r.ok === false && (r.held || [])[0] && r.held[0].reason === 'form', JSON.stringify(r.held));
}

// 10. The right strength goes through, so the guard is not just a wall.
{
  const d = toolDispatcher(env, rowsOf(), {
    user_id: 'guest:phone-1', delivery_fee: 2000, cashback_bp: 200, wallet_cents: 0, pass: false,
    cartLines: [{ product_id: '9401', qty: 1 }], cartRows: rowsOf(), text: 'عايز علبة بنادول 500 مجم',
  });
  const r = await d.dispatch('place_order', {});
  check('the medicine he named is prepared for confirmation', r.ok === true && !!r.intent_id, JSON.stringify(r).slice(0, 160));
}

console.log(out.join('\n'));
const fails = out.filter((l) => l.startsWith('FAIL')).length;
console.log(`\n${out.length - fails}/${out.length} checks passed`);
process.exit(fails ? 1 : 0);
