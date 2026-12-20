// ١٠٠٠ سؤال × ٥ بنود من الكتالوج الحقيقي، على المحرك الحقيقي (نفس src/index.js) بقاعدة بيانات محلية.
// مش على اللايف ومش على D1 ومش على Workers AI. الحقيقة = صف الكتالوج (id + اسم + سعر) اللي اتولد منه السؤال.
import Database from 'better-sqlite3';
import fs from 'node:fs';
import worker from './src/index.js';
import { segmentSentence } from './src/segment.mjs';

const DBFILE = process.env.CL_DB || '/tmp/assist_full2.db';
if (process.env.FTSLOG) globalThis.__FTS_LOG = [];
const N = Number(process.env.N_Q || 1000);
const CONC = Number(process.env.CONC || 4);
const SEED = Number(process.env.SEED || 20261220);
const OUT = process.env.OUT || '/tmp/bench1000x5.json';

class Stmt {
  constructor(db, sql, args = []) { this.db = db; this.sql = sql; this.args = args; }
  bind(...a) { return new Stmt(this.db, this.sql, a.map((v) => (v === undefined ? null : v))); }
  async first() { const r = this.db.prepare(this.sql).get(...this.args); return r === undefined ? null : r; }
  async all() { return { results: this.db.prepare(this.sql).all(...this.args) }; }
  async run() { const r = this.db.prepare(this.sql).run(...this.args); return { meta: { changes: r.changes, last_row_id: r.lastInsertRowid } }; }
  _raw() { return this.db.prepare(this.sql).run(...this.args); }
}
const kv = () => ({ get: async () => null, put: async () => {}, delete: async () => {}, list: async () => ({ keys: [] }) });
function makeEnv(db) {
  const env = { DB: { prepare: (s) => new Stmt(db, s),
      batch: async (st) => db.transaction(() => st.map((x) => x._raw()))().map((r) => ({ meta: { changes: r.changes } })),
      exec: async (s) => db.exec(s), _db: db },
    SEARCH_CORE: '0', PHONE_REQUIRED: '0', GATE_MODE: 'off', MULTI_ITEMS: '1' };
  for (const k of ['CACHE','KV','SESSIONS','CASHLOOP_BANK','BANK','BUCKET','R2','ASSETS']) env[k] = kv();
  return env;
}

// ── مولّد الأسئلة من الكتالوج الحقيقي ──────────────────────────────────────────
let seed = SEED;
const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
const pick = (a) => a[Math.floor(rnd() * a.length)];

const ARABIC_NUM = ['', 'واحد', 'اتنين', 'تلاتة', 'اربعة', 'خمسة'];
const STYLES = ['plain', 'filler', 'spoken_qty', 'digit_qty', 'unit_qty', 'brand'];
const FILLERS = ['لو سمحت ', 'والله ', 'محتاج ', 'عايز ', 'أنا واقف عند الفرع عايز ', 'بص يا عم '];

function buildLine(p, style) {
  const name = p.name_ar;
  if (style === 'filler') return pick(FILLERS) + name;
  if (style === 'spoken_qty') return `${pick(ARABIC_NUM.slice(1))} ${name}`;
  if (style === 'digit_qty') return `${pick(['1','2','3','4','5'])} ${name}`;
  if (style === 'unit_qty') return `${pick(['2','3'])} علبة ${name}`;
  if (style === 'brand') { const w = name.split(' ').slice(0, 2).join(' '); return w; }
  return name;
}
function buildQuestion(lines) {
  const JOIN = [' و', ' وكمان ', ' ومعاهم ', ' وبعدين '];
  let s = lines[0];
  for (let i = 1; i < lines.length; i++) {
    // اسم بيبدأ بـ«و» («وايت مناديل») بيتلزق بالعطف فيبقى «ووايت» — العطف بيتغيّر بدل ما الاسم يتشوه.
    let joiner = pick(JOIN);
    if (/^و/u.test(lines[i])) joiner = ' وكمان ';
    s += joiner + lines[i];
  }
  return s + pick(['', ' من فضلك', ' لو سمحت', '']);
}

