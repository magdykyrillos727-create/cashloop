// **بنك الانحدار الصوتي (٢٤ ديسمبر).** ٣٤ جملة حقيقية بالنطق المصري بتتشغّل على نفس محرك اللايف من غير
// شبكة ولا موديل: نفس مسار `/assistant/voice` اللي الصفحة بتناديه، على قاعدة محلية.
//
//   node test_voice_regression.mjs [--bank voice-regression-bank.json] [--db /tmp/bench.db] [--data site/data] [--cat stt]
//
// الفكرة: أي تعديل في التقطيع أو المطابقة أو الكمية بيتقاس على نفس الجمل دي قبل الرفع. الجملة تنجح لما
// كل صنف متوقع يوصل للسلة بالكمية المتوقعة؛ وجملة مستنية سؤال (expect فاضية) تنجح لما المساعد يسأل
// وميخمّنش. الإخراج جدول بكل فئة، وكود الخروج ١ لو فيه أي فشل.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const BANK = arg('bank', path.join(here, 'voice-regression-bank.json'));
const DB = arg('db', process.env.CL_DB || '/tmp/bench.db');
const DATA = arg('data', process.env.CL_DATA || path.join(here, 'site', 'data'));
const ONLY = arg('cat', '');

if (!fs.existsSync(DB)) {
  // بلا قاعدة مفيش بنك: التست بيتخطى نفسه بدل ما يفشّل السويت (زي أي أداة قياس محتاجة بيانات).
  console.log(`skip: مفيش قاعدة على ${DB} — البنك محتاج كتالوج. مرّر --db أو CL_DB.`);
  process.exit(0);
}

// /data/*.json من المجلد المحلي: نفس ملفات اللايف، من غير شبكة.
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
const env = { DB: { prepare: stmt, batch: async () => [], exec: async () => {} },
  SEARCH_CORE: '1', AI_SEARCH_INDEX: '1', SITE_ORIGIN: 'https://cashloop.pages.dev',
  TTS_ENABLED: '1', LIVE_TEST: '1',
  CACHE: kv(), KV: kv(), SESSIONS: kv(), CASHLOOP_BANK: kv(), BANK: kv(), BUCKET: kv(), ASSETS: kv() };

const { default: worker } = await import('./src/index.js');

const norm = (s) => String(s || '').replace(/[\u064B-\u065F\u0640]/g, '')
  .replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/[ىئ]/g, 'ي').replace(/\s+/g, ' ').trim();

const bank = JSON.parse(fs.readFileSync(BANK, 'utf8'));
const rows = (bank.sentences || []).filter((r) => !ONLY || r.cat === ONLY);
const out = [];
for (const r of rows) {
  const t0 = Date.now();
  let body = {};
  try {
    const res = await worker.fetch(new Request('https://x/assistant/voice', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ text: r.text, cart: null }),
    }), env);
    body = await res.json().catch(() => ({}));
  } catch (e) { body = { _err: String(e) }; }
  const ms = Date.now() - t0;
  const lines = (body.items || []).map((i) => ({ name: String(i.name_ar || i.name || ''), qty: Number(i.qty) || 1 }));
  const asked = (body.ask || []).length > 0 || body.mode === 'question' || (body.options || []).length > 0;
  const want = r.expect || [];
  const why = [];
  if (!want.length) {
    // جملة مستنية سؤال: الصح إن المساعد يسأل وميخمّنش
    if (!asked) why.push('كان المفروض يسأل');
  } else {
    const qty = r.qty || [];
    want.forEach((frag, k) => {
      const f = norm(frag);
      const hit = lines.find((l) => norm(l.name).includes(f));
      if (!hit) { why.push(`مفيش «${frag}» في السلة`); return; }
      const q = qty[k];
      if (q == null) { if (!(hit.qty > 0)) why.push(`«${frag}» كمية مش صالحة`); }
      else if (Math.abs(hit.qty - q) > 0.001) why.push(`«${frag}» الكمية ${hit.qty} مش ${q}`);
    });
  }
  out.push({ id: r.id, cat: r.cat, text: r.text, ok: why.length === 0, why: why.join(' · '), ms, got: lines.map((l) => `${l.name}×${l.qty}`).join(' | ') });
}

const cats = [...new Set(out.map((x) => x.cat))];
let failed = 0;
for (const c of cats) {
  const list = out.filter((x) => x.cat === c);
  const pass = list.filter((x) => x.ok).length;
  console.log(`\n== ${c}: ${pass}/${list.length}`);
  for (const x of list) console.log(`${x.ok ? 'PASS' : 'FAIL'} ${x.id} ${x.text}${x.ok ? '' : `  ← ${x.why}  [${x.got}]`}`);
  failed += list.length - pass;
}
console.log(`\nالمجموع: ${out.length - failed}/${out.length} (${Math.round(((out.length - failed) / out.length) * 100)}%)`);
process.exit(failed ? 1 : 0);
