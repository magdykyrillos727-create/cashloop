// The live session's only tool: who may call it, and that a customer's call comes back with rows instead of a
// refusal. Before this, the token route was open and the search behind it was not, so a customer's session got
// 403 from every search and the model answered «مش موجود عندنا» to everything.
//   node test_live_search_gate.mjs
import { readdirSync, readFileSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
import worker from './src/index.js';

const here = dirname(fileURLToPath(import.meta.url));
const FILE = '/tmp/cashloop-live-search-gate.db';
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
const DB = { prepare: stmt, async batch(l) { for (const s of l) await s.run(); return []; } };

const now = new Date().toISOString();
const addUser = (id, phone, token) => db.prepare('INSERT INTO users(id,phone,name,created_at,active,token,token_issued_at) VALUES(?,?,?,?,1,?,?)')
  .run(id, phone, 'test', now, token, now);
addUser('u-owner', '01000000001', 'tok-owner');
addUser('u-customer', '01272788080', 'tok-customer');

// One real row from the shelf, so the customer's call has something to return.
db.prepare("INSERT INTO merchants(id,name,sector,sector_ar,cashback_bp,show_cashback,emoji) VALUES(3,'صيدلية الشفاء','pharmacy','صيدلية',200,1,'💊')").run();
db.prepare("INSERT INTO products(id,merchant_id,sku,name_ar,category,price_cents,in_stock,hidden) VALUES(15544,3,'S15544','فليكس بخاخ أنفي 50 مكجم/بخة 16 جم','أدوية',7600,1,0)").run();

const env = { DB, LIVE_TEST: '1', GEMINI_API_KEY: 'test-key', LIVE_OWNER_IDS: 'u-owner', SKEL_FROM_DB: '1' };
const ask = async (token, q = 'بخاخة فليكس') => {
  const headers = {};
  if (token) headers.authorization = 'Bearer ' + token;
  const res = await worker.fetch(new Request('https://cashloop.test/api/live/search?q=' + encodeURIComponent(q), { headers }), env);
  return { status: res.status, body: await res.json().catch(() => ({})) };
};

const out = [];
const check = (name, ok, extra = '') => { out.push(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ' - ' + extra : ''}`); return ok; };

const anon = await ask(null);
check('an anonymous search is refused', anon.status === 401, JSON.stringify(anon.body));
const bogus = await ask('not-a-token');
check('a made-up token is refused', bogus.status === 401, JSON.stringify(bogus.body));

const owner = await ask('tok-owner');
check('the owner still searches', owner.status === 200 && (owner.body.count || 0) >= 1, `count ${owner.body.count}`);

const customer = await ask('tok-customer');
check('a signed-in customer is no longer refused', customer.status === 200, `http ${customer.status} ${JSON.stringify(customer.body).slice(0, 80)}`);
check('and the search comes back with the row he meant', (customer.body.items || []).some((i) => /فليكس بخاخ أنفي/.test(i.name)), `${customer.body.count} rows: ${(customer.body.items || []).map((i) => i.name).slice(0, 2).join(' / ')}`);
check('with the product id the cart tools take', (customer.body.items || []).every((i) => Number.isInteger(i.product_id)), '');

// A generic form by itself cannot offer a drug, even when its feminine normalization matches.
for (const q of ['بخاخة','بخاخ']) {
 const r=await ask('tok-customer',q);
 check(`generic ${q} cannot select a medicine`, r.status===200 && r.body.count===0);
}
for (const q of ['فليكس','فليكس بخاخ','بخاخ فليكس','flix']) {
 const r=await ask('tok-customer',q);
 check(`exact ${q} returns Flix only`, r.status===200 && r.body.items.length===1 && r.body.items[0].product_id===15544);
}
for (const q of ['فيلكس','فيلكس بخاخ','بخاخ فيلكس']) {
 const r=await ask('tok-customer',q);
 // His rule, 13 Dec: a misspelling of the same product is not a substitution, so the card is shown straight away
 // with the corrected name, and the page says what it understood instead of asking first.
 check(`typo ${q} shows the Flix card with the corrected name`, r.status===200 && r.body.items.length===1 && r.body.items[0].product_id===15544 && r.body.corrected?.to==='فليكس' && !r.body.correction, `route ${r.body.route} · items ${(r.body.items||[]).length} · corrected ${JSON.stringify(r.body.corrected)}`);
}
for (const q of ['فليكسونيز','بخاخ فليكسونيز','flixotide','فيلكس 100']) {
 const r=await ask('tok-customer',q);
 check(`${q} cannot substitute Flix or offer a correction`, r.status===200 && r.body.items.length===0 && !r.body.correction);
}

const other = await ask('tok-customer', 'حاجة مش موجودة خالص');
check('a real miss still answers nothing, not a substitute', other.status === 200 && (other.body.count || 0) === 0, `count ${other.body.count}`);

const prepare = async (token) => {
  const response = await worker.fetch(new Request('https://cashloop.test/api/live/prepare-order', {
    method: 'POST', headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) },
    body: JSON.stringify({ items: [{ product_id: 15544, qty: 1, variant_id: null }], address: 'Test address' }),
  }), env);
  return { status: response.status, body: await response.json() };
};
const guestPrepare = await prepare(null);
check('signed-out caller cannot prepare Live checkout', guestPrepare.status === 401);
const prepared = await prepare('tok-customer');
const snapshot = db.prepare('SELECT items_json,total_cents FROM order_intents WHERE id=?').get(prepared.body.intent_id);
check('Live prepares a frozen quote without placing', prepared.status === 200 && snapshot?.total_cents === 9600 && db.prepare('SELECT COUNT(*) n FROM orders').get().n === 0);
check('Live prep freezes quoted price, cash payment and delivery address', snapshot && JSON.parse(snapshot.items_json).items[0].unit_price_cents === 7600 && JSON.parse(snapshot.items_json).payment === 'cash' && JSON.parse(snapshot.items_json).address === 'Test address');

console.log(out.join('\n'));
const fails = out.filter((l) => l.startsWith('FAIL')).length;
console.log(`\n${out.length - fails}/${out.length} checks passed`);
process.exit(fails ? 1 : 0);
