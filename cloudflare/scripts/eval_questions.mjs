#!/usr/bin/env node
// تقييم البحث على ٣٠٠ سؤال مستقل (eval-ar-300-v1).
//
//   node scripts/eval_questions.mjs
//   node scripts/eval_questions.mjs --fail-on silent_wrong>0
//
// بيقرا التلاتة: الأسئلة · المفتاح (lock) · ترجمة الأقسام (cat_map). ومبيلمسش شبكة ولا D1: المحرك
// بيشتغل على الملفات المنشورة في site/out زي المتجر بالظرف.
//
// المقاييس: top1 · top5 · صفر · خطأ صامت (صفوف راجعة والصنف الصح مش فيهم) · «مش موجود صح» (سؤال مش في
// الكتالوج والرد فاضي) · قسم@٥ للنية · مسار خدمة/كلام · زمن p50/p95.
import { readdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const OUT = join(root, 'site', 'out');
const QF = join(root, 'eval', 'questions_ar_300_v1.json');
const LF = join(root, 'eval', 'questions_ar_300_v1.lock.json');
const CF = join(root, 'eval', 'cat_map.json');

for (const f of [QF, LF, CF]) if (!existsSync(f)) { console.log('missing ' + f); process.exit(1); }
if (!existsSync(OUT)) { console.log('needs a build — site/out is not here'); process.exit(0); }

globalThis.fetch = async (url) => {
  const p = String(url).replace(/^https?:\/\/[^/]+/, '').split('?')[0];
  try { return new Response(readFileSync(join(OUT, p), 'utf8'), { status: 200, headers: { 'content-type': 'application/json' } }); }
  catch { return new Response('{}', { status: 404, headers: { 'content-type': 'application/json' } }); }
};

const { getCore, classifyQuery } = await import('../src/search-core-worker.mjs');
const core = await getCore({ SITE_ORIGIN: 'https://eval.local' });
if (!core) { console.log('the engine did not start from site/out'); process.exit(1); }

const questions = JSON.parse(readFileSync(QF, 'utf8')).questions;
const lock = JSON.parse(readFileSync(LF, 'utf8')).entries;
const catMap = JSON.parse(readFileSync(CF, 'utf8')).labels;

const times = [];
const bad = [];
let n = { product: 0, top1: 0, top5: 0, zero: 0, silentWrong: 0, notFound: 0, notFoundOk: 0, need: 0, needCat5: 0, service: 0, serviceOk: 0, talk: 0, talkOk: 0 };

for (const q of questions) {
  const t0 = Date.now();
  const res = await core.search(q.q);
  times.push(Date.now() - t0);
  const rows = (res && res.products) || [];
  const ids = rows.map((r) => Number(r.id));
  const want = lock[q.id] ? lock[q.id].resolved_id : null;

  if (q.intent === 'product' || q.intent === 'compare') {
    n.product++;
    if (!want) {
      n.notFound++;
      if (!rows.length) n.notFoundOk++;
      else { n.silentWrong++; bad.push(`${q.id} «${q.q}»: مش في الكتالوج ورجّع ${rows.length} صف`); }
      continue;
    }
    if (!rows.length) { n.zero++; continue; }
    if (ids[0] === Number(want)) n.top1++;
    if (ids.slice(0, 5).includes(Number(want))) n.top5++;
    else { n.silentWrong++; bad.push(`${q.id} «${q.q}»: متوقع ${want}، رجع ${ids.slice(0, 3).join(',')}`); }
    continue;
  }
  if (q.intent === 'need') {
    n.need++;
    const cats = (catMap[q.cat_ar] || []).map((c) => String(c));
    const hit = cats.length && rows.slice(0, 5).some((r) => cats.includes(String(r.category || '')));
    if (hit) n.needCat5++;
    continue;
  }
  const cls = await classifyQuery({ SITE_ORIGIN: 'https://eval.local' }, q.q).catch(() => null);
  const route = cls ? cls.route : '';
  if (q.intent === 'service') { n.service++; if (route === 'talk') n.serviceOk++; }
  if (q.intent === 'talk') { n.talk++; if (route === 'talk') n.talkOk++; }
}

const pct = (a, b) => (b ? Math.round((a / b) * 1000) / 10 : 0);
const sorted = [...times].sort((x, y) => x - y);
const p50 = sorted[Math.floor(sorted.length * 0.5)] || 0;
const p95 = sorted[Math.floor(sorted.length * 0.95)] || 0;

const m = {
  top1: pct(n.top1, n.product - n.notFound - n.zero),
  top5: pct(n.top5, n.product - n.notFound - n.zero),
  zero: pct(n.zero, n.product - n.notFound),
  silent_wrong: pct(n.silentWrong, n.product),
  not_found_ok: pct(n.notFoundOk, n.notFound),
  cat5: pct(n.needCat5, n.need),
  service: pct(n.serviceOk, n.service),
  talk: pct(n.talkOk, n.talk),
  p50, p95,
};

const THRESH = { top1: 60, top5: 80, not_found_ok: 95, silent_wrong: 5, service: 95, talk: 90, cat5: 70 };
const failed = Object.keys(THRESH).filter((k) => (k === 'silent_wrong' ? m[k] > THRESH[k] : m[k] < THRESH[k]));

const date = new Date().toISOString().slice(0, 10);
const lines = [
  `# تقييم البحث — ${date}`,
  '',
  `الأسئلة: ${questions.length} (منتج ${n.product} · نية ${n.need} · خدمة ${n.service} · كلام ${n.talk}) · المحرك: الملفات المنشورة في site/out · بلا شبكة وبلا D1.`,
  '',
  '| المقياس | النتيجة | العتبة | الحالة |',
  '|---|---|---|---|',
  `| top1 | ${m.top1}% | ≥ 60% | ${m.top1 >= 60 ? '✅' : '❌'} |`,
  `| top5 | ${m.top5}% | ≥ 80% | ${m.top5 >= 80 ? '✅' : '❌'} |`,
  `| صفر نتائج | ${m.zero}% | — | — |`,
  `| خطأ صامت | ${m.silent_wrong}% | ≤ 5% | ${m.silent_wrong <= 5 ? '✅' : '❌'} |`,
  `| «مش موجود صح» | ${m.not_found_ok}% (${n.notFoundOk}/${n.notFound}) | ≥ 95% | ${m.not_found_ok >= 95 ? '✅' : '❌'} |`,
  `| قسم@٥ (نية) | ${m.cat5}% | ≥ 70% | ${m.cat5 >= 70 ? '✅' : '❌'} |`,
  `| مسار الخدمة | ${m.service}% (${n.serviceOk}/${n.service}) | ≥ 95% | ${m.service >= 95 ? '✅' : '❌'} |`,
  `| مسار الكلام | ${m.talk}% (${n.talkOk}/${n.talk}) | ≥ 90% | ${m.talk >= 90 ? '✅' : '❌'} |`,
  `| زمن البحث | p50 ${p50}ms · p95 ${p95}ms | — | — |`,
  '',
  bad.length ? `## أمثلة خطأ صامت (${bad.length})\n\n${bad.slice(0, 15).map((x) => '- ' + x).join('\n')}` : '## مفيش خطأ صامت',
  '',
];
writeFileSync(join(root, 'eval', `report-${date}.md`), lines.join('\n'));
console.log(lines.join('\n'));

const want = process.argv.find((a) => a.startsWith('--fail-on'));
if (want) {
  const [, key, val] = want.match(/--fail-on\s+(\w+)>([\d.]+)/) || [];
  if (key && Number(m[key]) > Number(val)) { console.log(`\nFAIL: ${key} = ${m[key]} > ${val}`); process.exit(1); }
}
process.exit(0);
