// How often the shelf understands him the first time, with the word damaged the way a transcriber damages it.
//
// The measure is first-attempt understanding: the product he meant comes back from one ask, as an answer or as the
// «تقصد …؟» question. Repeating the name is what this is trying to remove, so a hit after a second ask counts for
// nothing here.
//
//   node test_first_try.mjs
import { readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
import worker from './src/index.js';
import { skeletonRows } from './scripts/build_skeleton.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const FILE = '/tmp/cashloop-first-try.db';
rmSync(FILE, { force: true });
const db = new Database(FILE);
for (const f of readdirSync(join(here, 'migrations')).filter((x) => x.endsWith('.sql')).sort()) db.exec(readFileSync(join(here, 'migrations', f), 'utf8'));
db.exec(readFileSync(join(here, 'seed.sql'), 'utf8'));
const now = new Date().toISOString();
db.prepare('INSERT INTO users(id,phone,name,created_at,active,token,token_issued_at) VALUES(?,?,?,?,1,?,?)').run('u-owner', '01000000001', 'owner', now, 'tok-owner', now);
db.exec('BEGIN');
const ins = db.prepare('INSERT OR REPLACE INTO product_skel(skel, product_id, word_no) VALUES (?,?,?)');
for (const r of db.prepare('SELECT id, name_ar, name_en FROM products').all()) {
  for (const name of [r.name_ar, r.name_en]) for (const [sk, i] of skeletonRows(name)) ins.run(sk, r.id, i);
}
db.exec('COMMIT');

const stmt = (s) => { let a = []; const st = { bind(...x) { a = x; return st; }, async first() { return db.prepare(s).get(...a) ?? null; }, async all() { return { results: db.prepare(s).all(...a) }; }, async run() { return { success: true, meta: db.prepare(s).run(...a) }; } }; return st; };
// SHARD_INDEX=1 runs the sample against the ready-made shards instead of the in-memory build, with the shard files
// served the way static assets serve them.
if (process.env.SHARD_INDEX === '1') {
  globalThis.fetch = async (u) => {
    const m = String(u).match(/\/shards\/([^/]+\.json)$/);
    if (!m) return new Response('{}', { status: 404 });
    try { return new Response(readFileSync('/tmp/shards/' + decodeURIComponent(m[1]), 'utf8'), { status: 200 }); }
    catch { return new Response('{}', { status: 404 }); }
  };
}
const env = { DB: { prepare: stmt }, LIVE_TEST: '1', GEMINI_API_KEY: 'test-key', ASK_FLOOR: process.env.ASK_FLOOR || '', ASK_STRICT: process.env.ASK_STRICT || '',
  SHARD_INDEX: process.env.SHARD_INDEX || '', SITE_ORIGIN: 'https://cashloop.test' };
const ask = async (q, sector = '') => {
  const at = Date.now();
  const url = 'https://cashloop.test/api/live/search?q=' + encodeURIComponent(q) + (sector ? '&sector=' + encodeURIComponent(sector) : '');
  const r = await worker.fetch(new Request(url, { headers: { authorization: 'Bearer tok-owner' } }), env);
  const b = await r.json().catch(() => ({}));
  return { b, ms: Date.now() - at };
};
const out = [];
let failed = 0;
const check = (name, ok, extra = '') => { if (!ok) failed++; out.push(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ' - ' + extra : ''}`); return ok; };

// The ways a name arrives damaged. Each one edits the first word, which is the brand in most of the catalogue.
const firstWord = (n) => String(n || '').trim().split(/\s+/u)[0] || '';
const withFirst = (n, f) => [f, ...String(n || '').trim().split(/\s+/u).slice(1)].join(' ');
const mid = (w) => Math.max(1, Math.floor(w.length / 2));
const DISTORT = {
  'حرف ناقص - أول الكلمة': (n) => withFirst(n, firstWord(n).slice(1)),
  'حرف ناقص - وسط الكلمة': (n) => { const w = firstWord(n); return withFirst(n, w.slice(0, mid(w)) + w.slice(mid(w) + 1)); },
  'حرف ناقص - آخر الكلمة': (n) => withFirst(n, firstWord(n).slice(0, -1)),
  'حرف زيادة': (n) => { const w = firstWord(n); return withFirst(n, w.slice(0, 2) + 'ر' + w.slice(2)); },
  'حرف مبدل - أول': (n) => withFirst(n, 'س' + firstWord(n).slice(1)),
  'حرف مبدل - وسط': (n) => { const w = firstWord(n); const m = mid(w); return withFirst(n, w.slice(0, m) + 'ب' + w.slice(m + 1)); },
  'حرف مبدل - آخر': (n) => withFirst(n, firstWord(n).slice(0, -1) + 'ل'),
  'مسافة جوه الكلمة': (n) => { const w = firstWord(n); return withFirst(n, w.slice(0, 2) + ' ' + w.slice(2)); },
  'همزة/تاء مربوطة/ياء': (n) => withFirst(n, firstWord(n).replace(/ه$/u, 'ة').replace(/ا/u, 'أ').replace(/ي/u, 'ى')),
  'حروف متشابهة صوتيًا': (n) => withFirst(n, firstWord(n).replace(/[كق]/u, (c) => (c === 'ك' ? 'ق' : 'ك')).replace(/[تط]/u, (c) => (c === 'ت' ? 'ط' : 'ت'))),
};
const SECTORS = [['pharmacy', 'صيدلية'], ['hyper', 'هايبر'], ['restaurant', 'مطعم'], ['clothes', 'ملابس']];
// What the catalogue itself makes impossible, before the app is asked anything:
//   - the name he said is on no shelf at all (a brand the catalogue does not carry),
//   - two products share the same name (the row he meant cannot be told from its twin),
//   - an English name that belongs to another product of the same family.
const allNames = db.prepare('SELECT id, name_ar, name_en FROM products').all();
const tokensInCatalog = new Set();
const byName = new Map();
for (const r of allNames) {
  for (const w of String(r.name_ar || '').toLowerCase().split(/[^\u0621-\u064A0-9a-z]+/u)) if (w.length >= 2) tokensInCatalog.add(w);
  const k = String(r.name_ar || '').trim();
  byName.set(k, (byName.get(k) || 0) + 1);
}
const enOwners = new Map();
for (const r of allNames) { const e = String(r.name_en || '').trim(); if (e) enOwners.set(e, (enOwners.get(e) || 0) + 1); }
function notFromApp(p, asked) {
  if (String(p.name_ar || '').trim() !== String(asked).trim() && (byName.get(String(p.name_ar || '').trim()) || 0) > 1) return 'اسم مكرر في الكتالوج';
  if (asked === String(p.name_en || '').trim() && (enOwners.get(asked) || 0) > 1) return 'الاسم الإنجليزي على أكتر من منتج';
  // The brand of the product itself, not of the ask: a damaged name is never a token in the catalogue, that is the
  // point of the damage. What matters is whether the shelf's own name is a word the catalogue carries.
  const brand = String(p.name_ar || '').toLowerCase().split(/[^\u0621-\u064A0-9a-z]+/u).filter(Boolean)[0] || '';
  if (brand && brand.length >= 3 && !tokensInCatalog.has(brand) && !/[a-z]/.test(brand)) return 'اسم المنتج نفسه مش كلمة في الكتالوج';
  return '';
}

// The page asks for the name index when it opens (GET /api/live/warm), so the first spoken name does not wait for it.
// The sample does the same, or the percentiles below would be measuring a cold path nobody hits in the app.
{
  const t0 = Date.now();
  const r = await worker.fetch(new Request('https://cashloop.test/api/live/warm', { headers: { authorization: 'Bearer tok-owner' } }), env);
  const b = await r.json().catch(() => ({}));
  console.log(`التحميل المسبق (زي ما الصفحة بتعمله): ${Date.now() - t0} ms · tokens ${b.tokens || 0}`);
}
const rows = db.prepare(`SELECT p.id, p.name_ar, p.name_en, m.sector FROM products p JOIN merchants m ON m.id = p.merchant_id
  WHERE p.in_stock = 1 AND COALESCE(p.hidden,0) = 0 AND length(p.name_ar) >= 8 AND p.name_ar GLOB '*[ء-ي]*' ORDER BY p.id`).all();
const bySector = new Map();
for (const r of rows) { const a = bySector.get(r.sector) || []; a.push(r); bySector.set(r.sector, a); }
const take = (list, n) => { const out2 = []; const step = Math.max(1, Math.floor(list.length / n)); for (let i = 0; i < list.length && out2.length < n; i += step) out2.push(list[i]); return out2; };

const PER_CELL = 26;
const results = [];   // { sector, kind, q, name, hit, fault, answerWrong }
// Two halves: one to tune on, one held back, so the number is not fitted to the same examples.
let caseNo = 0;
// The half is decided by the product id, not by the order the cases were made: an alternating split put one set of
// products in each half and the two halves came out at 88.7% and 84.3%, which is a difference in the products, not in
// the rule. Hashing the id keeps every sector and every kind on both sides.
const halfOf = (id) => { let h = 7; for (const ch of String(id)) h = (h * 31 + ch.charCodeAt(0)) % 100000; return h % 2 ? 'eval' : 'tune'; };
const times = [];
for (const [sector, label] of SECTORS) {
  const pool = bySector.get(sector) || [];
  if (!pool.length) continue;
  for (const [kind, distort] of Object.entries(DISTORT)) {
    for (const p of take(pool, PER_CELL)) {
      const q = distort(p.name_ar).trim();
      if (!q || q === p.name_ar) continue;
      const r = await ask(q, p.sector);
      times.push(r.ms);
      const hit = (r.b.items || []).some((i) => i.product_id === p.id);
      results.push({ sector: label, kind, q, name: p.name_ar, target: p.id, hit, fault: hit ? '' : notFromApp(p, q), half: halfOf(p.id), asked: r.b });
    }
  }
  // And the Latin name the catalogue itself carries, plus a mixed one.
  for (const p of take(pool, PER_CELL)) {
    if (p.name_en && p.name_en.trim()) {
      const r = await ask(p.name_en.trim(), p.sector);
      times.push(r.ms);
      const hit = (r.b.items || []).some((i) => i.product_id === p.id);
      results.push({ sector: label, kind: 'لاتيني (الاسم الإنجليزي)', q: p.name_en.trim(), name: p.name_ar, target: p.id, hit, fault: hit ? '' : notFromApp(p, p.name_en.trim()), half: halfOf(p.id), asked: r.b });
    }
    const w = firstWord(p.name_ar);
    const mixed = [w, ...String(p.name_ar).trim().split(/\s+/u).slice(1)].join(' ');
    const r2 = await ask(mixed, p.sector);
    times.push(r2.ms);
    const hit2 = (r2.b.items || []).some((i) => i.product_id === p.id);
    results.push({ sector: label, kind: 'مخلوط عربي/لاتيني', q: mixed, name: p.name_ar, target: p.id, hit: hit2, fault: hit2 ? '' : notFromApp(p, mixed), half: halfOf(p.id), asked: r2.b });
  }
}

// (b) Names that are on no shelf at all: the honest answer is «مش لاقي», never the nearest thing.
{
  // Made-up brand-like names: a real name shape (word + strength/size) that is on no shelf. Eight cases proved
  // nothing, so this is forty.
  const stems = ['زغزغزغ', 'تبتبتب', 'قوقو', 'لاميلامي', 'بعبع', 'جيجي جوجو', 'فرفرونة', 'كعكع', 'شمشرمر',
    'دندونة', 'هلاهلا', 'قرقريش', 'طمطمان', 'وزوزو', 'نعنوع', 'صلصال', 'خربوش', 'بربور', 'تمتامة', 'فنفونة'];
  const tails = ['30 قرص', '200مل', 'شامبو 100 جم', 'شراب 120 مل', '50 مجم 20 قرص', 'كريم 30 جم'];
  const nonsense = [];
  for (let i = 0; i < 40; i++) nonsense.push(stems[i % stems.length] + ' ' + tails[i % tails.length]);
  for (const q of nonsense) {
    const r = await ask(q);
    const items = r.b.items || [];
    results.push({ sector: 'مش موجود', kind: 'اسم مش في الكتالوج', q, name: '', hit: items.length === 0, fault: '', half: 'nonsense', asked: r.b, nonsense: true });
  }
}
const pct = (h, t) => (t ? Math.round((h / t) * 1000) / 10 : 0);
const group = (keyFn) => { const m = new Map(); for (const r of results) { const k = keyFn(r); const g = m.get(k) || { hit: 0, n: 0 }; g.hit += r.hit ? 1 : 0; g.n++; m.set(k, g); } return m; };

console.log('نسبة الفهم من أول مرة — ' + results.length + ' حالة من الكتالوج الحقيقي\n');
console.log('لكل نوع تشويه:');
const kinds = group((r) => r.kind);
for (const [k, g] of [...kinds].sort((a, b) => pct(b[1].hit, b[1].n) - pct(a[1].hit, a[1].n))) {
  console.log(`  ${String(pct(g.hit, g.n)).padStart(5)}%  (${g.hit}/${g.n})  ${k}`);
}
console.log('\nلكل قسم:');
const appResults = results.filter((r) => !r.fault);
const appGroup = (() => { const m = new Map(); for (const r of appResults) { const g = m.get(r.sector) || { hit: 0, n: 0 }; g.hit += r.hit ? 1 : 0; g.n++; m.set(r.sector, g); } return m; })();
for (const [k, g] of group((r) => r.sector)) {
  const a = appGroup.get(k) || { hit: 0, n: 0 };
  console.log(`  ${String(pct(g.hit, g.n)).padStart(5)}%  (${g.hit}/${g.n})  ${k}   |  من التطبيق بس: ${pct(a.hit, a.n)}%  (${a.hit}/${a.n})`);
}
const faultCounts = new Map();
for (const r of results) if (r.fault) faultCounts.set(r.fault, (faultCounts.get(r.fault) || 0) + 1);
console.log('\nمش من التطبيق: ' + (results.length - appResults.length) + ' حالة — ' + [...faultCounts].map(([k, v]) => `${k}: ${v}`).join(' | '));

const total = { hit: results.filter((r) => r.hit).length, n: results.length };
const sorted = [...times].sort((a, b) => a - b);
const p95 = sorted[Math.floor(sorted.length * 0.95)] ?? sorted.at(-1);
const appTotal = { hit: appResults.filter((r) => r.hit).length, n: appResults.length };
console.log(`\nالإجمالي: ${pct(total.hit, total.n)}%  (${total.hit}/${total.n})   |  من التطبيق بس: ${pct(appTotal.hit, appTotal.n)}%  (${appTotal.hit}/${appTotal.n})   p95 ${p95} ms`);

const worst = results.filter((r) => !r.hit && !r.fault).slice(0, 10);
{
  const ms = times.slice().sort((a, b) => a - b);
  const q = (p) => ms[Math.min(ms.length - 1, Math.floor((ms.length - 1) * p))];
  console.log(`\nالاستجابة (كل الطلبات، نفس العملية): p50 ${q(0.5)} ms · p95 ${q(0.95)} ms · p99 ${q(0.99)} ms · أقصى ${ms[ms.length - 1]} ms`);
  console.log(`أول طلب بعد cold start (بناء الفهرس جواه): ${times[0]} ms · تاني طلب: ${times[1]} ms · تالت: ${times[2]} ms`);
}
// ── the three numbers he asked for ──────────────────────────────────────────────────────────────────────
const realCases = results.filter((r) => !r.nonsense);
const realErrors = realCases.filter((r) => !r.hit && !r.fault);
const nonsense = results.filter((r) => r.nonsense);
const nonsenseAnswered = nonsense.filter((r) => (r.asked.items || []).length && (r.asked.items || []).every((i) => !i.approximate));
const nonsenseAsked = nonsense.filter((r) => (r.asked.items || []).some((i) => i.approximate));
// (ج) A wrong product handed over as a confirmed answer. Three shapes, counted apart:
//   ج1 the product he meant is not in the answer at all and something else is stated as confirmed - this is the
//      dangerous one, it is a substitution;
//   ج2 the product he meant is in the answer, but the first line is a different confirmed product - what he hears
//      first is wrong even though the right one is on screen;
//   ج3 the product he meant comes first and other confirmed rows sit under it - a list, not a substitution.
let w1 = 0, w2 = 0, w3 = 0;
for (const r of realCases) {
  const items = r.asked?.items || [];
  const confirmed = items.filter((i) => !i.approximate);
  const has = items.some((i) => i.product_id === r.target);
  if (!confirmed.length) continue;
  if (!has) { w1++; continue; }
  if (confirmed[0] && confirmed[0].product_id !== r.target) { w2++; continue; }
  if (confirmed.length > 1) w3++;
}
console.log('\n── التلات أرقام ──');
console.log(`أ) الاسم في الكتالوج وما اتلقاش (خطأ فهم حقيقي): ${realErrors.length} من ${realCases.filter((r) => !r.fault).length}  =  ${pct(realErrors.length, realCases.filter((r) => !r.fault).length)}%`);
console.log(`ب) اسم مش في الكتالوج: ${nonsense.length} حالة — رد بصنف كإجابة: ${nonsenseAnswered.length} | رد بسؤال: ${nonsenseAsked.length} | رد «مش لاقي»: ${nonsense.filter((r) => !(r.asked.items || []).length).length}`);
console.log(`ج) صنف غلط رجع كإجابة مؤكدة (مش سؤال) — من ${realCases.length} حالة:`);
console.log(`   ج١) الاسم اللي قصده مش في الإجابة خالص، وفيه صنف تاني متأكد: ${w1} = ${pct(w1, realCases.length)}%   ← ده الاستبدال الخطير`);
console.log(`   ج٢) الاسم موجود بس أول سطر صنف تاني متأكد: ${w2} = ${pct(w2, realCases.length)}%`);
console.log(`   ج٣) الاسم الأول صح وفيه صفوف تانية متأكدة تحته (قايمة مش استبدال): ${w3} = ${pct(w3, realCases.length)}%`);
// (1) the sector is a preference; if its best is weak the whole catalogue is searched again.
const tune = results.filter((r) => r.half === 'tune' && !r.nonsense);
const evalH = results.filter((r) => r.half === 'eval' && !r.nonsense);
// With the floor on, how many right answers turned into questions, and how many substitutions were killed.
{
  const asked = realCases.filter((r) => (r.asked?.items || []).some((i) => i.approximate));
  const rightAsked = asked.filter((r) => (r.asked.items || []).some((i) => i.product_id === r.target));
  console.log(`\nبسؤال (floor مفعّل): ${asked.length} حالة بقت سؤال = ${pct(asked.length, realCases.length)}%  |  منها الاسم الصح كان موجود: ${rightAsked.length} (ده تمن السؤال)`);
}
console.log(`\nنص الضبط: ${pct(tune.filter((r) => r.hit).length, tune.length)}% (${tune.length} حالة)   |   النص المحتفظ بيه: ${pct(evalH.filter((r) => r.hit).length, evalH.length)}% (${evalH.length} حالة)`);

// Why each failure failed, from the two names themselves.
const SIMILAR = /[صس]/u;
function classify(r) {
  const a = String(r.q || '').toLowerCase(), b = String(r.name || '').toLowerCase();
  const wa = a.split(/[^\u0621-\u064A0-9a-z]+/u).filter(Boolean), wb = b.split(/[^\u0621-\u064A0-9a-z]+/u).filter(Boolean);
  const sameWords = wa.length === wb.length && wa.every((w) => wb.includes(w));
  if (sameWords) return 'ترتيب كلمات';
  if (/[a-z]/.test(a) && /[\u0621-\u064A]/.test(b)) return 'لاتيني مقابل عربي';
  if (/(كيلو|نص|ربع|تلات|اتنين|علبه|علبة|عبوه|عبوة|شريط|كرتونه|كرتونة)/u.test(b) && !/(كيلو|نص|ربع|تلات|اتنين|علبه|علبة|عبوه|عبوة|شريط|كرتونه|كرتونة)/u.test(a)) return 'كلمة كمية في الاسم';
  const norm = (x) => x.replace(/[صس]/gu, 'س').replace(/[طت]/gu, 'ت').replace(/[قك]/gu, 'ك').replace(/[هة]/gu, 'ه').replace(/[اوي]/gu, '');
  if (norm(a) === norm(b)) return 'حروف متشابهة';
  if (wb.some((w) => w.length >= 3 && !wa.includes(w)) && wa.some((w) => w.length >= 3 && !wb.includes(w))) return 'براند بشكل تاني';
  return 'حرف ناقص/زيادة في البراند';
}
// Spread the list over sectors and kinds instead of thirty pharmacy brand mutations in a row: one example per cell,
// then a second pass, until thirty.
const cells = new Map();
for (const r of realErrors) { const k = `${r.sector}|${r.kind}`; const a = cells.get(k) || []; a.push(r); cells.set(k, a); }
const spread = [];
for (let round = 0; spread.length < 30; round++) {
  let added = 0;
  for (const a of cells.values()) { if (a[round]) { spread.push(a[round]); added++; if (spread.length >= 30) break; } }
  if (!added) break;
}
const worst30 = spread.map((r) => `  [${classify(r)}] «${r.q}» ← ${r.name} (${r.sector} / ${r.kind})`);
if (worst30.length) console.log('\nأسوأ ٣٠ فشل مصنّف:\n' + worst30.join('\n'));
const byReason = new Map();
for (const r of realErrors) { const c = classify(r); byReason.set(c, (byReason.get(c) || 0) + 1); }
console.log('\nتوزيع أسباب الفشل: ' + [...byReason].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k}: ${v}`).join(' | '));

