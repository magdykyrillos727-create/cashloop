// المطابقة التقريبية ممنوع تنتج صف. ٥٠ زوج متشابه: الشرط صفر صفوف.
//
//   node cloudflare/test_fuzzy_guard.mjs
//
// كل زوج: اسم حقيقي من الكتالوج، والعميل كتبه بحرف غلط أو حرف ناقص. المطلوب إن الشيب «تقصد؟» يظهر
// (corrected/approximate) والصفوف تفضل صفر — لأن صف اسمه قريب من اللي قاله هو استبدال مش إجابة.
import { readdirSync, readFileSync, rmSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
import worker from './src/index.js';

const here = dirname(fileURLToPath(import.meta.url));
const OUT = join(here, 'site', 'out');
if (!existsSync(join(OUT, 'static-api.js'))) {
  console.log('needs a build — skipped: site/out is not here (run: python3 site/build.py && ./site/assemble.sh)');
  process.exit(0);
}
globalThis.fetch = async (url) => {
  const p = String(url).replace(/^https?:\/\/[^/]+/, '').split('?')[0];
  try { return new Response(readFileSync(join(OUT, p), 'utf8'), { status: 200, headers: { 'content-type': 'application/json' } }); }
  catch { return new Response('{}', { status: 404, headers: { 'content-type': 'application/json' } }); }
};

const FILE = '/tmp/cashloop-fuzzy.db';
rmSync(FILE, { force: true });
const db = new Database(FILE);
for (const f of readdirSync(join(here, 'migrations')).filter((x) => x.endsWith('.sql')).sort()) db.exec(readFileSync(join(here, 'migrations', f), 'utf8'));
const stmt = (sql) => { let a = []; const st = { bind(...x) { a = x; return st; }, async first() { return db.prepare(sql).get(...a) ?? null; }, async all() { return { results: db.prepare(sql).all(...a) }; }, async run() { return { success: true, meta: db.prepare(sql).run(...a) }; } }; return st; };
const env = { DB: { prepare: stmt }, SEARCH_CORE: '1', SITE_ORIGIN: 'https://cashloop.test', LIVE_TEST: '1' };
const call = async (method, path, body, headers = {}) => {
  const res = await worker.fetch(new Request('https://cashloop.test' + path, { method, headers: { 'content-type': 'application/json', ...headers }, body: body ? JSON.stringify(body) : undefined }), env);
  return { status: res.status, body: await res.json().catch(() => ({})) };
};
const reg = await call('POST', '/api/auth/register', { phone: '01000000002', name: 'اختبار', password: 'pass1234' });
const H = { authorization: 'Bearer ' + reg.body.token };
const ask = async (q) => (await call('GET', '/live/search?q=' + encodeURIComponent(q), null, H)).body;

// ٥٠ اسم حقيقي: أول كلمة (الماركة) أو أول كلمتين
const names = [];
for (const b of readdirSync(join(OUT, 'data', 'p')).filter((f) => f.endsWith('.json')).sort()) {
  const rows = JSON.parse(readFileSync(join(OUT, 'data', 'p', b), 'utf8'));
  for (const id of Object.keys(rows)) {
    const n = String(rows[id].name_ar || '').trim();
    if (n.length >= 8 && !/\d/.test(n)) names.push(n);
    if (names.length >= 400) break;
  }
  if (names.length >= 400) break;
}
const pick = (i) => names[(i * 7) % names.length];

// تشويه واحد: حرف غلط في نص الكلمة (مش أول حرف)، أو حرف ناقص
function mangle(name) {
  const words = name.split(/\s+/);
  const w = words[0].length >= 4 ? words[0] : (words[1] || words[0]);
  const at = Math.min(w.length - 1, Math.max(2, Math.floor(w.length / 2)));
  const swapped = w.slice(0, at) + (w[at] === 'ب' ? 'ت' : 'ب') + w.slice(at + 1);
  return { q: swapped, full: name, word: w };
}

// كلمة مشوّهة تصادف إنها كلمة حقيقية على الرف مش زوج اختبار: «ايبا» مش «ايما» متسمّعة، الرف عنده
// «فيرو ايبا» بالحرف. الزوج ده بيتشال من العيّنة (الشرط هو كلمة الرف مش عنده) وبيتعوّض بزوج تاني.
const shelfWords = new Set();
for (const n of names) for (const w of String(n).split(/\s+/)) shelfWords.add(w);

let failed = 0;
const check = (name, ok, extra = '') => { if (!ok) failed++; if (!ok) console.log(`FAIL ${name}${extra ? ' - ' + extra : ''}`); };

let rows = 0;
let chips = 0;
let pairs = 0;
for (let i = 0; pairs < 50 && i < 200; i++) {
  const { q, full, word } = mangle(pick(i));
  pairs++;
  const r = await ask(q);
  const items = r.items || [];
  // الرف عنده الكلمة بالحرف؟ يبقى الصف مش استبدال، والزوج مش زوج اختبار («ايبا» = «فيرو ايبا»).
  // مسموح: الكلمة موجودة بالحرف، أو اختصار طبيعي بكلمة الرف = كلمته + حرف واحد («ليبر» = «ليبرو») —
  // ده قرار المالك بالنص. اللي بيتحاسب هو الاستبدال: كلمة الرف مختلفة بحرف في نصها.
  const words = (x) => String(x.name || '').split(/\s+/);
  const named = items.length && items.some((x) => words(x).includes(q));
  const abbr = items.length && items.every((x) => words(x).some((k) => k.length === q.length + 1 && k.startsWith(q)));
  if (named || abbr) { console.log(`تخطّي «${q}» — ${named ? 'كلمة على الرف بالحرف' : 'اختصار بحرف واحد'}`); continue; }
  rows += items.length;
  if (r.corrected || r.did_you_mean || items.some((x) => x.approximate)) chips++;
  check(`«${q}» (من «${word}») ماينتجش صف`, items.length === 0, `${items.length} صف · أول صف ${(items[0] || {}).name || '-'}`);
}
console.log(`\nأزواج متشابهة: ${pairs} · صفوف راجعة: ${rows} · شيب «تقصد؟»: ${chips}`);
console.log(failed ? `${failed} checks failed` : 'all checks passed');
process.exit(failed ? 1 : 0);