// ── التشغيل ──────────────────────────────────────────────────────────────────
const db = new Database(DBFILE, { readonly: true });
const env = makeEnv(db);
if (process.env.LEGACY === '1') env.LEGACY_MATCH = '1';
if (process.env.ABLATE) env.ABLATE = process.env.ABLATE;
if (process.env.SQL_RETR) env.SQL_RETR = process.env.SQL_RETR;
if (process.env.FTS_DEBUG) env.FTS_DEBUG = process.env.FTS_DEBUG;
if (process.env.FTS_LIM) env.FTS_LIM = process.env.FTS_LIM;
if (process.env.FTS_W) env.FTS_W = process.env.FTS_W;
if (process.env.FTS_TABLE) env.FTS_TABLE = process.env.FTS_TABLE;
if (process.env.DEBUG) env.DEBUG = process.env.DEBUG;
const all = db.prepare("SELECT id, merchant_id, name_ar, category, price_cents, in_stock FROM products WHERE in_stock=1 AND price_cents>0 AND name_ar IS NOT NULL AND length(name_ar)>=6").all();
const byCat = new Map();
for (const r of all) { const c = r.category || 'عام'; if (!byCat.has(c)) byCat.set(c, []); byCat.get(c).push(r); }
const cats = [...byCat.keys()].filter((c) => byCat.get(c).length >= 5);
console.log(`catalog: ${all.length} in-stock rows · ${cats.length} categories`);

// براند لوحده بيبقى ملتبس لو أكتر من صنف بيبدأ بنفس الكلمتين — القياس بيتاخد على براند **مميّز** بس.
const prefixCount = new Map();
for (const r of all) { const k = r.name_ar.split(' ').slice(0, 2).join(' '); prefixCount.set(k, (prefixCount.get(k) || 0) + 1); }
const uniqPrefix = (p) => prefixCount.get(p.name_ar.split(' ').slice(0, 2).join(' ')) === 1;
const gen = [];
for (let i = 0; i < N; i++) {
  const cs = []; const used = new Set();
  while (cs.length < 5) { const c = pick(cats); if (used.has(c)) continue; used.add(c); cs.push(c); }
  const items = cs.map((c) => {
    let style = pick(STYLES);
    let p = pick(byCat.get(c));
    if (style === 'brand' && !uniqPrefix(p)) { for (let k = 0; k < 12; k++) { const q = pick(byCat.get(c)); if (uniqPrefix(q)) { p = q; break; } } if (!uniqPrefix(p)) style = 'plain'; }
    return { p, style };
  });
  // البند بيتحسب مرة واحدة: buildLine فيها اختيار عشوائي، فلو اتنادات تاني بيطلع نص مختلف.
  items.forEach((it) => { it.line = buildLine(it.p, it.style); });
  const lines = items.map((it) => it.line);
  const text = buildQuestion(lines);
  // فحص المولّد: كل بند لازم يظهر حرفيًا في الجملة مرة واحدة — وإلا الحالة مستحيلة ومش بتتحسب.
  const okGen = lines.every((l) => {
    const at = text.indexOf(l);
    return at >= 0 && text.indexOf(l, at + 1) === -1;
  });
  if (!okGen) { i--; continue; }
  gen.push({ i, text, items: items.map((it) => ({ id: it.p.id, merchant_id: it.p.merchant_id, name_ar: it.p.name_ar, category: it.p.category, price_cents: it.p.price_cents, style: it.style, line: it.line })) });
}


