// مصفوفة الجمل الطويلة: ٥ مجموعات × ١٠. وين الفشل: تقطيع/مطابقة/ترتيب،
// واختبار التجميع: P(الجملة كلها صح) مقابل (نجاح البند)^٥. كله محلي.
import Database from 'better-sqlite3';
import fs from 'node:fs';
import worker from './src/index.js';

const DBFILE = process.env.CL_DB || '/tmp/bench.db';
const CASES = process.env.CASES || 'bank/bench/long-matrix.json';
const OUT = process.env.OUT || '/tmp/long_matrix.json';
const db = new Database(DBFILE, { readonly: true });
class Stmt {
  constructor(d, sql, args = []) { this.d = d; this.sql = sql; this.args = args; }
  bind(...a) { return new Stmt(this.d, this.sql, a.map((v) => (v === undefined ? null : v))); }
  async first() { const r = this.d.prepare(this.sql).get(...this.args); return r === undefined ? null : r; }
  async all() { return { results: this.d.prepare(this.sql).all(...this.args) }; }
  async run() { const r = this.d.prepare(this.sql).run(...this.args); return { meta: { changes: r.changes, last_row_id: r.lastInsertRowid } }; }
  _raw() { return this.d.prepare(this.sql).run(...this.args); }
}
const kv = () => ({ get: async () => null, put: async () => {}, delete: async () => {}, list: async () => ({ keys: [] }) });
const env = { DB: { prepare: (s) => new Stmt(db, s), batch: async () => [], exec: async (s) => db.exec(s) },
  SEARCH_CORE: '0', PHONE_REQUIRED: '0', GATE_MODE: 'off', MULTI_ITEMS: '1', FTS_DEBUG: '1', DEBUG: '1' };
// عتبات قرار الاختيار من البيئة: نقيس التوليفات على نفس البنود من غير ما نلمس الكود.
for (const k of ['PICK_RATIO', 'PICK_COVER', 'MATCH_VERIFY', 'LEGACY_MATCH']) if (process.env[k]) env[k] = process.env[k];
for (const k of ['CACHE','KV','SESSIONS','CASHLOOP_BANK','BANK','BUCKET','R2','ASSETS']) env[k] = kv();

const nm = (x) => String(x || '').toLowerCase().replace(/[أإآ]/g,'ا').replace(/ى/g,'ي').replace(/ة/g,'ه')
  .replace(/[^\p{L}\p{N} ]+/gu, ' ').replace(/\s+/g, ' ').trim();
// تعريف «صح» بعد تعديل كيرلس (٢١ ديسمبر ١٠:٠٤): أي عبوة لنفس الـINN + نفس التركيز = صح.
// البند نفسه لو مختلف (تركيز تاني/منتج تاني) يفضل غلط.
const PACKWORDS = /^(قرص|اقراص|كبسوله|كبسولات|فيال|امبول|امبولات|شريط|شرايط|كيس|اكياس|علبه|عبوه|قطعه|قطع|لتر|جم|مل|مجم|مج|جرعه|اكياس)$/u;
const baseOfName = (x) => nm(x).split(' ').filter((t) => t && !/^\d+([.,]\d+)?$/u.test(t) && !PACKWORDS.test(t))
  .map((t) => t.replace(/^(وال|بال|لل|ال|و)/u, ''))
  .join(' ');
const doseOfName = (x) => (nm(x).match(/\d+([.,]\d+)?\s*(مجم|مج|mg|جم|جرام|g|مل|مليلتر|ml)/giu) || [])
  .map((s) => s.replace(/\s+/g, '').toLowerCase()).sort().join('|');
const sameProduct = (a, b) => baseOfName(a) === baseOfName(b) && doseOfName(a) === doseOfName(b);
const toks = (x) => nm(x).split(' ').filter((t) => t.length > 1);
const overlap = (a, b) => {
  const want = toks(a), got = new Set(toks(b));
  const hit = want.filter((t) => got.has(t)).length;
  return hit / Math.max(1, Math.min(want.length, Math.max(1, got.size)));
};
const info = new Map(db.prepare('SELECT id, name_ar, active_ingredient, merchant_id FROM products').all().map((r) => [Number(r.id), r]));

