// بنك جمل الطلب: يقيس «هل السلة اتكوّنت من أول لفة؟» على نسخة محلية مطابقة للبناء اللايف.
//   node run_bank.mjs --bank /tmp/cl-bank/bank.json [--out /tmp/cl-bank/report.json] [--limit N]
// البنك: {"sentences":[{"id":"1","text":"...","expect":["اسم","اسم"]}]} — expect اختياري.
// مفيش نت: /data من مجلد محلي، والقاعدة /tmp/bench.db. نفس محرك اللايف (SEARCH_CORE=1).
import fs from 'node:fs';
import path from 'node:path';

const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const BANK = arg('bank', '/tmp/cl-bank/bank.json');
const OUT = arg('out', '/tmp/cl-bank/report.json');
const LIMIT = Number(arg('limit', '0')) || 0;
const DB = process.env.CL_DB || '/tmp/bench.db';
const DATA = process.env.CL_DATA || '/tmp/cl/cloudflare/site/out/data';

const realFetch = globalThis.fetch;
globalThis.fetch = async (url, opts) => {
  const u = String(url && url.url ? url.url : url);
  const m = /\/data\/([^?#]+)/.exec(u);
  if (m) {
    const p = path.join(DATA, decodeURIComponent(m[1]));
    if (fs.existsSync(p)) return new Response(fs.readFileSync(p), { status: 200, headers: { 'content-type': 'application/json' } });
    return new Response('{}', { status: 404 });
  }
  return realFetch(url, opts);
};

const { default: worker } = await import('/tmp/cl/cloudflare/src/index.js');
const { DatabaseSync } = await import('node:sqlite');
const sqlite = new DatabaseSync(DB, { readOnly: true });
const stmt = (sql) => {
  let a = [];
  const st = { bind(...x) { a = x; return st; },
    async first() { return sqlite.prepare(sql).get(...a) ?? null; },
    async all() { return { results: sqlite.prepare(sql).all(...a) }; },
    async run() { return { success: true, meta: { changes: 0 } }; } };
  return st;
};
const kv = () => ({ get: async () => null, put: async () => {}, delete: async () => {}, list: async () => ({ keys: [] }) });
// نفس [vars] اللي في wrangler.toml بالحرف — مفيش MULTI_ITEMS ولا GATE_MODE ولا PHONE_REQUIRED
// (دول مش موجودين على اللايف، فإضافتهم هنا بتخلي القياس على نسخة تانية غير اللي على اللينك).
const env = { DB: { prepare: stmt, batch: async () => [], exec: async () => {} },
  SEARCH_CORE: '1', AI_SEARCH_INDEX: '1', SITE_ORIGIN: 'https://cashloop.pages.dev',
  TTS_ENABLED: '1', LIVE_TEST: '1',
  CACHE: kv(), KV: kv(), SESSIONS: kv(), CASHLOOP_BANK: kv(), BANK: kv(), BUCKET: kv(), ASSETS: kv() };

const ask = async (text) => {
  const res = await worker.fetch(new Request('https://x/assistant/voice', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ text, cart: null }) }), env);
  try { return await res.json(); } catch (e) { return { _bad: true }; }
};

const norm = (s) => String(s || '').replace(/[\u064B-\u065F\u0640]/g, '')
  .replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/[ىئ]/g, 'ي').replace(/\s+/g, ' ').trim();
const toks = (s) => new Set(norm(s).split(' ').filter((w) => w.length > 1));

// قسم كل صنف من القاعدة: العميل اللي طلب من الهايبر مش عايز لوشن من الصيدلية
// حتى لو اسمه فيه الكلمة اللي كتبها.
const SECTOR_OF = new Map();
try {
  for (const r of sqlite.prepare('SELECT p.name_ar AS n, m.sector AS s FROM products p JOIN merchants m ON m.id = p.merchant_id').all())
    if (r.n) SECTOR_OF.set(norm(r.n), r.s);
} catch (e) { /* الخريطة اختيارية */ }
const SECTOR_MAP = { hyper: ['hyper'], pharmacy: ['pharmacy'], cosmetics: ['pharmacy', 'hyper'],
  clothes: ['clothes'], shoes: ['clothes'], restaurant: ['restaurant'] };
// **تحذير قسم، مش قاعدة رفض.** جرّبت قاعدة «الصنف لازم يكون من قسم الجملة» فرفضت إجابات
// صح (كفتة من الهايبر لطلب مطاعم · معجون اسنان من الصيدلية لطلب هايبر · بيبي لوشن).
// فالقاعدة اتشالت: الحكم على الاسم بس، والقسم بيتسجل كتحذير عشان العين تشوفه.
const warnSector = (sentenceSector, name) => {
  const sec = String(sentenceSector || '').toLowerCase();
  if (!sec || sec === 'pharmacy' || sec === 'mixed' || sec === 'vague') return false;
  return SECTOR_OF.get(norm(name)) === 'pharmacy';
};

const bank = JSON.parse(fs.readFileSync(BANK, 'utf8'));
let rows = bank.sentences || bank;
if (LIMIT) rows = rows.slice(0, LIMIT);