// سبب ضياع البند: التقطيع شاله؟ رجع بقيمة فاضية؟ اتعلّم كسؤال؟ ولا المحرك رجّع عدد أقل؟
function lostReason(c, it) {
  let segs = [];
  try { segs = segmentSentence(c.text, null, null) || []; } catch (e) { return 'segment_error'; }
  const nm = (x) => String(x || '').toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
    .replace(/[^\p{L}\p{N} ]+/gu, ' ').replace(/\s+/g, ' ').trim();
  const want = nm(it.name_ar).split(' ').filter((t) => t.length > 1);
  const best = segs.map((x) => ({ x, hit: want.filter((t) => nm(x && x.q).includes(t)).length })).sort((a, b) => b.hit - a.hit)[0];
  if (!best || !best.hit) return 'segment_dropped';
  if (!best.x.q) return 'segment_empty';
  if (best.x.question) return 'segment_question';
  return 'engine_dropped';
}

const ARM = process.env.ARM || 'A';
function typo(w) {
  const map = { 'ة': 'ه', 'ه': 'ة', 'أ': 'ا', 'ا': 'أ', 'ى': 'ي', 'ي': 'ى', 'ق': 'ج', 'ج': 'ق' };
  const forms = [];
  for (let i = 0; i < w.length; i++) if (map[w[i]]) forms.push(w.slice(0, i) + map[w[i]] + w.slice(i + 1));
  if (w.length > 3) forms.push(w.slice(0, 2) + w[2] + w.slice(2));
  if (w.length > 4) forms.push(w.slice(0, 2) + w.slice(3));
  return forms[Math.floor(rnd() * forms.length)] || w;
}
function armCases(cs) {
  if (ARM === 'A') return cs;
  return cs.map((c) => {
    const items = c.items.map((it) => {
      const brand = it.name_ar.split(' ')[0];
      const line = ARM === 'D' ? typo(brand) : brand;
      return { ...it, brand, line, arm_line: line };
    });
    const text = items.map((x) => x.line).join(' و');
    return { ...c, text, items, arm: ARM };
  });
}
const cases = armCases(process.env.CASES ? JSON.parse(fs.readFileSync(process.env.CASES, 'utf8')).cases : gen);
if (process.env.CASES_OUT) { fs.writeFileSync(process.env.CASES_OUT, JSON.stringify({ seed: SEED, n: cases.length, cases })); console.log('wrote ' + process.env.CASES_OUT + ' cases=' + cases.length); process.exit(0); }
const [SL_A, SL_B] = (process.env.SLICE || '').split(':').map(Number);
const runCases = (process.env.SLICE ? cases.slice(SL_A || 0, Number.isFinite(SL_B) ? SL_B : cases.length) : cases);
const results = [];
let idx = 0;
async function one(c) {
  const t0 = Date.now();
  let body = null, err = null;
  try {
    const req = new Request('https://x/assistant/voice', { method: 'POST',
      headers: { 'content-type': 'application/json', origin: 'https://cashloop.pages.dev', 'user-agent': 'Mozilla/5.0 bench' },
      body: JSON.stringify({ text: c.text }) });
    const res = await worker.fetch(req, env, { waitUntil() {}, passThroughOnException() {} });
    body = await res.json().catch(() => null);
  } catch (e) { err = String((e && e.message) || e); }
  const ms = Date.now() - t0;
  const multi = (body && Array.isArray(body.multi)) ? body.multi : [];
  const cartIds = new Set();
  for (const m of multi) if (m && m.cart_product && m.cart_product.product_id) cartIds.add(Number(m.cart_product.product_id));
  // المطابقة بين البند والرد بتتعمل بالكلمات المشتركة (الرد ممكن يرجّع أقل أو أكتر أو بترتيب مختلف).
  const nm = (x) => String(x || '').toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
    .replace(/[^\p{L}\p{N} ]+/gu, ' ').replace(/\s+/g, ' ').trim();
  const toks = (x) => nm(x).split(' ').filter((t) => t.length > 1);
  const used = new Set();
  const assign = new Map();
  // المحرك بيرجّع البنود بنفس ترتيب السؤال — لو العدد متساوي، الترتيب هو المرجع.
  if (multi.length === c.items.length) { multi.forEach((m, j) => assign.set(j, m)); }
  // الرد بيرجّع البنود بترتيب السؤال. لو العدد مختلف، التوزيع لازم يكون **بترتيب الجملة** ومحاذاة
  // متسلسلة: بند ملقاش سطر في الرد = «missing» صريح، مش سطر بند تاني يتلبّس عليه.
  // (التوزيع القديم بأعلى تشابه كلمات كان بيسند سطر التيشيرت لبند اللبن ويطلع «wrong» كاذب.)
  if (multi.length !== c.items.length) {
    let j = 0;
    for (let k = 0; k < c.items.length; k++) {
      if (j >= multi.length) break;
      const want = toks(c.items[k].name_ar);
      const m = multi[j];
      const got = new Set(toks(m && m.q));
      const hit = want.filter((t) => got.has(t)).length;
      const sc = hit / Math.max(1, Math.min(want.length, Math.max(1, got.size)));
      if (m && sc >= 0.5) { assign.set(k, m); j++; }
    }
  }
  // نص الأسئلة اللي الرد قالها: بند موجود فيه = اترد عليه (سؤال)، مش ناقص.
  const askTexts = ((body && body.ask) || []).map((x) => String(x || ''));
  const askSaid = (it) => {
    const want = toks(it.name_ar);
    return askTexts.some((a) => {
      const got = new Set(toks(a));
      const hit = want.filter((t) => got.has(t)).length;
      return hit / Math.max(1, Math.min(want.length, Math.max(1, got.size))) >= 0.5;
    });
  };
  const lines = c.items.map((it, k) => {
    const m = assign.get(k) || null;
    const cp = m && m.cart_product ? m.cart_product : null;
    let verdict;
    const brandOk = cp && it.brand && String(cp.name_ar || '').toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').includes(String(it.brand).toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه'));
    if (cp && (Number(cp.product_id) === Number(it.id) || (ARM !== 'A' && brandOk))) verdict = 'match';
    else if (cp) verdict = 'wrong';
    else if (cartIds.has(Number(it.id))) verdict = 'match';
    else if (m) verdict = 'asked';
    else if (askSaid(it)) verdict = 'asked';           // البند اترد عليه في نص السؤال، مش في multi
    else if (multi.length < c.items.length) verdict = 'missing';
    else verdict = 'lost';
    if (verdict === 'lost') var lost_why = lostReason(c, it);
    return { want_id: it.id, want_name: it.name_ar, want_price: it.price_cents, category: it.category, style: it.style, line: it.line,
      got_id: cp ? Number(cp.product_id) : null, got_name: cp ? cp.name_ar : null, got_price: cp ? cp.price_cents : null,
      brand: it.brand || null, qty: cp ? cp.qty : null, verdict, reason: m ? (m.match_reason || null) : (typeof lost_why === 'string' ? lost_why : 'not_segmented'), q: m ? m.q : null,
      fts_ids: (m && m._fts) || null, fts_q: (m && m._q) || null, dbg: (m && m._dbg) || null, text: c.text };
  });
  // اقتراح واحد بشرط: بنعدّه وناخد نماذج عشان نتأكد إنه بيطلع في الرد فعلًا.
  for (const a of ((body && body.ask_choices) || [])) {
    if (a && a.suggest) { results.suggests = (results.suggests || 0) + 1; if (!(results.suggestSamples = results.suggestSamples || []).length || results.suggestSamples.length < 5) results.suggestSamples.push({ q: a.q, s: a.suggest.name_ar, diff: a.suggest.diff }); }
  }
  const choiceNames = [];
  for (const a of ((body && body.ask_choices) || [])) for (const o of (a.choices || [])) choiceNames.push(String(o.name_ar || ''));
  for (const l of lines) {
    if (l.verdict === 'asked' || l.verdict === 'lost' || l.verdict === 'missing') {
      const nm = (x) => String(x || '').toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');
      const want = nm(l.want_name);
      const brand = nm(l.brand || want.split(' ')[0]);
      const hit = choiceNames.some((n) => nm(n).includes(brand) || nm(n).startsWith(want.slice(0, 12)));
      if (hit) { l.verdict = 'choose_ok'; l.reason = 'in_choices'; }
    }
  }
  return { i: c.i, text: c.text, ms, err, mode: body && body.mode, lines,
    cart_lines: body && body.cart_lines, ask: (body && body.ask) || [], total_cents: body && body.total_cents };
}