const data = JSON.parse(fs.readFileSync(CASES, 'utf8'));
// شريحة من المصفوفة الكبيرة: SLICE=0:200 — القياس الكبير بيتقسم على كذا تشغيل، وبيتجمّع بعدين.
let cases = data.cases;
if (process.env.SLICE) {
  const [a, b] = process.env.SLICE.split(':').map(Number);
  cases = cases.slice(a || 0, b || cases.length);
}
const results = [];
let idx = 0;
async function runOne(c) {
  let body = null, err = null;
  const t0 = Date.now();
  try {
    const req = new Request('https://x/assistant/voice', { method: 'POST',
      headers: { 'content-type': 'application/json', origin: 'https://cashloop.pages.dev', 'user-agent': 'Mozilla/5.0 matrix' },
      body: JSON.stringify({ text: c.text }) });
    body = await (await worker.fetch(req, env, { waitUntil() {}, passThroughOnException() {} })).json();
  } catch (e) { err = String((e && e.message) || e); }
  const ms = Date.now() - t0;
  let multi = (body && body.multi) || [];
  // **جملة بند واحد** مش بترجع `multi` خالص — بترجع `items` من مسار البند الواحد.
  // من غير السطر ده، كل بند لوحده (mixed_script / brand_missing / short_1w) كان بيتحسب
  // «سؤال» أو «بدون سطر» وهو متضاف صح في السلة.
  if (!multi.length && c.items.length === 1 && body && Array.isArray(body.items) && body.items.length) {
    multi = [{ q: c.text, cart_product: body.items[0], match_reason: 'single_path' }];
  }
  const asks = (body && body.ask) || [];
  // محاذاة بأفضل تطابق مش بالترتيب الأعمى: كل بند ياخد أفضل سطر متاح (overlap ≥0.5).
  // سطر زيادة (بند اتقسم) بيتبلع كجزء، ومايزحلقش اللي بعده. بند مالوش سطر = unaligned مش ضايع.
  // محاذاة بأعلى تطابق على مستوى الجملة كلها (مش جشع بالترتيب) — الجشع بالترتيب كان
  // بياخد سطر بند ويحرم بند تاني، فبنود كتير كانت بتطلع «بدون سطر» وهي متقطعة صح.
  // المفتاح مقطوعة الجملة اللي المستخدم قالها (it.line) لأن المحرك بينضّف q.
  const pairs = [];
  for (let k = 0; k < c.items.length; k++) {
    const it = c.items[k];
    for (let j = 0; j < multi.length; j++) {
      const sc = Math.max(overlap(it.name_ar, multi[j].q), it.line ? overlap(it.line, multi[j].q) : 0);
      if (sc >= 0.5) pairs.push([sc, k, j]);
    }
  }
  pairs.sort((a, b) => b[0] - a[0]);
  const assign = new Map();
  const used = new Set();
  for (const [, k, j] of pairs) { if (assign.has(k) || used.has(j)) continue; assign.set(k, multi[j]); used.add(j); }
  // لما عدد السطور = عدد البنود بالظبط، الترتيب هو المحاذاة الصح: التقطيع بيحافظ على
  // الترتيب، والتطابق بالنص بيفشل على البنود القصيرة اللي بتندمج في سطر جارها.
  // **الأولوية القصوى: مواضع الحروف (start/end) اللي الرد بيرجّعها.** بند المصفوفة له موضع
  // معروف في نص الجملة (بنلاقي سطره بالبحث المتتابع)، والسطر بيرجّع موضعه — فالمحاذاة تداخل
  // حرفي، قطعية حتى لو بند سقط أو بند اتقسم.
  const mspans = (() => { let cur = 0; return c.items.map((it) => {
    let i = c.text.indexOf(it.line, cur);
    if (i < 0) { const t2 = String(it.line).split(/\s+/).slice(0, 2).join(' '); if (t2) i = c.text.indexOf(t2, cur); }
    if (i < 0) return null;
    const e = i + String(it.line).length; cur = e; return { s: i, e };
  }); })();
  // **المحاذاة بالمواضع لما تتوفر، والباقي بالتداخل النصي — ممنوع الترتيب الأعمى.**
  // الترتيب الأعمى هو اللي كان بيزوّر «غلط» لما بند يسقط أو يتقسم.
  const offLines = multi.filter((m) => Number.isInteger(m.start) && Number.isInteger(m.end));
  if (offLines.length && mspans.length && mspans.some(Boolean)) {
    assign.clear();
    const taken = new Set();
    for (const m of offLines) {
      let best = -1, bestOv = 0;
      for (let k = 0; k < mspans.length; k++) {
        if (!mspans[k] || taken.has(k)) continue;
        const ov = Math.min(m.end, mspans[k].e) - Math.max(m.start, mspans[k].s);
        if (ov > bestOv) { bestOv = ov; best = k; }
      }
      if (best >= 0) { assign.set(best, m); taken.add(best); }
    }
    // السطور اللي مالهاش موضع: تتداخل نصيًا مع بند لسه فاضي، بحد ٠.٣٤ (مش ٠.٥ — السطر بيبقى أطول).
    for (const m of multi) {
      if (assign.size && [...assign.values()].includes(m)) continue;
      let best = -1, bestSc = 0.34;
      for (let k = 0; k < c.items.length; k++) {
        if (taken.has(k)) continue;
        const sc = overlap(c.items[k].line || c.items[k].name_ar, m.q);
        if (sc > bestSc) { bestSc = sc; best = k; }
      }
      if (best >= 0) { assign.set(best, m); taken.add(best); }
    }
  }
  // **بعدها رقم البند اللي الرد نفسه بيرجعه** (item_index): محاذاة قطعية، صفر تشابه.
  if (multi.some((m) => Number.isInteger(m.item_index))) {
    assign.clear();
    for (const m of multi) if (Number.isInteger(m.item_index)) assign.set(m.item_index, m);
  } else if (multi.length === c.items.length) { assign.clear(); for (let k = 0; k < c.items.length; k++) assign.set(k, multi[k]); }
  const lines = c.items.map((it, k) => {
    const m = assign.get(k) || null;
    const cp = m && m.cart_product ? m.cart_product : null;
    let verdict, why, ok = false;
    if (it.transform === 'vague' || it.transform === 'need' || it.expect === 'ask') {
      if (cp) { verdict = 'unexpected_match'; why = 'vague_landed_in_cart'; }
      else if ((body.ask_index || []).includes(k) || asks.some((a) => overlap(it.line || it.name_ar, a) >= 0.5)) { verdict = 'asked'; why = 'asked_as_expected'; ok = true; }
      else { verdict = 'missing'; why = 'vague_dropped'; }
    } else if (cp && Number(cp.product_id) === Number(it.id)) { verdict = 'match'; why = 'ok'; ok = true; }
    else if (cp && sameProduct(cp.name_ar, it.name_ar)) {
      // **تعريف كيرلس/جيمناي (٢١ ديسمبر):** فرق تطبيع = نفس normName **ونفس المحل** **ونفس المادة الفعالة**.
      // نفس الاسم في محل تاني = غلط حقيقي، مفيش استثناء (المحل بيغيّر السعر والخدمة).
      const wi = info.get(Number(it.id)) || {};
      const gi = info.get(Number(cp.product_id)) || {};
      const sameName = nm(String(cp.name_ar || '')) === nm(String(it.name_ar || ''));
      const sameMerchant = Number(gi.merchant_id || 0) === Number(wi.merchant_id || 0);
      const ingA = String(wi.active_ingredient || '').trim().toLowerCase();
      const ingB = String(gi.active_ingredient || '').trim().toLowerCase();
      const sameIng = !ingA || !ingB || ingA === ingB;
      if (sameName && sameMerchant && sameIng) { verdict = 'norm_diff'; why = 'same_name_normalized'; ok = true; }
      else if (!sameName && sameIng) { verdict = 'match_pack'; why = 'same_product_other_pack'; ok = true; }
      else { verdict = 'wrong'; why = sameMerchant ? 'different_ingredient' : 'other_merchant'; }
    }
    else if (cp) {
      // **فرق تطبيع مش غلطة**: «كبسوله/كبسولة»، «ايه ار/ايه آر»، «اليجون/أليجون» — نفس الاسم بعد
      // normName. بنفصلهم عن الغلط الحقيقي: الأول مشكلة عرض، والتاني منتج مختلف فعلاً.
      const same = nm(String(cp.name_ar || '')) === nm(String(it.name_ar || ''));
      verdict = same ? 'norm_diff' : 'wrong';
      why = same ? 'same_name_normalized' : ((m && m.match_reason) || 'wrong_product');
    }
    else if (m) { verdict = 'asked'; why = m.match_reason || 'asked'; }
    else if ((body.ask_index || []).includes(k) || asks.some((a) => overlap(it.line || it.name_ar, a) >= 0.5)
      || (body.dropped_ask || []).some((a) => overlap(it.line || it.name_ar, a) >= 0.4)) { verdict = 'asked'; why = 'asked_in_text'; }
    else { verdict = 'unaligned'; why = 'no_line_for_item'; }
    const source = verdict === 'unaligned' ? 'تقطيع' : (verdict === 'wrong' || verdict === 'unexpected_match') ? 'مطابقة' : (verdict === 'asked' && !ok) ? 'مطابقة' : null;
    const misplaced = !!(m && k + 1 < c.items.length && c.items[k + 1].transform !== 'vague' && overlap(c.items[k + 1].name_ar, m.q) > overlap(it.name_ar, m.q));
    const p = it.id ? info.get(Number(it.id)) : null;
    const name = p ? String(p.name_ar) : '';
    return { pos: k + 1, group: c.group, want_id: it.id, want: it.name_ar, transform: it.transform,
      got: cp ? cp.name_ar : null, verdict, why, ok, source, misplaced, line: it.line, q: m ? m.q : null,
      fts_n: (m && m._fts) ? m._fts.length : 0,
      cat: it.category, name_tokens: name ? name.split(/\s+/).length : null,
      has_digits: name ? /\d/.test(name) : null, has_latin: name ? /[A-Za-z]/.test(name) : null,
      has_punct: name ? /[+.\-_/()%]/.test(name) : null,
      ingredient_empty: p ? !p.active_ingredient : null };
  });
  return { text: c.text, group: c.group, len: c.len, ms, err, no_waw: !!c.no_waw, self_fix: !!c.self_fix, multi_n: multi.length, lines, ok: lines.filter((l) => l.ok).length, total: lines.length,
    reply_qs: multi.map((m) => m.q), asks, trace: (body && body._trace) || null };
}
// **تحذير مقيس (٢١ ديسمبر):** `src/search-core-*.mjs` فيه حالة على مستوى الموديول
// (`RROWS`, `NUM_DROPPED`, `PWORDS`, ...). تشغيل أكتر من حالة في نفس العملية بيخلي
// الحالة دي تتلخبط بين الطلبات، وبنود بتطلع «بدون سطر» (كانت ١٤.٨٪ في شريحة ٠).
// القياس الصح: عملية لكل شريحة، و`CONC=1` جوه العملية.
const CONC = Number(process.env.CONC || 1);
const workers = Array.from({ length: CONC }, async () => { while (idx < cases.length) results.push(await runOne(cases[idx++])); });
await Promise.all(workers);

