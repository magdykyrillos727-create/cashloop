// سجل البحث: الجدول والـendpoint والصف اللي بيتكتب فعلًا.
//
//   19 ديسمبر: محتاجين نعرف إيه اللي العميل بيكتبه وإيه اللي بيفتحه، من غير ما ناكل كوتة قراءة D1.
//   الفحص ده بيبني قاعدة محلية من الميجريشنز، وبيستخدم عدّاد الاستهلاك اللي الـWorker نفسه بيعدّ به،
//   وبيتأكد إن الصف اتكتب بالحقول الصح وإن الطلب كلّف كتابة وصفر قراءات.
//
//   node cloudflare/test_search_log.mjs
import { readdirSync, readFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
import worker from './src/index.js';

const here = dirname(fileURLToPath(import.meta.url));
const FILE = '/tmp/cashloop-search-log.db';
rmSync(FILE, { force: true });
const db = new Database(FILE);
for (const f of readdirSync(join(here, 'migrations')).filter((x) => x.endsWith('.sql')).sort()) {
  db.exec(readFileSync(join(here, 'migrations', f), 'utf8'));
}

// عدّاد الاستهلاك: نفس شكل countingDb في الـWorker — كل استعلام بيتحسب قراءة/كتابة.
let reads = 0;
let writes = 0;
const stmt = (sql) => {
  let a = [];
  const st = {
    bind(...x) { a = x; return st; },
    async first() { reads += 1; return db.prepare(sql).get(...a) ?? null; },
    async all() { reads += 1; return { results: db.prepare(sql).all(...a) }; },
    async run() { writes += 1; return { success: true, meta: db.prepare(sql).run(...a) }; },
  };
  return st;
};
const env = { DB: { prepare: stmt } };

let failed = 0;
const check = (name, ok, extra = '') => { if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ' - ' + extra : ''}`); };

// ١) الجدول موجود بالحقول اللي الخطة طلبتها
const cols = db.prepare('PRAGMA table_info(search_log)').all().map((c) => c.name);
const want = ['id', 'ts', 'session', 'event', 'q', 'skel', 'matched', 'score', 'filter_json', 'category', 'shown', 'top1', 'top1_in_category', 'product_id'];
check('الجدول فيه الـ14 حقل', want.every((c) => cols.includes(c)) && cols.length === want.length, cols.join(','));
const idx = db.prepare("SELECT name FROM sqlite_master WHERE type='index' AND tbl_name='search_log'").all().map((r) => r.name);
check('وفيه index على ts و skel', idx.includes('idx_search_log_ts') && idx.includes('idx_search_log_skel'), idx.join(','));

// ٢) حدث بحث
const call = async (body) => {
  const res = await worker.fetch(new Request('https://cashloop.test/api/log', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
  }), env);
  return { status: res.status, body: await res.json().catch(() => ({})) };
};
reads = 0; writes = 0;
const a = await call({ id: 'evt-1', ts: 1766000000000, session: 'dev-abc', event: 'search', q: 'حاجة للصداع', skel: 'حاجهللصداع', matched: 1, score: 0.83, filter_json: '{"category":"صيدلية"}', category: 'صيدلية', shown: 7, top1: 'فوار كتافاست', top1_in_category: 1 });
check('POST /api/log بيرد 200 وok', a.status === 200 && a.body.ok === true, JSON.stringify(a.body));
check('والكتابة كلّفت كتابة واحدة وصفر قراءات', writes === 1 && reads === 0, `writes ${writes} · reads ${reads}`);

const row = db.prepare('SELECT * FROM search_log WHERE id = ?').get('evt-1');
check('والصف اتكتب بالحقول الصح', !!row && row.q === 'حاجة للصداع' && row.matched === 1 && row.score === 0.83 && row.top1_in_category === 1 && row.shown === 7, JSON.stringify(row));

// ٣) كليك وشراء بنفس الـendpoint
const b = await call({ event: 'click', product_id: '901274', category: 'مشروبات غازية' });
check('كليك بيتكتب بـproduct_id', b.body.ok === true && db.prepare("SELECT product_id FROM search_log WHERE id = ?").get(b.body.id).product_id === '901274');
const c = await call({ event: 'buy', product_id: '901274', shown: 1 });
check('شراء بيتكتب', c.body.ok === true && db.prepare('SELECT event FROM search_log WHERE id = ?').get(c.body.id).event === 'buy');

// ٤) نفس الـid مرتين بيستبدل نفسه، مش صفين
await call({ id: 'evt-1', event: 'search', q: 'حاجة للعيش' });
const n = db.prepare("SELECT COUNT(*) AS n FROM search_log WHERE id = 'evt-1'").get().n;
check('نفس الحدث مرتين = صف واحد', n === 1, String(n));

// ٥) جسم غلط ما بيكسرش الصفحة
const bad = await worker.fetch(new Request('https://cashloop.test/api/log', { method: 'POST', headers: { 'content-type': 'application/json' }, body: 'مش JSON' }), env);
check('جسم غلط بيرد 400 مش 500', bad.status === 400, String(bad.status));

// ٦) الحقول الطويلة بتتقص، مش بتوقع الكتابة
const long = await call({ event: 'search', q: 'ا'.repeat(900) });
const longRow = db.prepare('SELECT q FROM search_log WHERE id = ?').get(long.body.id);
check('النص الطويل بيتقص لـ300', !!longRow && longRow.q.length === 300, longRow && String(longRow.q.length));

// ٧) الصفحة بتبعت على نفس الـendpoint
const html = readFileSync(join(here, 'site', 'index.html'), 'utf8');
check('الصفحة بتعرّف __QBANK_LOG على /api/log', /__QBANK_LOG[^\n]*\/api\/log/.test(html));
check('وفيها qbankLog بsendBeacon', /function qbankLog/.test(html) && /sendBeacon/.test(html));
check('وبتبعت كليك وشراء', /event:'click'/.test(html) && /event:'buy'/.test(html));

console.log(failed ? `\n${failed} checks failed` : '\nall checks passed');
process.exit(failed ? 1 : 0);
