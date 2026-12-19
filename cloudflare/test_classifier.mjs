// المصنّف على مسار الصوت: أربعة مسارات، ومفيش رفض.
//
//   19 ديسمبر: المساعد كان بيدوّر كل حاجة على الرف، فسؤال زي «ازيك» بيروح بحث أعمى. المصنّف بيقرر:
//   search (البحث زي ما هو) · search_weak (نفس الصفوف + «ده اللي عندنا») · need (سؤال توضيحي، مفيش بحث)
//   · talk (كلام مش طلب). الرف نفسه هو اللي بيقول «مش موجود» — المصنّف مابيرفضش حاجة.
//
//   node cloudflare/test_classifier.mjs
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

const FILE = '/tmp/cashloop-classifier.db';
rmSync(FILE, { force: true });
const db = new Database(FILE);
for (const f of readdirSync(join(here, 'migrations')).filter((x) => x.endsWith('.sql')).sort()) db.exec(readFileSync(join(here, 'migrations', f), 'utf8'));
const stmt = (sql) => { let a = []; const st = { bind(...x) { a = x; return st; }, async first() { return db.prepare(sql).get(...a) ?? null; }, async all() { return { results: db.prepare(sql).all(...a) }; }, async run() { return { success: true, meta: db.prepare(sql).run(...a) }; } }; return st; };
const env = { DB: { prepare: stmt }, SEARCH_CORE: '1', SITE_ORIGIN: 'https://cashloop.test', LIVE_TEST: '1' };

const call = async (method, path, body, headers = {}) => {
  const res = await worker.fetch(new Request('https://cashloop.test' + path, {
    method, headers: { 'content-type': 'application/json', ...headers }, body: body ? JSON.stringify(body) : undefined,
  }), env);
  return { status: res.status, body: await res.json().catch(() => ({})) };
};

// حساب عشان /live/search (بيطلب تسجيل دخول)
const reg = await call('POST', '/api/auth/register', { phone: '01000000001', name: 'اختبار', password: 'pass1234' });
const token = (reg.body && reg.body.token) || (reg.body && reg.body.session) || null;
const H = token ? { authorization: 'Bearer ' + token } : {};
const ask = async (q) => (await call('GET', '/live/search?q=' + encodeURIComponent(q), null, H)).body;

const QUESTIONS = {
  search: ['بنادول', 'لبن جهينة', 'عيش', 'شيبسي', 'كلير اير'],
  search_weak: ['شوكة', 'كوباية', 'معلقة', 'طبق', 'شماعة'],
  need: ['حاجة للصداع', 'عايز حاجة للبرد', 'محتاج حاجة للكحة', 'عايز دوا', 'فين حاجة للاسنان'],
  talk: ['ازيك', 'صباح الخير', 'شكرا', 'مين انت', 'التوصيل بكام'],
};

let failed = 0;
const check = (name, ok, extra = '') => { if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ' - ' + extra : ''}`); };

console.log(`account: ${token ? 'ok' : 'FAILED ' + JSON.stringify(reg.body).slice(0, 120)}`);
for (const [want, list] of Object.entries(QUESTIONS)) {
  for (const q of list) {
    const r = await ask(q);
    const route = r.route || '(none)';
    const first = ((r.items || [])[0] || {}).name || '';
    const line = r.say || r.ask || '';
    console.log(`  ${want.padEnd(11)} → ${String(route).padEnd(11)} «${q}» · ${(r.items || []).length} صف${first ? ' · ' + first.slice(0, 32) : ''}${line ? ' · ' + line.slice(0, 40) : ''}`);
    check(`«${q}» مسارها من الأربعة`, ['search', 'search_weak', 'need', 'talk'].includes(route), route);
    if (route === 'talk' || route === 'need') check(`«${q}» (${route}) مبعتش صفوف`, (r.items || []).length === 0, String((r.items || []).length));
    check(`«${q}» مش رفض`, (r.count !== undefined || r.items !== undefined) && !r.error, JSON.stringify(r).slice(0, 80));
  }
}

// المسارات المسموحة بس، ومفيش مسار خامس
const all = [];
for (const list of Object.values(QUESTIONS)) for (const q of list) all.push((await ask(q)).route);
check('كل المسارات من الأربعة', all.every((r) => ['search', 'search_weak', 'need', 'talk'].includes(r)), [...new Set(all)].join(','));

console.log(failed ? `\n${failed} checks failed` : '\nall checks passed');
process.exit(failed ? 1 : 0);