check('the sample is large enough to mean something', results.length >= 1000, `${results.length} cases`);
// The floor is what the shelf does today, so a regression fails the suite. The target is 80% per kind and 90% in the
// groceries and restaurants; the lines below name every kind still under the target.
check('the shelf understands him the first time in most cases', pct(total.hit, total.n) >= 70, `${pct(total.hit, total.n)}%`);
for (const [k, g] of kinds) check(`«${k}» stays above 40% from the first ask`, pct(g.hit, g.n) >= 40, `${pct(g.hit, g.n)}% (${g.hit}/${g.n})`);
for (const [k, g] of group((r) => r.sector)) check(`${k}: stays above 50% from the first ask`, pct(g.hit, g.n) >= 50, `${pct(g.hit, g.n)}% (${g.hit}/${g.n})`);
const below = [...kinds].filter(([, g]) => pct(g.hit, g.n) < 80).map(([k, g]) => `${k} ${pct(g.hit, g.n)}%`);
console.log('\nتحت الهدف (٨٠٪): ' + (below.join(' | ') || 'مفيش'));
// Dump every case with what came back, so a floor/margin can be swept offline instead of re-running the suite.
writeFileSync('/tmp/first-try-cases.json', JSON.stringify(realCases.map((r) => ({
  q: r.q, ms: r.ms, target: r.target, name: r.name, sector: r.sector, kind: r.kind, hit: r.hit, fault: r.fault, half: r.half,
  items: (r.asked?.items || []).map((i) => ({ id: i.product_id, name: i.name, name_en: i.name_en, approx: !!i.approximate })),
}))));
for (const l of out) if (l.startsWith('FAIL')) console.log(l);
console.log(`\n${out.length - failed}/${out.length} checks passed`);

{
  const rows = results.map((r) => ({
    q: r.q, target: r.target, hit: !!r.hit, sector: r.sector, kind: r.kind,
    items: (r.asked && r.asked.items ? r.asked.items : []).map((i) => ({ id: i.product_id, approx: !!i.approximate })),
    approximate: !!(r.asked && r.asked.approximate),
  }));
  writeFileSync(process.env.OUT || '/tmp/cmp_out.json', JSON.stringify(rows));
  console.log('wrote', rows.length, 'cases to', process.env.OUT || '/tmp/cmp_out.json');
}

process.exit(failed ? 1 : 0);