const all = results.flatMap((r) => r.lines);
const normal = all.filter((l) => l.transform !== 'vague');
const itemRate = normal.filter((l) => l.verdict === 'match').length / normal.length;
const full = results.filter((r) => r.ok === r.total).length;
const partial = results.filter((r) => r.ok > 0 && r.ok < r.total).length;
const failed = results.filter((r) => r.ok === 0).length;
const byGroup = {};
for (const r of results) {
  const g = byGroup[r.group] = byGroup[r.group] || { sentences: 0, full: 0, partial: 0, fail: 0, items: 0, ok: 0 };
  g.sentences++; g.items += r.total; g.ok += r.ok;
  if (r.ok === r.total) g.full++; else if (r.ok === 0) g.fail++; else g.partial++;
}
const byPos = {};
// الأرقام مفصولة حسب حجم الجملة (٥ / ٦ / ٧ بنود) — بوابة كيرلس ٢١ ديسمبر: صفر غلط في الكبيرة.
const byLen = {};
for (const r of results) {
  const n = r.lines.length;
  const b = byLen[n] = byLen[n] || { sentences: 0, full: 0, items: 0, match: 0, asked: 0, wrong: 0, norm_diff: 0, unaligned: 0, other: 0 };
  b.sentences++;
  if (r.ok === r.total) b.full++;
  for (const l of r.lines) {
    b.items++;
    if (b[l.verdict] === undefined) b.other++; else b[l.verdict]++;
  }
}
for (const k of Object.keys(byLen)) {
  const b = byLen[k];
  b.match_pct = +(100 * b.match / b.items).toFixed(1);
  b.asked_pct = +(100 * b.asked / b.items).toFixed(1);
  b.wrong_pct = +(100 * b.wrong / b.items).toFixed(1);
  b.norm_diff_pct = +(100 * b.norm_diff / b.items).toFixed(1);
  b.unaligned_pct = +(100 * b.unaligned / b.items).toFixed(1);
  b.full_pct = +(100 * b.full / b.sentences).toFixed(1);
}
for (const l of all) { const b = byPos[l.pos] = byPos[l.pos] || { n: 0, ok: 0 }; b.n++; if (l.ok) b.ok++; }
const rate = (f) => { const a = normal.filter(f); return a.length ? +(100 * a.filter((l) => l.verdict === 'match').length / a.length).toFixed(1) : null; };
const catalog = {
  tokens_ge5: rate((l) => l.name_tokens >= 5), tokens_4: rate((l) => l.name_tokens === 4), tokens_le3: rate((l) => l.name_tokens <= 3),
  has_digits: rate((l) => l.has_digits), no_digits: rate((l) => !l.has_digits),
  has_latin: rate((l) => l.has_latin), no_latin: rate((l) => !l.has_latin),
  has_punct: rate((l) => l.has_punct), no_punct: rate((l) => !l.has_punct),
  short_name: rate((l) => l.name_tokens <= 2),
  ingredient_empty: rate((l) => l.ingredient_empty), ingredient_present: rate((l) => !l.ingredient_empty),
};
// نوع التحويل × حجم الجملة (طلب كيرلس ٢١ ديسمبر): كل نوع لوحده.
const byTypeLen = {};
for (const r of results) {
  for (const l of r.lines) {
    const t = l.transform;
    byTypeLen[t] = byTypeLen[t] || { items: 0, match: 0, asked: 0, wrong: 0, norm_diff: 0, match_pack: 0, unaligned: 0, unexpected_match: 0, other: 0, by_len: {} };
    const b = byTypeLen[t];
    b.items++;
    if (b[l.verdict] === undefined) b.other++; else b[l.verdict]++;
    const n = r.lines.length;
    const L = b.by_len[n] = b.by_len[n] || { items: 0, match: 0, asked: 0, wrong: 0, norm_diff: 0, unaligned: 0 };
    L.items++;
    if (L[l.verdict] === undefined) L.other = (L.other || 0) + 1; else L[l.verdict]++;
  }
}
// فصل جمل «من غير واو» (٢٠٪ من المصفوفة) عن الباقي: التقطيع مش بيلاقي علامة يفصل عندها،
// فده قياس ميزة معروفة مش عطل — ولازم يتحسب لوحده بدل ما يلوّث رقم الإجمالي.
const byJoin = {};
for (const r of results) {
  const key = r.no_waw ? 'no_waw' : 'with_waw';
  const b = byJoin[key] = byJoin[key] || { sentences: 0, items: 0, match: 0, asked: 0, wrong: 0, norm_diff: 0, unaligned: 0, missing: 0 };
  b.sentences++;
  for (const l of r.lines) { b.items++; if (b[l.verdict] === undefined) continue; b[l.verdict]++; }
}
// الأرقام الستة (طلب جيمناي): بنود داخلة · سطور خارجة · واحد-لواحد · مبتلع · ضايع · هامش واطي.
const align = { items_in: 0, lines_out: 0, one_to_one: 0, swallowed: 0, missing_line: 0, low_margin: 0, extra_lines: 0 };
for (const r of results) {
  const n = r.lines.length;
  align.items_in += n;
  const mo = (r.multi_n === undefined) ? null : r.multi_n;
  if (mo !== null) align.lines_out += mo;
  for (const l of r.lines) {
    if (l.verdict === 'unaligned') align.missing_line++;
    else if (l.verdict === 'asked') align.one_to_one++;
    else align.one_to_one++;
  }
}
const summary = {
  sentences: results.length, items: all.length, normal_items: normal.length, vague_items: all.length - normal.length,
  item_match_pct: +(100 * itemRate).toFixed(1),
  full_sentences: full, partial_sentences: partial, failed_sentences: failed,
  full_pct: +(100 * full / results.length).toFixed(1),
  expected_if_independent_5: +(Math.pow(itemRate, 5) * 100).toFixed(1),
  by_group: byGroup, by_pos: byPos, by_len: byLen, by_type_len: byTypeLen, by_join: byJoin, align, catalog,
  by_source: all.filter((l) => l.source).reduce((a, l) => (a[l.source] = (a[l.source] || 0) + 1, a), {}),
  misplaced: all.filter((l) => l.misplaced).length,
  verdicts: all.reduce((a, l) => (a[l.verdict] = (a[l.verdict] || 0) + 1, a), {}),
  // الغلط الحقيقي = منتج مختلف. فرق التطبيع بيتحسب لوحده (طلب كيرلس ٢١ ديسمبر).
  norm_diff_pct: +(100 * all.filter((l) => l.verdict === 'norm_diff').length / normal.length).toFixed(1),
  real_wrong_pct: +(100 * all.filter((l) => l.verdict === 'wrong').length / normal.length).toFixed(1),
};
fs.writeFileSync(OUT, JSON.stringify({ summary, results }, null, 1));
console.log(JSON.stringify(summary, null, 1));
