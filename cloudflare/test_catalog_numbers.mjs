// The catalogue audit's number and word rules, at the point where the customer gets an answer.
//
//   1. «50» is not 500 or 5000: a number is matched as a number, never as letters inside a bigger one.
//   2. «7.5» is one number: «5 مجم» must not answer the 7.5 mg row.
//   3. ٣٠ and 30 are the same number, whichever side writes it.
//   4. the shelf writes «الشمس» and the customer says «شمس»: both spellings are searched.
//   5. a row priced on request is said, never billed at zero.
//
//   node cloudflare/test_catalog_numbers.mjs
import { readdirSync, readFileSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
import { searchProducts, respond, voiceOrder } from './src/assistant.js';

const here = dirname(fileURLToPath(import.meta.url));
const FILE = '/tmp/cashloop-catalog-numbers.db';
rmSync(FILE, { force: true });
const db = new Database(FILE);
for (const f of readdirSync(join(here, 'migrations')).filter((x) => x.endsWith('.sql')).sort()) db.exec(readFileSync(join(here, 'migrations', f), 'utf8'));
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
const env = { DB: { prepare: stmt }, FULL_SCAN_CAP_PER_DAY: '1000' };

db.prepare("INSERT INTO merchants(id,name,sector,sector_ar,cashback_bp,show_cashback,emoji) VALUES(3,'صيدلية الشفاء','pharmacy','صيدلية',200,1,'💊')").run();
db.prepare("INSERT INTO merchants(id,name,sector,sector_ar,cashback_bp,show_cashback,emoji) VALUES(1,'هايبر بني مزار','hyper','هايبر',300,1,'🛒')").run();
const add = (id, mid, name, cat, price, extra = '') => db.prepare(`INSERT INTO products(id,merchant_id,sku,name_ar,category,price_cents,in_stock,hidden${extra ? ',price_on_request' : ''}) VALUES(?,?,?,?,?,?,1,0${extra ? ',1' : ''})`).run(id, mid, 'S' + id, name, cat, price);

add(1, 3, 'ادويستادين 7.5مجم 20 قرص', 'أدوية', 4500);
add(2, 3, 'ادويستادين 5مجم 20 قرص', 'أدوية', 4000);
add(3, 3, 'تي بي زيد 50 مجم 100 قرص', 'أدوية', 5000);
add(4, 3, 'دواء تجريبي 500 مجم 20 قرص', 'أدوية', 6000);
add(5, 3, 'دواء تجريبي 5000 مجم 10 قرص', 'أدوية', 7000);
add(6, 1, 'كبسول شارنوزام ٣٠ كبسولة', 'مكملات', 9000);
add(7, 1, 'زيت عباد الشمس 1 لتر', 'بقالة', 5500);
add(8, 3, 'كريم طبي سعره عند الطلب', 'أدوية', 0, 'por');
add(9, 1, 'بيض بلدي طبق ٣٠', 'بيض', 12500);
add(10, 3, 'فيتامين د3 5000 وحدة دولية 30 قرص', 'مكملات', 8000);
add(11, 3, 'فيتامين سي 500 مجم 30 قرص', 'مكملات', 6500);
add(12, 3, 'فيتامين د3 2000 وحدة دولية 60 كبسولة', 'مكملات', 8500);

let pass = 0, fail = 0;
const ok = (cond, msg) => { if (cond) { pass++; console.log('ok   ' + msg); } else { fail++; console.log('FAIL ' + msg); } };
const names = async (q) => ((await searchProducts(env, q, 6)) || []).map((r) => r.name_ar);

// 1. a number is matched as a number
const fifty = await names('50 مجم');
ok(fifty.includes('تي بي زيد 50 مجم 100 قرص'), `«50 مجم» finds the 50 mg row (${fifty.slice(0, 2).join(' / ') || 'nothing'})`);
ok(!fifty.some((n) => /500 مجم|5000 مجم/.test(n)), `and never the 500 or 5000 mg rows (${fifty.join(' / ') || 'nothing'})`);

// 2. a decimal dose stays one number
const five = await names('5 مجم');
ok(five.includes('ادويستادين 5مجم 20 قرص'), `«5 مجم» finds the 5 mg row (${five.slice(0, 2).join(' / ') || 'nothing'})`);
ok(!five.some((n) => /7\.5/.test(n)), `and not the 7.5 mg row (${five.join(' / ') || 'nothing'})`);
const sevenFive = await names('7.5 مجم');
ok(sevenFive.includes('ادويستادين 7.5مجم 20 قرص'), `«7.5 مجم» finds the 7.5 mg row (${sevenFive.slice(0, 2).join(' / ') || 'nothing'})`);

// 3. ٣٠ and 30 are the same number
const thirty = await names('شارنوزام 30');
ok(thirty.some((n) => /٣٠/.test(n)), `«شارنوزام 30» finds the row written with ٣٠ (${thirty.slice(0, 2).join(' / ') || 'nothing'})`);
const arabic = await names('شارنوزام ٣٠');
ok(arabic.some((n) => /٣٠/.test(n)), `and «شارنوزام ٣٠» finds it too (${arabic.slice(0, 2).join(' / ') || 'nothing'})`);

// 4. the article: the shelf writes «الشمس», the customer says «شمس»
const sun = await names('شمس');
ok(sun.some((n) => /عباد الشمس/.test(n)), `«شمس» reaches «زيت عباد الشمس» (${sun.slice(0, 2).join(' / ') || 'nothing'})`);

// 5. price on request: said, never billed at zero
const r = await respond(env, 'كريم', null, {}, null);
const lineNames = (r.items || []).map((i) => i.name);
ok(!lineNames.some((n) => /كريم طبي/.test(n)), `a price-on-request row is not a line on the invoice (${lineNames.join(' / ') || 'no lines'})`);
ok(/عند الطلب/.test(String(r.answer || '')), `and the answer says its price is on request (${String(r.answer).slice(0, 90)})`);

// 6. «فيتامين د» is the letter, not the whole shelf of vitamins
const vd = await names('فيتامين د');
ok(vd.length > 0 && vd.every((n) => /فيتامين د/.test(n)), `«فيتامين د» answers vitamin D only (${vd.slice(0, 3).join(' / ') || 'nothing'})`);
const vc = await names('فيتامين سي');
ok(vc.length > 0 && vc.every((n) => /فيتامين سي/.test(n)), `and «فيتامين سي» answers vitamin C only (${vc.slice(0, 3).join(' / ') || 'nothing'})`);

// Same utterance, same process, with one exact match and a previously prepared cart.
{
  const savedFetch = globalThis.fetch;
  let modelCalls = 0;
  globalThis.fetch = async () => { modelCalls++; throw new Error('The strength-only guard must not call a model'); };
  let writes = 0;
  const guardedEnv = { ...env, GEMINI_API_KEY: 'local-test-key', DB: { prepare(sql) {
    const statement = stmt(sql), run = statement.run;
    statement.run = async () => { if (/\b(?:carts|cart_items)\b/i.test(sql)) writes++; return run(); };
    return statement;
  } } };
  const prepared = { items: [{ product_id: 7, merchant_id: 1, qty: 1 }] };
  const caller = { deviceId: 'strength-only-test' };
  try {
    for (const q of ['7.5 مجم', '7.5 مجم', 'عايز ٧٫٥ مجم']) {
      const r = await respond(guardedEnv, q, null, caller, prepared);
      ok(r.mode === 'question' && r.need === 'product' && r.items.length === 0 && !r.cart && !r.needs_confirm,
        `strength only: ${q} asks instead of changing the prepared cart`);
      ok(r.options?.length === 1 && r.options[0] === 'ادويستادين 7.5مجم 20 قرص',
        `strength only: ${q} offers the one exact shelf name without adding it`);
    }
    const voice = await voiceOrder(guardedEnv, { transcript: '7.5 مجم', items: [{ spoken_name: 'ادويستادين', qty: 1 }] }, caller);
    ok(voice.need === 'product' && voice.items.length === 0, 'audio fallback trusts the transcript, not a name guessed by extraction');
    ok(modelCalls === 0 && writes === 0, 'no model calls or saved cart writes');
  } finally { globalThis.fetch = savedFetch; }
}

console.log(`\n${pass}/${pass + fail} checks passed`);
process.exit(fail ? 1 : 0);
