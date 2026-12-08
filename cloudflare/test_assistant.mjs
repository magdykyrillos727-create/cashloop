// Local test for the assistant on the Worker: the catalogue answers, the model only speaks.
//   node cloudflare/test_assistant.mjs
import { readdirSync, readFileSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
import worker from './src/index.js';

const here = dirname(fileURLToPath(import.meta.url));
const FILE = '/tmp/cashloop-assistant-test.db';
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
const DB = { prepare: stmt };
const env = { DB };

db.prepare("INSERT INTO merchants(id,name,sector,sector_ar,cashback_bp,show_cashback,emoji) VALUES(1,'هايبر بني مزار','hyper','هايبر',300,1,'🛒')").run();
const rows = [
  [9001, 'لبن جهينة كامل الدسم ١ لتر', 3200, 'لتر', 'ألبان'],
  [9002, 'بيض بلدي طبق ٣٠', 12500, 'طبق', 'بيض'],
  [9003, 'جبنة رومي قديمة كجم', 34000, 'كجم', 'ألبان'],
  [9004, 'أرز أبيض الساعة ١ كجم', 3850, 'كجم', 'بقالة'],
  // The shelf that made the live assistant answer a cold drink with noodles: the plain staples, their
  // variants, the drinks shelf, and the hot/spicy rows that used to win on the word ساقعة.
  [9005, 'لبن اللوز لمار ١ لتر', 12450, 'لتر', 'ألبان'],
  [9006, 'لبن خالي اللاكتوز ١ لتر', 4500, 'لتر', 'ألبان'],
  [9007, 'عصير مانجو بيتي ١ لتر', 3500, 'لتر', 'مشروبات'],
  [9008, 'مياه معدنية نستله ١.٥ لتر', 700, 'لتر', 'مشروبات'],
  [9009, 'ساميانج معكرونة حارة ١٤٠ جم', 16900, 'كيس', 'وجبات خفيفة'],
  [9010, 'تونة مبشورة حارة ٢٠٠ جم', 5485, 'علبة', 'بقالة'],
];
for (const [id, name, price, unit, category] of rows) {
  db.prepare('INSERT INTO products(id,merchant_id,sku,name_ar,category,price_cents,unit,in_stock) VALUES(?,?,?,?,?,?,?,1)')
    .run(id, 1, 'SKU-' + id, name, category, price, unit);
}

const call = async (method, path, { body, headers = {}, e = env } = {}) => {
  const res = await worker.fetch(
    new Request('https://cashloop.test' + path, {
      method,
      headers: { 'content-type': 'application/json', ...headers },
      body: body ? JSON.stringify(body) : undefined,
    }),
    e,
  );
  return { status: res.status, body: await res.json() };
};

const out = [];
const check = (name, ok, extra = '') => { out.push(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ' - ' + extra : ''}`); return ok; };

const a = await call('POST', '/api/assistant', { body: { q: 'عايز لبن وبيض' } });
check('assistant answers a signed-out customer', a.status === 200, `status ${a.status}`);
check('the answer names real products and a price', a.body.items.length >= 2 && /جنيه/.test(a.body.answer), a.body.answer.slice(0, 90));
check('the total comes from the shelf', a.body.total === 3200 + 12500, `total ${a.body.total}`);
check('cashback is the shop rate', a.body.cashback === Math.floor((a.body.total * 300) / 10000), `cashback ${a.body.cashback}`);
check('it points at the cart, it does not order', a.body.confirm_line === 'راجع السلة وأكد' && a.body.needs_confirm === true);
check('no model key means no model claim', a.body.mode === 'search' && !a.body.note, `mode ${a.body.mode}`);

const none = await call('POST', '/api/assistant', { body: { q: 'عايز شوكولاتة جالاكسي' } });
check('a product that is not on the shelf is refused, not swapped', none.status === 200 && none.body.items.length === 0 && /مفيش/.test(none.body.answer), none.body.answer.slice(0, 80));

// The live sentence that started this: a cold drink for the kids came back as noodles and spicy tuna.
const HOT = ['حار', 'حارة', 'مكرونة', 'تونة', 'مايونيز', 'مستردة'];
const sentence = 'عايز لبن وبيض وجبنة رومي، وحاجة ساقعة للعيال';
const s1 = await call('POST', '/api/assistant', { body: { q: sentence } });
const s1names = (s1.body.items || []).map((i) => i.name);
check('the full sentence keeps the staples it asked for', s1.body.items.some((i) => /لبن جهينة/.test(i.name)) && s1.body.items.some((i) => /بيض/.test(i.name)) && s1.body.items.some((i) => /رومي/.test(i.name)), s1names.join(' | '));
check('the cold drink is a drink, never a hot or spicy row', s1.body.items.some((i) => /عصير|مياه|مشروب/.test(i.name)) && !s1names.some((n) => HOT.some((h) => n.includes(h))), s1names.join(' | '));

const cold = await call('POST', '/api/assistant', { body: { q: 'حاجة ساقعة للعيال' } });
const coldNames = (cold.body.items || []).map((i) => i.name);
check('"حاجة ساقعة للعيال" alone answers from the drinks shelf only', cold.body.items.length > 0 && coldNames.every((n) => /عصير|مياه|مشروب/.test(n)), coldNames.join(' | '));

const milk = await call('POST', '/api/assistant', { body: { q: 'لبن' } });
const milkNames = (milk.body.items || []).map((i) => i.name);
check('"لبن" is plain milk, not almond or lactose-free', milk.body.items.length > 0 && /لبن جهينة/.test(milk.body.items[0].name) && !milkNames.some((n) => /لوز|لاكتوز/.test(n)), milkNames.join(' | '));
check('"لبن اللوز" still finds almond milk when it is asked for by name', (await call('POST', '/api/assistant', { body: { q: 'لبن اللوز' } })).body.items.some((i) => /لوز/.test(i.name)));

const conf = await call('POST', '/api/assistant', { body: { q: 'أكد' } });
check('confirming in chat does not place an order', conf.body.mode === 'confirm' && conf.body.needs_confirm === false);

const vOut = await call('POST', '/api/assistant/voice', { body: { text: 'عايز لبن' } });
check('the voice path needs a signed-in customer', vOut.status === 401, `status ${vOut.status}`);

const reg = await call('POST', '/api/auth/register', { body: { phone: '01099990002', name: 'TEST - delete me', password: 'Test-cust-2026' } });
const vIn = await call('POST', '/api/assistant/voice', { body: { text: 'عايز لبن' }, headers: { authorization: 'Bearer ' + reg.body.token } });
check('a signed-in customer gets an answer', vIn.status === 200 && vIn.body.items.length > 0, `status ${vIn.status}`);

// a key that cannot work: the answer must still come back, from the catalogue
const withBadKey = { ...env, GEMINI_API_KEY: 'not-a-real-key', GEMINI_MODEL: 'gemini-flash-latest' };
const t0 = Date.now();
const fallback = await call('POST', '/api/assistant', { body: { q: 'عايز أرز' }, e: withBadKey });
check('a broken model key falls back to the catalogue', fallback.status === 200 && fallback.body.mode === 'search' && fallback.body.items.length > 0, `mode ${fallback.body.mode} in ${Date.now() - t0}ms`);

db.close();
console.log(out.join('\n'));
const failed = out.filter((l) => l.startsWith('FAIL')).length;
console.log(failed ? `${failed} FAILED` : 'ALL PASS');
process.exit(failed ? 1 : 0);