const t0 = Date.now();
const workers = Array.from({ length: CONC }, async () => {
  while (idx < runCases.length) { const c = runCases[idx++]; results[c.i] = await one(c); }
});
await Promise.all(workers);
const wall = Date.now() - t0;

// ── التقرير ─────────────────────────────────────────────────────────────────
const lines = results.flatMap((r) => (r && r.lines) || []);
const tally = { match: 0, wrong: 0, asked: 0, lost: 0, missing: 0, choose_ok: 0 };
for (const l of lines) tally[l.verdict]++;
const ms = results.map((r) => r.ms).sort((a, b) => a - b);
const p = (q) => ms.length ? ms[Math.min(ms.length - 1, Math.floor(q * ms.length))] : 0;
const avg = ms.length ? Math.round(ms.reduce((a, b) => a + b, 0) / ms.length) : 0;
const wrongs = lines.filter((l) => l.verdict === 'wrong');
const wrongByCat = {};
for (const l of wrongs) wrongByCat[l.category] = (wrongByCat[l.category] || 0) + 1;
const byStyle = {};
for (const l of lines) { byStyle[l.style] = byStyle[l.style] || { n: 0, wrong: 0, asked: 0 }; byStyle[l.style].n++; if (l.verdict === 'wrong') byStyle[l.style].wrong++; if (l.verdict === 'asked') byStyle[l.style].asked++; }
const errors = results.filter((r) => r && r.err);
const suggests = results.reduce((n, r) => n + ((r && r.suggests) || 0), 0);
const suggestSamples = results.flatMap((r) => (r && r.suggestSamples) || []).slice(0, 5);