const out = [];
for (const [i, r] of rows.entries()) {
  const text = typeof r === 'string' ? r : r.text;
  const expect = (typeof r === 'object' && r.expect) || null;
  const t0 = Date.now();
  let body = {};
  try { body = await ask(text); } catch (e) { body = { _err: String(e) }; }
  const ms = Date.now() - t0;
  // **عيب مقيس:** في وضع المتعدد الرد بيرجّع `items: []` والسلة في `cart.items`، فأي قارئ
  // بيقرا `items` بيشوف سلة فاضية. العدّاد بيقرا الاتنين (عشان يقيس السلة الحقيقية)
  // ويسجّل الحالة في `via_cart` عشان العيب يفضل ظاهر في التقرير.
  const cartItems = (body.cart && body.cart.items) || [];
  const itemsField = (body.items || []);
  const viaCart = !itemsField.length && cartItems.length > 0;
  const items = itemsField.length ? itemsField : cartItems;
  const asks = (body.ask || body.questions || []);
  const suggested = ((body.suggestions || []).length + (body.options || []).length + (body.results || []).length);
  const emptyExpect = Array.isArray(expect) && expect.length === 0;
  const askedNow = asks.length > 0 || body.mode === 'question' || !!body.need;
  let verdict, reason, pass;
  if (emptyExpect) {
    // جملة مبهمة: الصح إن التطبيق يسأل، مش إنه يخمّن.
    pass = askedNow;
    verdict = askedNow ? 'ambiguous_ok' : 'wrong';
    reason = askedNow ? null : 'مبهمة وماردّش بسؤال';
  } else if (askedNow) {
    // سؤال مشروع: مقاس أو رجالي/نسائي/أطفال — التطبيق لازم يسأل، وده مش فشل.
    const a = String(body.answer || body.spoken || '');
    const legit = /رجالي ولا نسائي|مقاس|مقاسه|كام مقاس/.test(a) || (body.ask || []).some((q) => /مقاس|رجالي/.test(String(q)));
    if (legit) { pass = true; verdict = 'legit_ask'; reason = null; }
    else { pass = false; verdict = 'asked'; reason = 'البوابة سألت'; }
  } else if (!items.length) {
    pass = false; verdict = 'nothing'; reason = suggested ? 'عرض اقتراحات بدل السلة' : 'الاسم مش في الفهرس';
  } else if (expect && expect.length) {
    // `must_contain` جذع (جبن · جهين · عافي) مش كلمة كاملة: المقارنة «يحتوي» بعد التطبيع،
    // ومعاها مقارنة بتشيل الألف (بنادول/بانادول · جهينة/جهينه) عشان فرق التهجئة مايتحسبش غلط.
    const bare = (x) => norm(x).replace(/ا/g, '');
    const has = (name, e) => { const n = norm(name), b = bare(name), t = norm(e), tb = bare(e);
      return (t && n.includes(t)) || (tb && b.includes(tb)); };
    const missing = expect.filter((e) => !items.some((it) => has(it.name || '', e)));
    const gotSome = expect.some((e) => items.some((it) => has(it.name || '', e)));
    if (!missing.length) { pass = true; verdict = 'cart'; reason = null; }
    else if (gotSome) {
      // **سلة جزئية مش غلط:** بند أو أكتر اتضاف والباقي اتسأل عنه. العميل اللي اتضافله
      // صنفين من تلاتة مش «غلط» — ده ناقص.
      pass = false; verdict = 'partial'; reason = 'سلة جزئية';
    } else { pass = false; verdict = 'wrong'; reason = 'مطابقة خاطئة'; }
  } else { pass = true; verdict = 'cart'; reason = null; }
  const sec = (typeof r === 'object' && r.sector) || null;
  const warns = items.filter((it) => warnSector(sec, it.name || '')).map((it) => it.name);
  const viacart = viaCart;
  out.push({ i: i + 1, id: r.id || String(i + 1), text, pass, verdict, reason, ms, expect, sector_warn: warns, via_cart: viacart,
    items: items.map((x) => `${x.name || x.product_id}×${x.qty || 1}`),
    asks: asks.slice(0, 3), answer: String(body.answer || body.spoken || '').slice(0, 160) });
}

const tally = {};
for (const r of out) { tally[r.verdict] = (tally[r.verdict] || 0) + 1; }
const passed = out.filter((r) => r.pass).length;
const reasons = {};
for (const r of out) if (r.reason) reasons[r.reason] = (reasons[r.reason] || 0) + 1;
const n = out.length;
console.log(`\n${n} جملة · صح ${passed} · سلة ${tally.cart || 0} · سأل ${tally.asked || 0} · غلط ${tally.wrong || 0} · ولا حاجة ${tally.nothing || 0} · مبهمة صح ${tally.ambiguous_ok || 0}`);
console.log(`سلة من أول لفة: ${(100 * passed / n).toFixed(1)}%  (${passed}/${n})`);
console.log('الأسباب:', JSON.stringify(reasons, null, 0));
const vc = out.filter((r) => r.via_cart).length;
if (vc) console.log(`عيب items/cart: ${vc} رد بيرجّع items فاضي والسلة في cart.items`);
const warned = out.filter((r) => r.sector_warn.length);
if (warned.length) console.log(`تحذير قسم (صنف صيدلية لطلب مش صيدلية): ${warned.length} — ${warned.map((r) => r.text).join(' · ')}`);
for (const r of out) if (!r.pass) console.log(`  [${r.verdict}] ${r.text}  →  ${r.reason}  ${r.items.join(' | ') || r.answer.slice(0, 70)}`);
fs.writeFileSync(OUT, JSON.stringify({ summary: { n, passed, pct: +(100 * passed / n).toFixed(1), via_cart: out.filter((r) => r.via_cart).length, tally, reasons, sector_warn: out.filter((r) => r.sector_warn.length).map((r) => ({ id: r.id, text: r.text, items: r.sector_warn })) }, rows: out }, null, 1));
console.log(`\nالتقرير: ${OUT}`);
