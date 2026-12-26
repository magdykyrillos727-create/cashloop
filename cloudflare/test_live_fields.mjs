// الحقول اللي الموديل بيقرر بيها «تقصد أنهي نوع»: التصنيف · التصنيف الفرعي · المادة الفعالة · الشكل الدوائي ·
// العبوة · التركيز. كانت مش واصلة للمساعد أصلًا، والفحص ده بيثبت إنها بتتحط على الصف قبل الرد.
//
//   node cloudflare/test_live_fields.mjs
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
import { enrichItems } from './src/index.js';

const here = dirname(fileURLToPath(import.meta.url));
const out = [];
let failed = 0;
const check = (name, ok, extra = '') => { if (!ok) failed++; out.push(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ' - ' + extra : ''}`); };

const FILE = '/tmp/cashloop-live-fields.db';
const db = new Database(FILE);
db.exec('DROP TABLE IF EXISTS products; CREATE TABLE products (id INTEGER PRIMARY KEY, category TEXT, subcategory TEXT, active_ingredient TEXT);');
db.prepare('INSERT INTO products VALUES (15543,?,?,?)').run('تنفس وبخاخات', 'حبيبات تنفس', 'MONTELUKAST');
db.prepare('INSERT INTO products VALUES (15541,?,?,?)').run('تنفس وبخاخات', 'أقراص تنفس', 'MONTELUKAST');
const stmt = (sql) => {
  let a = [];
  const st = {
    bind(...x) { a = x; return st; },
    async all() { return { results: db.prepare(sql).all(...a) }; },
    async first() { return db.prepare(sql).get(...a) ?? null; },
    async run() { return { success: true }; },
  };
  return st;
};

// الملف المنشور للشكل والعبوة — نفس الشكل اللي الصفحة بتقراه: [form, mfr, strength, ingredient, pack, subcat]
const published = {
  15543: ['granules', 'Clear Pharma Group', '4 mg', 'MONTELUKAST', 7, 'حبيبات تنفس'],
  15541: ['tablet', 'Clear Pharma Group', '4 mg', 'MONTELUKAST', 7, 'أقراص تنفس'],
};
globalThis.fetch = async (url) => {
  const m = String(url).match(/\/data\/df\/(\d+)\.json$/);
  if (!m) return { ok: false, json: async () => ({}) };
  const body = {};
  for (const [id, v] of Object.entries(published)) if (Number(id) % 24 === Number(m[1])) body[id] = v;
  return { ok: true, json: async () => body };
};

const items = [
  { product_id: 15543, name: 'كلير اير 4 مجم 7 أكياس حبيبات' },
  { product_id: 15541, name: 'كلير اير 4 مجم 7 أقراص (شريط)' },
];
await enrichItems({ DB: { prepare: stmt } }, items);

check('the category reaches the row', items.every((i) => i.category === 'تنفس وبخاخات'), items.map((i) => i.category).join(' · '));
check('the subcategory tells the two apart', items[0].subcategory === 'حبيبات تنفس' && items[1].subcategory === 'أقراص تنفس', `${items[0].subcategory} · ${items[1].subcategory}`);
check('the active ingredient reaches the row', items.every((i) => i.active_ingredient === 'MONTELUKAST'));
check('the form reaches the row', items[0].form === 'granules' && items[1].form === 'tablet', `${items[0].form} · ${items[1].form}`);
check('the pack reaches the row', items.every((i) => i.pack === 7));
check('the strength reaches the row', items.every((i) => i.strength === '4 mg'));

const src = readFileSync(join(here, 'src', 'index.js'), 'utf8');
check('the live search route fills the fields before answering', /(?:await\s+enrichItems\(env,\s*outItems\)|Promise\.all\([\s\S]{0,400}enrichItems\(env,\s*outItems\))/.test(src));

db.close();
for (const l of out) if (l.startsWith('FAIL')) console.log(l);
console.log(`\n${out.length - failed}/${out.length} checks passed`);
process.exit(failed ? 1 : 0);