const summary = {
  arm: process.env.LEGACY === '1' ? 'legacy' : 'new', slice: process.env.SLICE || 'all',
  questions: results.length, items: lines.length, wall_ms: wall, conc: CONC, db: DBFILE,
  tally, pct: Object.fromEntries(Object.entries(tally).map(([k, v]) => [k, +(100 * v / (lines.length || 1)).toFixed(1)])),
  latency_ms: { avg, p50: p(0.5), p95: p(0.95), max: ms[ms.length - 1] || 0 },
  wrong_by_category: Object.entries(wrongByCat).sort((a, b) => b[1] - a[1]).slice(0, 15),
  by_style: byStyle, errors: errors.slice(0, 5).map((e) => e.err),
  suggests, suggest_samples: suggestSamples,
  asked_reasons: Object.entries(lines.filter((l) => l.verdict === 'asked').reduce((a2, l) => { a2[l.reason || 'none'] = (a2[l.reason || 'none'] || 0) + 1; return a2; }, {})).sort((x, y) => y[1] - x[1]),
  lost_reasons: Object.entries(lines.filter((l) => l.verdict === 'lost').reduce((a2, l) => { a2[l.reason || 'none'] = (a2[l.reason || 'none'] || 0) + 1; return a2; }, {})).sort((x, y) => y[1] - x[1]),
  lost_samples: lines.filter((l) => l.verdict === 'lost').slice(0, 12).map((l) => ({ line: l.line, why: l.reason })),
  sample_asked: lines.filter((l) => l.verdict === 'asked').slice(0, 5),
  top_wrong: wrongs.slice(0, 20).map((l) => ({ asked: l.line, want: l.want_name, got: l.got_name, want_id: l.want_id, got_id: l.got_id, category: l.category, style: l.style })),
};
if (process.env.FTSLOG && globalThis.__FTS_LOG) fs.writeFileSync(process.env.FTSLOG, JSON.stringify(globalThis.__FTS_LOG));
fs.writeFileSync(OUT, JSON.stringify({ summary, results }, null, 0));
console.log(JSON.stringify(summary, null, 2));
